"""Cosmetics only. Skill names, ranks and effects are defined by Tower Logic."""


def path(key, name, outfit, weapon, armor):
    return dict(id=key, name=name, outfit=outfit, items=[weapon,armor])


PATHS = {
    "paladin":[
        path("keeper","Хранитель","Собор рассвета","Колокол зари","Латы собора"),
        path("avenger","Каратель","Закатный дозор","Судный молот","Багряный панцирь")],
    "vampire":[
        path("swarmlord","Повелитель стаи","Чёрный рой","Крыло ночи","Мантия стаи"),
        path("bloodcount","Кровавый граф","Род Багрянца","Алая игла","Камзол графа")],
    "orc":[
        path("chief","Вождь","Тотем предков","Каменный зуб","Мех вожака"),
        path("brute","Громила","Дробитель скал","Громосек","Железная шкура")],
    "duelist":[
        path("fencer","Фехтовальщик","Белая роза","Рапира розы","Дублет дуэлянта"),
        path("bravo","Бретёр","Красный валет","Шпага валета","Плащ задиры")],
    "berserker":[
        path("butcher","Мясник","Железный пир","Секира мясника","Фартук бойни"),
        path("headsman","Палач","Последний рубеж","Рубило палача","Костяной ремень")],
    "ranger":[
        path("sniper","Снайпер","Соколиный глаз","Лук сокола","Плащ дозорной"),
        path("beastmaster","Зверолов","Серый лес","Лук охотницы","Шкура волка")],
    "assassin":[
        path("shadow","Тень","Лунная тень","Клыки луны","Кираса тени"),
        path("dancer","Танцор клинков","Стальной вихрь","Парные серпы","Шёлк танцора")],
    "monk":[
        path("ironfist","Железный кулак","Медный дракон","Наручи дракона","Куртка ученика"),
        path("enlightened","Просветлённый","Нефритовый храм","Чётки храма","Одеяние наставника")],
    "gunner":[
        path("marksman","Меткий стрелок","Северный глаз","Винтовка дозора","Китель стрелка"),
        path("demo","Подрывник","Пороховая артель","Мортира артели","Фартук сапёра")]
}


def selected(h):
    return next((p for p in PATHS.get(h["cls"],[]) if p["id"]==h.get("branch")), None)


def outfit(h):
    if h["cls"] not in PATHS:
        return 0
    # Atlas 0 is the unequipped class. Each set has weapon, armor and full rows.
    mask=int(h["gear"][0]>0)+2*int(h["gear"][1]>0)
    return mask+3 if mask and selected(h) is PATHS[h["cls"]][1] else mask
