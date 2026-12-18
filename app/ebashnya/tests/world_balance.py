"""Reproducible open-world sparring, no live database. Run from repository root."""
import csv
from pathlib import Path
import random
from statistics import mean, median
import sys
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"app"))
import open_world as ow
import world_combat as combat
from world_paths import PATHS


def spar(cls, route, level, count, seed):
    p=ow.initial(dict(cls=cls,level=level),100)
    h=p["heroes"][0]
    h.update(gear=[min(10,level//2)]*2, power=level, vitality=level, talent=0)
    # Identical legal point budgets. Give every skill one rank in turn.
    for i in range(min(17,level)):
        for j in range(4):
            k=(i+j)%4
            if combat.rank(h,k)<5 and h["level"]>=combat.KITS[cls]["skills"][k]["unlock"]:
                h["ranks"][k]+=1
                break
    if route:
        h.update(branch=route["id"],nodes=[min(3,max(0,level-1-3*j)) for j in range(3)])
    elif level>=2:
        h["spec"]="fury"
    s=ow.stats(h)
    h["hp"]=s["maxhp"]
    mobs={}
    for i in range(count):
        m=ow.spawn(i,(490+6*i,349,"rat","champion"))
        m.update(hp=1000000,maximum=1000000,born=str(i))
        mobs[i]=(str(i),m)
    total=0
    def hit(m,dmg,primary):
        nonlocal total
        total+=dmg
        return dmg
    rng=random.Random(seed)
    pressure=0
    recovered=0
    # 24 seconds with stationary training targets. Reset position after forced
    # movement. Sweep target HP to cover opening and execution passives.
    with patch.object(combat,"chance",lambda rate: rng.random()<rate):
        for frame in range(240):
            now=100+frame*.1
            p.update(x=480,y=349)
            for i,(_,m) in mobs.items():
                m.update(x=490+6*i,y=349,hp=1000000-frame*4100)
            b=combat.Battle(p,h,s,mobs,now,hit,ow.MAP)
            before=h["hp"]
            b.tick()
            if now>=p["next"]:
                for slot in (1,2,3,0):
                    if h["ready"][slot]>now or (slot and not combat.rank(h,slot-1)):
                        continue
                    a=combat.ability(h,slot)
                    if a.get("type") in ("heal","hot") and h["hp"]>.7*s["maxhp"]:
                        continue
                    b.cast(slot,mobs[0][1])
                    break
            recovered+=h["hp"]-before
            if frame%15==14 and mobs[0][1].get("stun",0)<now:
                damage,counter=combat.defend(p,h,mobs[0][1],max(1,12+level-2*(cls in ow.TANK)-h["gear"][1]//3),now)
                pressure+=damage
                h["hp"]=max(1,h["hp"]-damage)
                if counter:
                    b.counter(mobs[0][1],counter)
    # Losses measured against a fixed incoming workload. An immortal training
    # dummy is not an estimate of PvP win rate.
    baseline=90+level*13+6*h["gear"][1]
    return total/24,(s["maxhp"]+16*(12+level)-pressure+recovered)/baseline


def measure(level,seeds):
    rows=[]
    for cls in ow.CLASSES:
        for route in PATHS[cls] if cls in PATHS and level>=2 else [None]:
            scores=[]
            for n in (1,3):
                runs=[spar(cls,route,level,n,i) for i in range(seeds)]
                scores.extend(mean(x) for x in zip(*runs))
            rows.append([level,cls,route["id"] if route else "-",*scores])
    base=[row for row in rows if row[1] not in PATHS]
    ref=[median(r[i] for r in base) for i in (3,4,5)]
    for row in rows:
        solo,guard,group=[row[i]/v for i,v in zip((3,4,5),ref)]
        row.append(.50*solo+.25*group+.25*guard)
    return rows


if __name__=="__main__":
    writer=csv.writer(sys.stdout,lineterminator="\n")
    writer.writerow(["level","class","path","solo_dps","solo_guard","trio_dps","trio_guard","index"])
    for lv in [int(v) for v in sys.argv[1:]] or (1,2,3,4,5,6,7,8,9,10,15,20,24,50):
        for row in measure(lv,12):
            writer.writerow(row[:3]+[round(v,3) for v in row[3:]])
