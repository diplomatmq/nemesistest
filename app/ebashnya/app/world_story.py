"""The Lantern Keepers. Quest events come only from world interactions and kills."""
import json
from functools import lru_cache
from energy import check, dump
import world_regions as land

# Four sites, the names of the lost pieces, and successive discoveries.
CHAPTERS = [
 ("Первый луч",("Янтарный пень","Ржавый колодец","Гнездо сойки","Треснувший гонг"),"медную жилу",
  "По ночам корни стучат в пол. Вчера я узнал ритм старого маяка. Под корой спрятан провод.",
  "Медь ещё тёплая. На ней следы клыков. Отгони тварей, пока я запаиваю разрыв.",
  "По проводу идут две мелодии. Запиши обе на воск. Если совместить их, услышишь голос.",
  "Это моя дочь Эна. Она просит погасить маяк. У великана есть ключ от нижней лестницы.",
  "В корнях нашли детскую рукавицу и горсть снега. Вот куда ушёл свет."),
 ("Снег помнит",("Синяя прорубь","Иней на рельсах","Снежное гнездо","Ледяное било"),"осколок с отпечатком руки",
  "Здесь замёрзло целое утро. Из проруби слышен смех, будто дети всё ещё катаются на льду.",
  "Внутри осколка тень часового. Не могу растопить лёд, пока зверьё сбивает мехи.",
  "Найди две остановившиеся стрелки. Стрелки замерли в разное время, хотя часы были одни.",
  "Дозорный остановил часы, чтобы спасти смену от обвала. Сними караул с моста.",
  "Вода снова течёт. Среди имён спасённых нет ни одного взрослого."),
 ("Письма без чернил",("Курган писца","Колесо печати","Сухая купель","Лиловый звон"),"лист вересковой бумаги",
  "Почтальон шёл сюда семь лет. В его сумке остались только белые листы. Нужен один образец.",
  "Чернила проступают от жара. Мне нужен спокойный вечер у печи. Расчисти тропу.",
  "Два обрывка сложатся в письмо. Присмотрись к обратной стороне.",
  "Король запретил печатать карту подземных ходов. Разрушь его заставу и верни матрицу.",
  "Письмо подписано Эной. Она собирала детей у соляной дороги."),
 ("Соль на пороге",("Остов барки","Соляная чаша","Омут лодочника","Колокол причала"),"доску с зарубками",
  "Лодочник зарубками считал пассажиров. Хочу знать, все ли добрались до причала.",
  "Девять зарубок. А лодка вмещает восемь. Выгони тех, кто роется в иле у пристани.",
  "На обеих гирях весов сохранилась соль. Собери пробы, я взвешу девятого пассажира.",
  "Девятым был огонь в сосуде. Идол держит судно на цепи, разбей охрану.",
  "Сосуд пуст. На дне чёрное стекло с клеймом кузницы."),
 ("Сердце печи",("Чёрная фурма","Остывший жёлоб","Тигель","Сигнальная плита"),"каплю стекла",
  "Печь тянет дым вниз. Такой огонь я видел только однажды, когда мы отливали основание Башни.",
  "Это стекло для линзы. Хищники гнездятся в золе. Пока они рядом, горн не разжечь.",
  "На двух формах остались половины клейма. Сними слепки тёплым воском.",
  "Я сама заказала линзу, чтобы вернуть свет в шахты. Стражи приняли её за оружие.",
  "Жар стал тише. Луч выжег в песке след огромного циферблата."),
 ("Цена полудня",("Ступень солнца","Песочные весы","Сломанный гномон","Золотой гонг"),"солнечную стрелку",
  "Путники здесь не стареют, зато каждый закат забывают вчерашний день. Верни тень часам.",
  "Эта стрелка отбрасывает тень на восток. Освободи площадку, проверю её на рассвете.",
  "В двух чашах песок разного возраста. Принеси по щепотке, не смешивай.",
  "Смотритель платит памятью людей за каждый час работы маяка. Останови сборщиков.",
  "Жители вспомнили свои имена. Один из них вспомнил и дорогу к морю."),
 ("Сад под волной",("Причал садовника","Раковина прилива","Сад кораллов","Поющий буй"),"раковину с жемчужиной",
  "Садовник сажал жемчуг вместо семян. Он говорил, так море вернёт потерянные голоса.",
  "Слышу в раковине шорох листьев. Убери хищников с берега, чтобы не спугнуть сад.",
  "Поймай по ноте с двух концов сада. Вместе они разбудят корни под волной.",
  "Голоса просят открыть шлюз. Охрана затопила дорогу по старому приказу.",
  "Прилив отступил. На мокрой дороге остались следы босых ног и чёрная пыль."),
 ("Тень мастера",("Зеркало шахты","Обсидиановый шов","Пустая каска","Чёрный камертон"),"черепок зеркала",
  "Моя тень перестала повторять за мной. В шахте она по-прежнему зажигает лампы.",
  "В черепке видно город под нами. Держи тварей вдали от зеркала, пока я шлифую край.",
  "Подземные фонари зажглись парами. Перенеси оба рисунка света на эту пластину.",
  "Архонт охранял копии тех, кто ушёл наверх. Его стража больше не различает живых и тени.",
  "В зеркале появился первый этаж Башни. У него нет потолка. Над ним наше небо."),
 ("Домой до рассвета",("Старый очаг","Пустая колыбель","Стол зодчих","Последний звон"),"ручку от двери",
  "На вершине стоит дом Эны. В нём заперты первые лучи каждого утра. Помоги открыть дверь.",
  "Я сам когда-то снял эту ручку. Дай время поставить её на место. Не подпусти тварей.",
  "Собери две половины колыбельной. Эна оставила песню тем, кто будет искать выход.",
  "Последний Создатель всё ещё ждёт смену. Проведи луч через его караул.",
  "За дверью ждут дети из первой смены. Ты вывел их к свету. Эна зажигает маяк для тех, кто ещё в пути.")
]
SIDE = [
 ("Мёд для дозора","смолу для улья","Ложная весна","Голос дятла","Клеймо лесоруба"),
 ("Белая почта","сухой мох для саней","Слепые окна","Подлёдный хор","Лезвие конька"),
 ("Оставшийся тираж","вересковый краситель","Вторая подпись","Адресат исчез","Сургучная тайна"),
 ("Безбилетник","сухую соль для переправы","Плата за лодку","Девятый вес","Монета со дна"),
 ("Уголь для сирот","жар для кухни","Шрам на мехах","Пепельный снег","Холодный шлак"),
 ("Песчаный караван","песок для часов","Часы вдовы","Второй полдень","Медаль часовщика"),
 ("Садовник на мели","черенок коралла","Больная роща","Шёпот отлива","Серебряная чешуя"),
 ("Смена без ламп","пыль для зеркал","Чужое отражение","Кто идёт следом","Тень без хозяина"),
 ("Пустое кресло","угли для очага","Письмо из дома","Непогашенная звезда","Десятый стул")
]
# Four completed deliveries unlock the final assignment. That assignment
# must be accepted before combat, and can only be delivered after victory.
BEACON=4
NAMES={1:"Ивар",2:"Мирон",7:"Лира"}
SITES=(10,11,12,14)
# A quest is accepted and delivered separately. Site tokens are held in the
# journal so a full bag or spending crafting materials cannot strand a story.
@lru_cache(maxsize=9)
def book(b):
    title,sites,part,intro,forge,clue,warning,end=CHAPTERS[b]
    side,material,errand,secret,smelt=SIDE[b]
    a,c,d,e=SITES[b%4:]+SITES[:b%4]
    def q(name,start,finish,line,kind,goal,after=None,hidden=None):
        return dict(name=name,start=start,finish=finish,line=line,kind=kind,goal=goal,after=after,hidden=hidden)
    return [
        q(title,1,2,intro+" Принеси Мирону "+part+".","find",[10]),
        q("Пока горит огонь",2,2,forge,"hunt",3+b%3,0),
        q("Две половины",2,7,clue,"find",[11,12],1),
        q("Последний караул",7,1,warning,"elite",1+b//4,2),
        q("Огонь маяка",1,1,"Для маяка нужна искра хранителя. Поучаствуй в победе над ним и вернись ко мне. Ключ достанется нанёсшему последний удар и его клану.","lord",1,3),
        q(side,7,1,"Обоз опаздывает уже третий день. Доставь Ивару "+material+".","find",[a,c]),
        q("Обратный путь",1,7,"Отнеси Лире мою записку. По дороге осмотри жильё у тракта, там могли остаться выжившие.","herbal",1,5),
        q(errand,2,2,"Мне нужен крепкий металл. Отбей у старшей стражи скобы для ворот.","mini",1),
        q("Дело мастера",2,1,"Рада знает, как снять ржавчину со скоб. Забери у неё готовый замок для Ивара.","artisan",1,7),
        q(secret,7,7,"Ты услышал странный звон. Повтори его у двух других памятников и принеси мне оттиски.","find",[d,e],hidden="echo"),
        q(smelt,2,2,"В тайнике и на наковальне один знак. Собери обломки, и я восстановлю клеймо.","elite",2,hidden="stamp"),
        q("Память · "+title,1,7,"Одна страница выпала из летописи. Найди три её части и верни Лире.","find",[a,d,e],hidden="page")
    ]


def journal(p,b):
    return p.setdefault("story",{}).setdefault(str(b),dict(done=[],active={},flags=[],pin=0))


def next_required(j):
    return next((i for i in range(BEACON) if i not in j["done"]),BEACON)


def unlocked(j):
    return bool(j and next_required(j)==BEACON and
                (str(BEACON) in j["active"] or BEACON in j["done"]))


def awake(p,b):
    return unlocked(p.get("story",{}).get(str(b)))


@lru_cache(maxsize=9)
def ritual(b):
    # Send the fixed quest descriptions once, without the side quests or secrets.
    places=dict(zip(SITES,CHAPTERS[b][1]))
    steps=[]
    for i,q in enumerate(book(b)[:BEACON+1]):
        if q["kind"]=="find":
            task="Осмотри " + " и ".join("«"+places[n]+"»" for n in q["goal"])
        elif i==BEACON:
            task="Прими задание у Ивара или здесь, чтобы открыть бой"
        else:
            task="Победи врагов" if q["kind"]=="hunt" else "Победи элиту"
        steps.append(dict(name=q["name"],issuer=NAMES[q["start"]],recipient=NAMES[q["finish"]],
                          task=task,total=need(q)))
    return steps


def ritual_progress(p,b):
    j=p.get("story",{}).get(str(b))
    if not j:
        return dict(id=0,state="take",n=0)
    i=next_required(j)
    q=book(b)[i]
    row=dict(id=i,state=stage(j,i,q),n=progress(j,i))
    if row["state"]=="work" and row["n"] and q["kind"]=="find":
        site=next(n for n in q["goal"] if n not in j["active"][str(i)])
        row["remaining"]=CHAPTERS[b][1][SITES.index(site)]
    return row


def available(j,i,q):
    return (i not in j["done"] and (q["after"] is None or q["after"] in j["done"]) and
            (not q["hidden"] or q["hidden"] in j["flags"]))


def need(q):
    return len(q["goal"]) if q["kind"]=="find" else q["goal"]


def progress(j,i):
    v=j["active"].get(str(i),0)
    return len(v) if isinstance(v,list) else v


def stage(j,i,q):
    if i in j["done"]:
        return "done"
    if str(i) not in j["active"]:
        return "take"
    return "finish" if progress(j,i)>=need(q) else "work"


def follow_ritual(p,b,expected):
    j=journal(p,b)
    i=next_required(j)
    check(type(expected) is int and i==expected and i not in j["done"],"quest")
    # Resume the same step without clearing already collected items or kills.
    taking=str(i) not in j["active"]
    act(p,b,i,None,"take" if taking else "pin")
    if i==BEACON and taking:
        j.pop("giver",None)
        p["arena"]=b
    return taking


def act(p,b,i,who,op):
    j=journal(p,b)
    if op=="unpin":
        j.update(pin=None)
        j.pop("giver",None)
        return 0
    check(type(i) is int and 0<=i<len(book(b)),"quest")
    q=book(b)[i]
    check(available(j,i,q),"quest")
    key=str(i)
    if op in ("pin","giver"):
        j["pin"]=i
        j.pop("giver",None)
        if op=="giver" and key in j["active"] and progress(j,i)<need(q):
            j["giver"]=i
        return 0
    if key not in j["active"]:
        check(op=="take" and who in (None,q["start"]),"quest")
        j["active"][key]=[] if q["kind"]=="find" else 0
        j["pin"]=i
        # A journal acceptance counts immediately. Visiting the issuer is optional.
        j["giver"]=i
        return 0
    check(op=="finish" and q["finish"]==who and progress(j,i)>=need(q),"quest")
    del j["active"][key]
    j["done"].append(i)
    j.pop("giver",None)
    j["pin"]=next((n for n,t in enumerate(book(b)) if available(j,n,t)),None)
    return payout(b,i)


def payout(b,i):
    return (60+30*b)*(6 if i==4 else 3 if i>=9 else 2 if i in (3,7) else 1)


def record(p,b,event,site=None):
    j=journal(p,b)
    def flag(k):
        if k not in j["flags"]:
            j["flags"].append(k)
    if event=="find" and site==14:
        flag("echo")
    if event in ("cache","artisan","mini","herbal"):
        flag(event)
    if {"cache","artisan"}<=set(j["flags"]):
        flag("stamp")
    if {"mini","herbal"}<=set(j["flags"]):
        flag("page")
    for i,q in enumerate(book(b)):
        k=str(i)
        if k not in j["active"]:
            continue
        if q["kind"]=="find" and event=="find":
            if site in q["goal"] and site not in j["active"][k]:
                j["active"][k].append(site)
        elif q["kind"]==event or (q["kind"]=="hunt" and event in ("mob","elite","mini")):
            j["active"][k]=min(need(q),j["active"][k]+1)


def boss_target(b,lord=None):
    x,y=land.anchor(b)*land.W+626,350
    if lord:
        x,y=lord["x"],lord["y"]
    return dict(state="boss",task=land.LORDS[b],x=x,y=y,respawn=lord.get("respawn",0) if lord else 0)


def describe(p,b,places,all_rows=False):
    j=journal(p,b)
    ox=land.village(b)*land.W
    rows=[]
    giver=j.get("giver")
    if giver is not None:
        gx,gy=places[book(b)[giver]["start"]][:2]
        if (progress(j,giver)>=need(book(b)[giver]) or
                (not p.get("room") and (p["x"]-ox-gx)**2+(p["y"]-gy)**2<=42**2)):
            j.pop("giver",None)
    for i,q in enumerate(book(b)):
        if not available(j,i,q):
            continue
        if not all_rows and i!=j["pin"]:
            continue
        value=progress(j,i)
        total=need(q)
        state=stage(j,i,q)
        who=q["finish"] if state=="finish" else q["start"]
        target=who
        if state!="work":
            task=("Сдать · " if state=="finish" else "Поговорить · ")+NAMES[who]
        elif not all_rows and j.get("giver")==i:
            state="giver"
            task="Заказчик · "+NAMES[who]
        elif q["kind"]=="find":
            target=next(n for n in q["goal"] if n not in j["active"][str(i)])
            task="Осмотреть · "+places[target][3]
        else:
            task,target={"hunt":("Охота",(380,404)),"elite":("Победить элиту",(312,511)),
                         "mini":("Победить мини-босса",(125,502)),"lord":(land.LORDS[b],(land.W*2+626,350)),
                         "artisan":("Зайти к Раде",9),"herbal":("Зайти к Тиму",8)}[q["kind"]]
        x,y=places[target][:2] if isinstance(target,int) else target
        x+=ox
        if p.get("room") and not all_rows:
            cx,cy=land.cell(p)
            x,y=cx*land.W+480,cy*land.H+405
            task="Выйти на улицу"
        row=dict(id=i,name=q["name"],task=task,x=x,y=y,n=value,total=total,state=state,who=who)
        if all_rows:
            row.update(line=q["line"],reward=payout(b,i),chapter=i<=BEACON,secret=i>=9,
                       giver=NAMES[q["start"]],recipient=NAMES[q["finish"]])
        rows.append(row)
    if all_rows:
        return dict(rows=rows,chapter=CHAPTERS[b][0],done=len(j["done"]),ending=CHAPTERS[b][-1] if 4 in j["done"] else "")
    return rows[0] if rows else None


CONTRACTS=[
 ("Снабжение заставы",(("mob",6),("cache",2),("elite",2))),
 ("Исчезнувший обоз",(("mini",1),("mob",10),("cache",3))),
 ("Смена караула",(("elite",4),("mini",2),("mob",12))),
 ("Операция «Горн»",(("cache",5),("elite",5),("mini",3))),
 ("Дорога к маяку",(("mob",18),("elite",6),("lord",1))),
 ("Девятый колокол",(("lord",1),("lord",1),("lord",1)))]
ROLES={"mob":"Обычные враги","elite":"Элита","mini":"Мини-боссы","cache":"Тайники","lord":"Хранители"}


def contract(db,clan,uid,op="view",index=None,role=None,event=None):
    """Three distinct account slots. Only a member's own verified events count."""
    check(clan,"clan")
    if op!="view":
        db.execute("INSERT INTO ow_contract(team,state) VALUES(?,?) ON CONFLICT(team) DO NOTHING",(clan,"{}"))
        db.execute("UPDATE ow_contract SET state=state WHERE team=?",(clan,))
    saved=db.execute("SELECT state FROM ow_contract WHERE team=?",(clan,)).fetchone()
    data=json.loads(saved[0]) if saved else {}
    members={str(v[0]) for v in db.execute("SELECT uid FROM clan_members WHERE clan=?",(clan.split("/",1)[1],)).fetchall()}
    paid=0
    me=str(uid)
    if op in ("join","claim","drop"):
        check(type(index) is int and 0<=index<len(CONTRACTS),"quest")
    result=[]
    for i,(name,goals) in enumerate(CONTRACTS):
        row=data.setdefault(str(i),[None]*3)
        closed=all(v and v["n"]>=g[1] for v,g in zip(row,goals))
        if not closed:
            for n,v in enumerate(row):
                if v and v["id"] not in members:
                    row[n]=None
        own=next((v for v in row if v and v["id"]==me),None)
        if i==index and op=="join":
            check(type(role) is int and 0<=role<3 and not own and not row[role],"role")
            row[role]=dict(id=me,n=0)
        if i==index and op=="drop":
            check(own and not closed,"role")
            row[row.index(own)]=None
        if not closed:
            for v,(k,n) in zip(row,goals):
                if v and v["id"]==me and event==k:
                    v["n"]=min(n,v["n"]+1)
        if op=="record":
            continue
        if i==index and op=="claim":
            check(closed and own and not own.get("paid"),"quest")
            own["paid"]=True
            paid=300*(i+1)
        result.append(dict(name=name,closed=closed,joined=bool(own),paid=bool(own and own.get("paid")),
                           seats=[dict(task=ROLES[k],total=n,n=v["n"] if v else 0,
                                       taken=bool(v),mine=bool(v and v["id"]==me)) for v,(k,n) in zip(row,goals)]))
    if op!="view":
        db.execute("UPDATE ow_contract SET state=? WHERE team=?",(dump(data),clan))
    return result,paid
