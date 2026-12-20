"""One authoritative Tower save. Only the server can exchange the active and reserve slots."""
import atexit
import json
from pathlib import Path
import secrets
import subprocess
import threading
import time

from energy import check, dump
import world_combat as combat

FIELDS=("cls","skills","path","level","xp","inv","eq","uid","hpAfter")
_worker=None
_lock=threading.Lock()


@atexit.register
def shutdown():
    if _worker and _worker.poll() is None:
        _worker.kill()
        _worker.wait()
        _worker.stdin.close()
        _worker.stdout.close()


def logic(hero, **args):
    global _worker
    with _lock:
        if not _worker or _worker.poll() is not None:
            _worker=subprocess.Popen(["node",str(Path(__file__).with_name("world_tower.cjs"))],
                stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,encoding="utf-8",
                creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
        proc=_worker
        watchdog=threading.Timer(5,proc.kill)
        watchdog.start()
        try:
            proc.stdin.write(dump(dict(args,hero={k:hero.get(k) for k in FIELDS},seed=secrets.randbits(32)))+"\n")
            proc.stdin.flush()
            result=json.loads(proc.stdout.readline())
        finally:
            watchdog.cancel()
    if "error" in result:
        check(result["error"] in ("empty","level","path","points","unequipped","maxed"),"engine")
        check(False,result["error"])
    return result


def profile(sv,index):
    return sv if sv.get("owSlot",0)==index else sv["owReserve"]


def bind(p,sv,index,**args):
    rec=profile(sv,index)
    h=p["heroes"][index]
    r=logic(rec,**args)
    rec.update(r["update"])
    if h["cls"]!=rec["cls"]:
        combat.clear(p)
        h.update(ready=[0]*5,opening_shield=0)
    old=h.get("sheet",{}).get("maxhp")
    h.update(r["profile"])
    if old!=h["sheet"]["maxhp"]:
        h["opening_shield"]=min(h.get("opening_shield",0),round(h["sheet"]["maxhp"]*h["sheet"]["px"].get("startShield",0)/100))
    h["ready"].extend([0]*max(0,5+len(h["extra"])-len(h["ready"])))
    if not h["dead"]:
        h["hp"]=min(h["sheet"]["maxhp"],h["hp"] if old or h["losses"] or h["kills"] else h["sheet"]["maxhp"])
    for k in ("nodes","pack","tower","power","vitality","points","ranks","spec"):
        h.pop(k,None)
    return r


def migrate(p,sv):
    # v454 tracked two different XP curves. Keep the higher primary level
    # and carry over world XP, earned gold, base ranks and owned gear once.
    if not sv.get("owRev"):
        sv["gold"]=sv.get("gold",0)+p.get("gold",0)
        sv["owSlot"]=0
    for i,h in enumerate(p["heroes"]):
        fresh=i==1 and not sv.get("owReserve")
        if fresh:
            sv["owReserve"]=dict(cls=h["cls"],level=h["level"],xp=0,inv=[],eq={},skills={},uid=1,path=None,hpAfter=None)
        rec=profile(sv,i)
        if fresh or not sv.get("owRev"):
            rec["level"]=max(rec["level"],h["level"])
            rec.setdefault("xp",0)
            rec.setdefault("skills",{})
            rec.setdefault("eq",{})
            rec.setdefault("inv",[])
            if h["cls"]==rec["cls"]:
                for s,n in zip(combat.KITS[h["cls"]]["skills"],h.get("ranks",[])):
                    if n and rec["level"]>=s["unlock"]:
                        rank=rec["skills"].get(s["id"],0)
                        rec["skills"][s["id"]]=rank+min(n,5-rank,max(0,rec["level"]-sum(rec["skills"].values())))
                if h.get("branch") and not rec.get("path") and rec["level"]>=10:
                    rec["path"]=h["branch"]
            bind(p,sv,i,xp=h.get("xp",0),legacy=h.get("nodes",[]) if rec.get("path")==h.get("branch") else [])
            for j,slot in enumerate(("weapon","armor")):
                worn=h.get("legacyGear",[0,0])[j]
                tier=max(worn,h.get("legacyPack",[0,0])[j])
                if tier and (i or tier>1):
                    r=bind(p,sv,i,drop=dict(level=rec["level"],slot=slot,rarity=min(4,tier//2)))
                    if worn and r["found"] and not rec["eq"].get(slot):
                        rec["eq"][slot]=r["found"]["uid"]
            h.pop("legacyGear",None)
            h.pop("legacyPack",None)
        bind(p,sv,i)
    p["gold"]=sv.get("gold",0)


def initialize(p,sv):
    for h in p["heroes"]:
        if "sheet" not in h:
            h.update(legacyGear=h["gear"],legacyPack=h.get("pack",[0,0]))
    migrate(p,sv)
    # The Tower is authoritative on entry, including parties saved before v458.
    if p["active"]!=sv.get("owSlot",0):
        combat.clear(p)
        p["active"]=sv.get("owSlot",0)


def swap(sv):
    other=sv.get("owReserve")
    check(other,"class")
    sv["owReserve"]={k:sv.get(k) for k in FIELDS}
    sv.update(other)
    sv["owSlot"]=1-sv.get("owSlot",0)


def store(db,uid,sv,out):
    stamp=int(time.time()*1000)
    sv.update(owRev=sv.get("owRev",0)+1,savedAt=stamp)
    db.execute("UPDATE saves SET data=?,ts=? WHERE uid=?",(dump(sv),stamp,uid))
    snapshot(sv,out)


def snapshot(sv,out):
    out["sync"]={k:sv.get(k) for k in (*FIELDS,"gold","owReserve","owSlot","owRev","savedAt")}


def valid(data,old):
    return (data.get("owRev",0)==old.get("owRev",0) and
            data.get("owSlot",0)==old.get("owSlot",0) and
            data.get("owReserve")==old.get("owReserve") and
            (not old.get("owSlot") or data.get("cls")==old.get("cls")) and
            (not old.get("owReserve") or data.get("cls")!=old["owReserve"]["cls"]))


def reclass(server,uid,sv,p,key,now,index,price):
    check(type(index) is int and 0<=index<len(p["heroes"]),"class")
    check(isinstance(key,str) and key in combat.KITS and
          key not in [h["cls"] for h in p["heroes"]],"class")
    check(not p["heroes"][index]["dead"] and now>=p.get("combat_until",0) and not p.get("effects"),"combat")
    check(not server.cls_locked() or uid in server.ADMIN_IDS,"cls_lock")
    # The Tower and the world share one free main-class change. Companion
    # changes never consume this allowance. Check the quoted price in the write.
    db=server.db
    normal=server.PRICE["class"]
    check(type(price) is int and (price==normal or (index==0 and price==0)),"price")
    if index==0:
        changed=db.execute("""UPDATE players SET stars=stars-?,class_changes=COALESCE(class_changes,0)+1
                            WHERE id=? AND stars>=? AND
                            CASE WHEN COALESCE(class_changes,0)=0 THEN 0 ELSE ? END=?""",
                           (price,uid,price,normal,price)).rowcount
        if not changed:
            check(price==(0 if server._stars_state(uid)["class_free"] else normal),"price")
            check(False,"balance")
    else:
        check(db.execute("UPDATE players SET stars=stars-? WHERE id=? AND stars>=?",(price,uid,price)).rowcount==1,"balance")
    db.execute("INSERT INTO star_ledger(uid,delta,what,n,ts) VALUES(?,?,?,?,?)",
               (uid,-price,"companion" if index else "class",1,now))
    profile(sv,index).update(cls=key,skills={},path=None)
    bind(p,sv,index)
