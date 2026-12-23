"""Deterministic world regions. All positions are in continuous world coordinates."""
import math
import random
from functools import lru_cache

from energy import check
from world_lords import NAMES as LORDS

W, H, EDGE = 960, 720, 1024
SPEED = 90
BIOMES = ("Медный бор", "Иней", "Вересковая пустошь", "Соляные топи", "Тлеющий разлом",
          "Янтарные дюны", "Лазурные сады", "Обсидиановая ночь", "Венец Создателей")
# Keep the old monster type for damage tags and existing encounter records.
LORD_ART = ("minotaur","lich","king","spiderq","firelord","worm","spirit","abyss","statue")

# A central continent and eight wide strips to the east. Walking and travel
# both check the server-issued set of personal and clan passages.
def biome(i):
    return min(8,max(0,(i+64)//128))


def anchor(n):
    return min(EDGE-1,n*128+2)


def bounds(n):
    return (-EDGE if not n else n*128-64, EDGE if n==8 else n*128+63)


def start(uid):
    return uid % 4


def village(n):
    return anchor(n)-2


def hub(i,j):
    return j==0 and i==village(biome(i))


def home_pos(n):
    return village(n)*W+480,349


def access(db,uid,cid,birth=0):
    rows=db.execute("SELECT destination FROM ow_passage WHERE owner IN (?,?)",
                    ("u:"+str(uid),"c:"+str(cid) if cid else "-")).fetchall()
    return sorted({birth,*(r[0] for r in rows)})


def award(db,uid,cid,n):
    destination=(n+1)%len(BIOMES)
    for owner in ["u:"+str(uid)]+(["c:"+str(cid)] if cid else []):
        db.execute("INSERT INTO ow_passage(owner,destination) VALUES(?,?) ON CONFLICT(owner,destination) DO NOTHING",
                   (owner,destination))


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
        # Leave space for the attack patterns, with the same encounter IDs.
        spawns[9]=(x+866,y+416,spawns[9][2],spawns[9][3])
        spawns.append((x+626,y+350,LORD_ART[bio],"lord"))
    for a,b,w,h,k in blocks:
        if k=="house":
            places.append([a+w//2,b+h+9,"door","Войти в дом"])
    return landscape(i,j,seed,blocks,places,[(a-x,b-y) for a,b,*_ in spawns]), spawns


def landscape(i,j,seed,blocks,places,points):
    rng=random.Random(seed ^ 38195)
    bio=biome(i)
    # Store every full-size prop once. Rendering, prediction, AI and dashes
    # consume the same footprint, including eaves and chimney.
    blocks=[list(v) for v in blocks]
    for v in blocks:
        if v[4] in ("house","forge"):
            v[1]-=23
            v[3]+=23
        elif v[4]=="wall":
            v[1]-=6
            v[3]+=6
    keep=points+[(x,y) for x,y,*_ in places]
    for _ in range(300):
        a,b=rng.randrange(16,W-44),rng.randrange(15,H-60)
        if i==anchor(bio) and j==0 and math.hypot(a+15-626,b+22-350)<164:
            continue
        if abs(b-330)<56 or abs(a-465)<50 or (hub(i,j) and 315<a<608 and 197<b<393):
            continue
        tree=rng.random()<.73
        w,h=(rng.randrange(23,34),rng.randrange(34,49)) if tree else (rng.randrange(12,21),rng.randrange(9,16))
        if any(a-33<x<a+w+33 and b-32<y<b+h+32 for x,y in keep):
            continue
        if any(a<x+u+7 and a+w>x-7 and b<y+v+7 and b+h>y-7 for x,y,u,v,_ in blocks):
            continue
        blocks.append([a,b,w,h,"tree" if tree else "rock"])
    return dict(i=i,j=j,seed=seed,biome=bio,title=BIOMES[bio],base=address(i,j),hub=hub(i,j),
                west=i==bounds(bio)[0],east=i==bounds(bio)[1],blocks=blocks,places=places)


@lru_cache(maxsize=9)
def settlement(i):
    # Late import avoids a cycle while the game constants are initialized.
    from open_world import MAP, SPAWNS
    from world_story import CHAPTERS, SITES
    places=[list(v) for v in MAP["places"]]
    for k,name in zip(SITES,CHAPTERS[biome(i)][1]):
        places[k][3]=name
    return landscape(i,0,1782+i,MAP["blocks"],places,[(x,y) for x,y,*_ in SPAWNS])


def region(i,j,home):
    return settlement(i) if hub(i,j) else wild(i,j)[0]


def inside(p):
    i,j=cell(p)
    forge=p["room"]["kind"]=="forge"
    return dict(i=i,j=j,seed=1,biome=biome(i),base=address(i,j),interior=True,
                title="Кузница Рады" if forge else "Дом травника",
                blocks=[[0,0,W,298,"edge"],[0,411,W,H-411,"edge"],[0,298,392,113,"edge"],
                        [568,298,W-568,113,"edge"],[399,300,42,37,"bench"],[521,300,38,33,"bench"],
                        [402,373,40,28,"bench"],[518,374,44,28,"bench"]],
                places=[[480,405,"outside","Выйти на улицу"],
                        [480,326,"artisan" if forge else "herbal","Рада · кузнец" if forge else "Тим · травник"]])


def blocked(z,x,y):
    return any(a-6<x<a+w+6 and b-5<y<b+h+5 for a,b,w,h,_ in z["blocks"])


def unstick(p,home):
    i,j=cell(p)
    z=region(i,j,home)
    x,y=p["x"]-i*W,p["y"]-j*H
    if not blocked(z,x,y):
        return
    for d in range(5,181,5):
        for dx,dy in ((0,d),(0,-d),(d,0),(-d,0),(d,d),(-d,d),(d,-d),(-d,-d)):
            if 8<x+dx<W-8 and 8<y+dy<H-8 and not blocked(z,x+dx,y+dy):
                p.update(x=p["x"]+dx,y=p["y"]+dy)
                return
    p.update(x=i*W+480,y=j*H+349)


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
            if biome(i)!=start and biome(i) not in p.get("roads",()):
                p[axis]=old
                continue
            x,y=p["x"]-i*W,p["y"]-j*H
            z=inside(p) if p.get("room") else region(i,j,home)
            if blocked(z,x,y):
                p[axis]=old
    for k in ("x","y"):
        p[k]=round(p[k],3)


def inputs(p,steps,now,home,carry=None):
    """Packets carry durations and directions, never positions. Bound accumulated lag."""
    check(isinstance(steps,list) and len(steps)<=32)
    available=min(.55,max(0,now-p["tick"])+p.get("credit",0))
    p["tick"]=max(now,p["tick"])
    velocity=(0,0)
    # Both packets share one elapsed-time budget, including the credit cap.
    for step in (carry + steps if carry else steps):
        check(isinstance(step,list) and len(step)==3)
        dx,dy,dt=step
        check(all(type(n) in (float,int) and -1<=n<=1 for n in step) and dt>0)
        dt=min(dt,available)
        if dt:
            x,y=p["x"],p["y"]
            walk(p,dx,dy,dt,home)
            # Last accepted segment, including analog input and blocked axes.
            # The aggregate displacement points the wrong way after a turn.
            vx,vy=p["x"]-x,p["y"]-y
            scale=max(SPEED*dt,math.hypot(vx,vy))
            velocity=(round(vx/scale,3),round(vy/scale,3))
            available-=dt
    p["credit"]=min(.15,available)
    return velocity


def explore(db,uid,p,home,out,refresh):
    i,j=cell(p)
    if p.get("room"):
        if refresh:
            out["map"]=dict(width=W,height=H,edge=EDGE,speed=SPEED,i=i,j=j,bio=biome(i),zones=[inside(p)])
        return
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
            if abs(u)>EDGE or abs(v)>EDGE or biome(u) not in p.get("roads",[biome(i)]):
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
                        zones=[region(a,b,home) for a,b in neighbors(i,j) if biome(a) in p.get("roads",[biome(i)])])


def peers(db,uid,p,now):
    rows=db.execute("""SELECT data FROM ow_presence
        WHERE bx BETWEEN ? AND ? AND bycell BETWEEN ? AND ? AND expires>? AND uid<>?
        AND x BETWEEN ? AND ? AND y BETWEEN ? AND ?
        ORDER BY (x-?)*(x-?)+(y-?)*(y-?),uid LIMIT 96""",
        (p["x"]//512-2,p["x"]//512+2,p["y"]//512-2,p["y"]//512+2,now,uid,
         p["x"]-720,p["x"]+720,p["y"]-500,p["y"]+500,p["x"],p["x"],p["y"],p["y"])).fetchall()
    return [row[0] for row in rows]
