"""Short loopback HTTP test. Never connects to an external server."""
import hashlib
import hmac
import json
import threading
import time
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from urllib.parse import urlencode
from concurrent.futures import ThreadPoolExecutor
from test_world import s, setup_user

class Server(ThreadingHTTPServer):
    request_queue_size=80

def run(count, steps=20):
    for uid in range(count):
        setup_user(4000+uid+count*100)
    for_lock = threading.Barrier(count)
    timings=[]
    def visit(i):
        uid=4000+i+count*100
        fields=dict(auth_date=str(int(time.time())),user=json.dumps({"id":uid}))
        secret=hmac.digest(b"WebAppData",b"local-only","sha256")
        fields["hash"]=hmac.new(secret,"\n".join(f"{k}={v}" for k,v in sorted(fields.items())).encode(),hashlib.sha256).hexdigest()
        headers={"X-Init-Data":urlencode(fields),"Content-Type":"application/json"}
        conn=HTTPConnection(*http.server_address,timeout=10)
        def post(data):
            conn.request("POST","/api/world",json.dumps(dict(data,sid="test_load_001")),headers)
            res=conn.getresponse()
            result=json.loads(res.read())
            assert res.status==200 and result["ok"],result
            return result
        world=post(dict(cmd="enter"))
        token=world["party"]["token"]
        zone=[world["map"]["i"],world["map"]["j"]]
        for_lock.wait(timeout=15)
        for n in range(steps):
            start=time.perf_counter()
            result=post(dict(cmd="move",token=token,seq=n+1,steps=[[1 if i%2 else -1,0,.18]],zone=zone))
            assert result["energy"]["value"]==60
            timings.append(time.perf_counter()-start)
            time.sleep(max(0,.18-timings[-1]))
        post(dict(cmd="leave",token=token,seq=steps+1))
        conn.close()
    with Server(("127.0.0.1",0),s.Handler) as http:
        threading.Thread(target=http.serve_forever,daemon=True).start()
        with ThreadPoolExecutor(count) as pool:
            list(pool.map(visit,range(count)))
        http.shutdown()
    timings.sort()
    print("clients=%d requests=%d median=%.2fms p95=%.2fms max=%.2fms"%(count,len(timings),
          timings[len(timings)//2]*1000,timings[int(.95*len(timings))]*1000,timings[-1]*1000))

if __name__=="__main__":
    for n in (8,32):
        run(n)
