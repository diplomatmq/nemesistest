"""Integration tests with the actual Mini App services, synthetic users and no Telegram network."""
import hashlib
import hmac
import json
import logging
import os
import sqlite3
import sys
import time
import unittest
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"app"))
ENV = dict(OPEN_WORLD="1", ENERGY_PHASE="full", ENERGY_SALE="1", ENERGY_CONVERT="1")
os.environ.update(ENV, DB_PATH=":memory:", BOT_TOKEN="local-only", ADMIN_IDS="1")
with patch("threading.Thread.start"):
    import server as s
from energy import Wallet, Settings, Denied, migrate
import open_world as ow

s.tg = lambda *a, **k: {"ok":False}
s.ac_enqueue = lambda *a: None
s.NODE = None
logging.getLogger().setLevel(logging.ERROR)
with s.db_lock:
    baseline = s.db


def setup_user(uid=101, floor=50):
    user = dict(id=uid, first_name="Имя <&>")
    s.ensure_player(user)
    save = dict(cls="samurai", level=12, maxCleared=floor, inv=[], eq={}, skills={}, gold=42, xp=0,
                st=dict(wins=floor, bosses=floor//50, losses=0), starsMig=1)
    with s.db_lock:
        s.db.execute("INSERT INTO saves(uid,data,score,ts) VALUES(?,?,?,?)",(uid,json.dumps(save),1,1))
        s.db.execute("UPDATE players SET stars=12,skips=100 WHERE id=?",(uid,))
        ow.unlock(s.db,uid,save,time.time())
        s.db.commit()
    return user


class Client:
    def __init__(self, uid=101, floor=50):
        self.uid=uid
        self.user=setup_user(uid, floor)
        self.seq=0
        self.token=""
        self.sid="tests_launch_01"

    def run(self, cmd, **kw):
        self.seq+=1
        data=dict(cmd=cmd,sid=self.sid,seq=self.seq,token=self.token)
        data.update(kw)
        code, r=s.world_request(self.user,data)
        assert code==200, r
        if r.get("party"):
            self.token=r["party"]["token"]
            self.seq=r["party"]["seq"]
        return r

    def change(self,**params):
        p=json.loads(s.db.execute("SELECT state FROM ow_party WHERE uid=?",(self.uid,)).fetchone()[0])
        p.update(params)
        s.db.execute("UPDATE ow_party SET state=? WHERE uid=?",(json.dumps(p),self.uid))
        s.db.commit()

    def permit(self, key="permit_key_001", mode="progress"):
        return s.fight_go(self.user,dict(sid=self.sid,mode=mode,key=key,room=1))[1]

    def shop(self,cmd,**params):
        return self.run(cmd,version=s.FEATURES.version,key="transaction_001",**params)


class Integration(unittest.TestCase):
    def setUp(self):
        s.db=sqlite3.connect(":memory:",check_same_thread=False)
        baseline.backup(s.db)
        s.FEATURES=Settings(ENV)
        s._rl_hits.clear()
        self.birth=patch.object(ow.regions,"start",return_value=0)
        self.birth.start()
        self.addCleanup(self.birth.stop)
        self.c=Client()

    def tearDown(self):
        s.db.close()
        s.db=baseline

    def test_fight_log_columns(self):
        result = s.ev_log({"id":123}, {"ev":[{"r":50, "k":"b", "w":1, "a":1}]})
        self.assertEqual(result, (200, {"ok":True}))
        self.assertEqual(s.db.execute("SELECT uid,room,kind,win,auto FROM fight_log").fetchall(),
                         [(123,50,"b",1,1)])

    def test_signed_uid(self):
        check=dict(auth_date=str(int(time.time())),user=json.dumps({"id":101}))
        secret=hmac.digest(b"WebAppData",b"local-only","sha256")
        check["hash"]=hmac.new(secret,"\n".join(f"{k}={v}" for k,v in sorted(check.items())).encode(),hashlib.sha256).hexdigest()
        self.assertEqual(s.check_init_data(urllib.parse.urlencode(check))[0]["id"],101)
        check.update(user='{"id":999}')
        self.assertIsNone(s.check_init_data(urllib.parse.urlencode(check))[0])

    def test_two_paths_and_sets_per_world_class(self):
        names=set()
        self.assertEqual(len(ow.paths.PATHS),9)
        for cls,routes in ow.paths.PATHS.items():
            self.assertIn(cls,ow.CLASSES)
            self.assertEqual(len(routes),2)
            self.assertNotEqual(routes[0]["id"],routes[1]["id"])
            p=ow.initial(dict(cls=cls,level=10),100)
            h=p["heroes"][0]
            for i,route in enumerate(routes):
                with self.subTest(cls=cls,path=route["id"]):
                    names.update(route["items"])
                    sv=dict(cls=cls,level=10,skills={},inv=[],eq={},xp=0)
                    ow.party.bind(p,sv,0,op="path",key=route["id"])
                    self.assertEqual(h["branch"],route["id"])
                    self.assertEqual(h["talent"],10)
                    for mask in range(4):
                        h["gear"]=[4 if mask&1 else 0,5 if mask&2 else 0]
                        self.assertEqual(ow.paths.outfit(h),mask+i*3 if mask else 0)
                    with self.assertRaises(Denied):
                        ow.party.bind(p,sv,0,op="path",key=route["id"])
        self.assertEqual(len(names),36)

    def test_hero_path_persistence_and_limits(self):
        c=self.c
        c.run("enter")
        c.run("create",cls="paladin")
        c.run("switch")
        self.assertEqual(c.run("path",key="keeper")["reason"],"level")
        sv=s._save_of(c.uid)
        ow.party.profile(sv,1)["level"]=10
        s.db.execute("UPDATE saves SET data=? WHERE uid=?",(json.dumps(sv),c.uid))
        s.db.commit()
        c.run("enter")
        self.assertEqual(c.run("path",key="chief")["reason"],"path")
        self.assertTrue(c.run("path",key="keeper")["ok"])
        self.assertFalse(c.run("path",key="avenger")["ok"])
        for bad in ("p_hammerfall","k_iai","power","fury",True,1):
            self.assertFalse(c.run("train",what=bad)["ok"])
        h=c.run("train",what="p_blessing")["party"]["heroes"][1]
        self.assertEqual(h["extra"],["p_blessing"])
        self.assertEqual(h["talent"],9)
        self.assertTrue(c.run("hit",skill=5)["ok"])
        self.assertEqual(ow.party.profile(s._save_of(c.uid),1)["skills"],{"p_blessing":1})
        self.assertNotIn("skills",Client(202).run("enter")["others"][0])

    def test_tower_and_world_share_the_selected_slot(self):
        c=self.c
        c.run("enter")
        old=c.run("create",cls="orc")["sync"]
        # Previously a world-only switch could leave the two active slots different.
        c.change(active=1)
        self.assertEqual(c.run("enter",cls="samurai",slot=0)["party"]["active"],0)
        s1=c.run("switch")
        self.assertEqual((s1["party"]["active"],s1["sync"]["cls"],s1["sync"]["owSlot"]),(1,"orc",1))
        self.assertFalse(ow.party.valid(old,s._save_of(c.uid)))
        c.run("leave")
        self.assertEqual(c.run("enter",cls="samurai",slot=0)["reason"],"roster")
        back=c.run("enter",cls="orc",slot=1)
        self.assertEqual(back["party"]["active"],1)
        t=c.run("tower",rev=back["sync"]["owRev"])["sync"]
        self.assertEqual((t["cls"],t["owSlot"]),("samurai",0))
        c.change(active=1)
        self.assertEqual(c.run("enter")["party"]["active"],0)
        # Simulate the save received after using the Tower class picker.
        sv=s._save_of(c.uid)
        sv.update(cls="mage",skills={},path=None)
        s.db.execute("UPDATE saves SET data=? WHERE uid=?",(json.dumps(sv),c.uid))
        s.db.commit()
        r=c.run("enter",slot=0,cls="mage")
        self.assertEqual(r["party"]["heroes"][r["party"]["active"]]["cls"],"mage")

    def test_class_prices_in_both_slots(self):
        c=self.c
        s.db.execute("UPDATE players SET stars=75 WHERE id=?",(c.uid,))
        s.db.commit()
        self.assertEqual(c.run("enter")["mainPrice"],0)
        for i in [True,-1,None,1,2,"0"]:
            self.assertFalse(c.run("reclass",slot=i,price=0,cls="monk")["ok"])
        self.assertEqual(c.run("reclass",slot=0,price=25,cls="orc")["reason"],"price")
        c.run("create",cls="paladin")
        c.run("switch")
        r=c.run("reclass",slot=1,price=25,cls="orc")
        self.assertEqual((r["mainPrice"],r["balance"],r["sync"]["cls"]),(0,50,"orc"))
        r=c.run("reclass",slot=0,price=0,cls="vampire")
        self.assertEqual((r["sync"]["owReserve"]["cls"],r["sync"]["cls"]),("vampire","orc"))
        self.assertEqual((r["mainPrice"],r["balance"]),(25,50))
        self.assertFalse(s._stars_state(c.uid)["class_free"])
        self.assertEqual(c.run("reclass",slot=0,price=0,cls="knight")["reason"],"price")
        self.assertEqual(c.run("reclass",slot=0,price=25,cls="orc")["reason"],"class")
        c.change(combat_until=time.time()+3)
        self.assertEqual(c.run("reclass",slot=0,price=25,cls="knight")["reason"],"combat")
        c.change(combat_until=0)
        r=c.run("reclass",slot=0,price=25,cls="knight")
        self.assertEqual(r["balance"],25)
        self.assertEqual(r["party"]["active"],1)
        self.assertEqual([h["level"] for h in r["party"]["heroes"]],[12,1])
        self.assertEqual([h["cls"] for h in c.run("enter")["party"]["heroes"]],["knight","orc"])
        self.assertEqual(s.db.execute("SELECT class_changes FROM players WHERE id=?",(c.uid,)).fetchone()[0],2)

    def test_journal_acceptance_giver_and_delivery(self):
        c=self.c
        c.run("enter")
        q=lambda op,i=0:c.run("quest",op=op,id=i)
        self.assertFalse(q("take",4)["ok"])
        self.assertFalse(q("take",9)["ok"])
        r=q("take")
        self.assertEqual((r["track"]["state"],r["track"]["x"],r["track"]["y"]),("giver",411,322))
        self.assertEqual((r["journal"]["rows"][0]["giver"],r["journal"]["rows"][0]["recipient"]),("Ивар","Мирон"))
        self.assertFalse(q("take")["ok"])
        self.assertEqual(q("pin")["track"]["x"],255)
        self.assertEqual(q("giver")["track"]["x"],411)
        c.change(x=411,y=322)
        self.assertEqual(q("view")["track"]["state"],"work")
        c.change(x=255,y=305)
        r=c.run("use",place=10)
        self.assertEqual((r["track"]["state"],r["track"]["x"]),("finish",548))
        self.assertFalse(q("finish")["ok"])
        self.assertIsNone(q("unpin")["track"])
        self.assertEqual(q("pin")["track"]["n"],1)
        c.change(x=548,y=306)
        self.assertEqual(q("finish")["sync"]["gold"],102)
        self.assertFalse(q("finish")["ok"])

    def test_locked_arena_cannot_be_bypassed_on_foot(self):
        c,ready=self.c,Client(202)
        first=c.run("enter")
        self.assertEqual(len(first["rituals"]),9)
        self.assertEqual(first["awakened"],[])
        self.assertEqual(first["ritualProgress"][0],dict(id=0,state="take",n=0))
        self.assertEqual(c.run("quest",op="ritual",destination=1,id=0)["reason"],"gate")
        ready.run("enter")
        ready.change(story={"0":dict(done=[0,1,2,3],pin=4,flags=[],active={"4":0})})
        r=ready.run("travel",destination=0,arena=True)
        lord=next(m for m in r["mobs"] if m["kind"]=="lord")
        c.change(x=lord["x"],y=lord["y"],arena=0)
        locked=c.run("move",steps=[])
        self.assertNotEqual(locked["track"]["state"],"boss")
        self.assertEqual(locked["sealed"]["task"],lord["title"])
        self.assertFalse(any(m["kind"]=="lord" for m in locked["mobs"]))
        self.assertEqual(c.run("hit",mob=lord["id"],skill=0)["reason"],"ritual")
        self.assertEqual(c.run("quest",op="boss")["reason"],"ritual")
        self.assertEqual(c.run("travel",destination=0,arena=True)["reason"],"ritual")
        waiting=next(m for m in ready.run("move",steps=[])["mobs"] if m["kind"]=="lord")
        self.assertNotIn("spell",waiting)
        self.assertEqual(waiting["hp"],waiting["maximum"])

    def test_follow_ritual_resumes_in_another_land(self):
        c=self.c
        c.run("enter")
        ow.regions.award(s.db,c.uid,None,2)
        s.db.commit()
        c.change(story={"3":dict(done=[0,1,5,7],pin=6,flags=[],active={"2":[11],"6":0})})
        r=c.run("quest",op="ritual",destination=3,id=3)
        self.assertEqual(r["reason"],"quest")
        self.assertEqual(c.run("move",steps=[])["party"]["x"],480)
        r=c.run("quest",op="ritual",destination=3,id=2)
        self.assertFalse(r["accepted"])
        self.assertEqual(r["map"]["bio"],3)
        self.assertEqual((r["track"]["id"],r["track"]["n"],r["track"]["total"]),(2,1,2))
        self.assertIn(ow.story.CHAPTERS[3][1][2],r["track"]["task"])
        self.assertEqual(r["ritualProgress"][3],dict(id=2,state="work",n=1,remaining=ow.story.CHAPTERS[3][1][2]))
        self.assertEqual(c.run("quest",op="ritual",destination=3,id=2)["track"]["n"],1)
        self.assertEqual(c.run("travel",destination=3,arena=True)["reason"],"ritual")
        self.assertEqual(c.run("quest",op="view")["journal"]["done"],4)
        self.assertTrue(any(a["id"]==6 and a["state"]=="work"
                            for a in c.run("quest",op="view")["journal"]["rows"]))

    def test_ritual_uses_only_required_quests_in_order(self):
        c=self.c
        c.run("enter")
        def route(i):
            return c.run("quest",op="ritual",destination=0,id=i)
        self.assertFalse(route(4)["ok"])
        self.assertFalse(route(5)["ok"])
        r=route(0)
        self.assertTrue(r["accepted"])
        self.assertEqual(r["track"]["state"],"giver")
        self.assertEqual(route(0)["track"]["state"],"work")
        c.change(x=255,y=305)
        self.assertEqual(c.run("use",place=10)["ritualProgress"][0]["state"],"finish")
        self.assertFalse(route(1)["ok"])
        self.assertEqual(route(0)["track"]["who"],2)
        c.change(x=548,y=306)
        self.assertEqual(c.run("quest",id=0,op="finish")["ritualProgress"][0]["id"],1)
        self.assertEqual(route(1)["track"]["id"],1)
        self.assertEqual(c.run("enter")["ritualProgress"][0]["state"],"work")
        c.change(story={"0":dict(done=[0,1,2,3],pin=4,flags=[],active={})})
        self.assertEqual(c.run("travel",destination=0,arena=True)["reason"],"ritual")
        self.assertEqual(route(4)["awakened"],[0])
        self.assertTrue(c.run("travel",destination=0,arena=True)["ok"])
        c.change(story={"0":dict(done=[0,1,2,3,4],pin=5,flags=[],active={})})
        self.assertTrue(c.run("travel",destination=0,arena=True)["ok"])
        self.assertFalse(route(4)["ok"])

    def test_boss_and_quest_routes_away_from_origin(self):
        c=self.c
        c.run("enter")
        ow.regions.award(s.db,c.uid,None,4)
        s.db.commit()
        ox=ow.regions.village(5)*ow.regions.W
        c.run("travel",destination=5)
        self.assertEqual(c.run("quest",op="take",id=0)["track"]["x"],ox+411)
        c.change(x=ox+379,y=280)
        r=c.run("use",place=ow.regions.address(ow.regions.village(5),0)+8)
        self.assertEqual((r["track"]["id"],r["track"]["x"]),(0,ox+480))
        self.assertEqual(r["track"]["task"],"Выйти на улицу")
        self.assertEqual(c.run("quest",op="view")["journal"]["rows"][0]["id"],0)
        self.assertEqual(c.run("travel",destination=5,arena=True)["reason"],"inside")
        c.change(x=ox+480,y=405)
        c.run("use",place=ow.regions.address(ow.regions.village(5),0))
        self.assertEqual(c.run("quest",op="boss")["reason"],"ritual")
        c.change(story={"5":dict(done=[0,1,2,3],pin=4,flags=[],active={"4":0})})
        self.assertEqual(c.run("quest",op="boss")["track"]["x"],ox+2*ow.regions.W+626)
        r=c.run("travel",destination=5,arena=True)
        self.assertEqual(r["track"]["state"],"boss")
        self.assertEqual(r["track"]["task"],ow.regions.LORDS[5])
        self.assertEqual(c.run("travel",destination=5)["track"]["id"],4)

    def test_tower_swap_and_rating(self):
        c=self.c
        before=c.run("enter")["sync"]
        r=c.run("create",cls="orc")
        v=r["sync"]["owRev"]
        self.assertEqual(c.run("tower",rev=v-1)["reason"],"roster")
        other=c.run("tower",rev=v)["sync"]
        self.assertEqual((other["owSlot"],other["cls"],other["level"]),(1,"orc",1))
        self.assertEqual(other["owReserve"]["level"],12)
        self.assertFalse(ow.party.valid(before,s._save_of(c.uid)))
        c.run("enter")
        self.assertTrue(c.run("train",what="smash")["ok"])
        back=c.run("tower",rev=s._save_of(c.uid)["owRev"])["sync"]
        self.assertEqual(back["cls"],"samurai")
        self.assertEqual(back["owReserve"]["skills"],dict(smash=1))

    def test_legacy_migration_and_lost_response(self):
        c=self.c
        sv=s._save_of(c.uid)
        p=ow.initial(sv,time.time())
        p["heroes"][0].update(level=13,xp=28,gear=[1,0])
        recruit=ow.new_hero("paladin")
        recruit.update(level=26,xp=19,gear=[3,4],pack=[0,0],branch="keeper",nodes=[2,2,2],
                       ranks=[1,0,0,0])
        p["heroes"].append(recruit)
        p["gold"]=200
        s.db.execute("INSERT INTO ow_party(uid,state,public_view,online_until) VALUES(?,?,?,?)",
                     (c.uid,json.dumps(p),"{}",0))
        s.db.commit()
        self.assertTrue(c.run("status")["hasSecond"])
        first=c.run("enter")["sync"]
        self.assertEqual((first["gold"],first["level"],first["xp"]),(242,13,28))
        reserve=first["owReserve"]
        self.assertEqual((reserve["level"],reserve["xp"],reserve["path"]),(26,19,"keeper"))
        self.assertEqual(reserve["skills"]["p_blessing"],2)
        self.assertEqual(len(reserve["inv"]),2)
        self.assertEqual(len(reserve["eq"]),2)
        again=c.run("enter")["sync"]
        self.assertEqual(again["owReserve"],reserve)
        self.assertEqual(again["gold"],242)
        self.assertEqual(c.run("move",x=0,y=0,rev=first["owRev"])["sync"],again)
        self.assertNotIn("sync",c.run("move",x=0,y=0,rev=again["owRev"]))

    def test_world_progress_cannot_be_overwritten_by_stale_save(self):
        c=self.c
        old=s._save_of(c.uid)
        c.run("enter")
        c.run("train",what="k_iai")
        code,r=s.save_put(c.user,dict(save=old,sid=c.sid,score=50050012,ts=time.time()*1000))
        self.assertEqual(r.get("reason"),"roster")
        self.assertEqual(s._save_of(c.uid)["skills"],dict(k_iai=1))

    def test_tower_recruit_before_world(self):
        c=self.c
        c.run("status")
        self.assertFalse(c.run("tower",rev=0,recruit="samurai")["ok"])
        created=c.run("tower",rev=0,recruit="paladin")["sync"]
        self.assertEqual((created["cls"],created["owSlot"],created["inv"],created["level"]),("paladin",1,[],1))
        self.assertFalse(c.run("tower",rev=1,recruit="monk")["ok"])
        self.assertEqual(c.run("status")["reserve"],dict(cls="samurai",level=12))
        self.assertEqual(c.run("enter")["party"]["active"],1)
        self.assertEqual(c.run("tower",rev=s._save_of(c.uid)["owRev"])["sync"]["cls"],"samurai")
        self.assertEqual(c.run("enter")["sync"]["owReserve"]["cls"],"paladin")

    def test_spawn_four_starts_and_ring(self):
        self.birth.stop()
        for n in range(4):
            c=Client(400+n)
            r=c.run("enter")
            self.assertEqual((r["map"]["bio"],r["access"]),(n,[n]))
            self.assertEqual((r["track"]["x"],r["track"]["y"]),(r["party"]["x"]-69,322))
            self.assertEqual(c.run("enter")["party"]["home"],n)
            c.change(x=ow.regions.village(n)*960+875,y=350)
            self.assertEqual(c.run("use",place=ow.regions.address(ow.regions.village(n),0)+13)["reason"],"gate")
            ow.regions.award(s.db,c.uid,None,n)
            self.assertEqual(c.run("use",place=ow.regions.address(ow.regions.village(n),0)+13)["map"]["bio"],n+1)
        ow.regions.award(s.db,401,None,8)
        self.assertIn(0,ow.regions.access(s.db,401,None,1))

    def test_physical_border_needs_access(self):
        c=self.c
        c.run("enter")
        edge=64*ow.regions.W
        c.change(x=edge-4,y=350,tick=time.time()-1)
        r=c.run("move",steps=[[1,0,.2]],zone=[63,0])
        self.assertLess(r["party"]["x"],edge)
        ow.regions.award(s.db,c.uid,None,0)
        s.db.commit()
        c.change(tick=time.time()-1)
        r=c.run("move",steps=[[1,0,.2]],zone=[63,0])
        self.assertGreater(r["party"]["x"],edge)
        self.assertEqual(r["map"]["bio"],1)
        self.assertEqual({z["biome"] for z in r["map"]["zones"]},{0,1})

    def test_new_props_collision(self):
        for i in range(9):
            z=ow.regions.settlement(ow.regions.village(i))
            for k in ("tree","rock","house","forge","lake"):
                a,b,w,h,_=next(v for v in z["blocks"] if v[-1]==k)
                p=dict(x=z["i"]*960+a+w/2,y=b-6)
                ow.regions.walk(p,0,1,1,ow.MAP)
                self.assertLessEqual(p["y"],b-5)
            for x,y,k,_ in z["places"]:
                self.assertFalse(ow.regions.blocked(z,x,y),(i,x,y,k))
            for a,b,k in [(379,280,"door"),(581,282,"forge")]:
                self.assertFalse(ow.regions.blocked(z,a,b))

    def test_story_deliver_once_and_awaken(self):
        c=self.c
        c.run("enter")
        def go(n):
            x,y,*_=ow.MAP["places"][n]
            c.change(x=x,y=y)
        def job(i,op):
            return c.run("quest",op=op,id=i)
        self.assertFalse(job(0,"finish")["ok"])
        go(1)
        self.assertFalse(job(4,"take")["ok"])
        self.assertTrue(job(0,"take")["ok"])
        self.assertFalse(job(0,"finish")["ok"])
        go(10)
        for _ in range(2):
            self.assertEqual(c.run("use",place=10)["track"]["n"],1)
        self.assertFalse(job(0,"finish")["ok"])
        go(2)
        r=job(0,"finish")
        self.assertEqual(r["sync"]["gold"],102)
        self.assertFalse(job(0,"finish")["ok"])
        self.assertTrue(job(1,"take")["ok"])
        def credit(kind):
            s.db.execute("INSERT INTO ow_reward(uid,encounter,payload) VALUES(?,?,?)",
                         (c.uid,str(time.time_ns()),json.dumps([0,5,0,kind,0])))
            s.db.commit()
            return c.run("move",x=0,y=0)
        for _ in range(3):
            credit("mob")
        self.assertTrue(job(1,"finish")["ok"])
        self.assertTrue(job(2,"take")["ok"])
        for n in (11,12):
            go(n)
            self.assertTrue(c.run("use",place=n)["ok"])
        go(7)
        self.assertTrue(job(2,"finish")["ok"])
        self.assertTrue(job(3,"take")["ok"])
        credit("champion")
        go(1)
        self.assertTrue(job(3,"finish")["ok"])
        self.assertEqual(c.run("travel",destination=0,arena=True)["reason"],"ritual")
        c.run("travel",destination=0)
        go(1)
        self.assertEqual(job(4,"take")["awakened"],[0])
        self.assertTrue(any(m["kind"]=="lord" for m in c.run("travel",destination=0,arena=True)["mobs"]))
        self.assertTrue(credit("lord")["track"]["state"]=="finish")
        c.run("travel",destination=0)
        go(1)
        self.assertTrue(job(4,"finish")["journal"]["ending"])
        self.assertFalse(job(4,"finish")["ok"])

    def test_all_chapters_and_secrets(self):
        p={}
        for b in range(9):
            j=ow.story.journal(p,b)
            entries=ow.story.book(b)
            self.assertEqual(len(entries),12)
            self.assertFalse(any(ow.story.available(j,i,entries[i]) for i in range(9,12)))
            for e in ("artisan","cache","mini","herbal","find"):
                ow.story.record(p,b,e,14)
            for i,q in enumerate(entries):
                ow.story.act(p,b,i,q["start"],"take")
                if q["kind"]=="find":
                    for n in q["goal"]:
                        ow.story.record(p,b,"find",n)
                else:
                    for _ in range(q["goal"]):
                        ow.story.record(p,b,"mob" if q["kind"]=="hunt" else q["kind"])
                self.assertGreater(ow.story.act(p,b,i,q["finish"],"finish"),0)
            self.assertEqual(len(j["done"]),12)

    def test_interior_and_artisan_cooldown(self):
        c=self.c
        c.run("enter")
        c.change(x=581,y=282)
        r=c.run("use",place=9)
        self.assertEqual((r["mobs"],r["others"]),([],[]))
        self.assertTrue(c.run("move",steps=[],inside=False)["map"]["zones"][0]["interior"])
        self.assertFalse(c.run("hit",mob=0,skill=0)["ok"])
        self.assertFalse(c.run("travel",destination=0)["ok"])
        self.assertFalse(c.run("temper")["ok"])
        self.assertEqual(c.run("use",place=1)["wait"],0)
        c.change(y=398)
        self.assertTrue(c.run("use",place=0)["ok"])
        self.assertFalse(c.run("temper")["ok"])
        c.change(x=178,y=266)
        it=c.run("use",place=4)["sync"]["inv"][0]
        self.assertTrue(c.run("equip",slot=it["uid"])["ok"])
        c.change(x=581,y=282)
        c.run("use",place=9)
        after=c.run("temper")["sync"]["inv"][0]
        self.assertGreater(after["stats"]["atk"],it["stats"]["atk"])
        self.assertEqual(c.run("temper")["reason"],"cooldown")
        self.assertGreater(c.run("use",place=1)["wait"],28790)
        with patch("time.time",return_value=time.time()+28801):
            self.assertEqual(c.run("use",place=1)["wait"],0)

    def test_vacated_role_in_unfinished_contract(self):
        c,other=self.c,Client(201)
        for u in (c,other):
            s.db.execute("INSERT INTO clan_members(uid,clan) VALUES(?,?)",(u.uid,"red"))
            s.db.commit()
            u.run("enter")
        self.assertTrue(c.run("contracts",op="join",id=0,role=1)["ok"])
        self.assertFalse(other.run("contracts",op="join",id=0,role=1)["ok"])
        s.db.execute("DELETE FROM clan_members WHERE uid=?",(c.uid,))
        s.db.commit()
        self.assertTrue(other.run("contracts",op="join",id=0,role=1)["ok"])

    def test_contract_requires_three_and_rewards_once(self):
        team=[self.c,Client(201),Client(202)]
        for n,c in enumerate(team):
            s.db.execute("INSERT INTO clan_members(uid,clan) VALUES(?,?)",(c.uid,"red"))
            s.db.commit()
            c.run("enter")
            self.assertTrue(c.run("contracts",op="join",id=0,role=n)["ok"])
            self.assertFalse(c.run("contracts",op="join",id=0,role=(n+1)%3)["ok"])
            if n==0:
                for _ in range(12):
                    for what in ("cache","mob","elite"):
                        ow.story.contract(s.db,"0/red",c.uid,"record",event=what)
                s.db.commit()
                self.assertFalse(c.run("contracts",op="claim",id=0)["ok"])
            else:
                for _ in range(2):
                    ow.story.contract(s.db,"0/red",c.uid,"record",event="cache" if n==1 else "elite")
                s.db.commit()
        for c in team:
            self.assertEqual(c.run("contracts",op="claim",id=0)["sync"]["gold"],342)
            self.assertFalse(c.run("contracts",op="claim",id=0)["ok"])

    def test_lord_shapes_are_avoidable_and_alternate(self):
        for bio in range(9):
            boss=ow.spawn(77,(626,350,ow.regions.LORD_ART[bio],"lord"))
            p=dict(x=605,y=350)
            h=dict(dead=0)
            for cycle in range(4):
                if cycle==2:
                    boss["hp"]=boss["maximum"]//2
                t=100+cycle*10
                self.assertEqual(ow.lords.tick(boss,t,p,h,p,21),(True,0))
                spell=boss["spell"]
                self.assertEqual((spell["sig"],spell["charged"]),((0,1,1,0)[cycle],cycle>=2))
                self.assertGreaterEqual(spell["at"]-t,1.6)
                def hit(x,y):
                    return any(ow.lords.covers(z,x,y) for z in spell["zones"])
                samples={hit(x,y) for x in range(528,720,5) for y in range(256,444,5)}
                self.assertEqual(samples,{False,True})
                p.update(x=605,y=350)
                self.assertEqual(ow.lords.tick(boss,t+.1,p,h,p,21),(True,0))
                self.assertEqual(boss["cycle"],cycle+1+int(cycle>=2))
                self.assertEqual(ow.lords.tick(boss,spell["at"]+.05,p,h,p,21)[1]>0,hit(605,350))
                self.assertEqual(ow.lords.tick(boss,spell["at"]+.06,p,h,p,21),(True,0))
                self.assertEqual(ow.lords.tick(boss,t+4,p,h,None,500),(False,0))

    def test_lord_shared_cast_roll_dodge_and_late_arrival(self):
        accounts=(self.c,Client(201),Client(202),Client(203))
        journal={"0":dict(done=[0,1,2,3],pin=4,flags=[],active={"4":0})}
        for c in accounts:
            c.run("enter")
            c.change(story=journal)
            c.run("travel",destination=0,arena=True)
        a,b,dodge,late=accounts
        for c in (a,b,dodge):
            c.change(x=960*2+610,y=350)
        def advance(c,dt):
            with patch("time.time",return_value=stamp+dt):
                r=c.run("move",steps=[])
            m=next(m for m in r["mobs"] if m["kind"]=="lord")
            self.assertNotIn("warning",r["party"])
            return m["spell"],r["party"]["heroes"][0]["hp"]
        stamp=time.time()
        spell,hp=advance(a,0)
        self.assertEqual(advance(b,.1)[0],spell)
        self.assertEqual(advance(dodge,.2)[0],spell)
        self.assertEqual(advance(a,.7)[1],hp)
        dodge.change(x=960*2+580,y=306)
        late.change(x=960*2+610,y=350)
        with patch.object(ow.combat,"chance",return_value=False):
            self.assertEqual(advance(late,1.7)[1],hp)
            hit=advance(a,1.9)[1]
            self.assertLess(hit,hp)
            self.assertEqual(advance(b,1.91)[1],hit)
            self.assertEqual(advance(a,2.1)[1],hit)
            self.assertEqual(advance(dodge,2.1)[1],hp)
            self.assertEqual(advance(late,2.1)[1],hp)

    def test_all_biome_destinations(self):
        c=self.c
        c.run("enter")
        for i in range(9):
            if i:
                self.assertEqual(c.run("travel",destination=i)["reason"],"gate")
                ow.regions.award(s.db,c.uid,None,i-1)
                s.db.commit()
            self.assertEqual(c.run("travel",destination=i,arena=True)["reason"],"ritual")
            self.assertTrue(c.run("quest",op="ritual",destination=i,id=0)["accepted"])
            c.change(story={str(i):dict(done=[0,1,2,3],pin=4,flags=[],active={})})
            self.assertEqual(c.run("quest",op="ritual",destination=i,id=4)["awakened"],[i])
            r=c.run("travel",destination=i,arena=True)
            self.assertEqual(r["map"]["bio"],i)
            self.assertTrue(all(z["biome"]==i for z in r["map"]["zones"]))
            self.assertEqual([m["title"] for m in r["mobs"] if m["kind"]=="lord"],[ow.regions.LORDS[i]])
        self.assertEqual(c.run("travel",destination=9)["reason"],"gate")

    def test_reclass_atomic(self):
        c=self.c
        c.run("enter")
        c.run("create",cls="orc")
        self.assertEqual(c.run("reclass",cls="paladin",price=25)["reason"],"balance")
        s.db.execute("UPDATE players SET stars=60 WHERE id=101")
        s.db.commit()
        self.assertFalse(c.run("reclass",cls="paladin",price=0)["ok"])
        self.assertFalse(c.run("reclass",cls="samurai",price=25)["ok"])
        r=c.run("reclass",cls="paladin",price=25)
        self.assertEqual(r["sync"]["owReserve"]["cls"],"paladin")
        self.assertFalse(c.run("reclass",cls="paladin",price=25)["ok"])
        self.assertFalse(c.run("reclass",cls="monk",price=25,seq=r["party"]["seq"])["ok"])
        self.assertEqual(s.db.execute("SELECT stars FROM players WHERE id=101").fetchone()[0],35)

    def test_last_blow_clan_and_boundary(self):
        a,b,member=self.c,Client(202),Client(303)
        for u in (202,303):
            s.db.execute("INSERT INTO clan_members(uid,clan) VALUES(?,?)",(u,"violet"))
        s.db.commit()
        for c in (a,b,member):
            c.run("enter")
            self.assertFalse(c.run("travel",destination=1)["ok"])
            c.change(story={"0":dict(done=[0,1,2,3],pin=4,flags=[],active={"4":0})})
            r=c.run("travel",destination=0,arena=True)
            m=next(m for m in r["mobs"] if m["kind"]=="lord")
            self.assertGreater(m["maximum"],1000000)
            c.change(x=m["x"],y=m["y"])
        self.assertTrue(a.run("hit",mob=m["id"],skill=0)["ok"])
        key=str(m["id"])
        state=json.loads(s.db.execute("SELECT state FROM ow_encounter WHERE slot=?",(key,)).fetchone()[0])
        self.assertTrue(state["hp"]<state["maximum"])
        state["hp"]=1
        s.db.execute("UPDATE ow_encounter SET state=? WHERE slot=?",(json.dumps(state),key))
        s.db.commit()
        self.assertEqual(b.run("hit",mob=m["id"],skill=0)["access"],[0,1])
        self.assertEqual(a.run("move",x=0,y=0)["access"],[0])
        self.assertTrue(member.run("travel",destination=1)["ok"])
        self.assertEqual(member.run("travel",destination=1,arena=True)["reason"],"ritual")
        s.db.execute("DELETE FROM clan_members WHERE clan='violet'")
        s.db.commit()
        self.assertEqual(member.run("move",x=0,y=0)["map"]["bio"],0)
        self.assertEqual(b.run("move",x=0,y=0)["access"],[0,1])
        p=dict(x=64*960-1,y=350)
        ow.regions.walk(p,1,0,1,ow.MAP)
        self.assertEqual(ow.regions.biome(ow.regions.cell(p)[0]),0)

    def test_path_modifies_real_skills(self):
        sv=dict(cls="orc",level=20,skills={},inv=[],eq={},xp=0)
        p=ow.initial(sv,10)
        ow.party.bind(p,sv,0,op="path",key="brute")
        ow.party.bind(p,sv,0,op="train",key="p_earthquake")
        h=p["heroes"][0]
        self.assertEqual(ow.combat.ability(h,5)["mult"],1)
        ow.party.bind(p,sv,0,op="train",key="p_earthquake")
        self.assertGreater(ow.combat.ability(h,5)["mult"],1)

    def test_shared_life_drain_cap(self):
        p=ow.initial(dict(cls="vampire",level=10),100)
        h=p["heroes"][0]
        ow.party.bind(p,dict(cls="vampire",level=10,xp=0,inv=[],eq={},skills={"bat_swarm":1,"blood_kiss":1}),0)
        h["hp"]=10
        s=ow.stats(h)
        cap=round(ow.combat.DRAIN_CAP*s["maxhp"])
        def attack(t,ability):
            m=ow.spawn(0,(490,349,"rat","champion"))
            battle=ow.combat.Battle(p,h,s,{},t,lambda *args: 999,ow.MAP)
            battle.deal(m,1,ability)
        attack(100,ow.combat.ability(h,2))
        attack(100.1,ow.combat.ability(h,1))
        ow.combat.clear(p)
        attack(100.99,ow.combat.ability(h,2))
        self.assertEqual(h["hp"],10+cap)
        attack(101,ow.combat.ability(h,1))
        self.assertEqual(h["hp"],10+cap*2)

    def test_power_never_drops_on_level_or_weapon_upgrade(self):
        for cls in ow.CLASSES:
            attacks=[]
            for level in (1,5,10,20,50):
                sv=dict(cls=cls,level=level,xp=0,inv=[],eq={},skills={})
                p=ow.initial(sv,10)
                h=p["heroes"][0]
                r=ow.party.bind(p,sv,0,drop=dict(level=level,slot="weapon",rarity=2))
                attacks.append(ow.stats(h)["atk"])
                ow.party.bind(p,sv,0,op="equip",key=r["found"]["uid"])
                self.assertGreaterEqual(ow.stats(h)["atk"],attacks[-1])
            self.assertEqual(attacks,sorted(attacks),cls)

    def test_reflection_after_mitigation(self):
        sv=dict(cls="knight",level=50,xp=0,inv=[],eq={},skills={})
        p=ow.initial(sv,100)
        ow.party.bind(p,sv,0)
        h=p["heroes"][0]
        h["sheet"]["px"]["thorns"]=5
        p["effects"]=[dict(end=102,shield=20)]
        m=ow.spawn(0,(490,349,"rat","champion"))
        damage,reply=ow.combat.defend(p,h,m,100,100)
        self.assertEqual(damage,80)
        hits=[]
        b=ow.combat.Battle(p,h,ow.stats(h),{},100,lambda _,dmg,primary: hits.append(dmg),ow.MAP)
        with patch.object(ow.combat,"chance",return_value=True):
            b.counter(m,reply)
        self.assertEqual(hits,[4])

    def test_locked(self):
        for floor in (0,49):
            c=Client(222+floor,floor)
            self.assertFalse(c.run("status")["unlocked"])
            self.assertEqual(c.run("enter"), dict(ok=False, reason="locked", cleared=floor))
            self.assertFalse(c.run("create",cls="knight")["ok"])
            self.assertFalse(s.submit_score(c.user,dict(room=50,wins=50,bosses=1))[1]["ok"])

    def test_restore_access_from_accepted_save(self):
        for uid, cmd in ((201, "status"), (202, "enter")):
            c = Client(uid, 64)
            s.db.execute("DELETE FROM ow_passport WHERE uid=?", (uid,))
            s.db.commit()
            self.assertTrue(c.run(cmd)["intro"])
            self.assertTrue(c.run("enter")["ok"])
            self.assertFalse(c.run("status")["intro"])

    def test_room_53_legacy_snapshot_only(self):
        s.db.execute("DELETE FROM kv WHERE k='ow:legacy_rooms:451'")
        old, before = Client(531, 47), Client(532, 49)
        def set_room(c, room):
            sv = s._save_of(c.uid)
            sv.update(room=room)
            s.db.execute("UPDATE saves SET data=? WHERE uid=?", (json.dumps(sv), c.uid))
            s.db.commit()
            return sv
        original = set_room(old, 53)
        set_room(before, 50)
        ow.backfill(s.db)
        self.assertEqual(s._save_of(old.uid), original)
        self.assertTrue(old.run("enter")["intro"])
        self.assertEqual(before.run("enter")["reason"], "locked")
        # A client cannot obtain the migration by changing room after the update.
        set_room(before, 53)
        ow.backfill(s.db)
        self.assertEqual(before.run("enter")["reason"], "locked")
        self.assertFalse(old.run("status")["intro"])

    def test_record_without_boss_counter(self):
        c = Client(533, 52)
        sv = s._save_of(c.uid)
        sv["st"].pop("bosses")
        sv["room"] = 53
        s.db.execute("DELETE FROM ow_passport WHERE uid=?", (c.uid,))
        s.db.execute("UPDATE saves SET data=? WHERE uid=?", (json.dumps(sv),c.uid))
        s.db.commit()
        self.assertTrue(c.run("enter")["ok"])

    def test_unlock_accepted_save(self):
        c=Client(222,49)
        sv=s._save_of(222)
        sv.update(maxCleared=50)
        sv["st"].update(wins=50,bosses=1)
        body=dict(save=sv,score=50001,ts=10,sid=c.sid)
        self.assertFalse(s.save_put(c.user,body)[1]["ok"])
        self.assertTrue(c.permit()["ok"])
        self.assertTrue(s.save_put(c.user,body)[1]["ok"])
        self.assertTrue(c.run("enter")["intro"])
        self.assertFalse(c.run("enter")["intro"])

    def test_creators(self):
        self.assertTrue(Settings({}).world)
        self.assertFalse(Settings({}).sale)
        self.assertEqual(Settings({}).phase,"off")
        c=self.c
        c.run("enter")
        self.assertFalse(c.run("use",place=7)["ok"])
        c.change(x=529,y=365)
        r=c.run("use",place=7)
        self.assertEqual((r["place"],r["decoded"]),("scribe",0))
        self.assertEqual(r["party"]["caches"],[])
        self.assertEqual(r["energy"]["value"],60)
        c.change(x=411,y=322)
        self.assertEqual(c.run("use",place=1)["place"],"elder")
        c.change(x=548,y=306)
        self.assertEqual(c.run("use",place=2)["reason"],"project")

    def test_entrance_without_energy(self):
        s.FEATURES=Settings({"OPEN_WORLD":"1"})
        c=Client(804,49)
        self.assertFalse(c.run("enter")["ok"])
        self.assertTrue(c.permit()["ok"])
        self.assertIn(c.uid,s._FTK_DIRTY)
        sv=s._save_of(c.uid)
        sv.update(maxCleared=50)
        sv["st"].update(wins=50,bosses=1)
        self.assertTrue(s.save_put(c.user,dict(save=sv,score=50001,sid=c.sid))[1]["ok"])
        self.assertTrue(c.run("enter")["ok"])
        self.assertIsNone(c.run("status")["energy"])

    def test_entrance_before_first_permit(self):
        c=self.c
        sv=s._save_of(c.uid)
        self.assertTrue(s.save_put(c.user,dict(save=sv,score=50001,sid=c.sid))[1]["ok"])
        self.assertTrue(c.run("enter")["ok"])
        self.assertTrue(c.permit()["ok"])

    def test_legacy_and_wipe(self):
        before=s._save_of(101)
        for _ in range(2):
            migrate(s.db,s.FEATURES)
            ow.backfill(s.db)
        self.assertEqual(before,s._save_of(101))
        self.c.shop("convert",quote=100)
        s.wipe_all()
        r=self.c.run("status")
        self.assertTrue(r["unlocked"])
        self.assertEqual(r["energy"]["reserve"],500)

    def test_second(self):
        c=self.c
        c.run("enter")
        self.assertFalse(c.run("create",cls="samurai")["ok"])
        created=c.run("create",cls="shaman")["party"]
        self.assertEqual(created["heroes"][1]["level"],1)
        self.assertFalse(c.run("create",cls="knight")["ok"])
        c.run("switch")
        self.assertFalse(c.run("train",what="power")["ok"])
        self.assertTrue(c.run("train",what="sh_thunder")["ok"])
        self.assertFalse(c.run("train",what="sh_thunder")["ok"])
        self.assertFalse(c.run("train",what="sh_rage")["ok"])
        c.run("leave")
        a,b=c.run("enter")["party"]["heroes"]
        self.assertEqual((a["skills"],b["skills"]),({},{"sh_thunder":1}))

    def test_ownership_and_fields(self):
        self.c.run("enter")
        for field in ("uid","gold","inv","xp","items","energy","cost","points","speed","time","level","damage","reserve"):
            with self.subTest(field=field):
                self.assertFalse(self.c.run("move",x=0,y=0,**{field:999})["ok"])
        self.assertFalse(self.c.run("move",x=100,y=0)["ok"])
        self.assertFalse(self.c.run("use",place=4)["ok"])
        self.assertFalse(self.c.run("hit",mob=0,skill=1)["ok"])
        self.assertFalse(self.c.run("hit",mob=-1,skill=0)["ok"])

    def test_collision_and_speed(self):
        p=dict(x=330,y=250,tick=1)
        ow.move(p,1,0,100)
        self.assertEqual(p["x"],330)
        p.update(y=300)
        ow.move(p,1,1,101)
        self.assertLessEqual(ow.near(p,330,300),28.801)

    def test_exploration_cross_border_and_restore(self):
        c=self.c
        first=c.run("enter")
        self.assertEqual(len(first["map"]["zones"]),9)
        self.assertIn(0, first["fog"])
        c.change(x=957,y=350,tick=time.time()-1)
        r=c.run("move",steps=[[1,0,.2]],zone=[0,0])
        self.assertEqual((r["map"]["i"],r["party"]["x"]),(1,975))
        zone=next(z for z in r["map"]["zones"] if z["i"]==1 and not z["j"])
        self.assertIn(zone["base"],r["fog"])
        self.assertTrue(any(m["id"]>=zone["base"] and m["id"]<zone["base"]+16 for m in r["mobs"]))
        c.change(x=966,y=350,tick=time.time()-1)
        c.run("move",steps=[[-1,0,.25]],zone=[1,0])
        self.assertEqual(c.run("enter")["map"]["i"],0)
        self.assertIn(zone["base"],dict(c.run("atlas")["atlas"]))
        self.assertNotIn(zone["base"],Client(881).run("enter")["fog"])
        c.change(x=1,y=350,tick=time.time()-1)
        west=c.run("move",steps=[[-1,0,.2]],zone=[0,0])
        self.assertEqual(west["map"]["i"],-1)
        self.assertLess(west["party"]["x"],0)

    def test_input_budget_and_observer(self):
        c,b=self.c,Client(802)
        stamp=time.time()
        with patch("time.time",return_value=stamp):
            c.run("enter")
            b.run("enter")
            self.assertFalse(c.run("move",steps=[[9,0,.1]])["ok"])
            self.assertFalse(c.run("move",steps=[[1,0,.4]]*33)["ok"])
        with patch("time.time",return_value=stamp+.2):
            moved=c.run("move",steps=[[1,0,.2]],zone=[0,0])["party"]
            self.assertEqual(moved["x"],498)
            observed=b.run("move",steps=[],zone=[0,0])["others"][0]
            self.assertEqual((observed["x"],observed["vx"],observed["face"]),(498,1,1))
            self.assertEqual(c.run("move",steps=[[1,0,.5]])["party"]["x"],498)
            seen=b.run("move",x=0,y=0)["others"][0]
            self.assertEqual((seen["x"],seen["y"]),(498,349))
            c.run("leave")
            self.assertFalse(b.run("move",x=0,y=0)["others"])

    def test_motion_idle_turn_and_analog(self):
        source, viewer = self.c, Client(802)
        stamp = time.time()
        with patch("time.time",return_value=stamp):
            source.run("enter")
            viewer.run("enter")
        with patch("time.time",return_value=stamp+.3):
            source.run("move",steps=[[1,0,.2],[0,-.4,.1]])
            a=viewer.run("move",steps=[])["others"][0]
            self.assertEqual((a["x"],a["y"],a["vx"],a["vy"]),(498,345.4,0,-.4))
        with patch("time.time",return_value=stamp+.4):
            source.run("say",text="Привет")
            a=viewer.run("move",steps=[])["others"][0]
            self.assertEqual(a["at"],stamp+.3)
            self.assertFalse(source.run("move",steps=[],stopped="1")["ok"])
            source.run("move",steps=[[-1,0,.1]],stopped=True)
            a=viewer.run("move",steps=[])["others"][0]
            self.assertEqual((a["x"],a["face"]),(489,-1))
            self.assertNotIn("vx",a)
            self.assertNotIn("vy",a)

    def test_overlapping_turn_is_applied_once_in_both_arrival_orders(self):
        a,b=self.c,Client(802)
        stamp=time.time()
        with patch("time.time",return_value=stamp):
            self.assertTrue(a.run("enter")["moveOverlap"])
            b.run("enter")
        prev=[[1,0,.1]]
        turn=dict(steps=[[0,-1,.1]],carry=prev,seq=2)
        with patch("time.time",return_value=stamp+.1):
            a.run("move",steps=prev)
        with patch("time.time",return_value=stamp+.25):
            for c in (a,b):
                p=c.run("move",**turn)["party"]
                self.assertEqual((p["x"],p["y"],p["vx"],p["vy"]),(489,340,0,-1))
            self.assertEqual(b.run("move",steps=prev,seq=1)["reason"],"replay")
            # A sequence gap cannot increase the elapsed time budget.
            p=b.run("move",steps=prev,carry=prev,seq=5,stopped=True)["party"]
            self.assertAlmostEqual(p["x"],493.5,places=2)
            self.assertEqual((p["vx"],p["vy"]),(0,0))
            for bad in (None,prev*33,[[1,0,-.1]]):
                self.assertFalse(b.run("move",steps=[],carry=bad,seq=8)["ok"])
            self.assertFalse(b.run("move",x=0,y=0,carry=prev)["ok"])

    def test_attack_can_overtake_a_step_without_duplicating_it(self):
        c=self.c
        c.run("enter")
        z,spawns=ow.regions.wild(-409,617)
        x,y,_,_=spawns[8]
        c.change(x=x,y=y)
        stamp=time.time()
        with patch("time.time",return_value=stamp):
            c.run("enter")
        with patch("time.time",return_value=stamp+.2):
            # An empty poll and a step are both still in transit.
            r=c.run("hit",mob=z["base"]+8,skill=0,seq=3,carry=[[1,0,.05]],steps=[],stopped=True)
            self.assertTrue(r["ok"],r)
            self.assertGreater(r["damage"],0)
            self.assertAlmostEqual(r["party"]["x"],x+4.5,places=2)
            self.assertEqual(c.run("move",seq=2,steps=[[1,0,.05]])["reason"],"replay")
            self.assertEqual(c.run("move",seq=1,steps=[])["reason"],"replay")

    def test_idle_spawn_keeps_its_original_patrol(self):
        c=self.c
        stamp=time.time()
        with patch("time.time",return_value=stamp):
            c.run("enter")
            result=c.run("move",steps=[])
        m=next(a for a in result["mobs"] if a["id"]==0)
        spec=ow.SPAWNS[0]
        simulated=ow.spawn(0,spec)
        ow.patrol(simulated,spec,stamp,[],{}, {})
        self.assertEqual((m["x"],m["y"]),(round(simulated["x"],2),round(simulated["y"],2)))

    def test_motion_stream_authority_and_session(self):
        from http.client import HTTPConnection
        import threading
        from pooled_http import PooledHTTPServer
        client=self.c
        other=Client(802)
        client.run("enter")
        other.run("enter")
        with PooledHTTPServer(("127.0.0.1",0),s.Handler) as http:
            worker=threading.Thread(target=http.serve_forever,daemon=True)
            worker.start()
            try:
                # The user's existing signed request and current session are
                # required, even if another player shares a valid world token.
                def watch(sid,token):
                    conn=HTTPConnection(*http.server_address,timeout=3)
                    self.addCleanup(conn.close)
                    conn.request("POST","/api/world/motion",json.dumps(dict(sid=sid,token=token)))
                    res=conn.getresponse()
                    self.addCleanup(res.close)
                    return res
                with patch.object(s.Handler,"signed",return_value=(client.user,{})):
                    self.assertEqual(watch("stale_session",client.token).status,403)
                    self.assertEqual(watch(client.sid,other.token).status,403)
                    stream=watch(client.sid,client.token)
                    self.assertEqual(stream.status,200)
                    self.assertEqual(stream.readline(),b"data:[]\n")
                    stream.readline()
                    http.motion.publish(client.uid,"move",client.run("move",steps=[]))
                    result=other.run("move",steps=[])
                    http.motion.publish(other.uid,"move",result)
                    packet=json.loads(stream.readline()[5:])
                    self.assertEqual(len(packet),1)
                    self.assertEqual(set(packet[0]),{"mark","x","y","at","vx","vy","face"})
                    self.assertEqual(packet[0]["mark"],result["party"]["mark"])
                    stream.readline()
                    http.motion.publish(client.uid,"enter",client.run("enter"))
                    self.assertEqual(stream.readline(),b"")
            finally:
                http.shutdown()
                worker.join()

    def test_motion_does_not_cross_visibility_limits(self):
        from world_live import MotionRelay
        v=dict(x=480,y=349,bio=0)
        self.assertTrue(MotionRelay._near(v,dict(x=481,y=350)))
        self.assertFalse(MotionRelay._near(v,dict(x=1201,y=350)))
        self.assertFalse(MotionRelay._near(v,dict(x=480,y=850)))
        boundary=64*ow.regions.W
        self.assertFalse(MotionRelay._near(dict(v,x=boundary-1),dict(x=boundary,y=349)))

    def test_nearby_players_selected_before_limit(self):
        c=self.c
        c.run("enter")
        for n in range(110):
            x=480+(0 if n==109 else 200+n)
            payload=dict(x=x,y=350,mark=str(n),dead=0,cls="mage")
            s.db.execute("INSERT INTO ow_presence VALUES (?,?,?,?,?,?,?)",
                         (7000+n,1 if x>=512 else 0,0,x,350,time.time()+60,json.dumps(payload)))
        s.db.commit()
        observed=c.run("move",x=0,y=0)["others"]
        self.assertEqual(len(observed),96)
        self.assertEqual(observed[0]["mark"],"109")

    def test_far_encounter_has_unique_slot_and_rewards(self):
        c=self.c
        c.run("enter")
        c.run("train",what="k_iai")
        z,spawns=ow.regions.wild(-409,617)
        x,y,_,_=spawns[8]
        c.change(x=x,y=y)
        r=c.run("enter")
        self.assertEqual((r["map"]["i"],r["map"]["j"]),(-409,617))
        target=z["base"]+8
        self.assertFalse(c.run("hit",mob=0,skill=1)["ok"])
        self.assertTrue(c.run("hit",mob=target,skill=1)["ok"])
        self.assertIsNotNone(s.db.execute("SELECT state FROM ow_encounter WHERE slot=?", (str(target),)).fetchone())
        self.assertTrue(c.run("atlas")["atlas"])

    def test_mob_attacks_without_retaliation(self):
        c=self.c
        base=time.time()
        hp=c.run("enter")["party"]["heroes"][0]["hp"]
        c.change(x=421,y=410)
        positions=[]
        for n in range(12):
            with patch("time.time",return_value=base+.2*n):
                r=c.run("move",x=0,y=0)
                slime=next(m for m in r["mobs"] if m["id"]==0)
                self.assertTrue(slime["angry"])
                positions.append(slime["x"])
        self.assertGreater(max(positions),positions[0])
        self.assertLess(r["party"]["heroes"][0]["hp"],hp)
        self.assertEqual(r["energy"]["value"],60)
        c.change(x=480,y=349)
        self.assertFalse(c.run("move",x=0,y=0)["mobs"][0]["angry"])

    @patch.object(ow,"patrol")
    def test_recruit_loot_and_slot_isolation(self,_patrol):
        c=self.c
        c.run("enter")
        c.run("create",cls="shaman")
        c.run("switch")
        self.assertFalse(c.run("equip",slot=555)["ok"])
        c.change(x=380,y=404)
        base=time.time()
        for i in range(2):
            for step in range(32):
                with patch("time.time",return_value=base+i*70+step*1.5):
                    r=c.run("hit",mob=0,skill=0)
                    if "loot" in r:
                        item=r["loot"][0][4]
                        self.assertEqual(item["slot"],("weapon","armor")[i])
                        self.assertTrue(c.run("equip",slot=item["uid"])["ok"])
                        break
            else:
                self.fail("no loot")
        sv=s._save_of(c.uid)
        self.assertEqual(sv["owSlot"],1)
        self.assertEqual(ow.party.profile(sv,0)["inv"],[])
        self.assertEqual(len(ow.party.profile(sv,1)["inv"]),2)
        self.assertGreater(sv["gold"],42)
        self.assertGreater(ow.party.profile(sv,1)["xp"],0)
        self.assertEqual(ow.party.profile(sv,0)["xp"],0)
        self.assertEqual(c.run("enter")["party"]["gold"],sv["gold"])

    def test_all_active_tower_spells(self):
        import subprocess
        script=Path(__file__).resolve().parents[3]/"scripts"/"world-skills.cjs"
        cases=json.loads(subprocess.check_output(["node",str(script),"--cases"]))
        self.assertEqual(len(cases),119)
        for case in cases:
            sv=case["save"]
            key=case["id"]
            with self.subTest(key=key):
                p=ow.initial(sv,100)
                ow.party.bind(p,sv,0)
                h=p["heroes"][0]
                s1=ow.stats(h)
                self.assertEqual((s1["maxhp"],s1["atk"],s1["def"]),(case["hp"],case["atk"],case["def"]))
                slot=next(i for i in range(len(h["ready"])) if (ow.combat.ability(h,i) or {}).get("id")==key)
                m=ow.spawn(0,(500,349,"rat","mob"))
                def battle(t):
                    return ow.combat.Battle(p,h,s1,{0:("0",m)},t,lambda _,dmg,primary:dmg,ow.MAP)
                if h["spells"][key]["type"]=="totem2":
                    battle(99).cast(1,m)
                battle(100).cast(slot,m)
                self.assertEqual(p["cast"]["id"],key)
                self.assertGreater(h["ready"][slot],100)
                battle(101).tick()
                battle(102).tick()

    def test_all_tower_kits(self):
        self.assertEqual(len(ow.CLASSES),19)
        for cls in ow.CLASSES:
            for slot in range(4):
                with self.subTest(cls=cls,slot=slot):
                    p=ow.initial(dict(cls=cls,level=12),100)
                    h=p["heroes"][0]
                    ow.party.bind(p,dict(cls=cls,level=12,xp=0,inv=[],eq={},skills={k["id"]:3 for k in ow.combat.KITS[cls]["skills"]}),0)
                    m=ow.spawn(0,(500,349,"rat","mob"))
                    battle=ow.combat.Battle(p,h,ow.stats(h),{0:("0",m)},100,
                        lambda enemy,dmg,primary:dmg,ow.MAP)
                    battle.cast(slot,m)
                    self.assertGreater(h["ready"][slot],100)
                    self.assertEqual(p["cast"]["id"],ow.combat.ability(h,slot)["id"])
                    self.assertIsNone(ow.combat.ability(h,4))
                    for t in (101,102):
                        ow.combat.Battle(p,h,ow.stats(h),{0:("0",m)},t,battle.hit,ow.MAP).tick()

    def test_katana_and_switch(self):
        c=self.c
        c.run("enter")
        c.run("create",cls="shaman")
        c.change(x=380,y=404,stance="assist")
        self.assertFalse(c.run("stance",mode="guard")["ok"])
        self.assertFalse(c.run("hit",mob=0,skill=4)["ok"])
        with patch.object(ow.combat,"chance",return_value=False):
            r=c.run("hit",mob=0,skill=0)
        self.assertEqual(r["damage"],r["party"]["heroes"][0]["atk"])
        self.assertEqual(r["party"]["cast"]["id"],"basic")
        self.assertNotIn("stance",r["party"])
        p=c.run("switch")["party"]
        self.assertNotIn("cast",p)
        self.assertEqual(p["heroes"][1]["levels"],[0,0,0,0])
        self.assertEqual(c.run("hit",skill=2)["reason"],"level")
        self.assertGreater(p["heroes"][0]["ready"][0],0)

    @patch.object(ow,"patrol")
    def test_totems_and_visibility(self, _patrol):
        # Keep the target stationary to isolate healing from incoming slime hits.
        c,watch=self.c,Client(202)
        watch.run("enter")
        c.run("enter")
        c.run("create",cls="shaman")
        sv=s._save_of(c.uid)
        sv["owReserve"].update(level=6,skills=dict(sh_thunder=1,sh_rage=1,sh_life=1))
        s.db.execute("UPDATE saves SET data=? WHERE uid=?",(json.dumps(sv),c.uid))
        s.db.commit()
        c.run("enter")
        c.change(x=340,y=404,active=1)
        base=time.time()
        for slot in (2,3,1):
            with patch("time.time",return_value=base):
                r=c.run("hit",skill=slot)
                self.assertTrue(r["ok"],r.get("reason"))
            base+=.4
        self.assertEqual(r["energy"]["value"],60)
        with patch("time.time",return_value=base+.25):
            r=c.run("move",x=0,y=0)
            self.assertEqual(r["energy"]["value"],59)
            self.assertGreater(r["party"]["heroes"][1]["hp"],50)
            self.assertEqual(r["mobs"][0]["hp"],ow.MONSTERS["mob"][0]-round(r["party"]["heroes"][1]["atk"]*.95*1.30))
            other=watch.run("move",x=0,y=0)["others"][0]
            self.assertEqual(other["cls"],"shaman")
            self.assertEqual({e["tk"] for e in other["effects"]},{"rage","life","thunder"})
            self.assertNotIn("heroes",other)
            self.assertFalse(c.run("hit",skill=1)["ok"])
            self.assertEqual(c.run("switch")["party"]["effects"],[])
            other=watch.run("move",x=0,y=0)["others"][0]
            self.assertNotIn("effects",other)
            self.assertEqual(other["cls"],"samurai")
        with patch("time.time",return_value=base+2):
            self.assertEqual(c.run("move",x=0,y=0)["mobs"][0]["hp"],r["mobs"][0]["hp"])

    def test_tower_skill_ranks(self):
        c=self.c
        save=json.loads(s.db.execute("SELECT data FROM saves WHERE uid=?",(c.uid,)).fetchone()[0])
        save["skills"]=dict(k_iai=3,k_breath=2,sh_thunder=5)
        s.db.execute("UPDATE saves SET data=? WHERE uid=?",(json.dumps(save),c.uid))
        s.db.commit()
        self.assertEqual(c.run("enter")["party"]["heroes"][0]["levels"],[3,0,0,2])
        self.assertEqual(c.run("train",what="k_iai")["party"]["heroes"][0]["levels"],[4,0,0,2])

    def test_legacy_encounter_keeps_contributors(self):
        c=self.c
        c.run("enter")
        m=ow.spawn(0,ow.SPAWNS[0])
        del m["bio"]
        m.update(hp=1,maximum=52,contributors={str(c.uid):dict(index=0,name="Hero",damage=51)})
        s.db.execute("INSERT INTO ow_encounter(slot,state) VALUES(?,?) ON CONFLICT(slot) DO UPDATE SET state=excluded.state",
                     ("0",json.dumps(m)))
        s.db.commit()
        c.run("move",x=0,y=0)
        after=json.loads(s.db.execute("SELECT state FROM ow_encounter WHERE slot='0'").fetchone()[0])
        self.assertEqual((after["bio"],after["hp"],after["born"],after["contributors"]),(0,1,m["born"],m["contributors"]))

    def test_coop_and_reconnect(self):
        a,b=self.c,Client(202)
        for c in (a,b):
            c.run("enter")
            c.run("train",what="k_iai")
            c.change(x=380,y=404)
        self.assertEqual(len(a.run("move",x=0,y=0)["others"]),1)
        dash=a.run("hit",mob=0,skill=1)
        self.assertTrue(dash["ok"])
        self.assertEqual(a.run("hit",mob=0,skill=1)["reason"],"cooldown")
        a.run("leave")
        for i in range(20):
            with patch("time.time",return_value=time.time()+i):
                won=b.run("hit",mob=0,skill=0)
            if "loot" in won:
                break
        self.assertEqual(won["party"]["gold"],74)
        self.assertEqual(won["energy"]["value"],59)
        got=a.run("enter")
        self.assertEqual(got["party"]["gold"],74)
        self.assertAlmostEqual(got["party"]["x"],dash["party"]["x"])
        self.assertEqual(a.run("enter")["party"]["gold"],74)
        self.assertEqual(a.permit()["energy"]["value"],54)

    def test_cooldown_shared(self):
        c=self.c
        c.run("enter")
        c.run("create",cls="fairy")
        c.change(x=380,y=404)
        c.run("hit",mob=0,skill=0)
        r=c.run("switch")
        self.assertEqual(r["energy"]["value"],59)
        self.assertFalse(c.run("hit",mob=0,skill=1)["ok"])
        self.assertFalse(c.run("switch")["ok"])

    def test_tower_history_uses_active_hero_once(self):
        c=self.c
        c.run("enter")
        c.change(x=466,y=308)
        s.db.execute("UPDATE players SET room=49,level=40 WHERE id=?",(c.uid,))
        s.db.commit()
        for _ in range(2):
            code,_=s.submit_score(c.user,dict(cls="samurai",room=50,wins=50,bosses=1,level=12))
            self.assertEqual(code,200)
        board=c.run("use",place=0,period="all")
        entries=[e for e in board["events"] if "босс этажа 50" in e["title"]]
        self.assertEqual(len(entries),1)
        self.assertIn("ур. 12",entries[0]["detail"])
        self.assertIn(s.CLS_RU["samurai"],entries[0]["detail"])
        self.assertEqual(board["leaders"][0]["floor"],50)

    def test_clan_history(self):
        a,b=self.c,Client(202)
        for c in (a,b):
            s.db.execute("INSERT INTO clan_members(uid,clan) VALUES(?,?)",(c.uid,"red"))
            s.db.commit()
            c.run("enter")
            c.change(x=466,y=308,bag=[2,2,2,0,0])
        self.assertFalse(a.run("give",project=0,n=2)["ok"])
        r=a.run("give",project=0)
        self.assertEqual(r["projects"][0]["mine"],6)
        self.assertFalse(a.run("give",project=0,seq=a.seq)["ok"])
        self.assertTrue(b.run("give",project=0)["projects"][0]["done"])
        self.assertFalse(b.run("give",project=0)["ok"])
        for period in ("today","3","7","season","all"):
            events=a.run("use",place=0,period=period)["events"]
            self.assertEqual(len(events),2)
            for e in events:
                self.assertNotRegex(e["detail"],r"\b101\b")
        a.change(x=468,y=184)
        result=a.run("use",place=3)
        self.assertEqual(result["energy"]["value"],55)
        self.assertEqual(result["party"]["found"][4],1)

    def test_regen_cap_restart_backup(self):
        w=Wallet(s.db,s.FEATURES,101,1000)
        w.spend("floor","floor")
        for now,n in ((1119,55),(1120,56),(1241,57),(1600,60),(10000,60)):
            self.assertEqual(Wallet(s.db,s.FEATURES,101,now).view()["value"],n)
        w=Wallet(s.db,s.FEATURES,101,10000)
        w.spend("floor","second")
        s.db.commit()
        restored=sqlite3.connect(":memory:")
        s.db.backup(restored)
        self.assertEqual(restored.execute("PRAGMA integrity_check").fetchone()[0],"ok")
        self.assertEqual(Wallet(restored,s.FEATURES,101,10119).view()["value"],55)
        self.assertEqual(Wallet(restored,s.FEATURES,101,10120).view()["value"],56)
        restored.close()

    def test_reserve_and_replay(self):
        c=self.c
        for _ in range(2):
            r=c.shop("convert",quote=100)
            self.assertEqual((r["energy"]["reserve"],r["energy"]["skips"]),(500,0))
            migrate(s.db,s.FEATURES)
        self.assertEqual(c.permit()["energy"]["reserve"],500)
        e=c.run("refill",version=s.FEATURES.version,key="refill_key_000")["energy"]
        self.assertEqual((e["reserve"],e["value"]),(495,60))

    def test_buy_once(self):
        c=self.c
        self.assertFalse(c.shop("buy",pack="-50")["ok"])
        self.assertFalse(c.shop("buy",pack="500")["ok"])
        self.assertFalse(c.shop("buy",pack="25",price=0)["ok"])
        for _ in range(2):
            e=c.shop("buy",pack="25")["energy"]
            self.assertEqual((e["stars"],e["reserve"]),(7,25))

    def test_stars_paid(self):
        msg={"from":{"id":101},"chat":{"id":101},"successful_payment":dict(invoice_payload="st:101:5:123",
             telegram_payment_charge_id="fake-test",currency="XTR",total_amount=9)}
        s.stars_paid(msg)
        self.assertEqual(self.c.run("shop")["energy"]["stars"],12)
        msg["successful_payment"]["total_amount"]=5
        s.stars_paid(msg)
        s.stars_paid(msg)
        self.assertEqual(self.c.run("shop")["energy"]["stars"],17)

    def test_parallel_requests(self):
        c=self.c
        with ThreadPoolExecutor(12) as pool:
            list(pool.map(lambda i:c.shop("buy",pack="25"),range(12)))
            res=list(pool.map(lambda i:c.permit("different_key_"+str(i)),range(10)))
        self.assertEqual(sum(r["ok"] for r in res),1)
        w=c.run("shop")["energy"]
        self.assertEqual((w["value"],w["stars"],w["reserve"]),(55,7,25))
        s.session_ping(c.user,dict(sid="differentlaunch"))
        self.assertFalse(c.permit()["ok"])
        self.assertFalse(c.run("enter")["ok"])

    def test_zero_and_free(self):
        c=self.c
        for i in range(12):
            with patch.object(time,"time",return_value=2000+i):
                self.assertTrue(c.permit("test_permit_"+str(i))["ok"])
        with patch.object(time,"time",return_value=2020):
            self.assertEqual(c.permit()["reason"],"energy")
            self.assertTrue(c.run("enter")["ok"])
            c.run("create",cls="knight")
            self.assertTrue(c.run("switch")["ok"])
            self.assertTrue(c.run("move",x=0,y=0)["ok"])
            c.change(x=380,y=404)
            self.assertEqual(c.run("hit",mob=0,skill=0)["reason"],"energy")

    def test_lost_response_and_rollback(self):
        c=self.c
        with patch.object(s,"_kv_set",side_effect=RuntimeError("test fault")), self.assertLogs(s.log,level="ERROR"):
            self.assertEqual(s.fight_go(c.user,dict(sid=c.sid,key="fault_injection",mode="progress"))[0],503)
        self.assertEqual(c.run("shop")["energy"]["value"],60)
        c.permit()
        self.assertTrue(c.permit()["repeat"])
        self.assertEqual(c.run("shop")["energy"]["value"],55)
        self.assertEqual(s._ftk(c.uid)["n"],1)

    def test_loss_and_farm(self):
        c=self.c
        self.assertTrue(c.permit(mode="farm")["ok"])
        sv=s._save_of(c.uid)
        sv["st"]["losses"]=1
        self.assertTrue(s.save_put(c.user,dict(save=sv,score=88888,sid=c.sid))[1]["ok"])
        self.assertEqual(c.run("status")["energy"]["value"],55)
        sv["st"]["losses"]=2
        self.assertFalse(s.save_put(c.user,dict(save=sv,score=99999,sid=c.sid))[1]["ok"])

    def test_shadow_then_hybrid(self):
        s.FEATURES=Settings(dict(ENV,ENERGY_PHASE="shadow"))
        self.assertIsNone(self.c.permit()["energy"])
        self.assertIsNone(self.c.run("status")["energy"])
        self.assertFalse(self.c.shop("buy",pack="5")["ok"])
        s.FEATURES=Settings(dict(ENV,ENERGY_PHASE="hybrid"))
        self.assertEqual(self.c.run("status")["energy"]["value"],60)
        self.assertTrue(self.c.permit("second_permit")["ok"])
        self.assertEqual(self.c.run("status")["energy"]["value"],60)


    def test_strict_permit_and_retry_after_save(self):
        c=self.c
        for field in ("energy","cost","stars","uid","damage"):
            body=dict(sid=c.sid,mode="progress",key="invalid_amount01")
            body[field]=1
            self.assertFalse(s.fight_go(c.user,body)[1]["ok"])
        self.assertTrue(c.permit()["ok"])
        sv=s._save_of(101)
        sv["st"]["wins"]+=1
        sv["maxCleared"]+=1
        self.assertTrue(s.save_put(c.user,dict(save=sv,score=89,sid=c.sid))[1]["ok"])
        self.assertFalse(c.permit()["ok"])
        self.assertEqual(c.run("status")["energy"]["value"],55)

    def test_fee_quest_and_skip_replacement(self):
        c=self.c
        self.assertFalse(s.stars_skip(c.user)[1]["ok"])
        self.assertFalse(s.stars_buy(c.user,dict(item="skips",n=1))[1]["ok"])
        c.shop("buy",pack="60")
        self.assertEqual(s._q_progress(c.uid)["d_skip10"],12)
        self.assertEqual(c.run("shop")["energy"]["skips"],100)

    def test_hybrid_with_empty_wallet(self):
        s.FEATURES=Settings(dict(ENV,ENERGY_PHASE="hybrid"))
        c=self.c
        c.run("enter")
        c.change(x=380,y=404)
        self.assertEqual(c.run("hit",mob=0,skill=0)["energy"]["value"],59)
        s.FEATURES=Settings(dict(ENV,ENERGY_PHASE="full",ENERGY_CAP="30"))
        e=c.run("status")["energy"]
        self.assertEqual((e["value"],e["reserve"]),(30,29))
        self.assertEqual(c.run("status")["energy"]["reserve"],29)

    def test_hidden_story_real_first_and_cache(self):
        c=self.c
        entry=c.run("enter")
        self.assertFalse(any(v[1] for v in entry["book"]))
        c.change(x=178,y=266)
        self.assertTrue(c.run("use",place=4)["book"][0][1])
        self.assertFalse(c.run("use",place=4)["ok"])
        for name in ("A","B"):
            ow.event(s.db,time.time(),0,name,"discovery","first-test")
        c.change(x=466,y=308)
        events=c.run("use",place=0)["events"]
        self.assertEqual([x["title"] for x in events],["A"])

    def test_donation_race(self):
        clients=[self.c,Client(202)]
        for c in clients:
            s.db.execute("INSERT INTO clan_members(uid,clan) VALUES(?,?)",(c.uid,"red"))
            s.db.commit()
            c.run("enter")
            c.change(bag=[3,2,4,0,0])
        with ThreadPoolExecutor(2) as pool:
            result=list(pool.map(lambda c:c.run("give",project=0),clients))
        self.assertEqual(sum(r["ok"] for r in result),1)
        self.assertEqual(sum(sum(c.run("projects")["party"]["bag"]) for c in clients),9)

    def test_regen_reads_do_not_write(self):
        c=self.c
        c.run("shop")
        writes=s.db.total_changes
        for _ in range(50):
            c.run("shop")
        self.assertEqual(s.db.total_changes,writes)

    def test_tower_validation(self):
        c=self.c
        for changes in (dict(gold=10**12),dict(xp=10**12),dict(skills={"bad":999}),dict(cls="mage"),
                        dict(inv=[dict(uid=i,ilvl=99999,rarity=4) for i in range(1,80)])):
            sv=s._save_of(101)
            sv.update(changes)
            with self.subTest(field=next(iter(changes))):
                self.assertFalse(s.save_put(c.user,dict(save=sv,score=222,sid=c.sid))[1]["ok"])
                self.assertEqual(s._save_of(101)["gold"],42)

    def test_external_profile_and_spoofing(self):
        c=self.c
        c.run("enter")
        other=Client(202)
        state=other.run("enter")
        self.assertNotIn("Имя",json.dumps(state["others"],ensure_ascii=False))
        self.assertNotIn("uid",state["others"][0])
        self.assertFalse(other.run("train",what="power",token=c.token)["ok"])
        self.assertFalse(other.run("give",project=0)["ok"])
        s.db.execute("UPDATE players SET flagged=1 WHERE id=202")
        s.db.commit()
        self.assertFalse(other.run("enter")["ok"])

    def test_all_features_off(self):
        s.FEATURES=Settings({"OPEN_WORLD":"0"})
        self.assertTrue(s.fight_go(self.c.user,{"mode":"progress"})[1]["ok"])
        self.assertFalse(self.c.run("enter")["ok"])
        self.assertEqual(s.db.execute("SELECT COUNT(*) FROM ow_ledger").fetchone()[0],0)

    def test_invalid_configuration(self):
        for bad in (dict(ENERGY_SECONDS="0"),dict(ENERGY_COSTS='{"mob":-1}'),
                    dict(ENERGY_PACKS='{"-5":1}'),dict(ENERGY_SKIP="0"),dict(ENERGY_PHASE="unsupported")):
            with self.assertRaises(Denied):
                Settings(dict(ENV,**bad))


if __name__=="__main__":
    unittest.main()
