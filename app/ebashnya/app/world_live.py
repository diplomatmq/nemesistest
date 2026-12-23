"""One-way public motion and combat stream. Gameplay and visibility stay in /api/world."""
import json
import socket
import threading
import time

import world_regions as regions


class MotionRelay:
    """One writer for all viewers, no database work or socket waits per player."""
    def __init__(self):
        self.lock = threading.Lock()
        self.viewers = {}
        self.changes = {}
        self.last_mob = {}
        self.idle = {}
        self.done = threading.Event()
        self.wake = threading.Event()
        self.thread = threading.Thread(target=self._serve, daemon=True, name="world-motion")
        self.thread.start()

    def attach(self, sock, uid, token):
        sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        sock.setblocking(False)
        with self.lock:
            if len(self.viewers) >= 1024 or self.done.is_set():
                return False
            old = self.viewers.get(uid)
            if old:
                old["sock"].close()
            # No subscriptions until the next successful world command.
            self.viewers[uid] = dict(sock=sock, token=token, visible=set(), ping=0,
                                     expires=time.monotonic()+3)
            self.wake.set()
            return True

    def publish(self, uid, cmd, result):
        """Called only after commit. Never use client-supplied positions or audiences."""
        party = result.get("party")
        with self.lock:
            if not self.viewers:
                return
            viewer = self.viewers.get(uid)
            if viewer and (cmd=="tower" or party and viewer["token"]!=party["token"]):
                viewer["expires"] = 0
                self.wake.set()
            elif viewer and party:
                # Player marks are strings. Encounter IDs are numbers. A clan
                # guardian's number is shared by distinct private encounters.
                visible = {a["mark"] for a in result["others"]}
                visible.update(m["id"] for m in result["mobs"] if m["kind"]!="guardian")
                viewer.update(x=party["x"], y=party["y"], expires=time.monotonic()+3,
                              bio=regions.biome(regions.cell(party)[0]),
                              visible=visible if not party.get("room") else set())
            if not party:
                return
            now = result["now"]
            for m in result["mobs"]:
                if m["kind"]=="guardian" or not (m.get("angry") or m.get("paid") or m.get("respawn")):
                    continue
                mid = m["id"]
                prev = self.last_mob.get(mid)
                state = (m["hp"],m.get("wind"),m.get("last"),bool(m.get("angry")))
                # Multiple clients simulate the same fight. Send each impact
                # once and limit updates that only advance pursuit.
                if prev and (prev[0]>=now or (prev[1]==state and
                        (now-prev[0]<.065 or (m["x"],m["y"])==prev[2]))):
                    continue
                self.last_mob[mid] = (now,state,(m["x"],m["y"]))
                self.changes[mid] = dict(mob=mid, at=now, x=m["x"], y=m["y"], hp=m["hp"],
                    angry=bool(m.get("angry")), wind=m.get("wind",0), last=m.get("last",0),
                    respawn=m.get("respawn",0))
                self.wake.set()
            if cmd=="leave" or party.get("room") or party["heroes"][party["active"]]["dead"]:
                self.changes.pop(party["mark"], None)
                self.idle.pop(party["mark"], None)
                return
            if cmd in ("move","hit","use","quest","travel"):
                mark=party["mark"]
                if cmd=="move" and not party.get("vx") and not party.get("vy"):
                    point=(party["x"],party["y"])
                    previous=self.idle.get(mark)
                    if previous and previous[1]==point and now-previous[0]<2:
                        return
                    self.idle[mark]=(now,point)
                else:
                    self.idle.pop(mark,None)
                # Coalesce to one latest position per actor per frame. Never send
                # Telegram IDs, tokens, private party data or quest progress.
                msg = dict(mark=party["mark"], x=party["x"], y=party["y"],
                    at=party["tick"], vx=party.get("vx",0), vy=party.get("vy",0), face=party.get("face",1))
                if cmd=="hit" and party.get("attack_at")==now:
                    msg.update(attack=now,cast=party["cast"])
                elif party["mark"] in self.changes:
                    earlier = self.changes[party["mark"]]
                    if "attack" in earlier:
                        msg.update(attack=earlier["attack"],cast=earlier["cast"])
                self.changes[party["mark"]] = msg
                self.wake.set()

    @staticmethod
    def _near(v, a):
        return (abs(a["x"]-v["x"])<=720 and abs(a["y"]-v["y"])<=500
                and regions.biome(regions.cell(a)[0])==v["bio"])

    def _serve(self):
        cleanup = next_flush = 0
        while not self.done.is_set():
            # Wake immediately after a quiet spell. Batch bursts more
            # aggressively in a crowd, where each flush fans out widely.
            self.wake.wait(.25)
            if self.done.wait(max(0, next_flush-time.monotonic())):
                break
            now = time.monotonic()
            with self.lock:
                self.wake.clear()
                next_flush = now+min(.025,.006+.0006*len(self.viewers))
                if now>cleanup:
                    cleanup = now+5
                    cutoff = time.time()-6
                    self.last_mob = {k:v for k,v in self.last_mob.items() if v[0]>cutoff}
                    self.idle = {k:v for k,v in self.idle.items() if v[0]>cutoff}
                changes, self.changes = self.changes, {}
                targets = [(uid, v.copy()) for uid,v in self.viewers.items()]
            encoded = {m:json.dumps(a,separators=(",",":")).encode() for m,a in changes.items()}
            for uid,v in targets:
                sock = v["sock"]
                if v["expires"] > now:
                    batch = [encoded[m] for m in v["visible"].intersection(changes)
                             if self._near(v, changes[m])]
                    if not batch and v["ping"]>now:
                        continue
                    payload = b"data:["+b",".join(batch)+b"]\n\n"
                    try:
                        # No backlog: a slow/broken stream falls back to snapshots.
                        if sock.send(payload)==len(payload):
                            with self.lock:
                                current = self.viewers.get(uid)
                                if current and current["sock"] is sock:
                                    current["ping"] = now+1
                            continue
                    except OSError:
                        pass
                with self.lock:
                    current = self.viewers.get(uid)
                    if current and current["sock"] is sock:
                        self.viewers.pop(uid)
                sock.close()

    def close(self):
        self.done.set()
        self.wake.set()
        self.thread.join()
        for v in self.viewers.values():
            v["sock"].close()
        self.viewers.clear()
