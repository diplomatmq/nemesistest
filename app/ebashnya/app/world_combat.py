"""Tower skills in the shared world. Only the server selects ranks, targets and damage."""
import json
import math
import secrets
from pathlib import Path

from energy import check
import world_regions as regions
from world_paths import bonuses

KITS = json.loads(Path(__file__).with_name("world_skills.json").read_text(encoding="utf-8"))
# World-only tuning at level 1, 10 (three skills) and 20 (full kit).
# Interpolate so a level never causes a sudden power spike. Tower stats are untouched.
POWER_CURVE = {
    "knight": (1.16,1.24,1.44), "duelist": (.80,.89,.87),
    "berserker": (1,.80,.92), "mage": (1.16,1.18,1.16),
    "necro": (1,.70,.74), "ranger": (1.06,1.08,1.15),
    "paladin": (1.34,1.46,1.89), "assassin": (.78,1.02,1.10),
    "monk": (1.07,1.00,1.08), "shaman": (.88,.60,.65),
    "gunner": (1.11,1.10,1.09), "orc": (1.02,.97,.99),
    "vampire": (.86,.78,.98), "gladiator": (.86,.96,.96),
    "samurai": (.90,.95,.95), "executioner": (.90,.80,.80),
    "pistoleer": (.96,1,1), "candle": (.97,.96,1), "fairy": (1.14,1.32,1.53)
}


EARLY_POWER = {"berserker":.78, "vampire":.73, "paladin":1.31, "duelist":.88,
               "gunner":1.17, "ranger":1.08, "orc":.92, "necro":.81, "shaman":.62, "candle":.925}


def power_factor(cls,lv):
    a,b,c = POWER_CURVE[cls]
    # Before the third skill, some kits get their major damage or healing
    # effects sooner than others. Smooth the early adjustment on both sides.
    early = EARLY_POWER.get(cls)
    if early and lv<10:
        if lv<5:
            return a+(early-a)*(lv-1)/4
        return early+(b-early)*(lv-5)/5
    return a+(b-a)*(lv-1)/9 if lv<10 else b+(c-b)*min(1,(lv-10)/10)


TANK = {"knight","paladin","orc","monk"}


def power_table(cls):
    # Interpolate attack itself between reference builds, never a diminishing
    # multiplier on the player's level. Gaining a level without spending any
    # points must not lower attack. The reference build puts half the stat
    # points into power and upgrades its weapon every other level.
    base = 9 if cls in TANK else 12
    table = []
    left, low = 0, 0
    for level in range(1,21):
        right = base + 2*level + 3*(level//2)
        high = max(low,right*power_factor(cls,level))
        table.extend(low+(high-low)*(x-left)/(right-left) for x in range(left,right))
        left, low = right, high
    return table


POWER_TABLE = {cls:power_table(cls) for cls in KITS}
DRAIN_CAP = .055
SELF = {"buff", "shield", "heal", "hot", "totem", "summon", "aura", "fbloom"}


def rank(h, i):
    skill = KITS[h["cls"]]["skills"][i]
    if h["level"] < skill["unlock"]:
        return 0
    base = h.get("tower", {}).get("skills", {}).get(skill["id"], 0)
    return min(5, max(int(i < 3), base) + h["ranks"][i])


def ability(h, slot):
    kit = KITS[h["cls"]]
    mods = bonuses(h)
    if not slot:
        return dict(id="basic", type="basic", mult=1, cd=.52/kit["aps"],
                    proj=kit.get("proj"), reach=46+kit["range"]+mods.get("range",0))
    skill = kit["skills"][slot-1]
    level = rank(h, slot-1)
    if not level or slot == 4:
        return None
    a = dict(skill["levels"][level-1], id=skill["id"])
    if a["type"] in SELF:
        reach = 0
    elif a.get("k") in ("cres", "wave") or a["type"] == "aoe":
        reach = a["r"]+12
    elif a["type"] == "strike" or a["type"] == "multi" or a.get("k") == "flurry":
        reach = 46
    else:
        reach = 46+max(54, kit["range"])
    if a["type"] in ("volley","proj"):
        reach += mods.get("range",0)
    if "mult" in a:
        a["mult"] *= 1+mods.get(("","first","second","third")[slot],0)
    if a["type"]=="aura":
        a["r"] += mods.get("aura_size",0)
        a["dps"] *= 1+mods.get("aura",0)
    if a["type"]=="summon":
        a["dur"] += mods.get("pet_time",0)
        a["pow"] *= 1+mods.get("summon",0)
    if a["id"]=="warcry":
        a["dur"] += mods.get("war_time",0)
        a["atk"] += mods.get("war_atk",0)
    if a["id"]=="riposte":
        a["dur"] += mods.get("parry_time",0)
    if a["id"]=="lunge" and mods.get("lunge_dot"):
        a["dot"]=mods["lunge_dot"]
    if a["id"]=="grenade":
        a["splash"] += mods.get("blast",0)
        a["burn"]=mods.get("burn",0)
    if "stun" in a:
        a["stun"] += mods.get("stun",0)
    if a["type"]=="shield":
        a["pct"] *= 1+mods.get("shield",0)
    return dict(a, reach=reach)


def training(h):
    return dict(levels=[rank(h,i) for i in range(4)],
                ranges=[(ability(h,i) or {}).get("reach") for i in range(4)])


def attributes(h, hp, atk):
    c, r = h["cls"], rank(h,3)
    hp *= 1 + r*{"orc":.06, "paladin":.05, "knight":.04}.get(c,0)
    table = POWER_TABLE[c]
    atk = table[atk] if atk<len(table) else atk*POWER_CURVE[c][-1]
    atk *= 1 + r*{"mage":.04, "ranger":.04, "gunner":.05, "vampire":.03,
                  "gladiator":.04, "executioner":.02, "pistoleer":.04, "candle":.03}.get(c,0)
    return round(hp), round(atk)


def dist(a,b):
    return math.hypot(a["x"]-b["x"], a["y"]-b["y"])


def chance(rate):
    return rate > 0 and secrets.randbelow(10000) < rate*10000


def active(p, now):
    return [e for e in p.get("effects",[]) if e["end"]>now]


def clear(p):
    for k in ("effects","cast","attack_at","combo","riposte","harvest","block","stance"):
        p.pop(k,None)


def defend(p,h,m,damage,now):
    c, r = h["cls"], rank(h,3)
    defense = r*{"orc":.04,"knight":.06}.get(c,0)
    evade = .03*r if c=="fairy" else 0
    mods=bonuses(h)
    defense += mods.get("defense",0)
    evade += mods.get("evade",0)
    reflect = mods.get("reflect",0)
    counter = mods.get("counter",0)
    for e in active(p,now):
        defense += e.get("def",0)
        evade += e.get("evade",0)
        reflect += e.get("reflect",0)
        counter += e.get("counter",0)
        if e.get("sticky"):
            m["slow"] = now+2
    if chance(evade):
        if c=="fairy":
            p["riposte"] = True
        return 0, {"mult":counter} if counter else None
    damage = max(1,round(damage/(1+defense)))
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
        self.mods = bonuses(h)
        self.mobs = [m for _,m in mobs.values() if m["hp"]]
        self.buffs = active(p,now)
        self.totems = [e for e in self.buffs if e.get("tk")]
        self.dmg = 0

    def around(self, pos, radius):
        return sorted((m for m in self.mobs if m["hp"] and dist(pos,m)<=radius),
                      key=lambda m:dist(pos,m))

    def heal(self, amount):
        self.h["hp"] = min(self.s["maxhp"], self.h["hp"]+round(amount*(1+self.mods.get("healing",0))))

    def bonus(self,key):
        return sum(e.get(key,0) for e in self.buffs)

    def counter(self,m,reply):
        self.deal(m,reply.get("mult",0),reply)

    def deal(self, m, mult, a, primary=False):
        if not m["hp"]:
            return
        p,h,r,c,t = self.p,self.h,self.r,self.c,self.now
        boost = self.bonus("atk") + .18*(h["spec"]=="fury")
        missing = 1-h["hp"]/self.s["maxhp"]
        if self.mods:
            if a.get("type")=="basic":
                boost += self.mods.get("basic",0)
            if m["hp"]<m["maximum"]*.4:
                boost += self.mods.get("finish",0)
            if m["hp"]>m["maximum"]*.7:
                boost += self.mods.get("opening",0)
            if missing>.5:
                boost += self.mods.get("wounded",0)
            if dist(p,m)>=60:
                boost += self.mods.get("far",0)
            if self.mods.get("single") and len(self.around(p,60))==1:
                boost += self.mods["single"]
        if c=="shaman":
            boost += r*.05*len(self.totems)
        if c=="berserker":
            boost += r*.25*missing
        if c=="candle":
            boost += r*.08*missing
        if c=="executioner" and t<p.get("combat_until",0):
            boost += r*.01*p.get("harvest",0)
        if m["kind"]!="mob":
            boost += r*{"mage":.03,"samurai":.02}.get(c,0)
        if c=="assassin" and m["hp"]<m["maximum"]*.4:
            boost += r*.12
        if c=="necro" and a.get("ally"):
            boost += r*.12
        if a.get("exec",0)*m["maximum"]>m["hp"]:
            mult *= 2
        if m.get("marked",0)>t:
            mult *= 1+m["vmark"]
        if primary and a.get("type")=="basic" and c=="monk" and (p.get("combo",0)+1)%4==0:
            mult *= 1+.35*r+self.mods.get("combo",0)
        rate = self.kit["crit"]*.01+r*{"duelist":.03,"ranger":.02,"samurai":.02}.get(c,0)
        rate += self.mods.get("crit",0)
        flutter = primary and p.get("riposte")
        if flutter or a.get("crit") or a.get("k")=="iai" or chance(rate):
            mult *= 1.5+r*{"duelist":.08,"gunner":.10,"samurai":.06,"pistoleer":.08}.get(c,0)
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
        if t>=p.get("combat_until",0):
            p["harvest"] = 0
        p["combat_until"] = t+8
        drain = a.get("drain",0)+self.bonus("lifesteal")+r*{"vampire":.012,"necro":.02}.get(c,0)
        if a.get("tk"):
            drain += sum(e["pct"] for e in self.totems if e["tk"]=="life")
        if a.get("ally"):
            drain += self.mods.get("pet_drain",0)
        if "reach" in a:
            drain += self.mods.get("drain",0)
        if a.get("ally")=="bat":
            drain += .18
        if drain:
            # All hits in an area and all summons share one recovery budget.
            # Keep it on the hero so switching characters cannot refresh it.
            if t>=h.get("drain_end",0):
                h.update(drain_end=t+1,drain_left=max(1,round(DRAIN_CAP*self.s["maxhp"])))
            life=min(h["drain_left"],max(1,round(drain*dealt)))
            h["drain_left"]-=life
            self.heal(life)
        if not m["hp"]:
            if "kill_heal" in self.mods:
                self.heal(self.mods["kill_heal"]*self.s["maxhp"])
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
        if stun:
            m["stun"] = max(m.get("stun",0),t+stun)
            m.pop("wind",None)
            if a.get("sleep"):
                m["slow"] = m["stun"]+2
        if a.get("push") or a.get("k") in ("wave","cres"):
            self.displace(m,p,-22)
        poison = a.get("dot") or a.get("burn") or (.2 if a.get("bleed") else 0)
        if a.get("type")=="basic":
            poison = self.bonus("venom")*(1+self.mods.get("venom",0))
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
        check(type(slot) is int and 0<=slot<=3)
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
        p.update(next=t+.32,attack_at=t,cast=dict(id=a["id"],x=target["x"],y=target["y"]))
        speed = self.bonus("aps")+self.mods.get("speed",0)+(.03*self.r if self.c=="gladiator" else 0)
        h["ready"][slot] = t+a["cd"]/(1 if slot else 1+speed)
        kind,k = a["type"],a.get("k")
        if kind=="heal":
            self.heal(self.s["maxhp"]*a["pct"])
        elif kind=="totem":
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
        elif kind=="basic" and (self.kit.get("cleave") or self.mods.get("cleave")):
            other = self.around(p,36)
        if kind=="dash" or k=="iai":
            gap = dist(p,target)
            self.displace(p,target,max(0,gap+(12 if a.get("behind") or k=="iai" else -14)))
        if kind=="multi" or k=="flurry" or a["id"]=="pg_twin":
            mult *= a["n"]
        self.deal(target,mult,a,True)
        scale = .6 if k=="iai" else 1
        if kind=="basic":
            scale = self.kit.get("cleave",0)+self.mods.get("cleave",0)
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
            e["tick"] = max(t+.25,e["tick"]+1)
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
            elif kind=="summon" or e.get("tk")=="thunder":
                pool = self.around(p if kind=="summon" else e,100)
                if pool:
                    m = pool[0]
                    self.deal(m,e["pow"]*e["n"] if kind=="summon" else e["mult"],e)
                    e.update(zap=t,tx=m["x"],ty=m["y"])
                else:
                    e["tick"] = t+.25
        if p.get("effects"):
            p["effects"] = active(p,t)
