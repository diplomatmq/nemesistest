"""Bounded HTTP workers for the Mini App. Idle sockets do not occupy DB threads."""
from concurrent.futures import ThreadPoolExecutor
from http.server import ThreadingHTTPServer
import logging
import selectors
import socket
import threading
import time
from world_live import MotionRelay


class PooledHTTPServer(ThreadingHTTPServer):
    request_queue_size = 256
    MAX_PENDING, WAIT_S = 3000, 15

    def __init__(self, addr, handler):
        super().__init__(addr, handler)
        # Reuse a bounded number of thread-local PostgreSQL connections.
        self._pool = ThreadPoolExecutor(max_workers=64, thread_name_prefix="http")
        self._pending, self._lock, self._new = 0, threading.Lock(), []
        self._closing = False
        # A new connection must wake select even when other clients are silent.
        # Only the waiter owns the selector. One byte wakes a whole batch.
        self._reader, self._writer = socket.socketpair()
        self._writer.setblocking(False)
        self._thread = threading.Thread(target=self._waiter, daemon=True, name="http-wait")
        self._thread.start()
        self.motion = MotionRelay()

    def _wake(self):
        try:
            self._writer.send(b"x")
        except BlockingIOError:
            pass  # A wakeup is already buffered.

    def _done(self):
        with self._lock:
            self._pending -= 1

    def _run(self, sock, addr):
        # A live response transfers ownership only after the handler has
        # flushed its headers and released all per-request DB resources.
        handed_off = False
        try:
            handler = self.RequestHandlerClass(sock, addr, self)
            if getattr(handler, "watch", None):
                handed_off = self.motion.attach(sock, *handler.watch)
        except Exception:
            self.handle_error(sock, addr)
        finally:
            if not handed_off:
                self.shutdown_request(sock)
            self._done()

    def _drop(self, sock):
        self.shutdown_request(sock)
        self._done()

    def _waiter(self):
        with selectors.DefaultSelector() as sel:
            sel.register(self._reader, selectors.EVENT_READ)
            while True:
                for key, _ in sel.select(timeout=0.5):
                    if key.fileobj is self._reader:
                        self._reader.recv(4096)
                        with self._lock:
                            new, self._new = self._new, []
                            closing = self._closing
                        if closing:
                            for sock, _, _ in new:
                                self._drop(sock)
                            for pending in list(sel.get_map().values()):
                                if pending.fileobj is not self._reader:
                                    self._drop(pending.fileobj)
                            return
                        for sock, addr, t in new:
                            try:
                                sel.register(sock, selectors.EVENT_READ, (addr, t))
                            except (OSError, ValueError):
                                logging.exception("HTTP socket registration failed")
                                self._drop(sock)
                        continue
                    sel.unregister(key.fileobj)
                    self._pool.submit(self._run, key.fileobj, key.data[0])
                now = time.monotonic()
                for key in list(sel.get_map().values()):
                    if key.data and now - key.data[1] > self.WAIT_S:
                        sel.unregister(key.fileobj)
                        self._drop(key.fileobj)

    def process_request(self, request, client_address):
        with self._lock:
            if not self._closing and self._pending < self.MAX_PENDING:
                self._pending += 1
                self._new.append((request, client_address, time.monotonic()))
                if len(self._new) == 1:
                    self._wake()
                return
        try:
            request.sendall(b"HTTP/1.1 503 Service Unavailable\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
        except OSError:
            pass
        self.shutdown_request(request)

    def server_close(self):
        super().server_close()
        if not hasattr(self, "_thread") or self._closing:
            return
        with self._lock:
            self._closing = True
            self._wake()
        self._thread.join()
        self._reader.close()
        self._writer.close()
        self._pool.shutdown()
        self.motion.close()
