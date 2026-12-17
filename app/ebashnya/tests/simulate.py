"""Synthetic session demand. No player telemetry, retention model or revenue forecast."""
import csv
import random
import sys
from pathlib import Path

MODELS = {"A":(30,120),"B":(60,120),"C":(120,120),"D":(100,60)}
# visits/day, desired minutes per visit, share of tower attempts, win rate, daily Stars limit, heroes
PROFILES = {
    "once": (1,20,.5,.75,0,1), "regular":(3,15,.5,.75,0,1), "active":(8,20,.5,.75,0,1),
    "tower":(4,20,1,.75,0,1), "world":(4,20,0,.75,0,1), "mixed":(4,20,.5,.75,0,1),
    "small":(4,20,.5,.75,2,1), "payer":(4,20,.5,.75,12,1),
    "dual":(4,20,.5,.75,0,2), "low_win":(4,20,.5,.35,0,1)
}
VARIANTS = {"base":(5,5,5,5), "weighted":(4,6,8,5), "bonus":(5,5,5,6)}
# Rewards are fixed proxies for comparing volume; real tower rewards scale with floor and equipment.
def run(days,model,profile,variant):
    rng=random.Random(995)
    cap,step=MODELS[model]
    normal,elite,boss,pack=VARIANTS[variant]
    visits,minutes,tower,win,budget,heroes=PROFILES[profile]
    energy,at,reserve,spent=cap,0,0,0
    floors=kills=gold=lost=seconds=wait=fights=tower_fights=materials=0
    xp=[0,0]
    def refill(now):
        nonlocal at,energy,lost
        n=(now-at)//step
        lost+=max(0,n+energy-cap)
        energy=min(cap,energy+n)
        at=now if energy==cap else at+n*step
    for day in range(days):
        stars=budget
        for session in range(visits):
            now=day*86400+session*86400//visits
            end=now+minutes*60
            while now+30<=end:
                refill(now)
                climb=rng.random()<tower
                floor=51+floors
                price=(boss if floor%50==0 else elite if floor%10==0 else normal) if climb else rng.choices([1,3,5,10],[70,20,8,2])[0]
                while energy+reserve<price and stars:
                    reserve+=pack
                    stars-=1
                    spent+=1
                while energy+reserve<price and now+30<=end:
                    delay=min(end-now,at+step-now)
                    now+=delay
                    wait+=delay
                    refill(now)
                if now+30>end:
                    break
                reserve-=max(0,price-energy)
                energy=max(0,energy-price)
                seconds+=30
                now+=30
                fights+=1
                tower_fights+=int(climb)
                if rng.random()<win:
                    floors+=int(climb)
                    kills+=int(not climb)
                    materials+=int(not climb)
                    gold+=100 if climb else 12
                    xp[0 if climb else kills%heroes]+=60 if climb else 12
    refill(days*86400)
    return dict(model=model,variant=variant,profile=profile,days=days,fights=fights,tower_attempts=tower_fights,
                floors=floors,mobs=kills,gold_proxy=gold,xp1=xp[0],xp2=xp[1],active_min=round(seconds/60,1),
                blocked_min=round(wait/60,1),lost_ticks=lost,stars=spent,materials=materials)

if __name__=="__main__":
    rows=[]
    for days in (1,7,30):
        for model in MODELS:
            for variant in VARIANTS:
                baseline=run(days,model,"mixed",variant)
                for profile in PROFILES:
                    r=run(days,model,profile,variant)
                    r["extra_vs_mixed"]=r["fights"]-baseline["fights"]
                    rows.append(r)
    with Path(sys.argv[1] if len(sys.argv)>1 else "energy-synthetic.csv").open("w",encoding="utf-8",newline="") as f:
        writer=csv.DictWriter(f,fieldnames=rows[0].keys())
        writer.writeheader()
        writer.writerows(rows)
