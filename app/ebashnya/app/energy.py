"""Account wallet. Caller owns the db transaction and server.db_lock."""
import hashlib
import json
import os
import re
import time
import uuid
from pathlib import Path


class Denied(Exception):
    pass


def check(ok, reason="invalid"):
    if not ok:
        raise Denied(reason)


def operation(key):
    check(isinstance(key, str) and re.fullmatch(r"[a-zA-Z0-9_-]{12,64}", key))
    return key


def dump(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


class Settings:
    def __init__(self, env=os.environ):
        self.world = env.get("OPEN_WORLD", "0") == "1"
        self.phase = env.get("ENERGY_PHASE", "off")
        self.full = self.phase == "full"
        self.enabled = self.world or self.phase != "off"
        self.capacity = int(env.get("ENERGY_CAP", 60))
        self.interval = int(env.get("ENERGY_SECONDS", 120))
        self.rate = int(env.get("ENERGY_SKIP", 5))
        self.sale = env.get("ENERGY_SALE", "0") == "1" and self.phase in ("hybrid", "full")
        self.convert = env.get("ENERGY_CONVERT", "0") == "1" and self.full
        self.auto = env.get("ENERGY_AUTO_RESERVE", "0") == "1"
        self.bonus = int(env.get("ENERGY_DISCOVERY", 0))
        self.cost = dict(floor=5, elite=5, boss=5, mob=1, champion=3, mini=5, guardian=10, expedition=5)
        changes = json.loads(env.get("ENERGY_COSTS") or "{}")
        check(isinstance(changes, dict) and changes.keys() <= self.cost.keys())
        self.cost.update(changes)
        self.packs = json.loads(env.get("ENERGY_PACKS") or '{"5":1,"25":5,"60":12,"150":30,"500":100}')
        check(self.phase in ("off", "shadow", "hybrid", "full"))
        check(1 <= self.interval <= 86400 and 1 <= self.capacity <= 100000 and 1 <= self.rate <= 1000)
        check(all(type(x) is int and 0 < x <= self.capacity for x in self.cost.values()))
        check(0 <= self.bonus <= min(self.cost.values()))
        check(all(re.fullmatch("[1-9][0-9]{0,5}", k) and type(p) is int and 1 <= p <= 100000
                  for k, p in self.packs.items()))
        self.version = hashlib.sha256(dump(vars(self)).encode()).hexdigest()[:16]


def migrate(db, cfg):
    if not cfg.enabled:
        return
    db.executescript(Path(__file__).with_name("world.sql").read_text(encoding="utf-8"))
    db.execute("INSERT INTO ow_config(version,moment,settings) VALUES(?,?,?)",
               (uuid.uuid4().hex, time.time(), dump(vars(cfg))))
    db.commit()


def locked_state(db, uid):
    # SQLite uses the Mini App's single connection and db_lock. PostgreSQL
    # locks a row without rewriting it on every poll.
    query = "SELECT state FROM ow_wallet WHERE uid=?"
    if hasattr(db, "_get_connection"):
        query += " FOR UPDATE"
    row = db.execute(query, (uid,)).fetchone()
    if not row:
        db.execute("INSERT INTO ow_wallet(uid,state) VALUES(?,?) ON CONFLICT(uid) DO NOTHING", (uid, "{}"))
        row = db.execute(query, (uid,)).fetchone()
    return json.loads(row[0])


class Wallet:
    def __init__(self, db, cfg, uid, now):
        self.db, self.cfg, self.uid, self.now = db, cfg, uid, now
        self.state = locked_state(db, uid)
        self.shadow = cfg.phase == "shadow"
        self.key = "simulation" if self.shadow else "real"
        self.w = self.state.setdefault(self.key, dict(value=0, reserve=0, at=now))
        if cfg.phase == "off":
            return
        if not self.w.get("started"):
            self.w["started"] = True
            self.record(self.key + ":open", "open", cfg.capacity, 0)
        value = self.w["value"]
        if self.w.get("cap",cfg.capacity) < cfg.capacity and value >= self.w["cap"]:
            self.w["at"] = now
        if self.w.get("cap") != cfg.capacity:
            self.w["cap"] = cfg.capacity
            self.save()
        if value > cfg.capacity:
            self.record(uuid.uuid4().hex, "cap", cfg.capacity-value, value-cfg.capacity)
        ticks = int(max(0, now-self.w["at"]) // cfg.interval)
        n = min(ticks, cfg.capacity-self.w["value"])
        if n:
            self.w["at"] += n*cfg.interval
            self.record(uuid.uuid4().hex, "regen", n, 0)

    def exists(self, op):
        return self.db.execute("SELECT 1 FROM ow_ledger WHERE uid=? AND op=?", (self.uid, op)).fetchone()

    def record(self, op, reason, main, reserve, **details):
        w = self.w
        before = w["value"] + w["reserve"]
        if w["value"] == self.cfg.capacity or w["value"]+main == self.cfg.capacity:
            w["at"] = self.now
        w["value"] += main
        w["reserve"] += reserve
        check(0 <= w["value"] <= self.cfg.capacity and w["reserve"] >= 0)
        self.db.execute("""INSERT INTO ow_ledger(uid,op,reason,moment,prior,delta,balance,reserve,detail)
                         VALUES(?,?,?,?,?,?,?,?,?)""",
                        (self.uid, op, reason, self.now, before, main+reserve, before+main+reserve,
                         w["reserve"], dump(dict(details, phase=self.cfg.phase, version=self.cfg.version,
                                                  ordinary=main, reserve=reserve))))
        self.save()

    def save(self):
        self.db.execute("UPDATE ow_wallet SET state=? WHERE uid=?", (dump(self.state), self.uid))

    def spend(self, action, op, **details):
        c, w = self.cfg, self.w
        if c.phase == "off":
            return
        cost = c.cost[action]
        main = min(w["value"], cost)
        reserve = cost-main if c.auto else 0
        if self.shadow:
            reserve = 0
        else:
            check(main + reserve == cost and w["reserve"] >= reserve, "energy")
        self.record(op, action, -main, -reserve, requested=cost, **details)

    def transaction(self, body):
        c, w, uid = self.cfg, self.w, self.uid
        check(c.phase in ("hybrid", "full") and body.get("version") == c.version, "refresh")
        kind = body["cmd"]
        op = "wallet:" + operation(body.get("key"))
        receipt = self.db.execute("SELECT reason,detail FROM ow_ledger WHERE uid=? AND op=?",(uid,op)).fetchone()
        if receipt:
            check(receipt[0] == kind and json.loads(receipt[1]).get("request") == body.get("pack",body.get("quote")), "replay")
            return
        if kind == "buy":
            pack = body.get("pack")
            check(c.sale and isinstance(pack, str) and pack in c.packs, "pack")
            price = c.packs[pack]
            changed = self.db.execute("UPDATE players SET stars=stars-? WHERE id=? AND stars>=?",
                                      (price, uid, price))
            check(changed.rowcount == 1, "stars")
            self.db.execute("INSERT INTO star_ledger(uid,delta,what,n,ts) VALUES(?,?,?,?,?)",
                            (uid, -price, "energy", int(pack), self.now))
            n = int(pack)
            into = min(n, c.capacity-w["value"])
            self.record(op, kind, into, n-into, stars=price, request=pack)
        elif kind == "convert":
            check(c.convert, "disabled")
            n = self.db.execute("SELECT skips FROM players WHERE id=?", (uid,)).fetchone()[0]
            check(n and n > 0 and n == body.get("quote"), "refresh")
            check(self.db.execute("UPDATE players SET skips=0 WHERE id=? AND skips=?", (uid, n)).rowcount == 1)
            self.db.execute("INSERT INTO star_ledger(uid,delta,what,n,ts) VALUES(?,?,?,?,?)",
                            (uid, 0, "energy-convert", n, self.now))
            self.record(op, kind, 0, n*c.rate, skips=n, request=n)
        elif kind == "refill":
            n = min(c.capacity-w["value"], w["reserve"])
            check(n > 0, "reserve")
            self.record(op, kind, n, -n)
        else:
            raise Denied("invalid")

    def view(self, shop=False):
        c, w = self.cfg, self.w
        if c.phase in ("off", "shadow"):
            return None
        missing = c.capacity-w["value"]
        wait = max(0, w["at"]+c.interval-self.now) if missing else 0
        out = dict(value=w["value"], reserve=w["reserve"], maximum=c.capacity, next=wait,
                   full=wait+max(0, missing-1)*c.interval, interval=c.interval,
                   phase=c.phase, cost=c.cost, auto=c.auto, version=c.version)
        if shop:
            stars, skips = self.db.execute("SELECT stars,skips FROM players WHERE id=?", (self.uid,)).fetchone()
            out.update(stars=stars, skips=skips, rate=c.rate if c.convert else 0,
                       packs=c.packs if c.sale else {})
        return out
