"""Specializations of the nine world classes. Values are per purchased rank."""
from energy import check

# Keep the Tower path identifiers scoped by class. Slot order is weapon, armor.
def path(key, name, outfit, weapon, armor, *nodes):
    return dict(id=key, name=name, outfit=outfit, items=[weapon,armor], nodes=[
        dict(name=title, effect=effect, value=value, text=text, level=level)
        for level,(title,effect,value,text) in zip((2,5,8),nodes,strict=True)])


PATHS = {
    "paladin":[
        path("keeper","Хранитель","Собор рассвета","Колокол зари","Латы собора",
             ("Благословение","healing",.06,"Лечение +6%"),
             ("Обитель","aura",.14,"Урон освящения +14%"),
             ("Эгида","shield",.08,"Прочность щита +8%")),
        path("avenger","Каратель","Закатный дозор","Судный молот","Багряный панцирь",
             ("Молот небес","basic",.04,"Удар молотом +4%"),
             ("Возмездие","reflect",.05,"Отразить 5% полученного урона"),
             ("Сияние","aura_size",5,"Радиус освящения +5"))],
    "vampire":[
        path("swarmlord","Повелитель стаи","Чёрный рой","Крыло ночи","Мантия стаи",
             ("Ночная стая","summon",.08,"Урон мышей +8%"),
             ("Кровные узы","pet_drain",.015,"Лечение от мышей +1,5% их урона"),
             ("Колония","pet_time",.6,"Мыши живут на 0,6 с дольше")),
        path("bloodcount","Кровавый граф","Род Багрянца","Алая игла","Камзол графа",
             ("Гемофаг","drain",.008,"Лечение на 0,8% прямого урона"),
             ("Багровый удар","second",.12,"Кровавый поцелуй +12% урона"),
             ("Пир крови","finish",.06,"Урон по целям ниже 40% HP +6%"))],
    "orc":[
        path("chief","Вождь","Тотем предков","Каменный зуб","Мех вожака",
             ("Закалённый","defense",.025,"Защита +2,5%"),
             ("Клич вождя","war_time",.5,"Боевой клич дольше на 0,5 с"),
             ("Полководец","war_atk",.04,"Под кличем атака +4%")),
        path("brute","Громила","Дробитель скал","Громосек","Железная шкура",
             ("Тяжёлые руки","first",.10,"Сокрушение +10% урона"),
             ("Землетрясение","third",.12,"Урон удара оземь +12%"),
             ("Сокрушитель","stun",.1,"Оглушение дольше на 0,1 с"))],
    "duelist":[
        path("fencer","Фехтовальщик","Белая роза","Рапира розы","Дублет дуэлянта",
             ("Парирование","evade",.02,"Уклонение +2%"),
             ("Защитная стойка","parry_time",.6,"Рипост дольше на 0,6 с"),
             ("Мастер контратаки","counter",.32,"При уклонении ответить на 32% атаки")),
        path("bravo","Бретёр","Красный валет","Шпага валета","Плащ задиры",
             ("Кровопускание","lunge_dot",.08,"Выпад наносит ещё 8% атаки в секунду, 3 с"),
             ("Буря уколов","second",.09,"Урон шквала +9%"),
             ("Кураж","crit",.025,"Шанс крита +2,5%"))],
    "berserker":[
        path("butcher","Мясник","Железный пир","Секира мясника","Фартук бойни",
             ("Широкий замах","cleave",.05,"Соседним целям +5% урона удара"),
             ("Бойня","first",.09,"Урон вихря +9%"),
             ("Кровавая баня","kill_heal",.01,"При убийстве вернуть 1% HP")),
        path("headsman","Палач","Последний рубеж","Рубило палача","Костяной ремень",
             ("Одна цель","single",.035,"Урон +3,5%, если в радиусе 60 один враг"),
             ("Обезглавливание","third",.09,"Урон казни +9%"),
             ("Последний рубеж","wounded",.05,"Урон +5% при HP ниже половины"))],
    "ranger":[
        path("sniper","Снайпер","Соколиный глаз","Лук сокола","Плащ дозорной",
             ("Выстрел в голову","crit",.02,"Шанс крита +2%"),
             ("Твёрдая рука","range",5,"Дальность стрельбы +5"),
             ("Без промаха","far",.06,"Урон с расстояния от 60 +6%")),
        path("beastmaster","Зверолов","Серый лес","Лук охотницы","Шкура волка",
             ("Следопыт","opening",.04,"Урон +4% по целям выше 70% HP"),
             ("Стая","summon",.12,"Урон волка +12%"),
             ("Вожак","pet_time",1,"Волк сражается дольше на 1 с"))],
    "assassin":[
        path("shadow","Тень","Лунная тень","Клыки луны","Кираса тени",
             ("Засада","first",.08,"Урон шага тени +8%"),
             ("Удар в спину","opening",.04,"Урон +4% по целям выше 70% HP"),
             ("Метка смерти","venom",.08,"Урон яда +8%")),
        path("dancer","Танцор клинков","Стальной вихрь","Парные серпы","Шёлк танцора",
             ("Вихрь кинжалов","cleave",.04,"Базовый удар задевает соседей на 4% урона"),
             ("Поток","basic",.025,"Урон кинжалов +2,5%"),
             ("Идеальный уклон","evade",.018,"Уклонение +1,8%"))],
    "monk":[
        path("ironfist","Железный кулак","Медный дракон","Наручи дракона","Куртка ученика",
             ("Инерция","speed",.02,"Скорость ударов +2%"),
             ("Удар дракона","second",.08,"Урон ста кулаков +8%"),
             ("Тысяча ударов","combo",.12,"Каждый четвёртый удар +12%")),
        path("enlightened","Просветлённый","Нефритовый храм","Чётки храма","Одеяние наставника",
             ("Взрыв ци","first",.14,"Урон волны ци +14%"),
             ("Безмятежность","healing",.07,"Лечение +7%"),
             ("Нирвана","defense",.03,"Защита +3%"))],
    "gunner":[
        path("marksman","Меткий стрелок","Северный глаз","Винтовка дозора","Китель стрелка",
             ("Смертельный выстрел","first",.09,"Урон меткого выстрела +9%"),
             ("Прицел","range",6,"Дальность стрельбы +6"),
             ("Один выстрел","far",.045,"Урон с расстояния от 60 +4,5%")),
        path("demo","Подрывник","Пороховая артель","Мортира артели","Фартук сапёра",
             ("Разрывные пули","basic",.025,"Урон базового выстрела +2,5%"),
             ("Кассетная граната","blast",5,"Радиус гранаты +5"),
             ("Цепная детонация","burn",.1,"Граната поджигает на 10% атаки в секунду, 3 с"))]
}


def selected(h):
    return next((p for p in PATHS.get(h["cls"],[]) if p["id"]==h.get("branch")), None)


def points(h):
    return max(0,min(9,h["level"]-1)-sum(h.get("nodes",[])))


def bonuses(h):
    route = selected(h)
    if not route:
        return {}
    return {node["effect"]:node["value"]*rank for node,rank in zip(route["nodes"],h["nodes"]) if rank}


def choose(p,h,key,now):
    options = PATHS.get(h["cls"],[])
    check(any(route["id"]==key for route in options),"path")
    check(h["level"]>=2,"level")
    check(now>=p.get("combat_until",0) and not p.get("effects"),"combat")
    if selected(h):
        check(394<p["x"]<570 and 280<p["y"]<375,"village")
    # Free reallocation, derived points and no HP refill. Retire the old generic
    # specialization only when the owner explicitly picks a class path.
    h.update(branch=key,nodes=[1,0,0],spec="")


def upgrade(h,index):
    route=selected(h)
    check(route and type(index) is int and 0<=index<3,"path")
    check(h["level"]>=route["nodes"][index]["level"],"level")
    check(points(h)>0 and h["nodes"][index]<3,"points")
    check(not index or h["nodes"][index-1]>0,"previous")
    h["nodes"][index]+=1


def outfit(h):
    if h["cls"] not in PATHS:
        return 0
    # Atlas 0 is the unequipped class. Each set has weapon, armor and full rows.
    mask=int(h["gear"][0]>0)+2*int(h["gear"][1]>0)
    return mask+3 if mask and selected(h) is PATHS[h["cls"]][1] else mask
