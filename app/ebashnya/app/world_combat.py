"""Tower skills in the shared world. Only the server selects ranks, targets and damage."""
import json
import math
import secrets
from pathlib import Path

from energy import check
import world_regions as regions


KITS = json.loads(Path(__file__).with_name("world_skills.json").read_text(encoding="utf-8"))
DRAIN_CAP = .055
SELF = {"buff", "shield", "heal", "hot", "totem", "summon", "aura", "fbloom"}


def rank(h,i):
    return h["levels"][i]


def ability(h,slot):
    kit=KITS[h["cls"]]
    if slot==0:
        return dict(id="basic",type="basic",mult=1,cd=1/h["sheet"]["aps"],proj=kit.get("proj"),reach=46+kit["range"])
    if slot==4 or slot<0 or slot>=5+len(h["extra"]):
        return None
    key=kit["skills"][slot-1]["id"] if slot<=3 else h["extra"][slot-5]
    if key not in h["spells"]:
        return None
    a=h["spells"][key].copy()
    k=a.get("k")
    if a["type"]=="ult":
        u=a["kind"]
        if u=="army":
            a.update(type="summon",ally="skel")
        elif u=="oath":
            a.update(type="buff",reflect=a["cut"]*a["refl"]/(1-a["cut"]))
        elif u=="fury":
            a.update(type="buff",lifesteal=a["ls"])
        elif u=="shcircle":
            a.update(type="circle")
        elif u=="verdict":
            a.update(type="mark")
        elif u=="headshot":
            a.update(type="proj",proj="bullet")
        elif u in ("kseven","kmoonrain","kraijin"):
            a.update(type="multi",n={"kseven":8.5,"kmoonrain":12,"kraijin":8}[u])
        else:
            a.update(type="aoe",r=100,ticks=a.get("waves",2 if u=="shadows" else 1))
            if u=="plague":
                a.update(mult=a["dps"],dot=a["dps"],dotDur=a["dur"]-1)
            if u=="mzero":
                a.update(stun=a["dur"])
            if u=="kbloodmoon":
                a.update(bleed=1,drain=.12)
    if a["type"]=="cdouble":
        a.update(type="summon",ally="wax",pow=a["atk"])
    if a["type"]=="meteor":
        a.update(k="comet")
    if k=="god":
        a.update(type="multi")
    if k in ("flame","mwave"):
        a.update(type="aoe",r=a.get("r",65))
    if a["type"] in SELF or a["type"] in ("circle","totem2"):
        reach=0
    elif a["type"]=="aoe" or k in ("wave","cres"):
        reach=a["r"]+12
    elif a["type"] in ("strike","multi") or k=="flurry":
        reach=46
    else:
        reach=46+max(54,kit["range"])
    return dict(a,reach=reach)


def training(h):
    return dict(levels=[rank(h,i) for i in range(4)],
                ranges=[(ability(h,i) or {}).get("reach") for i in range(5+len(h.get("extra",[])))])


def dist(a,b):
    return math.hypot(a["x"]-b["x"], a["y"]-b["y"])


def chance(rate):
    return rate > 0 and secrets.randbelow(10000) < rate*10000


def active(p, now):
    return [e for e in p.get("effects",[]) if e["end"]>now]


def clear(p):
    for k in ("effects","cast","attack_at","combo","riposte","harvest","block","stance"):
        p.pop(k,None)


def begin(p,h,now):
    if now>=p.get("combat_until",0):
        shield=h["sheet"]["px"].get("startShield",0)
        if shield:
            h.update(opening_shield=round(h["sheet"]["maxhp"]*shield/100),shield_end=now+60)
        p["harvest"]=0
    p["combat_until"]=now+8


def defend(p,h,m,damage,now):
    begin(p,h,now)
    px=h["sheet"]["px"]
    defense=0
    evade=px.get("eva",0)/100
    reflect=px.get("thorns",0)/100
    counter=0
    for e in active(p,now):
        if e.get("invincible"):
            return 0,None
        damage=round(damage*(1-e.get("cut",0)))
        defense += e.get("def",0)
        evade += e.get("evade",0)
        reflect += e.get("reflect",0)
        counter += e.get("counter",0)
        if e.get("sticky"):
            m["slow"] = now+2
    if chance(evade):
        if px.get("dodgeCrit"):
            p["riposte"] = True
        return 0, {"mult":counter} if counter else None
    damage = max(1,round(damage/(1+defense)))
    if h.get("shield_end",0)>now:
        blocked=min(damage,h["opening_shield"])
        h["opening_shield"]-=blocked
        damage-=blocked
    for e in active(p,now):
        absorbed = min(damage,e.get("shield",0))
        if absorbed:
            e["shield"] -= absorbed
            damage -= absorbed
    return damage, {"reflected":damage*reflect} if damage and reflect else None


class Battle:
    """One request. The hit callback owns encounter billing, persistence and rewards."""
    def __init__(self, p, h, stats, mobs, now, hit, home):
        self.p, self.h, self.s, self.now = p, h, stats, now
        self.hit, self.home = hit, home
        self.c, self.r = h["cls"], rank(h,3)
        self.kit = KITS[self.c]
        self.px = stats["px"]
        self.mobs = [m for _,m in mobs.values() if m["hp"]]
        self.buffs = active(p,now)
        self.totems = [e for e in self.buffs if e.get("tk")]
        self.dmg = 0

    def around(self, pos, radius):
        return sorted((m for m in self.mobs if m["hp"] and dist(pos,m)<=radius),
                      key=lambda m:dist(pos,m))

    def heal(self, amount):
        self.h["hp"] = min(self.s["maxhp"], self.h["hp"]+round(amount*(1+self.px.get("healing",0)/100)))

    def bonus(self,key):
        return sum(e.get(key,0) for e in self.buffs)

    def counter(self,m,reply):
        self.deal(m,reply.get("mult",0),reply)

    def deal(self, m, mult, a, primary=False):
        if not m["hp"]:
            return
        p,h,r,c,t = self.p,self.h,self.r,self.c,self.now
        boost=self.bonus("atk")
        missing=1-h["hp"]/self.s["maxhp"]
        px=self.px
        if a.get("ally") or a.get("tk"):
            boost+=px.get("summonDmg",0)/100
        if a.get("tk"):
            mult*=1+3*px.get("shFast",0)/800+px.get("shWood",0)/100
            boost+=px.get("totemDmg",0)/100
        if a.get("type") not in ("basic",None) and not a.get("ally") and not a.get("tk"):
            boost+=px.get("skillDmg",0)/100
        if a.get("type") in ("aoe","aura") or a.get("splash"):
            boost+=px.get("aoeDmg",0)/100
        if a.get("type")=="dash" and a.get("behind"):
            boost+=px.get("backstab",0)/100
        if m["sprite"] in ("skeleton","ghost","lich"):
            boost+=px.get("undeadDmg",0)/100
        if c=="shaman":
            boost += r*.05*len(self.totems)
        if c=="berserker":
            mult *= 1+r*.25*missing
        if c=="executioner" and t<p.get("combat_until",0):
            boost += r*.01*p.get("harvest",0)
        if c=="assassin" and m["hp"]<m["maximum"]*.4:
            mult *= 1+r*.12
        if a.get("exec",0)*m["maximum"]>m["hp"]:
            mult *= 1.5 if m["kind"] in ("lord","guardian","mini") else 2
        if c=="necro" and a.get("ally"):
            mult*=1+.12*r
        if m.get("marked",0)>t:
            mult *= 1+m["vmark"]
        if primary and a.get("type")=="basic" and c=="monk" and (p.get("combo",0)+1)%4==0:
            mult *= 1+.35*r
        rate=self.s["crit"]*.01
        if m.get("stun",0)>t:
            rate+=px.get("critStun",0)*.01
        if missing>.5:
            boost+=px.get("lowHp",0)*.01
        if px.get("deathMark") and m.get("mark_until",0)>t:
            boost+=px["deathMark"]*.01
        if px.get("deathMark"):
            m["mark_until"]=t+5
        if a.get("proj") in ("arcane","lightning","energy","nightdust","petal") or a.get("type")=="mage":
            boost+=px.get("magicDmg",0)*.01
        if m["kind"]!="mob":
            boost+=px.get("bossDmg",0)*.01
        if a.get("type")=="basic":
            boost+=px.get("basic",0)*.01
        flutter = primary and p.get("riposte")
        if flutter or a.get("crit") or a.get("k")=="iai" or chance(rate):
            mult *= self.s["cdmg"]/100
        if flutter:
            mult *= 1.5
        dmg = max(1,round(a.get("reflected",self.s["atk"]*mult*(1+boost))))
        dealt = self.hit(m,dmg,primary)
        if not dealt:
            return
        if primary:
            self.dmg = dealt
            p.pop("riposte",None)
            if a.get("type")=="basic":
                p["combo"] = p.get("combo",0)+1
        begin(p,h,t)
        drain = a.get("drain",0)+self.bonus("lifesteal")+r*{"vampire":.012,"necro":.02}.get(c,0)
        if a.get("tk"):
            drain += sum(e["pct"]+.1*px.get("shRoots",0) for e in self.totems if e["tk"]=="life")
        if a.get("ally")=="bat":
            drain += .18
        drain+=px.get("ls",0)/100
        if drain:
            # All hits in an area and all summons share one recovery budget.
            # Keep it on the hero so switching characters cannot refresh it.
            if t>=h.get("drain_end",0):
                h.update(drain_end=t+1,drain_left=max(1,round(DRAIN_CAP*self.s["maxhp"])))
            life=min(h["drain_left"],max(1,round(drain*dealt)))
            h["drain_left"]-=life
            self.heal(life)
        if not m["hp"]:
            if px.get("killHeal"):
                self.heal(px["killHeal"]*.01*self.s["maxhp"])
            if px.get("dashReset") and a.get("type")=="dash":
                h["ready"][1]=0
            if c=="executioner":
                p["harvest"] = min(10,p["harvest"]+1)
            if c=="paladin":
                self.heal(.02*r*self.s["maxhp"])
            if m.get("marked",0)>t and m.get("judge")==p["mark"]:
                self.heal(.05*self.s["maxhp"])
            return
        if a.get("vmark"):
            m.update(marked=t+6,vmark=a["vmark"],judge=p["mark"])
        stun = a.get("stun",a.get("sleep",0))
        if stun and m["kind"]!="lord":
            m["stun"] = max(m.get("stun",0),t+stun)
            m.pop("wind",None)
            if a.get("sleep"):
                m["slow"] = m["stun"]+2
        if m["kind"]!="lord" and (a.get("push") or a.get("k") in ("wave","cres")):
            self.displace(m,p,-22)
        poison = a.get("dot") or a.get("burn") or (.2 if a.get("bleed") else 0)
        if a.get("type")=="basic":
            poison = self.bonus("venom")
            if chance(px.get("stunHit",0)/100) and m["kind"]!="lord":
                m["stun"]=max(t+.5,m.get("stun",0))
            if chance(px.get("slowHit",0)/100):
                m["slow"]=t+2
            if chance((px.get("poisonHit",0)+px.get("burn",0)+px.get("bleed",0))/100):
                poison=max(poison,.2)
        if poison:
            self.add(dict(id="dot:"+m["born"],type="dot",dur=a.get("dotDur",3),
                          born=m["born"],mult=poison), delay=1)

    def displace(self, obj, dest, length):
        d = max(.01,dist(dest,obj))
        regions.walk(obj,(dest["x"]-obj["x"])/d,(dest["y"]-obj["y"])/d,
                     length/regions.SPEED,self.home)

    def add(self,a,delay=.5,**kwargs):
        effects = self.p.setdefault("effects",[])
        effects[:] = [e for e in effects if e["id"]!=a["id"]]
        effects.append(dict(a,end=self.now+a["dur"],tick=self.now+delay,**kwargs))

    def cast(self,slot,target):
        p,h,t = self.p,self.h,self.now
        check(type(slot) is int and (0<=slot<=3 or 5<=slot<5+len(h.get("extra",[]))))
        a = ability(h,slot)
        check(a,"level")
        check(t>=max(p["next"],h["ready"][slot]),"cooldown")
        if a["reach"]:
            check(target is not None)
            check(target["hp"]>0,"gone")
            check(dist(p,target)<=a["reach"],"range")
            p["face"] = 1 if target["x"]>=p["x"] else -1
        else:
            target = p
        p.update(next=t+.32,attack_at=t,cast=dict(id=a["id"],n=a.get("n",1),x=target["x"],y=target["y"]))
        speed = self.bonus("aps")+(.03*self.r if self.c=="gladiator" else 0)
        h["ready"][slot] = t+a["cd"]/(1 if slot else 1+speed)
        kind,k = a["type"],a.get("k")
        if slot and self.px.get("skillShield"):
            self.add(dict(id="skillShield",type="shield",dur=5,shield=round(self.s["maxhp"]*self.px["skillShield"]/100)))
        if kind=="summon":
            a["n"]+=int(self.px.get("summonExtra",0))
            a["dur"]*=1+self.px.get("summonDur",0)/100
        if a.get("inv"):
            self.add(dict(id="inv",type="buff",invincible=True,dur=a["inv"]))
        if kind=="circle":
            for i,skill in enumerate(self.kit["skills"][:3]):
                e=dict(h["spells"].get(skill["id"],skill["levels"][0]),id=skill["id"])
                for key in ("mult","atk","pct"):
                    if key in e:
                        e[key]*=a["pow"]
                self.add(e,x=p["x"]+22*(i-1),y=p["y"]+12)
        elif kind=="totem2":
            check(self.totems,"totem")
            if k=="storm":
                pool=self.around(p,115)
                check(pool,"range")
                for e in self.totems:
                    for i in range(3):
                        self.deal(pool[i%len(pool)],a["mult"],e)
            else:
                self.add(dict(a,type="shield",dur=5,shield=round(self.s["maxhp"]*a["pct"])))
                for e in self.totems:
                    e["end"]+=2
        elif kind=="mark":
            target.update(marked=t+a["dur"],vmark=a["share"],judge=p["mark"],_dirty=True)
        elif kind=="heal":
            self.heal(self.s["maxhp"]*a["pct"])
        elif kind=="totem":
            a["dur"]*=1+self.px.get("shWood",0)/100
            # Offset the three anchors so casting in place leaves all visible.
            anchor = dict(x=p["x"],y=p["y"])
            dx,dy = {"thunder":(22,0),"rage":(-22,0),"life":(0,20)}[a["tk"]]
            regions.walk(anchor,dx,dy,math.hypot(dx,dy)/regions.SPEED,self.home)
            self.add(a,**anchor)
        elif kind in ("buff","shield","hot","aura","summon"):
            if a.get("hpCost"):
                h["hp"] = max(1,h["hp"]-round(self.s["maxhp"]*a["hpCost"]))
            if kind=="shield":
                a["shield"] = round(self.s["maxhp"]*a["pct"])
            if a.get("slowAll"):
                for m in self.around(p,85):
                    m["slow"] = t+a["slowAll"]
            self.add(a,delay=1 if kind in ("hot","aura") else .5)
        elif kind=="fbloom":
            self.heal(self.s["maxhp"]*a["heal"])
            for m in self.around(p,a["r"]):
                self.deal(m,a["mult"],a)
        elif k=="comet":
            self.add(dict(a,dur=a["delay"]),delay=a["delay"],x=target["x"],y=target["y"])
        else:
            self.direct(a,target)
            if a.get("fin"):
                for m in self.around(p,100):
                    self.deal(m,a["fin"],dict(stun=.6))
            if a.get("heal"):
                self.heal(self.s["maxhp"]*a["heal"])
        return self.dmg

    def direct(self,a,target):
        kind,k,p = a["type"],a.get("k"),self.p
        mult = a["mult"]
        other = []
        if kind=="aoe" or k in ("cres","wave"):
            other = self.around(p,a["reach"])
            mult *= a.get("ticks",1)
        elif a.get("pierce") or k=="iai":
            dx,dy = target["x"]-p["x"],target["y"]-p["y"]
            length = max(.1,math.hypot(dx,dy))
            for m in self.around(p,length if k=="iai" else a["reach"]):
                x,y = m["x"]-p["x"],m["y"]-p["y"]
                if x*dx+y*dy>0 and abs(x*dy-y*dx)<=12*length:
                    other.append(m)
        elif kind=="volley" and a["id"]!="pg_twin":
            other = [m for m in self.around(p,a["reach"]) if m!=target][:a["n"]-1]
        elif a.get("splash") or kind=="fsleep":
            other = self.around(target,a.get("splash",a.get("r")))
        elif k=="flurry":
            other = self.around(target,30)
        elif kind=="basic" and (self.kit.get("cleave") or self.bonus("cleave")):
            other = self.around(p,36)
        if kind=="dash" or k=="iai":
            gap = dist(p,target)
            self.displace(p,target,max(0,gap+(12 if a.get("behind") or k=="iai" else -14)))
        if kind=="multi" or k=="flurry" or a["id"]=="pg_twin":
            mult *= a["n"]
        self.deal(target,mult,a,True)
        scale = .6 if k=="iai" else 1
        if kind=="basic":
            scale = self.kit.get("cleave",0)+self.bonus("cleave")
        for m in other:
            if m!=target:
                self.deal(m,mult*scale,a)
        if other:
            p["cast"]["extra"] = [[m["x"],m["y"]] for m in other if m!=target][:8]

    def tick(self):
        # Never backfill attacks for an offline owner. Periodic hits use server time.
        p,t = self.p,self.now
        for e in list(p.get("effects",[])):
            kind = e["type"]
            if e["end"]<t-1:
                continue
            if e.get("tk") and t>=e["end"] and self.r:
                for m in self.around(e,42):
                    self.deal(m,.6+.15*(self.r-1),e)
            if t<e["tick"] or e["tick"]>e["end"]:
                continue
            step=1/(1+self.px.get("shFast",0)/100) if e.get("tk") else 1
            e["tick"] = max(t+.25,e["tick"]+step)
            if kind=="hot":
                self.heal(self.s["maxhp"]*e["pct"]/e["dur"])
            elif kind=="aura":
                for m in self.around(p,e["r"]+12):
                    self.deal(m,e["dps"],e)
            elif kind=="dot":
                for m in self.mobs:
                    if m["born"]==e["born"]:
                        self.deal(m,e["mult"],e)
            elif e.get("k")=="comet":
                for m in self.around(e,e["r"]):
                    self.deal(m,e["mult"],e)
            elif kind=="summon" or e.get("tk")=="thunder" or (e.get("tk") and self.px.get("shAll")):
                pool = self.around(p if kind=="summon" else e,100)
                if pool:
                    m = pool[0]
                    if kind=="summon":
                        self.deal(m,e["pow"]*e["n"],e)
                    elif e["tk"]=="thunder":
                        self.deal(m,e["mult"],e)
                        chain=self.px.get("shChain",0)
                        if chain:
                            for other in pool[1:len(self.totems)]:
                                self.deal(other,e["mult"]*(.45+.15*(chain-1)),e)
                    else:
                        thunder=next((v["mult"] for v in self.totems if v["tk"]=="thunder"),.95)
                        self.deal(m,thunder*(.45+.15*(self.px["shAll"]-1)),e)
                        e["tick"]+=.5*step
                    e.update(zap=t,tx=m["x"],ty=m["y"])
                else:
                    e["tick"] = t+.25
        if p.get("effects"):
            p["effects"] = active(p,t)
