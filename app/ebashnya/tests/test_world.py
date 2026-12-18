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
                    ow.paths.choose(p,h,route["id"],100)
                    self.assertEqual(ow.paths.points(h),8)
                    for node in range(3):
                        while h["nodes"][node]<3:
                            ow.paths.upgrade(h,node)
                    self.assertEqual(ow.paths.points(h),0)
                    self.assertEqual(len(ow.paths.bonuses(h)),3)
                    for mask in range(4):
                        h["gear"]=[4 if mask&1 else 0,5 if mask&2 else 0]
                        self.assertEqual(ow.paths.outfit(h),mask+i*3 if mask else 0)
                    with self.assertRaises(Denied):
                        ow.paths.upgrade(h,2)
        self.assertEqual(len(names),36)

    def test_hero_path_persistence_and_limits(self):
        c=self.c
        paths=c.run("enter")["paths"]
        self.assertEqual([x["id"] for x in paths["paladin"]],["keeper","avenger"])
        self.assertEqual(c.run("path",key="keeper")["reason"],"path")
        c.run("create",cls="paladin")
        c.run("switch")
        self.assertEqual(c.run("path",key="keeper")["reason"],"level")
        def recruit(**values):
            h=ow.new_hero("paladin")
            h.update(gear=[4,5],hp=43,spec="ward",**values)
            c.change(heroes=[ow.new_hero("samurai"),h])
        recruit(level=2)
        self.assertEqual(c.run("path",key="chief")["reason"],"path")
        h=c.run("path",key="keeper")["party"]["heroes"][1]
        self.assertEqual((h["spec"],h["nodes"],h["insight"]),("",[1,0,0],0))
        self.assertEqual(c.run("node",index=0)["reason"],"points")
        self.assertEqual(c.run("node",index=1)["reason"],"level")
        recruit(level=10)
        c.run("path",key="avenger")
        self.assertEqual(c.run("train",what="fury")["reason"],"spec")
        self.assertEqual(c.run("node",index=2)["reason"],"previous")
        for index in (-1,3,True,"1"):
            self.assertFalse(c.run("node",index=index)["ok"])
        h=c.run("node",index=1)["party"]["heroes"][1]
        self.assertEqual((h["outfit"],h["nodes"],h["insight"]),(6,[1,1,0],7))
        other=Client(202).run("enter")["others"][0]
        self.assertEqual(other["outfit"],6)
        self.assertNotIn("nodes",other)
        c.change(switch=0)
        self.assertNotIn("branch",c.run("switch")["party"]["heroes"][0])
        c.change(switch=0)
        h=c.run("switch")["party"]["heroes"][1]
        self.assertEqual(h["nodes"],[1,1,0])
        c.change(x=800)
        self.assertEqual(c.run("path",key="keeper")["reason"],"village")
        c.change(x=480,combat_until=time.time()+8)
        self.assertEqual(c.run("path",key="keeper")["reason"],"combat")
        c.change(combat_until=0)
        h=c.run("path",key="keeper")["party"]["heroes"][1]
        self.assertEqual((h["hp"],h["gear"],h["outfit"],h["insight"]),(43,[4,5],3,8))

    def test_path_modifies_real_skills(self):
        for cls,branch,slot,stat in [("paladin","keeper",3,"pct"),("vampire","swarmlord",1,"pow"),
                                     ("orc","chief",2,"atk"),("gunner","demo",3,"splash"),
                                     ("ranger","sniper",0,"reach"),("duelist","fencer",3,"dur"),
                                     ("berserker","butcher",1,"mult"),("assassin","shadow",1,"mult"),
                                     ("monk","ironfist",2,"mult")]:
            p=ow.initial(dict(cls=cls,level=10),10)
            h=p["heroes"][0]
            before=ow.combat.ability(h,slot)[stat]
            ow.paths.choose(p,h,branch,10)
            for i in (1,2):
                ow.paths.upgrade(h,i)
            self.assertGreater(ow.combat.ability(h,slot)[stat],before,cls)
            self.assertEqual(ow.combat.ability(dict(h,branch=""),slot)[stat],before)

    def test_shared_life_drain_cap(self):
        p=ow.initial(dict(cls="vampire",level=10),100)
        h=p["heroes"][0]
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
            h=ow.new_hero(cls)
            for level in range(1,51):
                h.update(level=level,gear=[0,0])
                attacks=[]
                for weapon in range(11):
                    h["gear"][0]=weapon
                    attacks.append(ow.stats(h)["atk"])
                self.assertEqual(attacks,sorted(attacks),cls)
                if level>1:
                    self.assertTrue(all(x>=y for x,y in zip(attacks,previous)),cls)
                previous=attacks

    def test_avenger_reflects_damage_after_mitigation(self):
        p=ow.initial(dict(cls="paladin",level=50),100)
        h=p["heroes"][0]
        h.update(power=100,gear=[10,10])
        ow.paths.choose(p,h,"avenger",100)
        ow.paths.upgrade(h,1)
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
        c.run("train",what="power")
        c.run("train",what="power")
        self.assertFalse(c.run("train",what="power")["ok"])
        self.assertFalse(c.run("train",what="weapon")["ok"])
        c.run("train",what=1)
        self.assertFalse(c.run("train",what=2)["ok"])
        c.run("leave")
        a,b=c.run("enter")["party"]["heroes"]
        self.assertEqual((a["power"],b["power"],b["ranks"]),(0,2,[0,1,0,0]))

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

    def test_recruit_loot_and_slot_isolation(self):
        c=self.c
        c.run("enter")
        r=c.run("create",cls="shaman")
        self.assertEqual(r["party"]["heroes"][1]["gear"],[0,0])
        c.run("switch")
        c.change(gold=500)
        self.assertEqual(c.run("train",what="weapon")["reason"],"unequipped")
        self.assertFalse(c.run("equip",slot=0)["ok"])
        c.change(x=380,y=404)
        base=time.time()
        for i in range(2):
            for step in range(5):
                with patch("time.time",return_value=base+i*20+step):
                    r=c.run("hit",mob=0,skill=0)
                    if "drops" in r:
                        break
            with patch("time.time",return_value=base+i*20+step):
                self.assertEqual(r["drops"],[[i,1]])
                self.assertTrue(c.run("equip",slot=i)["ok"])
                self.assertFalse(c.run("equip",slot=i)["ok"])
        a,b=c.run("enter")["party"]["heroes"]
        self.assertEqual((a["gear"],a["kills"],b["gear"],b["kills"]),([1,0],0,[1,1],2))

    def test_all_tower_kits(self):
        self.assertEqual(len(ow.CLASSES),19)
        for cls in ow.CLASSES:
            for slot in range(4):
                with self.subTest(cls=cls,slot=slot):
                    p=ow.initial(dict(cls=cls,level=12),100)
                    h=p["heroes"][0]
                    h.update(ranks=[4]*4)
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
        self.assertEqual(p["heroes"][1]["levels"],[1,0,0,0])
        self.assertEqual(c.run("hit",skill=2)["reason"],"level")
        self.assertGreater(p["heroes"][0]["ready"][0],0)

    @patch.object(ow,"patrol")
    def test_totems_and_visibility(self, _patrol):
        # Keep the target stationary to isolate healing from incoming slime hits.
        c,watch=self.c,Client(202)
        watch.run("enter")
        c.run("enter")
        heroes=c.run("create",cls="shaman")["party"]["heroes"]
        heroes[1].update(level=6,hp=50)
        c.change(heroes=heroes,x=340,y=404,active=1)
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
            self.assertEqual(r["mobs"][0]["hp"],52-round(r["party"]["heroes"][1]["atk"]*.95*1.18))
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
        self.assertEqual(c.run("enter")["party"]["heroes"][0]["levels"],[3,1,1,2])
        self.assertEqual(c.run("train",what=0)["party"]["heroes"][0]["levels"],[4,1,1,2])

    def test_coop_and_reconnect(self):
        a,b=self.c,Client(202)
        for c in (a,b):
            c.run("enter")
            c.change(x=380,y=404)
        self.assertEqual(len(a.run("move",x=0,y=0)["others"]),1)
        dash=a.run("hit",mob=0,skill=1)
        self.assertTrue(dash["ok"])
        self.assertEqual(a.run("hit",mob=0,skill=1)["reason"],"cooldown")
        a.run("leave")
        won=b.run("hit",mob=0,skill=3)
        self.assertEqual(won["party"]["gold"],12)
        self.assertEqual(won["energy"]["value"],59)
        got=a.run("enter")
        self.assertEqual(got["party"]["gold"],12)
        self.assertAlmostEqual(got["party"]["x"],dash["party"]["x"])
        self.assertEqual(a.run("enter")["party"]["gold"],12)
        self.assertEqual(a.permit()["energy"]["value"],54)

    def test_cooldown_shared(self):
        c=self.c
        c.run("enter")
        c.run("create",cls="fairy")
        c.change(x=380,y=404)
        c.run("hit",mob=0,skill=1)
        r=c.run("switch")
        self.assertEqual(r["energy"]["value"],59)
        self.assertFalse(c.run("hit",mob=0,skill=1)["ok"])
        self.assertFalse(c.run("switch")["ok"])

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
            self.assertNotIn("101",json.dumps([e["detail"] for e in events]))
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
            self.assertEqual(c.run("hit",mob=0,skill=1)["reason"],"energy")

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
        self.assertEqual(c.run("hit",mob=0,skill=1)["energy"]["value"],59)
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
