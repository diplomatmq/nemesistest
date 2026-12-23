"""Shared map. Commands run in one Mini App database transaction under db_lock."""
import json
from functools import lru_cache
import math
import secrets
import time
import world_regions as regions
import world_story as story
import world_lords as lords
import world_combat as combat
import world_paths as paths
import world_party as party
from energy import Wallet, check, dump, Denied, operation

CLASSES = list(combat.KITS)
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
        [854, 168, "vault", "Зеркальный зал"], [529, 365, "scribe", "Лира"],
        [379,280,"door","Дом травника"], [581,282,"forge","Кузница Рады"],
        [255,305,"find",""],[674,235,"find",""],[431,456,"find",""],
        [875,350,"mist","Туманная застава"],[692,538,"find",""]])
SPAWNS = [
    (380, 404, "slime", "mob"), (557, 401, "rat", "mob"), (654, 317, "skeleton", "mob"),
    (293, 260, "goblin", "mob"), (478, 480, "spider", "mob"), (312, 511, "orc", "champion"),
    (228, 129, "cultist", "champion"), (612, 160, "ghost", "champion"),
    (125, 502, "golem", "mini"), (732, 586, "sguard", "mini"),
    (823, 335, "statue", "guardian")]
MONSTERS = dict(mob=(210, 19, 32), champion=(650, 34, 80), mini=(2600, 60, 210), guardian=(8800, 90, 460), lord=(1800000, 155, 2400))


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
    return dict(cls=cls,level=1,xp=0,gear=[0,0],kills=0,losses=0,hp=1,ready=[0]*5,dead=0)


def stats(hero):
    return dict(hero["sheet"],reach=combat.ability(hero,0)["reach"])


def near(p, x, y):
    return math.hypot(p["x"]-x, p["y"]-y)


def move(p, dx, dy, now):
    check(all(type(v) in (float, int) and -1 <= v <= 1 for v in (dx, dy)))
    regions.walk(p, dx, dy, max(0, min(.32, now-p["tick"])), MAP)
    p["tick"] = max(now, p["tick"])


def initial(sv, now):
    first = new_hero(sv["cls"])
    first["level"] = min(500, max(1, int(sv.get("level", 1))))
    return dict(x=480, y=349, heroes=[first], active=0, gold=0, bag=[0]*len(BOOK),
                found=[0]*len(BOOK), tick=now, switch=0, next=0,
                caches=[], seq=0, token="", bubble="", until=0, mark=secrets.token_hex(6))


def event(db, now, season, title, detail, unique=None):
    db.execute("""INSERT INTO ow_history(event_id,moment,season,payload) VALUES(?,?,?,?)
               ON CONFLICT(event_id) DO NOTHING""",
               (unique or secrets.token_hex(16), now, season, dump(dict(title=title, detail=detail))))


def reward(p,sv,index,xp,material,out,drop=None):
    p["bag"][material]+=1
    p["found"][material]+=1
    if not xp and not drop:
        return
    r=party.bind(p,sv,index,xp=xp,drop=drop)
    sv["gold"]=sv.get("gold",0)+r["gold"]
    p["gold"]=sv["gold"]
    out.setdefault("loot",[]).append([r["xp"],material,r["gold"],index,r["found"],r["full"]])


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


@lru_cache(maxsize=2048)
def spawn_template(i, spec):
    x,y,sprite,kind=spec
    bio=regions.biome(math.floor(x/regions.W))
    # The four starting villages have the same danger and rewards.
    tier=0 if bio<4 and regions.hub(*regions.cell(dict(x=x,y=y))) else bio
    hp=round(MONSTERS[kind][0]*(1.85**tier))
    return dict(x=x,y=y,sprite=sprite,kind=kind,hp=hp,maximum=hp,id=i,bio=bio,tier=tier,respawn=0)


def spawn(i,spec):
    return dict(spawn_template(i,tuple(spec)),born=secrets.token_hex(12),contributors={})


@lru_cache(maxsize=1024)
def peer_payload(data):
    # Keyed on the complete public row, so a change always invalidates it.
    # Callers copy the top-level keys before compacting their own response.
    return json.loads(data)


def monster_hit(m,p,hero,damage,now):
    damage,counter=combat.defend(p,hero,m,damage,now)
    if counter:
        m["_counter"]=counter
    hero["hp"]=max(0,hero["hp"]-damage)
    if not hero["hp"]:
        hero.update(losses=hero["losses"]+1,dead=now+5)


def idle_position(m,x,y,now):
    phase=now*.72+m["id"]%23
    return x+math.sin(phase)*12,y+math.cos(phase*.75)*8


def patrol(m, origin, now, people, p, hero):
    # The first nearby request advances a shared monster. Polling faster cannot
    # speed it up; threat and attack times are measured on the server.
    x,y=origin[:2]
    lord=m["kind"]=="lord"
    radius=240 if lord else 175
    closest=None
    best=math.inf
    for a in people:
        if (lord and not a.get("awake")) or abs(a["x"]-x)>=radius or abs(a["y"]-y)>=radius:
            continue
        if near(a,x,y)<radius:
            gap=near(m,a["x"],a["y"])
            if gap<best:
                best,closest=gap,a
    distance=best
    dt=min(.45,max(0,now-m.get("stamp",now)))
    if lord:
        casting,power=lords.tick(m,now,p,hero,closest,distance)
        if casting:
            if power:
                armor=hero["sheet"].get("def",0)
                damage=max(1,round(hero["sheet"]["maxhp"]*power*200/(200+armor)))
                monster_hit(m,p,hero,damage,now)
            m["stamp"]=now
            return
    if m.get("stun",0)>now:
        m["stamp"]=now
        return
    if m.get("slow",0)>now:
        dt*=.45
    if distance>((224 if m.get("angry") else 125) if lord else 155 if m.get("angry") else 98):
        dest=idle_position(m,x,y,now)
        m["angry"]=False
        m.pop("wind",None)
        if not m.get("stamp") or now-m["stamp"]>4:
            m["x"],m["y"]=dest
    else:
        dest=closest["x"],closest["y"]
        m["angry"]=True
    gap=near(m,*dest)
    if gap>(17 if m["angry"] else 1):
        speed=(80 if lord else 68) if m["angry"] else 26
        regions.walk(m,(dest[0]-m["x"])/gap,(dest[1]-m["y"])/gap,min(dt,gap/speed)*speed/regions.SPEED,MAP)
    if m["angry"] and gap<=(110 if lord else 29):
        mark=closest["mark"]
        if m.get("victim")!=mark or not m.get("wind"):
            m.update(victim=mark,wind=now+.52)
        if mark==p["mark"] and now>=m["wind"] and not hero["dead"]:
            m.update(last=now,wind=now+1.35)
            raw=round(MONSTERS[m["kind"]][1]*(1.42**m.get("tier",m.get("bio",0))))
            armor=hero.get("sheet",{}).get("def",0)
            damage=max(1,round(raw*100/(100+armor)))
            if lord:
                damage=min(damage,max(1,round(hero["sheet"]["maxhp"]*.18)))
            monster_hit(m,p,hero,damage,now)
    else:
        m.pop("wind",None)
    m["stamp"]=now


def monsters(db, clan, rows, now, p, others, target=None):
    if p.get("room"):
        check(target is None,"range")
        return {}
    specs={}
    cell=regions.cell(p)
    bio=regions.biome(cell[0])
    awake=story.awake(p,bio)
    for i,j in regions.neighbors(*cell):
        if regions.biome(i)!=bio:
            continue
        base=regions.address(i,j)
        town=regions.hub(i,j)
        source=([(a+regions.W*i,b,k,t) for a,b,k,t in SPAWNS] if town else regions.wild(i,j)[1])
        for n,spec in enumerate(source):
            if spec[3]=="lord" and not awake:
                check(target!=base+n,"ritual")
                continue
            if not town or cell!=(i,j):
                if abs(spec[0]-p["x"])>850 or abs(spec[1]-p["y"])>620:
                    continue
            if spec[3]=="guardian":
                if not rows or not rows[2]["done"]:
                    continue
                slot="guardian:"+clan+(":"+str(base) if base else "")
            else:
                slot=str(base+n)
            specs[slot]=(base+n,spec)
    if target is not None:
        check(type(target) is int and any(idx==target for idx,_ in specs.values()))
    # Serialize a gate fight across application workers as well as local threads.
    for slot,(idx,spec) in specs.items():
        if spec[3]=="lord":
            # Lock the shared row without rewriting its entire participant list
            # on every observation. An SQLite insert also takes its write lock.
            pg=getattr(db,"supports_for_update",False)
            lock_sql="SELECT slot FROM ow_encounter WHERE slot=? FOR UPDATE"
            if not pg or not db.execute(lock_sql,(slot,)).fetchone():
                db.execute("INSERT INTO ow_encounter(slot,state) VALUES(?,?) ON CONFLICT(slot) DO NOTHING",(slot,dump(spawn(idx,spec))))
                if pg:
                    db.execute(lock_sql,(slot,)).fetchone()
    if not specs:
        check(target is None,"range")
        return {}
    stored=dict(db.execute("SELECT slot,state FROM ow_encounter WHERE slot IN ("+
                          ",".join("?"*len(specs))+")",tuple(specs)).fetchall())
    hero=p["heroes"][p["active"]]
    # The peer query has already excluded other biomes.
    players=[a for a in others+[dict(x=p["x"],y=p["y"],mark=p["mark"],dead=hero["dead"],awake=awake)]
             if not a["dead"] and not (274<a["y"]<375 and 365<a["x"]%regions.W<610 and regions.hub(*regions.cell(a)))]
    if players:
        xs=[a["x"] for a in players]
        ys=[a["y"] for a in players]
        left,right,top,bottom=min(xs)-240,max(xs)+240,min(ys)-240,max(ys)+240
    result={}
    for slot,(idx,spec) in specs.items():
        m=json.loads(stored[slot]) if slot in stored else spawn(idx,spec)
        candidates=players if players and left<=spec[0]<=right and top<=spec[1]<=bottom else ()
        # A fresh, distant spawn has no elapsed movement, threat or effects.
        # Keep its exact patrol pose. Area attacks can still reach it below.
        if not candidates and slot not in stored and idx!=target and m["kind"]!="lord":
            m["x"],m["y"]=idle_position(m,*spec[:2],now)
            m.update(angry=False,stamp=now)
            result[idx]=(slot,m)
            continue
        # Finish a paid v454 encounter with its original HP and participants.
        if "bio" not in m and m["contributors"]:
            m.update(bio=regions.biome(math.floor(spec[0]/regions.W)),_dirty=True)
        if "bio" not in m or (m["respawn"] and m["respawn"]<=now):
            m=spawn(idx,spec)
        # A crowd may sample the same chase hundreds of times a second.
        # Preserve elapsed time for the next step. A due attack or a player's
        # target is always evaluated, as are individual boss spell receipts.
        due=m.get("wind") and now>=m["wind"]
        recently_moved=len(players)>1 and m.get("angry") and 0<=now-m.get("stamp",0)<.025
        if m["hp"] and (m["kind"]=="lord" or idx==target or due or not recently_moved):
            was_active=m.get("angry") or near(m,*spec[:2])>17
            frozen=bool(m.get("spell")) and now-m.get("stamp",0)<.1
            patrol(m,spec,now,candidates,p,hero)
            if not frozen and (m.get("angry") or was_active or idx==target):
                m["_dirty"]=True
        result[idx]=(slot,m)
    return result


def harm(db, wallet, p, name, slot, m, dmg, primary, now, season, cid=None):
    uid = wallet.uid
    kind = m["kind"]
    people = m["contributors"]
    if str(uid) not in people:
        try:
            check(kind=="lord" or len(people) < 32, "crowded")
            wallet.spend("guardian" if kind=="lord" else kind, "mob:"+m["born"], slot=slot)
        except Denied as exc:
            if primary or str(exc) not in ("energy","crowded"):
                raise
            return 0
        people[str(uid)] = dict(index=p["active"], name=name, damage=0)
    dmg = min(dmg,m["hp"],m["maximum"]//800 if kind=="lord" else m["hp"])
    people[str(uid)]["damage"] += dmg
    m["hp"] = max(0, m["hp"]-dmg)
    health, hit, xp = MONSTERS[kind]
    if kind=="lord":
        m["angry"]=True
    if not m["hp"]:
        xp*=1+m.get("tier",m.get("bio",0))*2
        m["respawn"] = now + (180 if kind=="lord" else 12 if kind=="mob" else 45)
        if kind=="lord":
            bio=m["bio"]
            regions.award(db,uid,cid,bio)
            m["winner"]=name
            destination=regions.BIOMES[(bio+1)%9]
            event(db,now,season,regions.LORDS[bio]+" пал · "+destination,
                  "Последний удар — "+name+(" и клан №"+str(cid) if cid else "")+" · Участников "+str(len(people)),
                  "lord:"+m["born"])
        payouts=[]
        for recipient, participant in people.items():
            material = secrets.randbelow(3 if kind == "mob" else 4)
            payouts.extend((int(recipient), m["born"], dump([participant["index"], xp, material, kind, m.get("bio",0)])))
        for n in range(0,len(payouts),300):
            batch=payouts[n:n+300]
            db.execute("INSERT INTO ow_reward(uid,encounter,payload) VALUES "+
                       ",".join(["(?,?,?)"]*(len(batch)//3)),tuple(batch))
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
               "buy":["version","key","pack"], "enter":["slot","cls"], "create":["cls"], "move":["x","y","steps","zone","rev","inside"],
               "hit":["mob","skill","steps"], "equip":["slot"], "switch":[], "train":["what"],
               "path":["key"], "tower":["rev","recruit"], "reclass":["cls","price","slot"], "travel":["destination","arena"],
               "quest":["id","op","steps","destination"], "contracts":["id","op","role"], "temper":[],
               "projects":[], "give":["project"], "use":["place","period","steps"], "leave":[], "say":["text"],
               "atlas":[]}
    carry = []
    if "steps" in b and cmd in ("move","hit","use","quest"):
        allowed[cmd].append("stopped")
        check(type(b.get("stopped",False)) is bool)
        if cmd in ("move","hit"):
            allowed[cmd].append("carry")
            carry = b.get("carry", [])
            check(isinstance(carry,list) and len(carry)<=32)
    check(cmd in allowed and b.keys() <= set(allowed[cmd]+["cmd","sid","token","seq"]))
    wallet = Wallet(db, cfg, uid, now)
    # Keep the wallet lock and session check. Fetch the remaining per-tick
    # state in one round trip to PostgreSQL without caching access decisions.
    hot = cmd in ("move","hit")
    if hot:
        passport = db.execute("""SELECT w.introduced,p.state,c.clan,
            (SELECT v FROM kv WHERE k='season') AS season_json
            FROM ow_passport w LEFT JOIN ow_party p ON p.uid=w.uid
            LEFT JOIN clan_members c ON c.uid=w.uid WHERE w.uid=?""", (uid,)).fetchone()
    else:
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
    if cmd=="status" and cfg.world and passport:
        state=db.execute("SELECT state FROM ow_party WHERE uid=?",(uid,)).fetchone()
        roster=json.loads(state[0])["heroes"] if state else []
        other=(server._save_of(uid) or {}).get("owReserve")
        if not other and len(roster)==2 and "sheet" not in roster[0]:
            other=roster[1]
        out["hasSecond"]=bool(other)
        if other:
            out["reserve"]=dict(cls=other["cls"],level=other["level"])
    if cmd in ("status", "shop", "buy", "refill", "convert"):
        return dict(out, energy=wallet.view(True))
    check(cfg.world and passport, "locked")
    if cmd in ("enter","hit","give","use","say","create","train","path","reclass","tower","travel","equip","quest","contracts","temper"):
        check(not server.is_flagged(uid), "restricted")
    if hot:
        _, state, cid, raw_season = passport
        p = json.loads(state) if state else None
    else:
        row = db.execute("SELECT state FROM ow_party WHERE uid=?", (uid,)).fetchone()
        p = json.loads(row[0]) if row else None
    if cmd in ("enter","tower"):
        sv=sv or server._save_of(uid)
        check(sv and sv["cls"] in CLASSES,"save")
        if cmd=="enter" and ("slot" in b or "cls" in b):
            check(b.get("cls")==sv["cls"] and b.get("slot")==sv.get("owSlot",0),"roster")
        if p and not sv.get("owRev") and "sheet" in p["heroes"][0]:
            # The Tower accepted a fresh generation after a restart.
            db.execute("DELETE FROM ow_reward WHERE uid=?",(uid,))
            p=None
        if not p:
            p=initial(sv,now)
            p["home"]=regions.start(uid)
            p["x"],p["y"]=regions.home_pos(p["home"])
            if sv.get("owReserve"):
                p["heroes"]=[new_hero(party.profile(sv,i)["cls"]) for i in range(2)]
        if cmd=="tower":
            check(b.get("rev")==sv.get("owRev",0),"roster")
        if cmd=="tower" and "recruit" in b:
            key=b["recruit"]
            check(len(p["heroes"])==1 and not sv.get("owReserve") and key in CLASSES and key!=sv["cls"],"class")
            p["heroes"].append(new_hero(key))
        party.initialize(p,sv)
        if "room" not in p:
            regions.unstick(p,MAP)
        if cmd=="tower":
            party.swap(sv)
            p.update(token="",active=sv["owSlot"])
            combat.clear(p)
            party.store(db,uid,sv,out)
            p["revision"]=sv["owRev"]
            db.execute("""INSERT INTO ow_party(uid,state,public_view,online_until) VALUES(?,?,?,0)
                        ON CONFLICT(uid) DO UPDATE SET state=excluded.state,online_until=0""",(uid,dump(p),"{}"))
            db.execute("DELETE FROM ow_presence WHERE uid=?",(uid,))
            return out
        p.update(token=secrets.token_urlsafe(20),session=sid,seq=0,tick=now,credit=0,vx=0,vy=0)
        out.update(moveOverlap=True,plans=PROJECTS,classes=CLASSES,drainCap=combat.DRAIN_CAP,price=server.PRICE["class"],
                   biomes=regions.BIOMES,lords=regions.LORDS,techniques=lords.MOVES,
                   rituals=[story.ritual(i) for i in range(len(regions.BIOMES))],
                   sets={k:[dict(outfit=r["outfit"],items=r["items"]) for r in v] for k,v in paths.PATHS.items()})
        db.execute("UPDATE ow_passport SET introduced=1 WHERE uid=?",(uid,))
    else:
        check(p and b.get("token")==p["token"] and p["token"] and p.get("session")==sid, "session")
        check("sheet" in p["heroes"][0],"session")
        check(type(b.get("seq")) is int and p["seq"] < b["seq"] < 2**53, "replay")
        # A turn or an attack can overtake one movement packet. Consume the
        # previous directions only if that command has not yet committed.
        if p["seq"] == b["seq"]-1:
            carry = []
        p["seq"] = b["seq"]
        if cmd in ("create","train","path","equip","reclass","switch","use","temper","contracts","quest"):
            sv=server._save_of(uid)
            check(sv,"save")
    p.pop("stance",None)
    if hot:
        current = server._parse_season(raw_season)
    else:
        current = server._season()
        cid = server._clan_of(uid)
    season = int((current or {}).get("n") or 0)
    clan = str(season)+"/"+str(cid) if cid else ""
    rows = projects(db, clan)
    birth=p.setdefault("home",0)
    access=regions.access(db,uid,cid,birth)
    out["access"]=access
    changed_roads=p.get("roads")!=access
    p["roads"]=access
    forced=regions.biome(regions.cell(p)[0]) not in access
    if forced:
        p["x"],p["y"]=regions.home_pos(birth)
        p.pop("room",None)
        combat.clear(p)
    # No Telegram identifiers or profile names in public state or event payloads.
    name = server.CLS_RU[p["heroes"][p["active"]]["cls"]] + " · " + p["mark"][:5]
    for member in p["heroes"]:
        member["hp"] = min(member["hp"],stats(member)["maxhp"])
    hero = p["heroes"][p["active"]]
    if hero["dead"] and hero["dead"] <= now:
        p["x"],p["y"]=regions.home_pos(regions.biome(regions.cell(p)[0]))
        p.pop("room",None)
        hero.update(hp=stats(hero)["maxhp"], dead=0)
    check(not hero["dead"] or cmd in ("move","leave","enter","projects"), "dead")
    if not hero["dead"]:
        px=hero["sheet"]["px"]
        regen=px.get("regen",0)
        roots=px.get("shRoots",0)
        if roots:
            regen+=sum(1 for e in combat.active(p,now) if e.get("tk"))*(.6+.3*(roots-1))
        if regen and now>=hero.get("regen_at",0):
            hero["hp"]=min(hero["sheet"]["maxhp"],hero["hp"]+round(hero["sheet"]["maxhp"]*regen/100))
            hero["regen_at"]=now+1
    last_zone=regions.cell(p)
    bio=regions.biome(last_zone[0])
    def travel(n,arena=False):
        check(type(n) is int and n in access,"gate")
        check(not p.get("room"),"inside")
        check(not arena or story.awake(p,n),"ritual")
        check(now>=p.get("combat_until",0) and not p.get("effects"),"combat")
        if arena:
            p["arena"]=n
        else:
            p.pop("arena",None)
        p["x"],p["y"]=(regions.anchor(n)*regions.W+420,349) if arena else regions.home_pos(n)
        p.update(credit=0,tick=now,vx=0,vy=0)
        combat.clear(p)
    if cmd=="travel":
        n=b.get("destination")
        travel(bio if n==-1 else n,b.get("arena") is True)
    if cmd=="quest" and b.get("op")=="ritual":
        destination=b.get("destination")
        check(type(destination) is int and destination in access,"gate")
        check(not p.get("room"),"inside")
        # Switching lands and accepting the objective share the transaction.
        if destination!=bio:
            travel(destination)
    if cmd=="move" or "steps" in b:
        old_x, old_y=p["x"],p["y"]
        vx=vy=0
        if not hero["dead"]:
            if "steps" in b:
                vx,vy=regions.inputs(p,b["steps"],now,MAP,carry)
            else:
                move(p,b.get("x"),b.get("y"),now)
                dx,dy=p["x"]-old_x,p["y"]-old_y
                norm=max(.01,math.hypot(dx,dy))
                vx,vy=round(dx/norm,3),round(dy/norm,3)
        if vx:
            p["face"]=1 if vx>0 else -1
        if b.get("stopped"):
            vx=vy=0
        p.update(vx=vx,vy=vy)
    bio=regions.biome(regions.cell(p)[0])
    village=regions.settlement(regions.village(bio))["places"]
    def record(event,site=None,area=None):
        n=bio if area is None else area
        j=story.journal(p,n)
        before=set(j["flags"])
        story.record(p,n,event,site)
        if (set(j["flags"])-before)&{"stamp","page","echo"}:
            out["secret"]=True
        if clan and event in story.ROLES:
            story.contract(db,clan,uid,op="record",event=event)
    def quest_reward(xp):
        if xp:
            reward(p,sv,p["active"],xp,2,out)
    nearby=[] if p.get("room") else map(peer_payload,regions.peers(db,uid,p,now))
    viewport_bio=regions.biome(regions.cell(p)[0])
    others=[a.copy() for a in nearby if regions.biome(regions.cell(a)[0])==viewport_bio]
    mobs=monsters(db,clan,rows,now,p,others,b.get("mob") if cmd=="hit" else None)
    def hit(m,dmg,primary):
        return harm(db,wallet,p,name,mobs[m["id"]][0],m,dmg,primary,now,season,cid)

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
    elif cmd=="quest":
        op=b.get("op")
        if op!="view":
            check(op in ("take","finish","pin","giver","unpin","boss","ritual"),"quest")
            if op=="boss":
                check(story.awake(p,bio),"ritual")
                p["arena"]=bio
            elif op=="ritual":
                check(bio==destination,"gate")
                p.pop("arena",None)
                out["accepted"]=story.follow_ritual(p,bio,b.get("id"))
            else:
                p.pop("arena",None)
                who=None
                if op=="finish":
                    check(not p.get("room") and regions.hub(*regions.cell(p)),"range")
                    who=min(story.NAMES,key=lambda n:near(p,regions.village(bio)*regions.W+village[n][0],village[n][1]))
                    check(near(p,regions.village(bio)*regions.W+village[who][0],village[who][1])<=42,"range")
                quest_reward(story.act(p,bio,b.get("id"),who,op))
        out["journal"]=story.describe(p,bio,village,True)
    elif cmd=="contracts":
        op=b.get("op")
        check(op in ("view","join","drop","claim"),"quest")
        out["contracts"],xp=story.contract(db,clan,uid,op,b.get("id"),b.get("role"))
        quest_reward(xp)
    elif cmd=="temper":
        check(p.get("room",{}).get("kind")=="forge" and near(p,480+last_zone[0]*regions.W,326+last_zone[1]*regions.H)<=42,"range")
        db.execute("INSERT INTO ow_temper(uid,ready) VALUES(?,0) ON CONFLICT(uid) DO NOTHING",(uid,))
        check(db.execute("UPDATE ow_temper SET ready=? WHERE uid=? AND ready<=?",(now+28800,uid,now)).rowcount==1,"cooldown")
        party.bind(p,sv,p["active"],op="temper")
        out["crafted"]=True
    elif cmd=="create":
        check(len(p["heroes"]) == 1 and b.get("cls") in CLASSES and b["cls"] != hero["cls"], "class")
        recruit=new_hero(b["cls"])
        recruit.update(gear=[0,0])
        p["heroes"].append(recruit)
        party.initialize(p,sv)
    elif cmd=="switch":
        check(len(p["heroes"])==2 and now >= p["switch"], "cooldown")
        p.update(active=1-p["active"], switch=now+1.5)
        if p["active"]!=sv.get("owSlot",0):
            party.swap(sv)
    elif cmd=="reclass":
        party.reclass(server,uid,sv,p,b.get("cls"),now,b.get("slot",1),b.get("price"))
        out["changed"]=True
    elif cmd in ("train","path","equip"):
        key=b.get({"train":"what","path":"key","equip":"slot"}[cmd])
        check(type(key) is int if cmd=="equip" else isinstance(key,str),"invalid")
        party.bind(p,sv,p["active"],op=cmd,key=key)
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
        check(regions.biome(zone[0])==bio,"gate")
        places=(regions.inside(p) if p.get("room") else regions.region(*zone,MAP))["places"]
        check(i%16<len(places))
        x,y,kind,_=places[i%16]
        x+=zone[0]*regions.W
        y+=zone[1]*regions.H
        check(near(p,x,y) <= 42, "range")
        out["place"] = kind
        if kind in ("door","forge","outside"):
            check(now>=p.get("combat_until",0) and not p.get("effects"),"combat")
            if kind=="outside":
                room=p.pop("room")
                p.update(x=room["x"],y=room["y"])
            else:
                p.update(room=dict(kind=kind,x=x,y=y),x=zone[0]*regions.W+480,y=zone[1]*regions.H+364)
                record("artisan" if kind=="forge" else "herbal")
            p.update(tick=now,credit=0,vx=0,vy=0)
        elif kind=="artisan":
            due=db.execute("SELECT ready FROM ow_temper WHERE uid=?",(uid,)).fetchone()
            out["wait"]=max(0,math.ceil(due[0]-now)) if due else 0
        elif kind=="herbal":
            hero["hp"]=stats(hero)["maxhp"]
        elif kind=="find":
            record("find",i%16)
            out["discovery"]=places[i%16][3]
        elif kind=="mist":
            travel((bio+1)%9)
        elif kind=="board":
            period = b.get("period","today")
            check(period in ("today","3","7","season","all"))
            start = {"today":(now+10800)//86400*86400-10800,"3":now-259200,"7":now-604800}.get(period,0)
            events = db.execute("""SELECT moment,payload FROM ow_history WHERE moment>=?
                                AND (season=? OR ?=1) ORDER BY moment DESC LIMIT 100""",
                                (start, season, int(period!="season"))).fetchall()
            out["leaders"]=[dict(name=n,cls=server.CLS_RU.get(c,c),floor=f,level=l)
                            for n,c,f,l in db.execute("SELECT name,cls,room,level FROM players WHERE flagged=0 AND room>0 ORDER BY room DESC,reached ASC LIMIT 10").fetchall()]
            out["events"] = [dict(json.loads(data), moment=t) for t,data in events]
        elif kind=="elder":
            hero["hp"] = stats(hero)["maxhp"]
        elif kind=="scribe":
            # Reading the archive never claims a cache, consumes items or charges energy.
            out["decoded"] = sum(bool(found) for found in p["found"])
        elif kind=="smith":
            check(rows and rows[1]["done"], "project")
            check(p["bag"][2] >= 2,"materials")
            party.bind(p,sv,p["active"],op="forge")
            p["bag"][2]-=2
        else:
            if kind=="gate":
                check(rows and rows[0]["done"], "project")
                check(now >= p.get("return_at",0), "cooldown")
                wallet.spend("expedition", "gate:"+secrets.token_hex(16))
                p["return_at"] = now+60
                reward(p,sv,p["active"],40,4,out)
                event(db, now, season, name+" нашёл карту глубин", "Экспедиция в подземный архив", "first:depths")
            else:
                check(i not in p["caches"], "empty")
                check(kind!="vault" or (rows and rows[3]["done"]), "project")
                p["caches"].append(i)
                record("cache")
                reward(p,sv,p["active"],0,4 if kind=="vault" else int(i==5),out,drop=dict(slot="weapon",level=hero["level"],rarity=3 if kind=="vault" else 1))
    elif cmd=="leave":
        p["token"] = ""
    changed=[]
    for slot,m in mobs.values():
        if m.pop("_dirty",False) or m.get("slow",0)>now:
            changed.extend((slot,dump(m)))
    if changed:
        db.execute("INSERT INTO ow_encounter(slot,state) VALUES "+",".join(["(?,?)"]*(len(changed)//2))+
                   " ON CONFLICT(slot) DO UPDATE SET state=excluded.state",tuple(changed))
    if cmd in ("projects","give","enter"):
        out["projects"] = [dict(total=r["total"], done=r["done"], members=list(r["members"].values()),
                                mine=r["members"].get(str(uid),{}).get("n",0)) for r in rows]
    rewards = db.execute("SELECT encounter,payload FROM ow_reward WHERE uid=?", (uid,)).fetchall()
    for encounter, raw in rewards:
        sv=sv or server._save_of(uid)
        index,xp,material,*extra=json.loads(raw)
        kind,kill_bio=extra or ("mob",0)
        record("elite" if kind=="champion" else kind,area=kill_bio)
        if cfg.bonus and cfg.phase in ("full","hybrid") and not p["found"][material]:
            wallet.record("discovery:"+str(material), "discovery", 0, cfg.bonus, encounter=encounter)
        recipient=p["heroes"][index]
        recipient["kills"]+=1
        drop=None
        if recipient["kills"]<=2 or kind in ("mini","guardian","lord") or secrets.randbelow(5 if kind=="mob" else 2)==0:
            slot=("weapon","armor")[recipient["kills"]-1] if recipient["kills"]<=2 else secrets.choice(["weapon","weapon","armor","helmet","boots","ring"])
            rarity=dict(mob=0,champion=1,mini=2,guardian=3,lord=4)[kind]
            drop=dict(slot=slot,level=15+kill_bio*20,rarity=min(4,rarity+int(secrets.randbelow(6)==0)))
        reward(p,sv,index,xp,material,out,drop)
        if kind=="lord":
            out["access"]=regions.access(db,uid,cid,birth)
            out["victory"]=kill_bio
        db.execute("DELETE FROM ow_reward WHERE uid=? AND encounter=?", (uid, encounter))
    hero=p["heroes"][p["active"]]
    bio=regions.biome(regions.cell(p)[0])
    village=regions.settlement(regions.village(bio))["places"]
    out["awakened"]=[i for i in out["access"] if story.awake(p,i)]
    if cmd in ("enter","travel","quest","use") or changed_roads or rewards:
        out["ritualProgress"]={i:story.ritual_progress(p,i) for i in out["access"]}
    if p.get("arena")!=bio or out.get("victory")==bio or bio not in out["awakened"]:
        p.pop("arena",None)
    out["track"]=story.describe(p,bio,village)
    if "arena" in p and not p.get("room"):
        lord=next((m for _,m in mobs.values() if m["kind"]=="lord"),None)
        out["track"]=story.boss_target(bio,lord)
    # Players can walk to the arena before the ritual. Show the entrance
    # marker only, and never expose the actual encounter or accept hits.
    if bio not in out["awakened"] and not p.get("room") and regions.cell(p)==(regions.anchor(bio),0):
        out["sealed"]=story.boss_target(bio)
    if sv and (cmd in ("enter","create","switch","train","path","equip","reclass","temper") or rewards or out.get("loot") or out.get("place")=="smith"):
        party.store(db,uid,sv,out)
        p["revision"]=sv["owRev"]
    elif cmd=="move" and "rev" in b and b["rev"]!=p.get("revision"):
        party.snapshot(server._save_of(uid),out)
    if cmd in ("enter","reclass"):
        stars=server._stars_state(uid)
        out.update(balance=stars["balance"],mainPrice=0 if stars["class_free"] else server.PRICE["class"])
    transitioned=out.get("place") in ("door","forge","outside","mist")
    if transitioned:
        others,mobs=[],{}
    if transitioned or changed_roads or forced or cmd in ("move","enter","hit","travel") or "steps" in b or last_zone!=regions.cell(p):
        refresh=(transitioned or changed_roads or forced or cmd in ("enter","travel") or
                 last_zone!=regions.cell(p) or ("zone" in b and list(last_zone)!=b["zone"]) or
                 ("inside" in b and b["inside"]!=bool(p.get("room"))))
        regions.explore(db,uid,p,MAP,out,refresh)
    if cmd=="atlas":
        out["atlas"]=db.execute("SELECT zone,bits FROM ow_fog WHERE uid=? ORDER BY zone", (uid,)).fetchall()
    if hero["dead"] or forced or now-p["tick"]>.55:
        p.update(vx=0,vy=0)
    public=dict(x=p["x"],y=p["y"],awake=bio in out["awakened"],cls=hero["cls"],name=server.CLS_RU[hero["cls"]]+" · "+p["mark"][:5],mark=p["mark"],
                bubble=p["bubble"],until=p["until"],dead=hero["dead"],gear=hero["gear"],second=p["active"],
                vx=p.get("vx",0),vy=p.get("vy",0),face=p.get("face",1),at=min(now,p["tick"]),attack=p.get("attack_at",0))
    if hero["cls"] in paths.PATHS:
        public["outfit"]=paths.outfit(hero)
    if p.get("attack_at",0)>now-.6:
        public["cast"]=p.get("cast")
    visible=[{k:v for k,v in e.items() if k in ("id","tk","x","y","end","ally","n","zap","tx","ty","r","type","k")}
             for e in p.get("effects",[]) if e["type"]!="dot"]
    if visible:
        public["effects"]=visible
    public_json=dump(public)
    if cmd=="leave" or p.get("room"):
        db.execute("DELETE FROM ow_presence WHERE uid=?",(uid,))
    else:
        db.execute("""INSERT INTO ow_presence(uid,bx,bycell,x,y,expires,data) VALUES(?,?,?,?,?,?,?)
            ON CONFLICT(uid) DO UPDATE SET bx=excluded.bx,bycell=excluded.bycell,x=excluded.x,y=excluded.y,
            expires=excluded.expires,data=excluded.data""",
            (uid,math.floor(p["x"]/512),math.floor(p["y"]/512),p["x"],p["y"],now+4,public_json))
    db.execute("""INSERT INTO ow_party(uid,state,public_view,online_until) VALUES(?,?,?,?)
               ON CONFLICT(uid) DO UPDATE SET state=excluded.state,public_view=excluded.public_view,
               online_until=excluded.online_until""", (uid,dump(p),public_json,now+6 if cmd!="leave" else 0))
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
    p.pop("warning",None)
    p.pop("story",None)
    p.pop("roads",None)
    p["effects"]=visible
    out["mobs"] = []
    for _, m in (mobs[key] for key in sorted(mobs)):
        people=m.pop("contributors")
        m["paid"]=str(uid) in people
        if m["kind"]=="lord":
            m.pop("cycle",None)
            m.pop("next_cast",None)
            if not m["hp"]:
                m.pop("spell",None)
            m.update(title=lords.NAMES[m["bio"]],fighters=len(people),mine=people.get(str(uid),{}).get("damage",0))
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
        for key in ("sheet","px","spells","ranks","spec"):
            h.pop(key,None)
        if h["cls"] in paths.PATHS:
            h.update(outfit=paths.outfit(h))
    if cmd in ("enter","use") or rewards:
        out["book"] = [[title, story if p["found"][i] else ""] for i,(title,story) in enumerate(BOOK)]
    return dict(out, party=p, energy=wallet.view())

