"""Shared arena time and world-space attack geometry. All lengths are game pixels."""
import math

NAMES=("Меднорог","Сова полуночи","Безымянный король","Жабий идол","Горновик",
       "Лев зенита","Жемчужная мать","Чёрный архонт","Последний Создатель")

# The first technique is followed by the second one. Below half health
# the signature opens the next cycle, with denser but still avoidable patterns.
MOVES=(
    (("Корни из глубин","Отойди от метки"),("Тысяча ветвей","Встань между корнями")),
    (("Куранты","Отойди от стрелок"),("Нулевая минута","Нырни внутрь циферблата")),
    (("Первый росчерк","Сместись в сторону"),("Банкай · алая тушь","Выйди из креста клинков")),
    (("Капли соли","Выйди из луж"),("Соляная печать","Держись в светлом кольце")),
    (("Кулаки горна","Не стой перед кулаками"),("Падение солнца","Отбеги от метеора")),
    (("Когти зенита","Между следами безопасно"),("Сверхформа · золотая грива","Отойди от льва")),
    (("Гребни прилива","Пройди между волнами"),("Лунный отлив","Не стой на гребне")),
    (("Зеркальный разлом","Сойди с диагоналей"),("Расширение территории","Укройся в глазу тени")),
    (("Чертёж неба","Найди пустую клетку"),("Девятая печать","Пройди между лучами"))
)


def areas(bio,signature,rage,x,y,tx,ty,cycle):
    zones=[]
    aim=math.atan2(ty-y,tx-x)
    def disk(u,v,r):
        zones.append(["disk",round(u),round(v),r])
    def ring(a,b):
        zones.append(["ring",x,y,a,b])
    def beam(angle,width=10,offset=0,length=125):
        u,v=math.cos(angle),math.sin(angle)
        a,b=x-v*offset,y+u*offset
        zones.append(["beam",round(a-u*length),round(b-v*length),round(a+u*length),round(b+v*length),width])
    def spokes(n,theta=0,width=8):
        for i in range(n):
            beam(theta+math.pi*i/n,width)
    def petals(n,r,size):
        for i in range(n):
            a=aim+math.tau*i/n
            disk(x+r*math.cos(a),y+r*math.sin(a),size)
    bonus=1 if rage else 0
    if bio==0:
        if signature:
            spokes(3+bonus,aim,7)
        else:
            disk(tx,ty,32+bonus*6)
            petals(4+bonus,73,17)
    elif bio==1:
        if signature:
            ring(34-bonus*6,127)
        else:
            spokes(2+bonus,cycle*.48,9)
    elif bio==2:
        if signature:
            spokes(2+bonus,aim+math.pi/4,11)
        else:
            beam(aim,15+bonus*4,length=154)
    elif bio==3:
        if signature:
            disk(x,y,28+bonus*6)
            ring(75,144)
        else:
            petals(5+bonus,58,22)
            disk(tx,ty,23)
    elif bio==4:
        if signature:
            disk(tx,ty,56+bonus*10)
        else:
            for d in (-1,1):
                disk(x+34*d,y,36+bonus*4)
    elif bio==5:
        if signature:
            disk(x,y,74+bonus*10)
        else:
            for n in (-1,0,1):
                beam(aim,8+bonus*2,43*n)
    elif bio==6:
        if signature:
            ring(16,46+bonus*4)
            ring(88-bonus*6,132)
        else:
            for n in (-1,0,1):
                beam(math.pi/2 if cycle%4 else 0,12+bonus*3,n*64)
    elif bio==7:
        if signature:
            ring(32-bonus*5,156)
        else:
            spokes(2,math.pi/4,12+bonus*4)
    elif signature:
        spokes(4+bonus,cycle*.33,7)
        ring(102,127)
    else:
        for i in (-1,1):
            beam(0,9+bonus*2,i*30)
            beam(math.pi/2,9+bonus*2,i*30)
    return zones


def covers(zone,x,y):
    kind,u,v,*args=zone
    if kind=="disk":
        return math.hypot(u-x,v-y)<=args[0]
    if kind=="ring":
        return args[0]<=math.hypot(u-x,v-y)<=args[1]
    a,b,w=args
    dx,dy=a-u,b-v
    t=max(0,min(1,((x-u)*dx+(y-v)*dy)/max(1,dx*dx+dy*dy)))
    return math.hypot(x-u-t*dx,y-v-t*dy)<=w


def tick(m,now,p,hero,closest,distance):
    """Return (casting, hit fraction). A shared cast is frozen until recovery.
    The per-account receipt survives swaps, so one cast can never hit twice.
    """
    b=m["bio"]
    rage=m["hp"]*2<=m["maximum"]
    spell=m.get("spell")
    if spell and now>spell["at"]+1.15:
        m.pop("spell")
        m["_dirty"]=True
        spell=None
    if not spell and closest and distance<=132 and now>=m.get("next_cast",0):
        cycle=m.get("cycle",0)
        if rage and not m.get("rage"):
            cycle|=1
        sig=cycle%2
        duration=(2.25 if sig else 1.8)-(.12 if rage else 0)
        x,y=round(m["x"]),round(m["y"])
        zones=areas(b,sig,rage,x,y,closest["x"],closest["y"],cycle)
        title,hint=MOVES[b][sig]
        spell=dict(start=now,at=now+duration,title=title,hint=hint,zones=zones,sig=sig,charged=rage)
        m.update(spell=spell,cycle=cycle+1,rage=rage,angry=True,_dirty=True,
                 next_cast=spell["at"]+(3.1 if rage else 4.0))
        m.pop("wind",None)
        m.pop("victim",None)
    if not spell:
        return False,0
    receipt=[m["born"],spell["start"]]
    remaining=spell["at"]-now
    if remaining>=.48 and not hero["dead"]:
        p["warning"]=receipt
    if remaining<=0 and p.get("warning")==receipt:
        p.pop("warning")
        if remaining>=-1.1 and not hero["dead"] and any(covers(z,p["x"],p["y"]) for z in spell["zones"]):
            return True,.24+.10*spell["sig"]+.04*spell["charged"]
    return True,0
