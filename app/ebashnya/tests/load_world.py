"""Short loopback HTTP test. Never connects to an external server."""
import hashlib
import hmac
import json
import sys
import threading
import time
from http.client import HTTPConnection
from urllib.parse import urlencode
from concurrent.futures import ThreadPoolExecutor
from test_world import s, setup_user
from pooled_http import PooledHTTPServer

def run(count, steps=20, fight=False):
    ow=s.open_world
    boss=ow.regions.address(ow.regions.anchor(0),0)+10
    for uid in range(count):
        player=4000+uid+count*100
        setup_user(player)
        if fight:
            p=ow.initial(s._save_of(player),time.time())
            p.update(x=ow.regions.anchor(0)*ow.regions.W+610,y=350,
                     story={"0":dict(done=[0,1,2,3],active={"4":0},flags=[],pin=4)})
            s.db.execute("INSERT INTO ow_party(uid,state,public_view,online_until) VALUES(?,?,?,?)",(player,json.dumps(p),"{}",0))
    s.db.commit()
    for_lock = threading.Barrier(count)
    timings=[]
    updates=[]
    strikes=[]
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
        stream=HTTPConnection(*http.server_address,timeout=10)
        stream.request("POST","/api/world/motion",json.dumps(dict(token=token,sid="test_load_001")),headers)
        response=stream.getresponse()
        assert response.status==200
        def listen():
            total=0
            attacks=impacts=0
            for line in response:
                if line.startswith(b"data:"):
                    batch=json.loads(line[5:])
                    total+=len(batch)
                    attacks+=sum("attack" in event for event in batch)
                    impacts+=sum(event.get("mob")==boss for event in batch)
            updates.append((total,attacks,impacts))
        listener=threading.Thread(target=listen,daemon=True)
        listener.start()
        for_lock.wait(timeout=15)
        for n in range(steps):
            start=time.perf_counter()
            attack=fight and n in (1,9,17)
            if attack:
                result=post(dict(cmd="hit",token=token,seq=n+1,mob=boss,skill=0))
                strikes.append(time.perf_counter()-start)
            else:
                result=post(dict(cmd="move",token=token,seq=n+1,steps=[] if fight else [[1 if i%2 else -1,0,.18]],zone=zone))
            if not fight:
                assert result["energy"]["value"]==60
            elapsed=time.perf_counter()-start
            timings.append(elapsed)
            time.sleep(max(0,.18-elapsed))
        post(dict(cmd="leave",token=token,seq=steps+1))
        conn.close()
        listener.join(timeout=5)
        stream.close()
    with PooledHTTPServer(("127.0.0.1",0),s.Handler) as http:
        threading.Thread(target=http.serve_forever,daemon=True).start()
        with ThreadPoolExecutor(count) as pool:
            list(pool.map(visit,range(count)))
        http.shutdown()
    timings.sort()
    assert len(updates)==count and all(x[0]>0 for x in updates), updates
    print("live updates=%d"%sum(x[0] for x in updates))
    if fight:
        assert all(attacks and impacts for total,attacks,impacts in updates),updates
        assert len(strikes)==3*count
        print("strikes=%d p95=%.2fms"%(len(strikes),sorted(strikes)[int(.95*len(strikes))]*1000))
    print("clients=%d requests=%d median=%.2fms p95=%.2fms max=%.2fms"%(count,len(timings),
          timings[len(timings)//2]*1000,timings[int(.95*len(timings))]*1000,timings[-1]*1000))

if __name__=="__main__":
    s.open_world.regions.start=lambda uid: 0
    for n in (2,8,32):
        run(n,fight="--fight" in sys.argv)
