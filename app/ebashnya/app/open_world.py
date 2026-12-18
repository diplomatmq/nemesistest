"""Shared map. Commands run in one Mini App database transaction under db_lock."""
import json
import math
import secrets
import time
import world_regions as regions
import world_combat as combat
import world_paths as paths
from energy import Wallet, check, dump, Denied, operation

CLASSES = list(combat.KITS)
TANK = combat.TANK
BOOK = [
    ["Свиток зодчего", "Башня была маяком. На северном склоне ещё видны гнёзда для зеркал."],
    ["Чертёж ворот", "Ворота соединяли этажи с долиной. В их раму впаяно семь жил."],
    ["Сердце линзы", "Свет застывает в кристалле, если произнести имя города."],
    ["Печать", "Последняя смена закрыла проход изнутри. Никто не подписал приказ."],
    ["Карта глубин", "Под башней лежит вторая, перевёрнутая. Страж всё ещё ждёт смены."],
]
PROJECTS = [
    ["Портал семи жил", "Экспедиции в подземный архив у арки", [3, 2, 4, 0, 0]],
    ["Горн зодчих", "Закалка оружия у Мирона", [0, 4, 5, 2, 0]],
    ["Смена караула", "Клановый Страж на востоке", [2, 0, 3, 5, 1]],
    ["Обратная башня", "Последняя глава и тайник у дальней стены", [6, 1, 0, 2, 3]],
]
MAP = dict(width=960, height=720, blocks=[
    [340, 230, 78, 42, "house"], [546, 238, 70, 36, "forge"],
    [208, 342, 105, 88, "lake"], [625, 420, 116, 48, "wall"],
    [408, 532, 106, 52, "wall"], [750, 105, 81, 52, "wall"],
    [124, 165, 72, 39, "wall"], [800, 535, 84, 60, "lake"]],
    places=[
        [466, 308, "board", "Летопись Башни"], [411, 322, "elder", "Ивар"],
        [548, 306, "smith", "Мирон"], [468, 184, "gate", "Арка"],
        [178, 266, "cache", "Тайник"], [548, 596, "cache", "Тайник"],
        [854, 168, "vault", "Зеркальный зал"], [529, 365, "scribe", "Лира"]])
SPAWNS = [
    (380, 404, "slime", "mob"), (557, 401, "rat", "mob"), (654, 317, "skeleton", "mob"),
    (293, 260, "goblin", "mob"), (478, 480, "spider", "mob"), (312, 511, "orc", "champion"),
    (228, 129, "cultist", "champion"), (612, 160, "ghost", "champion"),
    (125, 502, "golem", "mini"), (732, 586, "sguard", "mini"),
    (823, 335, "statue", "guardian")]
MONSTERS = dict(mob=(52, 6, 12), champion=(135, 10, 24), mini=(290, 12, 45), guardian=(650, 16, 95))


def qualified(save):
    # maxCleared is checked by save_put against wins and permitted progress.
    # Older heroes do not necessarily have a complete lifetime boss counter.
    floor = save.get("maxCleared")
    return type(floor) in (int, float) and 50 <= floor <= 10**7 and int(floor) == floor


def unlock(db, uid, save, now, season=None, *, legacy=False):
    # v223 fixRecord could lower the record without moving the hero back.
    # Only the pre-upgrade snapshot can use the current room as evidence.
    past_gate = (legacy and type(save.get("room")) is int and 51 <= save["room"] <= 10**7
                 and save.get("cls") in CLASSES and isinstance(save.get("inv"), list))
    if qualified(save) or past_gate:
        inserted = db.execute("INSERT INTO ow_passport(uid,unlocked) VALUES(?,?) ON CONFLICT(uid) DO NOTHING", (uid, now))
        if inserted.rowcount and season is not None:
            event(db, now, season, "Открыт путь за пределы Башни",
                  "Пройден 50-й этаж · победа над боссом", "gate:"+str(season))


def backfill(db):
    now = time.time()
    migration = "ow:legacy_rooms:451"
    legacy = not db.execute("SELECT v FROM kv WHERE k=?", (migration,)).fetchone()
    cursor = 0
    while True:
        rows = db.execute("SELECT uid,data FROM saves WHERE uid>? ORDER BY uid LIMIT 250", (cursor,)).fetchall()
        if not rows:
            break
        for cursor, raw in rows:
            try:
                sv = json.loads(raw)
            except (TypeError, ValueError):
                continue
            if isinstance(sv, dict):
                unlock(db, cursor, sv, now, legacy=legacy)
    if legacy:
        db.execute("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO NOTHING", (migration, str(now)))
    db.commit()


def new_hero(cls):
    return dict(cls=cls, level=1, xp=0, power=0, vitality=0, points=2, ranks=[0]*4, talent=1,
                gear=[1, 0], spec="", kills=0, losses=0, hp=123 if cls in TANK else 93, ready=[0]*5, dead=0)


def stats(hero):
    cls = hero["cls"]
    hp = 90 + hero["level"]*3 + hero["vitality"]*10 + hero["gear"][1]*6 + 30*(cls in TANK)
    power = 9 + hero["level"]//2 + hero["power"]*2 + hero["gear"][0]*2 + 3*(cls not in TANK)
    outfit = hero.get("tower", {})
    hp += outfit.get("armor",0)
    power += outfit.get("edge",0)
    hp, power = combat.attributes(hero,hp,power)
    return dict(maxhp=hp, atk=power, reach=combat.ability(hero,0)["reach"], need=35+hero["level"]*10)


def near(p, x, y):
    return math.hypot(p["x"]-x, p["y"]-y)


def move(p, dx, dy, now):
    check(all(type(v) in (float, int) and -1 <= v <= 1 for v in (dx, dy)))
    regions.walk(p, dx, dy, max(0, min(.32, now-p["tick"])), MAP)
    p["tick"] = max(now, p["tick"])


def initial(sv, now):
    first = new_hero(sv["cls"])
    first["level"] = min(500, max(1, int(sv.get("level", 1))))
    first["hp"] = stats(first)["maxhp"]
    return dict(x=480, y=349, heroes=[first], active=0, gold=0, bag=[0]*len(BOOK),
                found=[0]*len(BOOK), tick=now, switch=0, next=0,
                caches=[], seq=0, token="", bubble="", until=0, mark=secrets.token_hex(6))


def event(db, now, season, title, detail, unique=None):
    db.execute("""INSERT INTO ow_history(event_id,moment,season,payload) VALUES(?,?,?,?)
               ON CONFLICT(event_id) DO NOTHING""",
               (unique or secrets.token_hex(16), now, season, dump(dict(title=title, detail=detail))))


def grant(p, index, value, material):
    hero = p["heroes"][index]
    p["gold"] += value
    hero["xp"] += value
    while hero["xp"] >= stats(hero)["need"] and hero["level"] < 500:
        hero["xp"] -= stats(hero)["need"]
        hero["level"] += 1
        hero["points"] += 2
        hero["talent"] += 1
    p["bag"][material] += 1
    p["found"][material] += 1


def develop(p, hero, what):
    if what in ("power", "vitality"):
        check(hero["points"] > 0, "points")
        hero[what] += 1
        hero["points"] -= 1
    elif what in ("ward", "fury"):
        check(hero["cls"] not in paths.PATHS and not hero["spec"] and hero["level"] >= 2, "spec")
        hero["spec"] = what
    elif what in ("weapon", "armor"):
        i = int(what == "armor")
        check(p["active"]==0 or hero["gear"][i]>0, "unequipped")
        price = (hero["gear"][i]+1)*25
        check(hero["gear"][i] < 10 and p["gold"] >= price, "gold")
        p["gold"] -= price
        hero["gear"][i] += 1
    else:
        check(type(what) is int and 0 <= what < 4)
        check(hero["talent"] > 0 and combat.rank(hero,what) < 5 and hero["ranks"][what] < 5, "points")
        hero["talent"] -= 1
        hero["ranks"][what] += 1


def projects(db, clan, write=False):
    if not clan:
        return []
    if write:
        db.execute("INSERT INTO ow_project(project,state) VALUES(?,?) ON CONFLICT(project) DO NOTHING",
                   (clan, "[]"))
        db.execute("UPDATE ow_project SET state=state WHERE project=?", (clan,))
    row = db.execute("SELECT state FROM ow_project WHERE project=?", (clan,)).fetchone()
    return (json.loads(row[0]) if row else []) or [
        dict(total=[0]*len(BOOK), members={}, done=False) for _ in PROJECTS]


def donate(db, p, clan, uid, name, idx, season, now):
    check(clan and type(idx) is int and 0 <= idx < len(PROJECTS), "clan")
    rows = projects(db, clan, True)
    row = rows[idx]
    title, reward, goals = PROJECTS[idx]
    check(not row["done"], "complete")
    gave = []
    for i, goal in enumerate(goals):
        n = min(p["bag"][i], goal-row["total"][i])
        p["bag"][i] -= n
        row["total"][i] += n
        gave.append(n)
    check(sum(gave), "materials")
    member = row["members"].setdefault(str(uid), dict(name=name, n=0))
    member["n"] += sum(gave)
    if row["total"] == goals:
        row["done"] = True
        names = ", ".join(v["name"] for v in row["members"].values())
        detail = reward + " · " + names
        event(db, now, season, "Завершено · " + title, detail, "project:"+clan+":"+str(idx))
        event(db, now, season, "Первое открытие · " + title, detail, "first:"+str(idx))
    db.execute("UPDATE ow_project SET state=? WHERE project=?", (dump(rows), clan))
    return rows


def spawn(i, spec):
    x,y,sprite,kind=spec
    hp=MONSTERS[kind][0]
    return dict(x=x,y=y,sprite=sprite,kind=kind,hp=hp,maximum=hp,id=i,
                born=secrets.token_hex(12),respawn=0,contributors={})


def patrol(m, origin, now, people, p, hero):
    # The first nearby request advances a shared monster. Polling faster cannot
    # speed it up; threat and attack times are measured on the server.
    x,y=origin[:2]
    targets=[a for a in people if abs(a["x"]-x)<138 and abs(a["y"]-y)<138 and near(a,x,y)<138]
    closest=min(targets,key=lambda a:near(m,a["x"],a["y"]),default=None)
    distance=near(m,closest["x"],closest["y"]) if closest else math.inf
    dt=min(.45,max(0,now-m.get("stamp",now)))
    if m.get("stun",0)>now:
        m["stamp"]=now
        return
    if m.get("slow",0)>now:
        dt*=.45
    if distance>(114 if m.get("angry") else 72):
        phase=now*.72+m["id"]%23
        dest=(x+math.sin(phase)*12,y+math.cos(phase*.75)*8)
        m["angry"]=False
        m.pop("wind",None)
        if not m.get("stamp") or now-m["stamp"]>4:
            m["x"],m["y"]=dest
    else:
        dest=closest["x"],closest["y"]
        m["angry"]=True
    gap=near(m,*dest)
    if gap>(17 if m["angry"] else 1):
        speed=54 if m["angry"] else 26
        regions.walk(m,(dest[0]-m["x"])/gap,(dest[1]-m["y"])/gap,min(dt,gap/speed)*speed/regions.SPEED,MAP)
    if m["angry"] and gap<=27:
        mark=closest["mark"]
        if m.get("victim")!=mark or not m.get("wind"):
            m.update(victim=mark,wind=now+.52)
        if mark==p["mark"] and now>=m["wind"] and not hero["dead"]:
            m.update(last=now,wind=now+1.35)
            damage=MONSTERS[m["kind"]][1]
            damage-=2*(hero["cls"] in TANK)+2*(hero["spec"]=="ward")+hero["gear"][1]//3
            p["combat_until"]=now+8
            damage, counter=combat.defend(p,hero,m,damage,now)
            if counter:
                m["_counter"]=counter
            hero["hp"]=max(0,hero["hp"]-damage)
            if not hero["hp"]:
                hero.update(losses=hero["losses"]+1,dead=now+5)
    else:
        m.pop("wind",None)
    m["stamp"]=now


def monsters(db, clan, rows, now, p, others, target=None):
    specs={}
    for i,j in regions.neighbors(*regions.cell(p)):
        base=regions.address(i,j)
        source=regions.wild(i,j)[1] if base else SPAWNS
        for n,spec in enumerate(source):
            if base or regions.cell(p)!=(0,0):
                if abs(spec[0]-p["x"])>850 or abs(spec[1]-p["y"])>620:
                    continue
            if spec[3]=="guardian":
                if not rows or not rows[2]["done"]:
                    continue
                slot="guardian:"+clan
            else:
                slot=str(base+n)
            specs[slot]=(base+n,spec)
    if target is not None:
        check(type(target) is int and any(idx==target for idx,_ in specs.values()))
    stored=dict(db.execute("SELECT slot,state FROM ow_encounter WHERE slot IN ("+
                          ",".join("?"*len(specs))+")",tuple(specs)).fetchall())
    hero=p["heroes"][p["active"]]
    players=[a for a in others+[dict(x=p["x"],y=p["y"],mark=p["mark"],dead=hero["dead"])]
             if not a["dead"] and not (394<a["x"]<570 and 280<a["y"]<375)]
    result={}
    for slot,(idx,spec) in specs.items():
        m=json.loads(stored[slot]) if slot in stored else spawn(idx,spec)
        if m["respawn"] and m["respawn"]<=now:
            m=spawn(idx,spec)
        if m["hp"]:
            was_active=m.get("angry") or near(m,*spec[:2])>17
            patrol(m,spec,now,players,p,hero)
            if m.get("angry") or was_active or idx==target:
                m["_dirty"]=True
        result[idx]=(slot,m)
    return result


def harm(db, wallet, p, name, slot, m, dmg, primary, now, season):
    uid = wallet.uid
    kind = m["kind"]
    people = m["contributors"]
    if str(uid) not in people:
        try:
            check(len(people) < 32, "crowded")
            wallet.spend(kind, "mob:"+m["born"], slot=slot)
        except Denied as exc:
            if primary or str(exc) not in ("energy","crowded"):
                raise
            return 0
        people[str(uid)] = dict(index=p["active"], name=name, damage=0)
    dmg = min(dmg,m["hp"])
    people[str(uid)]["damage"] += dmg
    m["hp"] = max(0, m["hp"]-dmg)
    health, hit, xp = MONSTERS[kind]
    if not m["hp"]:
        m["respawn"] = now + (12 if kind=="mob" else 45)
        for recipient, participant in people.items():
            material = secrets.randbelow(3 if kind == "mob" else 4)
            db.execute("INSERT INTO ow_reward(uid,encounter,payload) VALUES(?,?,?)",
                       (int(recipient), m["born"], dump([participant["index"], xp, material])))
        if kind in ("mini", "guardian"):
            detail = " · ".join(v["name"] + " −" + str(v["damage"]) for v in people.values())
            title = "Страж повержен" if kind=="guardian" else "Победа над хранителем"
            event(db, now, season, title, detail)
            event(db, now, season, "Первая победа · "+title, detail, "first:"+kind)
    m["_dirty"]=True
    return dmg


def run(server, user, b, cfg):
    db, uid, now = server.db, user["id"], time.time()
    cmd = b.get("cmd")
    sid = server._clean_id(b.get("sid") or "")
    check(cfg.enabled and isinstance(cmd, str) and sid and sid == b.get("sid") and
          server._session_ok(uid, sid), "session")
    allowed = {"status": [], "shop": [], "refill":["version","key"], "convert":["version","key","quote"],
               "buy":["version","key","pack"], "enter":[], "create":["cls"], "move":["x","y","steps","zone"],
               "hit":["mob","skill","steps"], "equip":["slot"], "switch":[], "train":["what"],
               "path":["key"], "node":["index"],
               "projects":[], "give":["project"], "use":["place","period","steps"], "leave":[], "say":["text"],
               "atlas":[]}
    check(cmd in allowed and b.keys() <= set(allowed[cmd]+["cmd","sid","token","seq"]))
    wallet = Wallet(db, cfg, uid, now)
    passport = db.execute("SELECT introduced FROM ow_passport WHERE uid=?", (uid,)).fetchone()
    sv = None
    if cfg.world and not passport and cmd in ("status", "enter"):
        # A cloud save can arrive after the initial backfill. Only trust the stored save.
        sv = server._save_of(uid)
        if sv and qualified(sv):
            unlock(db, uid, sv, now)
            passport = db.execute("SELECT introduced FROM ow_passport WHERE uid=?", (uid,)).fetchone()
    out = dict(ok=True, world=cfg.world, unlocked=bool(passport), intro=bool(passport and not passport[0]), now=now)
    if cfg.world and not passport and cmd in ("status", "enter"):
        out["cleared"] = server.as_int((sv or {}).get("maxCleared"))
        if cmd == "enter":
            return dict(ok=False, reason="locked", cleared=out["cleared"])
    if cmd in ("buy", "refill", "convert"):
        wallet.transaction(b)
    if cmd in ("status", "shop", "buy", "refill", "convert"):
        return dict(out, energy=wallet.view(True))
    check(cfg.world and passport, "locked")
    if cmd in ("enter","hit","give","use","say","create","train","path","node","equip"):
        check(not server.is_flagged(uid), "restricted")
    row = db.execute("SELECT state FROM ow_party WHERE uid=?", (uid,)).fetchone()
    p = json.loads(row[0]) if row else None
    if cmd == "enter":
        sv = sv or server._save_of(uid)
        check(sv and sv["cls"] in CLASSES, "save")
        if not p:
            p = initial(sv, now)
        first = p["heroes"][0]
        if first["cls"] != sv["cls"]:
            combat.clear(p)
            first.pop("branch",None)
            first.pop("nodes",None)
        first["cls"] = sv["cls"]
        learned=sv.get("skills") if isinstance(sv.get("skills"),dict) else {}
        skills={k["id"]:server.as_int(learned.get(k["id"]),0,5) for k in combat.KITS[first["cls"]]["skills"]}
        look = server._look(sv) if isinstance(sv.get("eq"),dict) else {}
        armor = sum(1+look[k]["r"] for k in ("a","h","b") if k in look)
        first["tower"] = dict(skills=skills, level=server.as_int(sv.get("level"),1,500), xp=server.as_int(sv.get("xp")),
                              path=look.get("p",""), kit=[look[k]["tid"] for k in ("w","h","a","b") if k in look],
                              armor=armor,edge=1+look["w"]["r"] if "w" in look else 0)
        first["level"] = max(first["level"], min(500, int(sv.get("level", 1))))
        if not row:
            first["hp"] = stats(first)["maxhp"]
        p.update(token=secrets.token_urlsafe(20), session=sid, seq=0, tick=now)
        out.update(plans=PROJECTS, classes=CLASSES, paths=paths.PATHS, drainCap=combat.DRAIN_CAP)
        p.update(credit=0,vx=0,vy=0)
        db.execute("UPDATE ow_passport SET introduced=1 WHERE uid=?", (uid,))
    else:
        check(p and b.get("token")==p["token"] and p["token"] and p.get("session")==sid, "session")
        check(type(b.get("seq")) is int and p["seq"] < b["seq"] < 2**53, "replay")
        p["seq"] = b["seq"]
    p.pop("stance",None)
    season = int((server._season() or {}).get("n") or 0)
    cid = server._clan_of(uid)
    clan = str(season)+"/"+str(cid) if cid else ""
    rows = projects(db, clan)
    # No Telegram identifiers or profile names in public state or event payloads.
    name = server.CLS_RU[p["heroes"][p["active"]]["cls"]] + " · " + p["mark"][:5]
    for member in p["heroes"]:
        member["hp"] = min(member["hp"],stats(member)["maxhp"])
    hero = p["heroes"][p["active"]]
    if hero["dead"] and hero["dead"] <= now:
        p.update(x=480, y=349)
        hero.update(hp=stats(hero)["maxhp"], dead=0)
    check(not hero["dead"] or cmd in ("move","leave","enter","projects"), "dead")
    last_zone=regions.cell(p)
    if cmd=="move" or "steps" in b:
        old_x, old_y=p["x"],p["y"]
        if not hero["dead"]:
            if "steps" in b:
                regions.inputs(p,b["steps"],now,MAP)
            else:
                move(p,b.get("x"),b.get("y"),now)
        dx,dy=p["x"]-old_x,p["y"]-old_y
        norm=max(.01,math.hypot(dx,dy))
        p.update(vx=round(dx/norm,3),vy=round(dy/norm,3))
        if dx:
            p["face"]=1 if dx>0 else -1
    others=[json.loads(raw) for raw in regions.peers(db,uid,p,now)]
    mobs=monsters(db,clan,rows,now,p,others,b.get("mob") if cmd=="hit" else None)
    def hit(m,dmg,primary):
        return harm(db,wallet,p,name,mobs[m["id"]][0],m,dmg,primary,now,season)

    battle=combat.Battle(p,hero,stats(hero),mobs,now,hit,MAP)
    counters=[(m,m.pop("_counter")) for _,m in mobs.values() if "_counter" in m]
    if hero["dead"] or cmd in ("leave","switch"):
        combat.clear(p)
    elif p.get("effects") or counters:
        if server.is_flagged(uid):
            combat.clear(p)
        else:
            battle.tick()
            for m,reply in counters:
                battle.counter(m,reply)
    if hero["dead"] and cmd not in ("enter","leave","move"):
        # Commit a lethal enemy attack even if it interrupted another action.
        out["interrupted"]=True
    elif cmd=="create":
        check(len(p["heroes"]) == 1 and b.get("cls") in CLASSES and b["cls"] != hero["cls"], "class")
        recruit=new_hero(b["cls"])
        recruit.update(gear=[0,0],pack=[0,0])
        p["heroes"].append(recruit)
    elif cmd=="equip":
        slot=b.get("slot")
        check(type(slot) is int and slot in (0,1) and hero.get("pack",[0,0])[slot]>hero["gear"][slot],"empty")
        hero["gear"][slot]=hero["pack"][slot]
        hero["pack"][slot]=0
    elif cmd=="switch":
        check(len(p["heroes"])==2 and now >= p["switch"], "cooldown")
        p.update(active=1-p["active"], switch=now+1.5)
    elif cmd=="path":
        paths.choose(p,hero,b.get("key"),now)
    elif cmd=="node":
        paths.upgrade(hero,b.get("index"))
    elif cmd=="train":
        develop(p, hero, b.get("what"))
    elif cmd=="say":
        check(now >= p.get("talk",0) and isinstance(b.get("text"),str), "cooldown")
        p.update(talk=now+4, bubble=" ".join(b["text"].split())[:60], until=now+6)
    elif cmd=="hit":
        target=mobs[b["mob"]][1] if b.get("mob") is not None else None
        out["damage"]=battle.cast(b.get("skill"),target)
    elif cmd=="give":
        rows = donate(db, p, clan, uid, name, b.get("project"), season, now)
    elif cmd=="use":
        i = b.get("place")
        check(type(i) is int and i>=0)
        zone=next((c for c in regions.neighbors(*regions.cell(p)) if regions.address(*c)==i-i%16),None)
        check(zone is not None)
        places=regions.region(*zone,MAP)["places"]
        check(i%16<len(places))
        x,y,kind,_=places[i%16]
        x+=zone[0]*regions.W
        y+=zone[1]*regions.H
        check(near(p,x,y) <= 42, "range")
        out["place"] = kind
        if kind=="board":
            period = b.get("period","today")
            check(period in ("today","3","7","season","all"))
            start = {"today":(now+10800)//86400*86400-10800,"3":now-259200,"7":now-604800}.get(period,0)
            events = db.execute("""SELECT moment,payload FROM ow_history WHERE moment>=?
                                AND (season=? OR ?=1) ORDER BY moment DESC LIMIT 100""",
                                (start, season, int(period!="season"))).fetchall()
            out["events"] = [dict(json.loads(data), moment=t) for t,data in events]
        elif kind=="elder":
            hero["hp"] = stats(hero)["maxhp"]
        elif kind=="scribe":
            # Reading the archive never claims a cache, consumes items or charges energy.
            out["decoded"] = sum(bool(found) for found in p["found"])
        elif kind=="smith":
            check(rows and rows[1]["done"], "project")
            check(p["active"]==0 or hero["gear"][0]>0, "unequipped")
            check(p["bag"][2] >= 2 and hero["gear"][0] < 10, "materials")
            p["bag"][2] -= 2
            hero["gear"][0] += 1
        else:
            if kind=="gate":
                check(rows and rows[0]["done"], "project")
                check(now >= p.get("return_at",0), "cooldown")
                wallet.spend("expedition", "gate:"+secrets.token_hex(16))
                p["return_at"] = now+60
                grant(p, p["active"], 40, 4)
                event(db, now, season, name+" нашёл карту глубин", "Экспедиция в подземный архив", "first:depths")
            else:
                check(i not in p["caches"], "empty")
                check(kind!="vault" or (rows and rows[3]["done"]), "project")
                p["caches"].append(i)
                grant(p, p["active"], 0, 4 if kind=="vault" else int(i==5))
    elif cmd=="leave":
        p["token"] = ""
    for slot,m in mobs.values():
        if m.pop("_dirty",False) or m.get("slow",0)>now:
            db.execute("""INSERT INTO ow_encounter(slot,state) VALUES(?,?)
                ON CONFLICT(slot) DO UPDATE SET state=excluded.state""",(slot,dump(m)))
    if cmd in ("projects","give","enter"):
        out["projects"] = [dict(total=r["total"], done=r["done"], members=list(r["members"].values()),
                                mine=r["members"].get(str(uid),{}).get("n",0)) for r in rows]
    rewards = db.execute("SELECT encounter,payload FROM ow_reward WHERE uid=?", (uid,)).fetchall()
    for encounter, raw in rewards:
        index, xp, material = json.loads(raw)
        if cfg.bonus and cfg.phase in ("full","hybrid") and not p["found"][material]:
            wallet.record("discovery:"+str(material), "discovery", 0, cfg.bonus, encounter=encounter)
        grant(p, index, xp, material)
        recipient=p["heroes"][index]
        recipient["kills"]+=1
        if index==1:
            pack=recipient.setdefault("pack",[0,0])
            slot=(recipient["kills"]-1)%2
            tier=min(10,1+recipient["kills"]//6)
            if tier>max(pack[slot],recipient["gear"][slot]):
                pack[slot]=tier
                out.setdefault("drops",[]).append([slot,tier])
        out.setdefault("loot", []).append([xp,material])
        db.execute("DELETE FROM ow_reward WHERE uid=? AND encounter=?", (uid, encounter))
    hero=p["heroes"][p["active"]]
    if cmd in ("move","enter","hit") or "steps" in b:
        refresh=cmd=="enter" or last_zone!=regions.cell(p) or ("zone" in b and list(last_zone)!=b["zone"])
        regions.explore(db,uid,p,MAP,out,refresh)
    if cmd=="atlas":
        out["atlas"]=db.execute("SELECT zone,bits FROM ow_fog WHERE uid=? ORDER BY zone", (uid,)).fetchall()
    public=dict(x=p["x"],y=p["y"],cls=hero["cls"],name=server.CLS_RU[hero["cls"]]+" · "+p["mark"][:5],mark=p["mark"],
                bubble=p["bubble"],until=p["until"],dead=hero["dead"],gear=hero["gear"],second=p["active"],
                vx=p.get("vx",0),vy=p.get("vy",0),face=p.get("face",1),at=now,attack=p.get("attack_at",0))
    if hero["cls"] in paths.PATHS:
        public["outfit"]=paths.outfit(hero)
    if p.get("attack_at",0)>now-.6:
        public["cast"]=p.get("cast")
    visible=[{k:v for k,v in e.items() if k in ("id","tk","x","y","end","ally","n","zap","tx","ty","r","type","k")}
             for e in p.get("effects",[]) if e["type"]!="dot"]
    if visible:
        public["effects"]=visible
    if cmd=="leave":
        db.execute("DELETE FROM ow_presence WHERE uid=?",(uid,))
    else:
        db.execute("""INSERT INTO ow_presence(uid,bx,bycell,x,y,expires,data) VALUES(?,?,?,?,?,?,?)
            ON CONFLICT(uid) DO UPDATE SET bx=excluded.bx,bycell=excluded.bycell,x=excluded.x,y=excluded.y,
            expires=excluded.expires,data=excluded.data""",
            (uid,math.floor(p["x"]/512),math.floor(p["y"]/512),p["x"],p["y"],now+4,dump(public)))
    db.execute("""INSERT INTO ow_party(uid,state,public_view,online_until) VALUES(?,?,?,?)
               ON CONFLICT(uid) DO UPDATE SET state=excluded.state,public_view=excluded.public_view,
               online_until=excluded.online_until""", (uid,dump(p),dump(public),now+6 if cmd!="leave" else 0))
    out["others"]=others
    if cmd=="move" and "steps" in b:
        # Idle players have no need to resend empty chat or animation data.
        for a in others:
            if a["until"]<=now:
                del a["bubble"],a["until"]
            if a["attack"]<now-.5:
                del a["attack"]
            if not a["second"]:
                del a["second"],a["gear"]
            if not a["vx"] and not a["vy"]:
                del a["vx"],a["vy"]
    p.pop("session",None)
    p["effects"]=visible
    out["mobs"] = []
    for _, m in (mobs[key] for key in sorted(mobs)):
        m["paid"] = str(uid) in m.pop("contributors")
        m.pop("born")
        m.pop("stamp",None)
        m.pop("victim",None)
        m.pop("judge",None)
        m["x"]=round(m["x"],2)
        m["y"]=round(m["y"],2)
        if cmd=="move" and "steps" in b:
            for key in ("paid","angry","respawn"):
                if not m.get(key):
                    m.pop(key,None)
        out["mobs"].append(m)
    for h in p["heroes"]:
        h.pop("drain_left",None)
        h.pop("drain_end",None)
        h.update(stats(h),**combat.training(h))
        if h["cls"] in paths.PATHS:
            h.update(outfit=paths.outfit(h),insight=paths.points(h))
    if cmd in ("enter","use") or rewards:
        out["book"] = [[title, story if p["found"][i] else ""] for i,(title,story) in enumerate(BOOK)]
    return dict(out, party=p, energy=wallet.view())

