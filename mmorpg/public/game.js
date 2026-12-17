import { drawHeroSprite, drawMobSprite, drawNpcSprite } from './sprites.js';

const canvas = document.querySelector('#canvas');
const context = canvas.getContext('2d');
const linkPanel = document.querySelector('#link');
const qrImage = document.querySelector('#qr');
const status = document.querySelector('#status');
const gameShell = document.querySelector('#gameShell');
const worldStatus = document.querySelector('#worldStatus');
const heroIcon = document.querySelector('#heroIcon');
let worldStatusTimer = null;

let world = { w: 4096, h: 4096 };
let obstacles = [];
let character = null;
let socket = null;
let localPlayer = null;
let remotePlayers = [];
let mobs = [];
let loot = [];
let npcs = [];
let linkId = null;
let polling = null;
const keys = new Set();
let lastFrame = performance.now();
let virtualMove = { dx: 0, dy: 0 };
const mmoBase = location.pathname.startsWith('/mmo') ? '/mmo' : '';

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
  canvas.style.width = `${innerWidth}px`;
  canvas.style.height = `${innerHeight}px`;
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.imageSmoothingEnabled = false;
}
addEventListener('resize', resize);
resize();

async function startLink() {
  status.textContent = 'Создаём QR-сессию…';
  try {
    const response = await fetch(`${mmoBase}/api/link/start`, { method: 'POST' });
    const data = await response.json();
    if (!data.ok) throw new Error(data.error || 'Не удалось создать QR');
    linkId = data.linkId;
    qrImage.src = data.qrDataUrl;
    status.textContent = 'QR действителен 5 минут';
    polling = setInterval(checkLink, 1500);
  } catch (error) {
    status.textContent = error.message;
  }
}

async function checkLink() {
  if (!linkId) return;
  const response = await fetch(`${mmoBase}/api/link/status?id=${encodeURIComponent(linkId)}`);
  const data = await response.json();
  if (data.state === 'confirmed') {
    clearInterval(polling);
    status.textContent = 'Персонаж привязан!';
    setTimeout(initGame, 300);
  } else if (data.state === 'expired') {
    clearInterval(polling);
    status.textContent = 'QR истёк';
  }
}

async function initGame() {
  const characterResponse = await fetch(`${mmoBase}/api/character`);
  if (characterResponse.status === 401) {
    linkPanel.classList.remove('hidden');
    return startLink();
  }
  const characterData = await characterResponse.json();
  if (!characterData.ok) {
    linkPanel.classList.remove('hidden');
    status.textContent = characterData.error || 'Персонаж не найден';
    return;
  }
  character = characterData.character;
  linkPanel.classList.add('hidden');
  gameShell.hidden = false;
  document.querySelector('#hudName').textContent = character.name;
  document.querySelector('#hudClass').textContent = character.className || 'Класс не задан';
  document.querySelector('#hudLevel').textContent = String(character.level);
  const initialHp = character.stats.hp || 100;
  document.querySelector('#hudHp').textContent = `${initialHp} / ${initialHp}`;
  document.querySelector('#hudHpBar').style.width = '100%';
  document.querySelector('#hudGold').textContent = '0';
  renderPortrait(heroIcon, character.className);
  renderHeroPanel();
  renderBagPanel();
  connect();
}

async function redeemDirectLogin() {
  const params = new URLSearchParams(location.hash.slice(1));
  const token = params.get('auth');
  if (!token) return false;
  history.replaceState(null, '', `${location.pathname}${location.search}`);
  const response = await fetch(`${mmoBase}/api/link/redeem`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  const data = await response.json();
  if (!response.ok || !data.ok) {
    if (response.status === 410) throw new Error('Ссылка устарела или уже использована. Откройте игру из Mini App ещё раз.');
    throw new Error(data.error || 'Не удалось войти в игру.');
  }
  return true;
}

async function bootGame() {
  try {
    await redeemDirectLogin();
    await initGame();
  } catch (error) {
    linkPanel.classList.remove('hidden');
    status.textContent = error.message || 'Не удалось подключиться к игре.';
  }
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
}

function showWorldStatus(message) {
  if (!worldStatus) return;
  worldStatus.textContent = message;
  worldStatus.classList.add('show');
  clearTimeout(worldStatusTimer);
  worldStatusTimer = setTimeout(() => worldStatus.classList.remove('show'), 2600);
}

function renderPortrait(canvasElement, className) {
  if (!canvasElement) return;
  const portraitContext = canvasElement.getContext('2d');
  portraitContext.clearRect(0, 0, canvasElement.width, canvasElement.height);
  portraitContext.imageSmoothingEnabled = false;
  drawHeroSprite(portraitContext, canvasElement.width / 2, canvasElement.height - 2, className);
}

function renderHeroPanel() {
  if (!character) return;
  document.querySelector('#heroBody').innerHTML = `
    <div class="info-card">
      <div class="portrait"><canvas class="portrait-canvas" id="heroPortrait" width="56" height="56"></canvas></div>
      <div><b style="font-size:18px">${escapeHtml(character.name)}</b><br><small style="color:var(--muted)">Уровень ${character.level} · ${escapeHtml(character.className || 'Класс не задан')}</small></div>
    </div>
    <div class="stat-grid">
      <div class="stat">Этаж / комната<b>${character.room}</b></div>
      <div class="stat">Побед<b>${character.stats.wins}</b></div>
      <div class="stat">Атака<b>${character.stats.attack}</b></div>
      <div class="stat">Защита<b>${character.stats.defense}</b></div>
      <div class="stat">Убийств<b>${character.stats.kills}</b></div>
      <div class="stat">Боссов<b>${character.stats.bosses}</b></div>
      <div class="stat">Опыт MMORPG<b>${localPlayer?.xp ?? 0}</b></div>
      <div class="stat">Золото MMORPG<b>${localPlayer?.gold ?? 0}</b></div>
    </div>`;
  renderPortrait(document.querySelector('#heroPortrait'), character.className);
}

function renderBagPanel() {
  if (!character) return;
  const inventory = character.inventory.slice(0, 16);
  const slots = inventory.length ? inventory.map((item, index) => {
    const label = typeof item === 'string' ? item : (item.name || item.id || `Предмет ${index + 1}`);
    return `<div class="item-slot filled">${escapeHtml(label)}</div>`;
  }).join('') : '<div class="item-slot" style="grid-column:1/-1;aspect-ratio:auto;min-height:72px">Сумка пуста</div>';
  const equipment = character.equipment && typeof character.equipment === 'object' ? character.equipment : {};
  const equipmentLabels = [
    ['weapon', 'ОРУЖИЕ'], ['armor', 'БРОНЯ'], ['helmet', 'ШЛЕМ'],
    ['boots', 'БОТИНКИ'], ['shield', 'ЩИТ'], ['accessory', 'АРТЕФАКТ'],
  ];
  document.querySelector('#bagBody').innerHTML = `
    <b style="color:var(--gold)">ЭКИПИРОВКА</b>
    <div class="item-grid" style="margin:6px 0 12px">${equipmentLabels.map(([key, label]) => `<div class="item-slot ${equipment[key] ? 'filled' : ''}">${escapeHtml(equipment[key] || label)}</div>`).join('')}</div>
    <b style="color:var(--gold)">ПРЕДМЕТЫ</b>
    <div class="item-grid" style="margin-top:6px">${slots}</div>`;
}

function connect() {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  socket = new WebSocket(`${protocol}//${location.host}${mmoBase}/ws`);
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.type === 'welcome') {
      world = message.world;
      obstacles = message.obstacles;
      mobs = message.mobs || [];
      loot = message.loot || [];
      npcs = message.npcs || [];
      localPlayer = message.player;
      character = message.character;
      document.querySelector('#hudHp').textContent = `${localPlayer.hp} / ${localPlayer.maxHp}`;
      document.querySelector('#hudHpBar').style.width = `${Math.max(0, Math.min(100, localPlayer.hp / localPlayer.maxHp * 100))}%`;
      document.querySelector('#hudGold').textContent = String(localPlayer.gold || 0);
      renderPortrait(heroIcon, localPlayer.className);
    } else if (message.type === 'snapshot') {
      remotePlayers = message.players;
      mobs = message.mobs || [];
      loot = message.loot || [];
      npcs = message.npcs || npcs;
      const mine = message.players.find(player => player.id === String(localPlayer?.id));
      if (mine && localPlayer) {
        localPlayer.x = mine.x;
        localPlayer.y = mine.y;
        localPlayer.hp = mine.hp;
        localPlayer.maxHp = mine.maxHp;
        localPlayer.xp = mine.xp;
        localPlayer.gold = mine.gold;
        document.querySelector('#hudHp').textContent = `${mine.hp} / ${mine.maxHp}`;
        document.querySelector('#hudHpBar').style.width = `${Math.max(0, Math.min(100, mine.hp / mine.maxHp * 100))}%`;
        document.querySelector('#hudGold').textContent = String(mine.gold || 0);
        if (document.querySelector('#heroPanel')?.classList.contains('open')) renderHeroPanel();
      }
    } else if (message.type === 'combat') {
      if (message.event === 'kill') {
        showWorldStatus(`Победа! +${message.xp} опыта · +${message.gold} золота`);
      } else if (message.event === 'pickup') {
        showWorldStatus(`Подобрано: +${message.xp} опыта · +${message.gold} золота`);
      }
    } else if (message.type === 'interaction') {
      openPanel('menu');
      document.querySelector('#linkState').textContent = `${message.npc.name}: ${message.text}`;
      showWorldStatus(`${message.npc.name}: ${message.text}`);
    } else if (message.type === 'chat') {
      const log = document.querySelector('#chatLog');
      if (log) {
        const line = document.createElement('div');
        line.textContent = `${message.from}: ${message.text}`;
        log.appendChild(line);
        log.scrollTop = log.scrollHeight;
      }
    }
  });
  socket.addEventListener('close', () => {
    setTimeout(connect, 2000);
  });
}

addEventListener('keydown', event => {
  if (['w', 'a', 's', 'd', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'].includes(event.key)) event.preventDefault();
  keys.add(event.key.toLowerCase());
});
addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));

function worldPoint(event) {
  const cam = camera();
  return { x:event.clientX + cam.x, y:event.clientY + cam.y };
}
canvas.addEventListener('mousedown', event => {
  if (!socket || socket.readyState !== WebSocket.OPEN || !localPlayer) return;
  const point = worldPoint(event);
  if (event.button === 0) {
    socket.send(JSON.stringify({type:'attack',targetX:point.x,targetY:point.y}));
  } else if (event.button === 2) {
    socket.send(JSON.stringify({type:'ability',targetX:point.x,targetY:point.y}));
  }
});
canvas.addEventListener('contextmenu', event => event.preventDefault());
document.querySelector('#attackButton')?.addEventListener('pointerdown', event => {
  event.preventDefault();
  if (!socket || !localPlayer) return;
  const nearest = mobs
    .map(mob => ({mob,d:Math.hypot(mob.x-localPlayer.x,mob.y-localPlayer.y)}))
    .filter(row => row.d < 220)
    .sort((a,b)=>a.d-b.d)[0];
  if (nearest) socket.send(JSON.stringify({type:'attack',targetX:nearest.mob.x,targetY:nearest.mob.y}));
});
document.querySelector('#abilityButton')?.addEventListener('pointerdown', event => {
  event.preventDefault();
  if (!socket || !localPlayer) return;
  socket.send(JSON.stringify({type:'ability',targetX:localPlayer.x,targetY:localPlayer.y}));
});

function openPanel(view) {
  document.querySelectorAll('.panel').forEach(panel => panel.classList.remove('open'));
  document.querySelectorAll('.tab').forEach(tab => {
    tab.classList.toggle('on', tab.dataset.view === view);
    tab.setAttribute('aria-selected', tab.dataset.view === view ? 'true' : 'false');
  });
  if (view === 'world') return;
  const panel = document.querySelector(`[data-panel="${view}"]`);
  if (panel) panel.classList.add('open');
}

document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => openPanel(tab.dataset.view));
});
document.querySelectorAll('[data-close]').forEach(button => {
  button.addEventListener('click', () => openPanel('world'));
});
document.querySelector('#resumeButton')?.addEventListener('click', () => openPanel('world'));
document.querySelector('#reloadButton')?.addEventListener('click', () => location.reload());
document.querySelector('#linkButton')?.addEventListener('click', () => {
  document.querySelector('#linkState').textContent = 'Персонаж привязан к этому Telegram-аккаунту';
});
function sendChat() {
  const input = document.querySelector('#chatInput');
  const text = input?.value.trim();
  if (!text || !socket || socket.readyState !== WebSocket.OPEN) return;
  socket.send(JSON.stringify({type:'chat',text}));
  input.value='';
}
document.querySelector('#chatSend')?.addEventListener('click',sendChat);
document.querySelector('#chatInput')?.addEventListener('keydown',event => {
  if (event.key === 'Enter') sendChat();
});
addEventListener('keydown', event => {
  if (event.key === 'Escape') openPanel('world');
  if (event.key.toLowerCase() === 'i') openPanel('bag');
  if (event.key.toLowerCase() === 'c') openPanel('hero');
  if (event.key.toLowerCase() === 'm') openPanel('map');
  if (event.key.toLowerCase() === 'e' && socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({type:'interact'}));
  }
});

const joystick = document.querySelector('#joystick');
const stick = document.querySelector('#stick');
let joystickPointer = null;
function moveStick(event) {
  if (joystickPointer !== event.pointerId) return;
  const rect = joystick.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let dx = event.clientX - cx;
  let dy = event.clientY - cy;
  const distance = Math.hypot(dx, dy);
  const max = 34;
  if (distance > max) {
    dx = dx / distance * max;
    dy = dy / distance * max;
  }
  stick.style.transform = `translate(${dx}px,${dy}px)`;
  virtualMove = { dx: dx / max, dy: dy / max };
}
joystick.addEventListener('pointerdown', event => {
  joystickPointer = event.pointerId;
  joystick.setPointerCapture(event.pointerId);
  moveStick(event);
});
joystick.addEventListener('pointermove', moveStick);
function releaseStick(event) {
  if (joystickPointer !== event.pointerId) return;
  joystickPointer = null;
  stick.style.transform = '';
  virtualMove = { dx: 0, dy: 0 };
}
joystick.addEventListener('pointerup', releaseStick);
joystick.addEventListener('pointercancel', releaseStick);

function sendMove(dt) {
  if (!socket || socket.readyState !== WebSocket.OPEN || !localPlayer) return;
  let dx = virtualMove.dx;
  let dy = virtualMove.dy;
  if (keys.has('w') || keys.has('arrowup')) dy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) dy += 1;
  if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
  if (keys.has('d') || keys.has('arrowright')) dx += 1;
  if (!dx && !dy) return;
  socket.send(JSON.stringify({ type: 'move', dx, dy, dt, sprint:keys.has('shift'), sequence: ++localPlayer.sequence }));
}

function camera() {
  if (!localPlayer) return { x: 0, y: 0 };
  return {
    x: localPlayer.x - innerWidth / 2,
    y: localPlayer.y - innerHeight / 2,
  };
}

function tileNoise(x, y) {
  const value = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function biomeAt(x, y) {
  if (x > 3300 && y > 2100) return 'ember';
  if (x > 2700) return 'snow';
  if (x > 1650) return 'forest';
  if (x > 1150) return 'ruins';
  return 'meadow';
}

function drawTerrain(cam) {
  const tileSize = 64;
  const left = Math.floor(cam.x / tileSize) * tileSize - tileSize;
  const top = Math.floor(cam.y / tileSize) * tileSize - tileSize;
  const palette = {
    meadow:['#29452e','#2d4a31','#314f35','#27422d'],
    forest:['#1e3c31','#234334','#294938','#1b372d'],
    ruins:['#524331','#594833','#604c34','#4c3e30'],
    snow:['#aebfc2','#b9c9cc','#c3d0d0','#a4b7bb'],
    ember:['#3b2027','#47242a','#51282a','#351d27'],
  };
  for (let y = top; y < cam.y + innerHeight + tileSize; y += tileSize) {
    for (let x = left; x < cam.x + innerWidth + tileSize; x += tileSize) {
      const zone = biomeAt(x, y);
      const noise = tileNoise(x, y);
      const roadY = 650 + x * 0.12;
      const road = x > 300 && x < 1800 && Math.abs(y + tileSize / 2 - roadY) < 38;
      context.fillStyle = road ? (noise > 0.5 ? '#68513a' : '#604a35') : palette[zone][Math.floor(noise * 4)];
      context.fillRect(x, y, tileSize, tileSize);
      context.fillStyle = road ? '#806445' : zone === 'snow' ? '#e1e6df' : zone === 'ember' ? '#a64b34' : '#72905a';
      if (noise > 0.77) context.fillRect(x + 13 + noise * 12, y + 15, 3, 3);
      if (zone === 'meadow' && noise > 0.91) {
        context.fillRect(x + 34, y + 39, 3, 7);
        context.fillRect(x + 30, y + 40, 4, 3);
        context.fillRect(x + 37, y + 41, 4, 3);
      } else if (zone === 'forest' && noise > 0.94) {
        context.fillStyle = '#14291f';
        context.fillRect(x + 18, y + 23, 28, 27);
        context.fillStyle = '#315d3b';
        context.fillRect(x + 14, y + 13, 30, 21);
        context.fillStyle = '#4b7641';
        context.fillRect(x + 21, y + 9, 15, 7);
      } else if (zone === 'ember' && noise > 0.94) {
        context.fillStyle = '#d45b37';
        context.fillRect(x + 22, y + 40, 17, 3);
        context.fillStyle = '#f19a49';
        context.fillRect(x + 27, y + 39, 5, 2);
      }
    }
  }
}

function drawObstacle(rect) {
  if (rect.id === 'lake_edge') {
    context.fillStyle = '#101e32';
    context.fillRect(rect.x, rect.y, rect.w, rect.h);
    context.fillStyle = '#294e66';
    for (let x = rect.x + 18; x < rect.x + rect.w - 24; x += 74) {
      const y = rect.y + 24 + Math.sin(x / 90) * 10;
      context.fillRect(x, y, 34, 3);
      context.fillRect(x + 17, y + 24, 25, 2);
    }
    context.strokeStyle = '#668d80';
    context.lineWidth = 5;
    context.strokeRect(rect.x, rect.y, rect.w, rect.h);
    return;
  }
  context.fillStyle = '#100d15';
  context.fillRect(rect.x + 8, rect.y + 10, rect.w, rect.h);
  if (rect.type === 'wall' || rect.type === 'obstacle') {
    context.fillStyle = '#494454';
    context.fillRect(rect.x, rect.y, rect.w, rect.h);
    context.strokeStyle = '#8d8490';
    context.lineWidth = 3;
    context.strokeRect(rect.x, rect.y, rect.w, rect.h);
    context.fillStyle = '#655e68';
    for (let y = rect.y + 12; y < rect.y + rect.h; y += 28) context.fillRect(rect.x + 5, y, rect.w - 10, 3);
    return;
  }
  const roof = rect.id === 'snow_fort' ? '#65798c' : rect.id === 'volcano_gate' ? '#8c3c35' : '#624052';
  context.fillStyle = '#78634a';
  context.fillRect(rect.x + 8, rect.y + 18, rect.w - 16, rect.h - 18);
  context.fillStyle = '#9b7954';
  context.fillRect(rect.x + 12, rect.y + 23, rect.w - 24, 4);
  context.fillStyle = roof;
  context.beginPath();
  context.moveTo(rect.x - 8, rect.y + 22);
  context.lineTo(rect.x + rect.w / 2, rect.y - 20);
  context.lineTo(rect.x + rect.w + 8, rect.y + 22);
  context.closePath();
  context.fill();
  context.strokeStyle = '#211722';
  context.lineWidth = 4;
  context.stroke();
  context.fillStyle = '#2c1a21';
  context.fillRect(rect.x + rect.w / 2 - 20, rect.y + rect.h - 42, 40, 42);
  context.fillStyle = '#f4c95d';
  context.fillRect(rect.x + rect.w / 2 + 11, rect.y + rect.h - 23, 4, 4);
}

function drawLabel(text, x, y, fontSize = 11) {
  context.textAlign = 'center';
  context.font = `${fontSize}px EmberPixel, ui-monospace, monospace`;
  context.lineWidth = 3;
  context.strokeStyle = '#0c0912';
  context.strokeText(text, x, y);
  context.fillStyle = '#fff2d6';
  context.fillText(text, x, y);
}

function draw() {
  const now = performance.now();
  const dt = Math.min((now - lastFrame) / 1000, 0.12);
  lastFrame = now;
  sendMove(dt);

  const cam = camera();
  context.fillStyle = '#192c23';
  context.fillRect(0, 0, innerWidth, innerHeight);
  context.save();
  context.translate(-cam.x, -cam.y);
  drawTerrain(cam);
  for (const rect of obstacles) drawObstacle(rect);

  for (const npc of npcs) {
    context.fillStyle = '#0b0a10aa';
    context.beginPath();
    context.ellipse(npc.x, npc.y - 2, 15, 5, 0, 0, Math.PI * 2);
    context.fill();
    drawNpcSprite(context, npc, Math.sin(now / 220 + npc.x) * 1.2);
    drawLabel(npc.name, npc.x, npc.y - 38, 10);
  }

  for (const mob of mobs) {
    const height = mob.type === 'king' || mob.type === 'demon' || mob.type === 'golem' || mob.type === 'boss' ? 42 : 31;
    context.fillStyle = '#0b0a10aa';
    context.beginPath();
    context.ellipse(mob.x, mob.y - 1, 17, 6, 0, 0, Math.PI * 2);
    context.fill();
    drawMobSprite(context, mob, Math.sin(now / 180 + mob.x) * 1.4);
    context.fillStyle = '#17111a';
    context.fillRect(mob.x - 21, mob.y - height - 12, 42, 5);
    context.fillStyle = mob.type === 'boss' || mob.type === 'king' || mob.type === 'demon' ? '#ff5964' : '#db4450';
    context.fillRect(mob.x - 20, mob.y - height - 11, 40 * Math.max(0, mob.hp / mob.maxHp), 3);
    drawLabel(mob.name, mob.x, mob.y - height - 17, 9);
  }

  for (const drop of loot) {
    context.fillStyle = '#f4c95d';
    context.shadowColor = '#f4c95d';
    context.shadowBlur = 12;
    context.fillRect(drop.x - 5, drop.y - 5, 10, 10);
    context.shadowBlur = 0;
    context.fillStyle = '#fff2b0';
    context.fillRect(drop.x - 2, drop.y - 2, 4, 4);
  }

  for (const player of remotePlayers) {
    if (player.id === String(localPlayer?.id)) continue;
    context.fillStyle = '#0b0a10aa';
    context.beginPath();
    context.ellipse(player.x, player.y - 2, 15, 5, 0, 0, Math.PI * 2);
    context.fill();
    drawHeroSprite(context, player.x, player.y, player.className, Math.sin(now / 180 + player.x) * 1.2);
    drawLabel(`${player.name} · ${player.level}`, player.x, player.y - 37, 9);
  }

  if (localPlayer) {
    context.fillStyle = '#0b0a10aa';
    context.beginPath();
    context.ellipse(localPlayer.x, localPlayer.y - 2, 17, 6, 0, 0, Math.PI * 2);
    context.fill();
    drawHeroSprite(context, localPlayer.x, localPlayer.y, localPlayer.className || character?.className, Math.sin(now / 180 + localPlayer.x) * 1.2);
    drawLabel(`${localPlayer.name} · ${localPlayer.level}`, localPlayer.x, localPlayer.y - 37, 9);
    const mapCoords = document.querySelector('#mapCoords');
    if (mapCoords) mapCoords.textContent = `Позиция: ${Math.round(localPlayer.x)} : ${Math.round(localPlayer.y)}`;
  }

  context.restore();
  const vignette = context.createRadialGradient(innerWidth / 2, innerHeight / 2, innerHeight * 0.2, innerWidth / 2, innerHeight / 2, innerWidth * 0.72);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(10,6,16,.34)');
  context.fillStyle = vignette;
  context.fillRect(0, 0, innerWidth, innerHeight);
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);

bootGame();
