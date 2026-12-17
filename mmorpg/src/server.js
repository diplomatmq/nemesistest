import http from 'http';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import pg from 'pg';
import QRCode from 'qrcode';
import { config } from './config.js';
import { validateTelegramInitData, signSession, verifySession } from './auth.js';
import { normalizeCharacter } from './character.js';

const { Pool } = pg;
const pool = new Pool({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  max: config.db.max,
});
pool.on('error', error => console.error('PostgreSQL pool error:', error));

const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(here, '../public');
const migrationDir = path.resolve(here, '../migrations');

async function migrate() {
  for (const name of fs.readdirSync(migrationDir).filter(name => name.endsWith('.sql')).sort()) {
    await pool.query(fs.readFileSync(path.join(migrationDir, name), 'utf8'));
  }
}

function json(req, res, status, body) {
  const headers = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  };
  if (config.corsOrigin) headers['access-control-allow-origin'] = config.corsOrigin;
  res.writeHead(status, headers);
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let data = '';
    req.on('data', chunk => {
      size += chunk.length;
      if (size > 64 * 1024) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      data += chunk;
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
  });
}

function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index > 0) out[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return out;
}

function sessionFromRequest(req) {
  let cookies;
  try { cookies = parseCookies(req.headers.cookie); } catch { return null; }
  return verifySession(cookies[config.session.cookieName], config.session.secret);
}

function browserSessionCookie(sessionId, telegramId) {
  const session = signSession({
    sid: sessionId,
    telegramId,
    exp: Math.floor(Date.now() / 1000) + config.session.ttlSec,
  }, config.session.secret);
  const secure = config.publicUrl.startsWith('https://') ? '; Secure' : '';
  return `${config.session.cookieName}=${encodeURIComponent(session)}; HttpOnly${secure}; SameSite=Lax; Path=/; Max-Age=${config.session.ttlSec}`;
}

async function getCharacter(telegramId) {
  const player = await pool.query(
    `SELECT id, name, username, cls, room, level, kills, bosses, wins, updated
       FROM app_players WHERE id = $1`,
    [telegramId],
  );
  const save = await pool.query(
    `SELECT data, score, ts FROM app_saves WHERE uid = $1`,
    [telegramId],
  );
  const playerRow = player.rows[0] || null;
  if (!playerRow && !save.rows[0]) return null;
  return normalizeCharacter(playerRow ? playerRow : { id: telegramId }, save.rows[0] || null);
}

async function runMigrationOnce() {
  await migrate();
  await pool.query(
    `UPDATE mm_link_sessions SET state='expired'
       WHERE state IN ('pending','confirmed','launch_ready') AND expires_at < NOW()`,
  );
}

const server = http.createServer(async (req, res) => {
  if (process.env.OPEN_WORLD === '1' && req.url !== '/health') {
    return json(req, res, 410, {ok:false, error:'Открытый мир доступен в Mini App'});
  }
  const rawUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (req.method === 'GET' && rawUrl.pathname === '/mmo') {
    res.writeHead(308, { location: '/mmo/', 'cache-control': 'no-store' });
    return res.end();
  }
  const normalizedPath = rawUrl.pathname === '/mmo'
    ? '/'
    : rawUrl.pathname.startsWith('/mmo/')
      ? rawUrl.pathname.slice(4)
      : rawUrl.pathname;
  const url = new URL(normalizedPath + rawUrl.search, `http://${req.headers.host || 'localhost'}`);
  if (req.method === 'OPTIONS' && ['/api/link/confirm', '/api/link/launch'].includes(url.pathname)) {
    res.writeHead(204, {
      'access-control-allow-origin': config.corsOrigin || '*',
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': 'Content-Type, X-Init-Data',
      'access-control-max-age': '600',
      'cache-control': 'no-store',
    });
    return res.end();
  }

  if (req.method === 'GET' && url.pathname === '/health') {
    return json(req, res, 200, { ok: true });
  }

  if (req.method === 'POST' && url.pathname === '/api/link/launch') {
    try {
      const body = await readBody(req);
      const initData = body.initData || req.headers['x-init-data'];
      const user = validateTelegramInitData(initData, config.botToken);
      if (!user) return json(req, res, 401, { ok: false, error: 'Invalid Telegram initData' });

      const secret = crypto.randomBytes(32).toString('base64url');
      const tokenHash = crypto.createHash('sha256').update(secret).digest('hex');
      const expires = new Date(Date.now() + 3 * 60 * 1000);
      await pool.query(
        `INSERT INTO mm_link_sessions(id, token_hash, telegram_id, state, expires_at)
         VALUES($1,$2,$3,'launch_ready',$4)`,
        [crypto.randomBytes(16).toString('base64url'), tokenHash, user.id, expires],
      );
      const url = `${config.publicUrl.replace(/\/+$/, '')}/#auth=${secret}`;
      return json(req, res, 200, { ok: true, url });
    } catch (error) {
      console.error('MMORPG direct login launch failed:', error);
      return json(req, res, 400, { ok: false, error: 'Could not create direct login' });
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/link/redeem') {
    let body;
    try {
      body = await readBody(req);
    } catch {
      return json(req, res, 400, { ok: false, error: 'Invalid request body' });
    }
    const secret = String(body.token || '');
    if (!/^[A-Za-z0-9_-]{40,60}$/.test(secret)) {
      return json(req, res, 400, { ok: false, error: 'Invalid login token' });
    }

    const tokenHash = crypto.createHash('sha256').update(secret).digest('hex');
    const client = await pool.connect();
    let sessionId;
    let telegramId;
    try {
      await client.query('BEGIN');
      const result = await client.query(
        `UPDATE mm_link_sessions
           SET state='confirmed', confirmed_at=NOW()
         WHERE token_hash=$1 AND state='launch_ready' AND expires_at>NOW()
         RETURNING telegram_id`,
        [tokenHash],
      );
      if (!result.rows[0]) {
        await client.query('ROLLBACK');
        return json(req, res, 410, { ok: false, error: 'Login link expired or already used' });
      }
      telegramId = result.rows[0].telegram_id;
      sessionId = crypto.randomBytes(24).toString('base64url');
      await client.query(
        `INSERT INTO mm_browser_sessions(id, telegram_id) VALUES($1,$2)`,
        [sessionId, telegramId],
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(rollbackError => {
        console.error('MMORPG direct login rollback failed:', rollbackError);
      });
      console.error('MMORPG direct login redemption failed:', error);
      return json(req, res, 500, { ok: false, error: 'Could not complete direct login' });
    } finally {
      client.release();
    }

    res.writeHead(200, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'set-cookie': browserSessionCookie(sessionId, telegramId),
    });
    return res.end(JSON.stringify({ ok: true }));
  }

  if (req.method === 'POST' && url.pathname === '/api/link/start') {
    const id = crypto.randomBytes(16).toString('base64url');
    const secret = crypto.randomBytes(32).toString('base64url');
    const tokenHash = crypto.createHash('sha256').update(secret).digest('hex');
    const expires = new Date(Date.now() + config.link.ttlSec * 1000);
    await pool.query(
      `INSERT INTO mm_link_sessions(id, token_hash, state, expires_at)
       VALUES($1,$2,'pending',$3)`,
      [id, tokenHash, expires],
    );
    const payload = {
      type: 'nemesis-mmorpg-link',
      id,
      code: secret,
      publicUrl: config.publicUrl,
      expiresAt: expires.toISOString(),
    };
    if (config.botUsername) {
      payload.miniappLink = `https://t.me/${config.botUsername}/${config.appName}?startapp=mmo_${secret}`;
    }
    const qrText = payload.miniappLink || JSON.stringify(payload);
    const qrDataUrl = await QRCode.toDataURL(qrText, { width: 320, margin: 2 });
    return json(req, res, 200, { ok: true, linkId: id, payload, qrText, qrDataUrl });
  }

  if (req.method === 'GET' && url.pathname === '/api/link/status') {
    const id = url.searchParams.get('id');
    if (!id) return json(req, res, 400, { ok: false, error: 'Missing link id' });
    const result = await pool.query(
      `SELECT state, expires_at, telegram_id FROM mm_link_sessions WHERE id=$1`,
      [id],
    );
    const row = result.rows[0];
    if (!row) return json(req, res, 404, { ok: false, error: 'Unknown link' });
    if (row.state !== 'expired' && new Date(row.expires_at).getTime() <= Date.now()) {
      await pool.query(`UPDATE mm_link_sessions SET state='expired' WHERE id=$1`, [id]);
      return json(req, res, 200, { ok: true, state: 'expired' });
    }
    if (row.state === 'confirmed') {
      const sessionRow = await pool.query(
        `SELECT id FROM mm_browser_sessions
         WHERE telegram_id=$1 AND revoked_at IS NULL
         ORDER BY issued_at DESC LIMIT 1`,
        [row.telegram_id],
      );
      if (sessionRow.rows[0]) {
        const session = signSession({
          sid: sessionRow.rows[0].id,
          telegramId: row.telegram_id,
          exp: Math.floor(Date.now() / 1000) + config.session.ttlSec,
        }, config.session.secret);
        const secure = config.publicUrl.startsWith('https://') ? '; Secure' : '';
        const confirmHeaders = {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'no-store',
          'set-cookie': `${config.session.cookieName}=${encodeURIComponent(session)}; HttpOnly${secure}; SameSite=Lax; Path=/; Max-Age=${config.session.ttlSec}`,
        };
        if (config.corsOrigin) confirmHeaders['access-control-allow-origin'] = config.corsOrigin;
        res.writeHead(200, confirmHeaders);
        return res.end(JSON.stringify({ ok: true, state: 'confirmed' }));
      }
    }
    return json(req, res, 200, { ok: true, state: row.state });
  }

  if (req.method === 'POST' && url.pathname === '/api/link/confirm') {
    try {
      const body = await readBody(req);
      const initData = body.initData || req.headers['x-init-data'];
      const user = validateTelegramInitData(initData, config.botToken);
      if (!user) return json(req, res, 401, { ok: false, error: 'Invalid Telegram initData' });
      const code = String(body.code || '');
      if (!code) return json(req, res, 400, { ok: false, error: 'Missing code' });
      const tokenHash = crypto.createHash('sha256').update(code).digest('hex');
      const result = await pool.query(
        `UPDATE mm_link_sessions
           SET state='confirmed', telegram_id=$2, confirmed_at=NOW()
         WHERE token_hash=$1 AND state='pending' AND expires_at>NOW()
         RETURNING id, telegram_id`,
        [tokenHash, user.id],
      );
      if (!result.rows[0]) return json(req, res, 410, { ok: false, error: 'Link expired or already used' });

      const sessionId = crypto.randomBytes(24).toString('base64url');
      await pool.query(
        `INSERT INTO mm_browser_sessions(id, telegram_id) VALUES($1,$2)`,
        [sessionId, user.id],
      );
      const session = signSession({
        sid: sessionId,
        telegramId: user.id,
        exp: Math.floor(Date.now() / 1000) + config.session.ttlSec,
      }, config.session.secret);
      const secure = config.publicUrl.startsWith('https://') ? '; Secure' : '';
      const confirmHeaders = {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        'set-cookie': `${config.session.cookieName}=${encodeURIComponent(session)}; HttpOnly${secure}; SameSite=Lax; Path=/; Max-Age=${config.session.ttlSec}`,
      };
      if (config.corsOrigin) confirmHeaders['access-control-allow-origin'] = config.corsOrigin;
      res.writeHead(200, confirmHeaders);
      return res.end(JSON.stringify({ ok: true, telegramId: user.id }));
    } catch (error) {
      return json(req, res, 400, { ok: false, error: error.message });
    }
  }

  if (req.method === 'GET' && url.pathname === '/api/character') {
    const session = sessionFromRequest(req);
    if (!session) return json(req, res, 401, { ok: false, error: 'Not linked' });
    const character = await getCharacter(session.telegramId);
    if (!character) return json(req, res, 404, { ok: false, error: 'Mini App character not found' });
    return json(req, res, 200, { ok: true, character });
  }

  if (req.method === 'GET' && url.pathname === '/api/qr') {
    const id = url.searchParams.get('id');
    if (!id) return json(req, res, 400, { ok: false, error: 'Missing link id' });
    const result = await pool.query(
      `SELECT id FROM mm_link_sessions WHERE id=$1 AND state='pending' AND expires_at>NOW()`,
      [id],
    );
    if (!result.rows[0]) return json(req, res, 410, { ok: false, error: 'Link expired' });
    const row = await pool.query(`SELECT token_hash FROM mm_link_sessions WHERE id=$1`, [id]);
    const hash = row.rows[0].token_hash;
    const data = await QRCode.toDataURL(JSON.stringify({ type: 'nemesis-mmorpg-link', id, tokenHash: hash, publicUrl: config.publicUrl }), { width: 320, margin: 2 });
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(`<!doctype html><meta name="viewport" content="width=device-width"><title>QR привязки</title><div style="text-align:center;font-family:sans-serif"><h2>Сканируй в Telegram Mini App</h2><img src="${data}" width="320" height="320"></div>`);
  }

  let filePath = path.join(publicDir, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
  if (!filePath.startsWith(publicDir)) return json(req, res, 403, { ok: false, error: 'Forbidden' });
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) filePath = path.join(publicDir, 'index.html');
  const contentTypes = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
  res.writeHead(200, {
    'content-type': `${contentTypes[path.extname(filePath)] || 'application/octet-stream'}; charset=utf-8`,
    'cache-control': 'no-store',
  });
  fs.createReadStream(filePath).pipe(res);
});

const wss = new WebSocketServer({
  server, maxPayload: 2048,
  verifyClient: ({origin, req}) => process.env.OPEN_WORLD !== '1' &&
    origin === new URL(config.publicUrl).origin && /^\/(?:mmo\/)?ws$/.test(req.url.split('?')[0]),
});
const players = new Map();
const obstacles = [
  { id:'house_a', type:'building', x:580, y:330, w:220, h:150, enterable:true },
  { id:'forge', type:'building', x:980, y:520, w:180, h:130, enterable:true },
  { id:'ruin', type:'building', x:1400, y:260, w:260, h:170, enterable:false },
  { id:'wall_a', type:'wall', x:300, y:620, w:160, h:260 },
  { id:'bridge_guard', type:'building', x:1120, y:760, w:300, h:90 },
  { id:'lake_edge', type:'obstacle', x:2100, y:540, w:520, h:360 },
  { id:'snow_fort', type:'building', x:2900, y:500, w:300, h:220 },
  { id:'volcano_gate', type:'building', x:3400, y:2600, w:260, h:180 },
];
const npcs = [
  { id:'elder', name:'Старейшина', role:'Квесты', x:520, y:560, kind:'npc' },
  { id:'merchant', name:'Торговец Мирон', role:'Лавка', x:690, y:410, kind:'merchant' },
  { id:'smith', name:'Кузнец Брен', role:'Кузница', x:1020, y:610, kind:'smith' },
  { id:'portal', name:'Портал в руины', role:'Телепорт', x:1640, y:620, kind:'portal' },
];
const portals = [
  { id:'north', x:1640, y:620, destination:{x:520,y:560}, name:'Начальная деревня' },
];
const mobTemplates = [
  ['wolf','Лесной волк',90,8,70,18,7],
  ['rat','Пещерная крыса',55,6,82,12,4],
  ['slime','Болотный слизень',120,10,55,24,9],
  ['slimelet','Слизень-малыш',75,7,64,15,5],
  ['bat','Ночная летучая мышь',80,8,86,17,6],
  ['goblin','Лесной гоблин',110,11,62,27,11],
  ['spider','Синяя паучиха',140,12,58,32,12],
  ['ghost','Призрак руин',125,13,52,36,14],
  ['archer','Скелет-лучник',160,15,48,42,16],
  ['mushroom','Красный грибник',180,14,44,45,17],
  ['cultist','Культист пепла',210,18,42,54,22],
  ['orc','Орк-воитель',250,20,45,62,25],
  ['gshaman','Орк-шаман',235,21,40,68,29],
  ['imp','Огненный бес',190,19,78,66,26],
  ['golem','Снежный голем',340,24,34,88,36],
  ['king','Король скелетов',620,30,38,190,85],
  ['zombie','Болотный зомби',230,18,40,58,22],
  ['cknight','Рыцарь проклятой башни',320,26,38,96,39],
  ['sguard','Каменный страж',390,26,30,110,44],
  ['statue','Ожившая статуя',360,25,32,104,42],
  ['rogue','Теневой разбойник',250,24,72,92,38],
  ['shade','Тень бездны',300,28,58,118,48],
  ['dmage','Тёмный маг',280,29,36,124,52],
  ['enecro','Зелёный некромант',330,30,34,138,58],
  ['rgoblin','Рыжий гоблин',155,17,72,49,20],
  ['prat','Чумная крыса',145,17,76,51,21],
  ['tslime','Сумеречный слизень',220,22,42,78,32],
  ['borc','Бронзовый орк',420,34,34,156,66],
  ['demon','Вулканический демон-босс',1200,42,48,360,190],
].map(([type,name,hp,damage,speed,xp,gold]) => ({ type,name,hp,damage,speed,xp,gold }));
const mobs = new Map();
const loot = new Map();
function spawnMob(template, x, y) {
  const id = crypto.randomBytes(8).toString('hex');
  mobs.set(id, {
    id, name:template.name, type:template.type, x, y, spawnX:x, spawnY:y,
    hp:template.hp, maxHp:template.hp, damage:template.damage, speed:template.speed,
    xp:template.xp, gold:template.gold,
    state:'idle', targetId:null, dead:false, respawnAt:0,
  });
}
[
  [0,760,700],[1,900,1000],[2,1120,920],[3,1400,1100],[4,1550,900],
  [5,1700,1300],[6,1850,1600],[7,2020,1150],[8,1850,1900],[9,1350,1400],
  [10,1580,1800],[11,2100,1300],[12,2300,1400],[13,2450,1200],[14,2650,1200],
  [15,2000,1950],[16,1750,2100],[17,2200,2000],[18,2450,1900],[19,2620,2100],
  [20,2800,1100],[21,3000,1450],[22,3200,1800],[23,3350,1950],[24,3500,1000],
  [25,2700,1850],[26,2850,2100],[27,3150,2200],[28,3750,3100],
].forEach(([templateIndex,x,y]) => spawnMob(mobTemplates[templateIndex], x, y));

function canMoveTo(x, y) {
  if (x < 24 || y < 24 || x > config.game.worldW - 24 || y > config.game.worldH - 24) return false;
  return !obstacles.some(rect => x + 18 > rect.x && x - 18 < rect.x + rect.w && y + 18 > rect.y && y - 18 < rect.y + rect.h);
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function nearbyPlayerForMob(mob) {
  let target = null;
  let best = Infinity;
  for (const player of players.values()) {
    if (player.dead) continue;
    const d = distance(mob, player);
    if (d < 420 && d < best) {
      target = player;
      best = d;
    }
  }
  return target;
}

wss.on('connection', async (socket, req) => {
  const session = sessionFromRequest(req);
  if (!session) {
    socket.close(1008, 'Not linked');
    return;
  }
  let character;
  try {
    const live = await pool.query(
      'SELECT 1 FROM mm_browser_sessions WHERE id=$1 AND telegram_id=$2 AND revoked_at IS NULL',
      [session.sid,session.telegramId]);
    if (!live.rowCount) return socket.close(1008, 'Session expired');
    character = await getCharacter(session.telegramId);
  } catch (error) {
    socket.close(1011, 'Database unavailable');
    return;
  }
  if (!character) {
    socket.close(1008, 'Character not found');
    return;
  }

  let persisted = null;
  try {
    const state = await pool.query(
      `SELECT x,y,hp,max_hp,xp,gold FROM mm_player_state WHERE telegram_id=$1`,
      [session.telegramId],
    );
    persisted = state.rows[0] || null;
  } catch {
    persisted = null;
  }
  const maxHp = Math.max(100, persisted?.max_hp || character.stats.hp || 100);
  const player = {
    id: String(session.telegramId),
    name: character.name,
    className: character.className,
    level: character.level,
    x: Number(persisted?.x || 512),
    y: Number(persisted?.y || 512),
    hp: Number(persisted?.hp || maxHp),
    maxHp,
    xp: Number(persisted?.xp || 0),
    gold: Number(persisted?.gold || 0),
    dead:false,
    respawnAt:0,
    lastAttack:0,
    lastAbility:0,
    sequence: 0,
  };
  if (socket.readyState !== WebSocket.OPEN) return;
  if (players.has(player.id)) return socket.close(1008, 'Already online');
  players.set(player.id, player);
  socket.playerId = player.id;
  socket.send(JSON.stringify({
    type:'welcome', player, obstacles, npcs, portals,
    mobs:[...mobs.values()].filter(mob => !mob.dead),
    loot:[...loot.values()],
    world:{w:config.game.worldW,h:config.game.worldH},
    character,
  }));

  let lastMove = performance.now(), windowStart = lastMove, received = 0;
  socket.on('message', raw => {
    const clock = performance.now();
    if (clock - windowStart >= 1000) { windowStart = clock; received = 0; }
    if (++received > 90 || Date.now() >= session.exp * 1000) return socket.close(1008, 'Session limit');
    try {
      const message = JSON.parse(raw.toString());
      if (message.type === 'move') {
        if (player.dead) return;
        const dx = Number(message.dx);
        const dy = Number(message.dy);
        if (!Number.isSafeInteger(message.sequence) || message.sequence <= player.sequence) return;
        const dt = Math.min((clock-lastMove)/1000, 0.12);
        lastMove = clock;
        if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
        const length = Math.hypot(dx, dy);
        if (!length) return;
        const speed = message.sprint ? 280 : 180;
        const nx = player.x + (dx / length) * speed * dt;
        const ny = player.y + (dy / length) * speed * dt;
        if (canMoveTo(nx, player.y)) player.x = nx;
        if (canMoveTo(player.x, ny)) player.y = ny;
        player.sequence = Number(message.sequence) || player.sequence;
        return;
      }
      if (message.type === 'attack') {
        const now = Date.now();
        if (player.dead || now - player.lastAttack < 550) return;
        player.lastAttack = now;
        const tx = Number(message.targetX);
        const ty = Number(message.targetY);
        if (!Number.isFinite(tx) || !Number.isFinite(ty)) return;
        const aimLength = Math.hypot(tx - player.x, ty - player.y);
        if (aimLength > 260) return;
        let hit = null;
        let best = 42;
        for (const mob of mobs.values()) {
          if (mob.dead) continue;
          const d = distance(player, mob);
          const dot = aimLength ? ((tx-player.x)*(mob.x-player.x)+(ty-player.y)*(mob.y-player.y))/(aimLength*d || 1) : 0;
          if (d < 150 && d < best && dot > 0.35) {
            hit = mob;
            best = d;
          }
        }
        if (!hit) {
          let pvpTarget = null;
          let pvpBest = 60;
          for (const target of players.values()) {
            if (target.id === player.id || target.dead) continue;
            const d = distance(player,target);
            if (d < pvpBest) {
              pvpTarget = target;
              pvpBest = d;
            }
          }
          if (pvpTarget) {
            const damage = Math.max(10, 18 + player.level * 2);
            pvpTarget.hp = Math.max(0,pvpTarget.hp-damage);
            socket.send(JSON.stringify({type:'combat',event:'pvp-hit',targetId:pvpTarget.id,damage}));
            if (pvpTarget.hp <= 0) {
              pvpTarget.dead = true;
              pvpTarget.respawnAt = now + 7000;
              player.gold += 20;
              player.xp += 40;
            }
          } else {
            socket.send(JSON.stringify({type:'combat',event:'miss'}));
          }
          return;
        }
        const base = 25 + player.level * 3 + Math.floor(player.xp / 100);
        const damage = Math.max(8, base);
        hit.hp -= damage;
        socket.send(JSON.stringify({type:'combat',event:'hit',mobId:hit.id,damage}));
        if (hit.hp <= 0) {
          hit.dead = true;
          hit.respawnAt = Date.now() + 15000;
          player.xp += hit.xp;
          player.gold += hit.gold;
          // The kill already credited its full reward. Do not issue it again as ground loot.
          socket.send(JSON.stringify({type:'combat',event:'kill',mobId:hit.id,xp:hit.xp,gold:hit.gold}));
        }
        return;
      }
      if (message.type === 'ability') {
        const now = Date.now();
        if (player.dead || now - player.lastAbility < 3000) return;
        player.lastAbility = now;
        const tx = Number(message.targetX);
        const ty = Number(message.targetY);
        if (!Number.isFinite(tx) || !Number.isFinite(ty)) return;
        let hits = 0;
        for (const mob of mobs.values()) {
          if (!mob.dead && distance(player, mob) < 190) {
            mob.hp -= 18 + player.level * 2;
            hits++;
            if (mob.hp <= 0) {
              mob.dead = true;
              mob.respawnAt = Date.now() + 15000;
              player.xp += mob.xp;
              player.gold += mob.gold;
            }
          }
        }
        socket.send(JSON.stringify({type:'combat',event:'ability',x:tx,y:ty,hits}));
        return;
      }
      if (message.type === 'chat') {
        const text = String(message.text || '').replace(/\s+/g,' ').trim().slice(0,180);
        if (!text) return;
        for (const client of wss.clients) {
          if (client.readyState !== WebSocket.OPEN) continue;
          const receiver = players.get(client.playerId);
          if (receiver && distance(player,receiver) < 900) {
            client.send(JSON.stringify({type:'chat',from:player.name,fromId:player.id,text}));
          }
        }
        return;
      }
      if (message.type === 'interact') {
        const nearestLoot = [...loot.values()]
          .map(drop => ({drop,d:distance(player,drop)}))
          .filter(row => row.d < 70)
          .sort((a,b)=>a.d-b.d)[0];
        if (nearestLoot) {
          player.xp += nearestLoot.drop.xp;
          player.gold += nearestLoot.drop.gold;
          loot.delete(nearestLoot.drop.id);
          socket.send(JSON.stringify({type:'combat',event:'pickup',xp:nearestLoot.drop.xp,gold:nearestLoot.drop.gold}));
          return;
        }
        const nearestPortal = portals
          .map(portal => ({portal,d:distance(player,portal)}))
          .filter(row => row.d < 80)
          .sort((a,b)=>a.d-b.d)[0];
        if (nearestPortal) {
          player.x = nearestPortal.portal.destination.x;
          player.y = nearestPortal.portal.destination.y;
          socket.send(JSON.stringify({type:'interaction',npc:{name:nearestPortal.portal.name,role:'Телепорт'},text:`Перемещение: ${nearestPortal.portal.name}`}));
          return;
        }
        const nearestNpc = npcs
          .map(npc => ({npc,d:distance(player,npc)}))
          .filter(row => row.d < 90)
          .sort((a,b) => a.d-b.d)[0];
        if (nearestNpc) {
          socket.send(JSON.stringify({
            type:'interaction', npc:nearestNpc.npc,
            text:nearestNpc.npc.role === 'Квесты'
              ? 'Исследуй окрестности, победи трёх мобов и вернись ко мне.'
              : `Добро пожаловать. У меня товар для вашего уровня ${player.level}.`,
          }));
        }
      }
    } catch {
      // Ignore malformed realtime packets.
    }
  });

  socket.on('close', async () => {
    try {
      await pool.query(
        `INSERT INTO mm_player_state(telegram_id,x,y,hp,max_hp,xp,gold,revision,updated_at)
         VALUES($1,$2,$3,$4,$5,$6,$7,1,NOW())
         ON CONFLICT(telegram_id) DO UPDATE SET
           x=EXCLUDED.x,y=EXCLUDED.y,hp=EXCLUDED.hp,max_hp=EXCLUDED.max_hp,
           xp=EXCLUDED.xp,gold=EXCLUDED.gold,
           revision=mm_player_state.revision+1,updated_at=NOW()`,
        [Number(player.id),player.x,player.y,player.hp,player.maxHp,player.xp,player.gold],
      );
    } catch {}
    players.delete(player.id);
  });
});

setInterval(() => {
  const now = Date.now();
  for (const mob of mobs.values()) {
    if (mob.dead) {
      if (now >= mob.respawnAt) {
        mob.dead = false;
        mob.hp = mob.maxHp;
        mob.x = mob.spawnX;
        mob.y = mob.spawnY;
        mob.state = 'idle';
      }
      continue;
    }
    const target = nearbyPlayerForMob(mob);
    if (target) {
      mob.state = 'chase';
      const d = distance(mob, target);
      if (d > 42) {
        const dx = (target.x-mob.x)/d;
        const dy = (target.y-mob.y)/d;
        const nx = mob.x + dx * mob.speed * 0.05;
        const ny = mob.y + dy * mob.speed * 0.05;
        if (canMoveTo(nx, mob.y)) mob.x = nx;
        if (canMoveTo(mob.x, ny)) mob.y = ny;
      } else if (!mob.nextAttack || now >= mob.nextAttack) {
        mob.nextAttack = now + 1400;
        target.hp = Math.max(0, target.hp - mob.damage);
        if (target.hp <= 0) {
          target.dead = true;
          target.respawnAt = now + 5000;
        }
      }
    } else {
      mob.state = 'patrol';
      mob.patrolPhase = (mob.patrolPhase || 0) + 0.025;
      mob.x = mob.spawnX + Math.sin(mob.patrolPhase) * 55;
      mob.y = mob.spawnY + Math.cos(mob.patrolPhase * 0.7) * 35;
    }
  }
  for (const player of players.values()) {
    if (player.dead && now >= player.respawnAt) {
      player.dead = false;
      player.hp = player.maxHp;
      player.x = 512;
      player.y = 512;
      player.respawnAt = 0;
    }
  }
}, 50);

setInterval(async () => {
  for (const player of players.values()) {
    try {
      await pool.query(
        `INSERT INTO mm_player_state(telegram_id,x,y,hp,max_hp,xp,gold,revision,updated_at)
         VALUES($1,$2,$3,$4,$5,$6,$7,1,NOW())
         ON CONFLICT(telegram_id) DO UPDATE SET
           x=EXCLUDED.x,y=EXCLUDED.y,hp=EXCLUDED.hp,max_hp=EXCLUDED.max_hp,
           xp=EXCLUDED.xp,gold=EXCLUDED.gold,
           revision=mm_player_state.revision+1,updated_at=NOW()`,
        [Number(player.id),player.x,player.y,player.hp,player.maxHp,player.xp,player.gold],
      );
    } catch (error) {
      console.error('Failed to persist MMORPG player state:', error.message);
    }
  }
}, 5000);

setInterval(() => {
  for (const client of wss.clients) {
    if (client.readyState !== WebSocket.OPEN) continue;
    const viewer = players.get(client.playerId);
    if (!viewer) continue;
    const nearbyPlayers = [...players.values()].filter(player =>
      player.id === viewer.id || distance(viewer,player) < 900,
    );
    const nearbyMobs = [...mobs.values()].filter(mob =>
      !mob.dead && distance(viewer,mob) < 900,
    );
    const nearbyLoot = [...loot.values()].filter(drop =>
      distance(viewer,drop) < 700,
    );
    const nearbyNpcs = npcs.filter(npc => distance(viewer,npc) < 700);
    const snapshot = {
      type:'snapshot',
      players: nearbyPlayers.map(({ id,name,className,level,x,y,hp,maxHp,xp,gold,dead,sequence }) =>
        ({id,name,className,level,x,y,hp,maxHp,xp,gold,dead,sequence})),
      mobs:nearbyMobs,
      loot:nearbyLoot,
      npcs:nearbyNpcs,
    };
    client.send(JSON.stringify(snapshot));
  }
}, 1000 / config.game.snapshotHz);

await runMigrationOnce();
server.listen(config.port, config.host, () => {
  console.log(`MMORPG test server listening on ${config.host}:${config.port}`);
});
