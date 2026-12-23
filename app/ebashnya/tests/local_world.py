"""Only localhost and disposable SQLite. Never loads bot credentials or starts bot loops."""
import json
import os
import sys
import time
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"app"))
os.environ.update(DB_PATH=":memory:", BOT_TOKEN="local-only", OPEN_WORLD="1", ENERGY_PHASE="full",
                  ENERGY_SALE="1", ENERGY_CONVERT="1", ADMIN_IDS="1")
if "--cooldown" in sys.argv:
    os.environ.update(ENERGY_PHASE="off", ENERGY_SALE="0", ENERGY_CONVERT="0")
import server as s
from pooled_http import PooledHTTPServer

s.open_world.regions.start=lambda uid: int(os.environ.get("OW_BIRTH",0))
s.tg = lambda *a, **k: {"ok":False}
s.ac_enqueue = lambda *a: None
if "--engine" not in sys.argv:
    s.NODE = None
u = dict(id=55555, first_name="Тест")
s.ensure_player(u)
guest=dict(id=55556, first_name="Попутчик")
s.ensure_player(guest)
sv = dict(v=1, name="Тест", level=12, xp=0, gold=200, room=51, maxCleared=50, inv=[], eq={},
          st=dict(wins=50, losses=0, kills=100, bosses=1, items=0, legend=0, goldTotal=200),
          cdEnd=0,cdStart=0,hpAfter=None,shop=None,uid=1,sound=False,skills={},cls="knight",
          owner=u["id"],boost=0,path=None,stars=0,starsMig=1,tourDone=1,gen=1,savedAt=int(time.time()*1000))
if os.environ.get("OW_STORY") or os.environ.get("OW_LORDS"):
    sv.update(sound=True)
if os.environ.get("OW_GUNS"):
    sv.update(cls="pistoleer",skills=dict(pg_twin=3,pg_fan=3,pg_fuse=3,pg_drum=3),sound=True)
with s.db_lock:
    if os.environ.get("OW_DESKTOP"):
        # Emulate an old account with a corrected record, still in room 53.
        sv.update(room=53,maxCleared=47)
        sv["st"].update(wins=47,bosses=0)
        s.db.execute("DELETE FROM kv WHERE k='ow:legacy_rooms:451'")
    score = sv["st"]["wins"]*10**6 + sv["maxCleared"]*1000 + sv["level"]
    s.db.execute("INSERT INTO saves(uid,data,score,ts) VALUES(?,?,?,?)",(u["id"],json.dumps(sv),score,sv["savedAt"]))
    s.db.execute("UPDATE players SET stars=12,skips=2 WHERE id=?",(u["id"],))
    guest_save=dict(sv,owner=guest["id"],cls="mage",room=53,maxCleared=52,st=dict(sv["st"],wins=52,bosses=1))
    s.db.execute("INSERT INTO saves(uid,data,score,ts) VALUES(?,?,?,?)",(guest["id"],json.dumps(guest_save),52052012,sv["savedAt"]))
    s.open_world.backfill(s.db)
    if os.environ.get("OW_DUO"):
        for who,save in ((u,sv),(guest,guest_save)):
            p=s.open_world.initial(save,time.time())
            p["heroes"].append(s.open_world.new_hero("paladin"))
            if os.environ.get("OW_BRAWL"):
                p.update(x=s.open_world.regions.anchor(0)*s.open_world.regions.W+610,y=350,
                         story={"0":dict(done=[0,1,2,3],active={"4":0},flags=[],pin=4)})
            s.db.execute("INSERT INTO ow_party(uid,state,public_view,online_until) VALUES(?,?,?,?)",
                         (who["id"],json.dumps(p),"{}",0))
        s.db.commit()
    if os.environ.get("OW_GUIDE"):
        s.db.execute("UPDATE players SET stars=60 WHERE id=?",(u["id"],))
        s.db.commit()
    if os.environ.get("OW_STORY"):
        for n in range(9):
            s.open_world.regions.award(s.db,u["id"],None,n)
        s.db.commit()
    if os.environ.get("OW_RITUAL"):
        ow=s.open_world
        p=ow.initial(sv,time.time())
        p["heroes"].append(ow.new_hero("paladin"))
        p["story"]={"1":dict(done=[0,1],active={"2":[11]},flags=[],pin=2),
                    "2":dict(done=[0,1,2,3],active={},flags=[],pin=4)}
        for i in [0,1]:
            ow.regions.award(s.db,u["id"],None,i)
        s.db.execute("INSERT INTO ow_party(uid,state,public_view,online_until) VALUES(?,?,?,?)",
                     (u["id"],json.dumps(p),"{}",0))
        s.db.commit()
    if os.environ.get("OW_LORDS"):
        ow=s.open_world
        p=ow.initial(sv,time.time())
        p["heroes"].append(ow.new_hero("paladin"))
        p["story"]={str(i):dict(done=[0,1,2,3],active={"4":0},flags=[],pin=4) for i in range(9)}
        s.db.execute("INSERT INTO ow_party(uid,state,public_view,online_until) VALUES(?,?,?,?)",
                     (u["id"],json.dumps(p),"{}",0))
        for i in range(9):
            ow.regions.award(s.db,u["id"],None,i)
            region,spawn=ow.regions.wild(ow.regions.anchor(i),0)
            m=ow.spawn(region["base"]+10,spawn[10])
            m["hp"]=m["maximum"]//2
            s.db.execute("INSERT INTO ow_encounter(slot,state) VALUES(?,?)",(str(m["id"]),json.dumps(m)))
        s.db.commit()
    if os.environ.get("OW_LOADOUT"):
        # A returning player who found both drops but has yet to equip either.
        p=s.open_world.initial(sv,time.time())
        second=s.open_world.new_hero(os.environ["OW_LOADOUT"])
        second.update(level=10,gear=[0,0],pack=[4,5],kills=24,hp=204)
        p["heroes"].append(second)
        p["active"]=1
        p["story"]={"0":dict(done=[0,1,2,3],active={"4":0},flags=[],pin=4)}
        s.db.execute("INSERT INTO ow_party(uid,state,public_view,online_until) VALUES(?,?,?,?)",
                     (u["id"],json.dumps(p),"{}",0))
        s.db.commit()
with PooledHTTPServer(("127.0.0.1",18763),s.Handler) as http:
    if "--browser" in sys.argv:
        import subprocess
        import threading
        threading.Thread(target=http.serve_forever,daemon=True).start()
        try:
            sys.exit(subprocess.call([os.environ.get("TEST_NODE","node"),str(Path(__file__).with_name("world.cjs"))]))
        finally:
            http.shutdown()
    else:
        http.serve_forever()
