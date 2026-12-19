"""Deterministic world regions. All positions are in continuous world coordinates."""
import math
import random
from functools import lru_cache

from energy import check

W, H, EDGE = 960, 720, 1024
SPEED = 90
BIOMES = ("Медный бор", "Иней", "Вересковая пустошь", "Соляные топи", "Тлеющий разлом",
          "Янтарные дюны", "Лазурные сады", "Обсидиановая ночь", "Венец Создателей")
LORDS = ("Корневой исполин","Ледяной дозорный","Король пустоши","Болотный идол","Пепельный исполин",
         "Золотой страж","Хранитель приливов","Чёрный архонт","Последний Создатель")
LORD_ART = ("minotaur","lich","king","spiderq","firelord","worm","spirit","abyss","statue")

# A central continent and eight wide strips to the east. Travel between them
# only at a server-authorized waystone. All use distinct shared coordinates.
def biome(i):
    return min(8,max(0,(i+64)//128))


def anchor(n):
    return min(EDGE-1,n*128+2)


def bounds(n):
    return (-EDGE if not n else n*128-64, EDGE if n==8 else n*128+63)


def access(db,uid,cid):
    rows=db.execute("SELECT destination FROM ow_passage WHERE owner IN (?,?)",
                    ("u:"+str(uid),"c:"+str(cid) if cid else "-")).fetchall()
    return sorted({0,*(r[0] for r in rows)})


def award(db,uid,cid,n):
    if n>=8:
        return
    for owner in ["u:"+str(uid)]+(["c:"+str(cid)] if cid else []):
        db.execute("INSERT INTO ow_passage(owner,destination) VALUES(?,?) ON CONFLICT(owner,destination) DO NOTHING",
                   (owner,n+1))


TYPES = ("slime", "rat", "skeleton", "goblin", "spider", "orc", "cultist", "ghost", "golem", "sguard")


def cell(p):
    return math.floor(p["x"]/W), math.floor(p["y"]/H)


def address(i, j):
    if i == j == 0:
        return 0
    return ((j+EDGE)*(EDGE*2+1)+i+EDGE+1)*16


def neighbors(i, j):
    for y in range(max(-EDGE, j-1), min(EDGE, j+1)+1):
        for x in range(max(-EDGE, i-1), min(EDGE, i+1)+1):
            yield x, y


@lru_cache(maxsize=384)
def wild(i, j):
    seed = (address(i,j)*2654435761 + 1013904223) & 0xffffffff
    rng = random.Random(seed)
    rng.randrange(5)  # retain the original coordinate sequence
    bio = biome(i)
    x, y = i*W, j*H
    blocks, spawns, places = [], [], []
    # Keep both central roads clear and connect paths across region borders.
    for a in (80, 295, 554, 773):
        for b in (80, 472):
            left, top = a+rng.randrange(32), b+rng.randrange(36)
            kind = rng.choice(("wall", "wall", "lake", "lake", "house"))
            blocks.append([left, top, rng.randint(55, 96), rng.randint(35, 75), kind])
            rank = rng.choice(("mob", "mob", "champion", "mini" if b == 472 else "mob"))
            typ = TYPES[rng.randrange(8,10) if rank == "mini" else (rng.randrange(6)+bio)%8]
            spawns.append((x+left+35, y+top+117, typ, rank))
    for a,b in ((225,310),(725,410)):
        spawns.append((x+a,y+b,rng.choice(TYPES[:6]),"mob"))
    for a,b in ((244,160),(690,550)):
        places.append([a+rng.randrange(25),b+rng.randrange(23),"cache","Тайник"])
    if i==anchor(bio) and j==0:
        spawns.append((x+626,y+350,LORD_ART[bio],"lord"))
    return dict(i=i,j=j,seed=seed,biome=bio,title=BIOMES[bio],base=address(i,j),
                blocks=blocks,places=places), spawns


def region(i,j,home):
    if not (i or j):
        return dict(i=0,j=0,seed=1782,biome=-1,title="Долина Создателей",
                    base=0,blocks=home["blocks"],places=home["places"])
    return wild(i,j)[0]


def walk(p,dx,dy,seconds,home):
    start=biome(cell(p)[0])
    length=max(1,math.hypot(dx,dy))
    steps=max(1,math.ceil(seconds*SPEED/5))
    stride=seconds*SPEED/length/steps
    for _ in range(steps):
        for axis,delta,size in (("x",dx,W),("y",dy,H)):
            if not delta:
                continue
            old=p[axis]
            p[axis]=max(-EDGE*size+9,min((EDGE+1)*size-9,old+delta*stride))
            i,j=cell(p)
            if biome(i)!=start:
                p[axis]=old
                continue
            x,y=p["x"]-i*W,p["y"]-j*H
            blocks=wild(i,j)[0]["blocks"] if i or j else home["blocks"]
            if any(a-6<x<a+w+6 and b-5<y<b+h+5 for a,b,w,h,_ in blocks):
                p[axis]=old
    for k in ("x","y"):
        p[k]=round(p[k],3)


def inputs(p,steps,now,home):
    """Packets carry durations and directions, never positions. Bound accumulated lag."""
    check(isinstance(steps,list) and len(steps)<=32)
    available=min(.55,max(0,now-p["tick"])+p.get("credit",0))
    p["tick"]=max(now,p["tick"])
    for step in steps:
        check(isinstance(step,list) and len(step)==3)
        dx,dy,dt=step
        check(all(type(n) in (float,int) and -1<=n<=1 for n in step) and dt>0)
        dt=min(dt,available)
        if dt:
            walk(p,dx,dy,dt,home)
            available-=dt
    p["credit"]=min(.15,available)


def explore(db,uid,p,home,out,refresh):
    i,j=cell(p)
    # A visited tile covers 32 x 30 world pixels. A 720-bit mask per region.
    ax,ay=math.floor(p["x"]/32),math.floor(p["y"]/30)
    if not refresh and p.get("tile")==[ax,ay]:
        return
    p["tile"]=[ax,ay]
    changes={}
    for x in range(ax-3,ax+4):
        for y in range(ay-3,ay+4):
            if (x-ax)**2+(y-ay)**2>10:
                continue
            u,v=x//30,y//24
            if abs(u)>EDGE or abs(v)>EDGE or biome(u)!=biome(i):
                continue
            key=address(u,v)
            changes[key]=changes.get(key,0)|(1<<((y%24)*30+x%30))
    keys=[address(*c) for c in neighbors(i,j)] if refresh else list(changes)
    seen=dict(db.execute("SELECT zone,bits FROM ow_fog WHERE uid=? AND zone IN ("+
                         ",".join("?"*len(keys))+")",(uid,*keys)).fetchall())
    for key,mask in changes.items():
        new=format(int(seen.get(key,"0"),16)|mask,"x")
        if new!=seen.get(key):
            db.execute("""INSERT INTO ow_fog(uid,zone,bits) VALUES(?,?,?)
                ON CONFLICT(uid,zone) DO UPDATE SET bits=excluded.bits""",(uid,key,new))
            seen[key]=new
    out["fog"]=seen
    if refresh:
        out["map"]=dict(width=W,height=H,edge=EDGE,speed=SPEED,i=i,j=j,bio=biome(i),
                        zones=[region(a,b,home) for a,b in neighbors(i,j) if biome(a)==biome(i)])


def peers(db,uid,p,now):
    rows=db.execute("""SELECT data FROM ow_presence
        WHERE bx BETWEEN ? AND ? AND bycell BETWEEN ? AND ? AND expires>? AND uid<>?
        AND x BETWEEN ? AND ? AND y BETWEEN ? AND ?
        ORDER BY (x-?)*(x-?)+(y-?)*(y-?),uid LIMIT 96""",
        (p["x"]//512-2,p["x"]//512+2,p["y"]//512-2,p["y"]//512+2,now,uid,
         p["x"]-720,p["x"]+720,p["y"]-500,p["y"]+500,p["x"],p["x"],p["y"],p["y"])).fetchall()
    return [row[0] for row in rows]
