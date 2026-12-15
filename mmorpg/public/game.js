const canvas = document.querySelector('#canvas');
const context = canvas.getContext('2d');
const linkPanel = document.querySelector('#link');
const qrImage = document.querySelector('#qr');
const status = document.querySelector('#status');
const gameShell = document.querySelector('#gameShell');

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
  document.querySelector('#hudHp').textContent = `${character.stats.hp || 100} / ${character.stats.hp || 100}`;
  renderHeroPanel();
  renderBagPanel();
  connect();
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
}

function renderHeroPanel() {
  if (!character) return;
  document.querySelector('#heroBody').innerHTML = `
    <div class="info-card">
      <div class="portrait"><i></i></div>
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
        if (document.querySelector('#heroPanel')?.classList.contains('open')) renderHeroPanel();
      }
    } else if (message.type === 'combat') {
      if (message.event === 'kill') {
        status.textContent = `Получено: ${message.xp} опыта и ${message.gold} золота`;
      } else if (message.event === 'pickup') {
        status.textContent = `Подобрано: ${message.xp} опыта и ${message.gold} золота`;
      }
    } else if (message.type === 'interaction') {
      openPanel('menu');
      document.querySelector('#linkState').textContent = `${message.npc.name}: ${message.text}`;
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

function draw() {
  const now = performance.now();
  const dt = Math.min((now - lastFrame) / 1000, 0.12);
  lastFrame = now;
  sendMove(dt);

  context.fillStyle = '#263326';
  if (localPlayer?.x > 2800) context.fillStyle = '#dde0df';
  else if (localPlayer?.x > 2100) context.fillStyle = '#4a6b48';
  else if (localPlayer?.x > 1500) context.fillStyle = '#6b5137';
  else if (localPlayer?.y > 2600) context.fillStyle = '#5a3028';
  context.fillRect(0, 0, innerWidth, innerHeight);
  const cam = camera();
  context.save();
  context.translate(-cam.x, -cam.y);

  context.strokeStyle = '#354c35';
  context.lineWidth = 1;
  for (let x = 0; x < world.w; x += 64) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, world.h);
    context.stroke();
  }
  for (let y = 0; y < world.w; y += 64) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(world.w, y);
    context.stroke();
  }

  for (const rect of obstacles) {
    context.fillStyle = '#6d5a45';
    context.fillRect(rect.x, rect.y, rect.w, rect.h);
    context.strokeStyle = '#94805f';
    context.strokeRect(rect.x, rect.y, rect.w, rect.h);
    if (rect.enterable) {
      context.fillStyle = '#2b1d16';
      context.fillRect(rect.x + rect.w/2 - 22, rect.y + rect.h - 16, 44, 16);
    }
  }

  for (const npc of npcs) {
    context.fillStyle = npc.kind === 'merchant' ? '#ffd166' : npc.kind === 'portal' ? '#9f72ff' : '#79aef2';
    context.beginPath();
    context.arc(npc.x, npc.y - 8, 14, 0, Math.PI*2);
    context.fill();
    context.fillStyle = '#fff';
    context.textAlign = 'center';
    context.font = '600 12px system-ui';
    context.fillText(npc.name, npc.x, npc.y - 28);
  }

  for (const mob of mobs) {
    context.fillStyle = mob.color || '#9b4f4f';
    context.beginPath();
    context.arc(mob.x, mob.y - 8, mob.type === 'golem' ? 24 : 18, 0, Math.PI*2);
    context.fill();
    context.fillStyle = '#32151a';
    context.fillRect(mob.x-24, mob.y-42, 48, 5);
    context.fillStyle = '#d6404e';
    context.fillRect(mob.x-24, mob.y-42, 48*Math.max(0,mob.hp/mob.maxHp), 5);
    context.fillStyle = '#fff';
    context.textAlign = 'center';
    context.font = '600 11px system-ui';
    context.fillText(mob.name, mob.x, mob.y-48);
  }

  for (const drop of loot) {
    context.fillStyle = '#f4c95d';
    context.fillRect(drop.x-5, drop.y-5, 10, 10);
  }

  for (const player of remotePlayers) {
    if (player.id === String(localPlayer?.id)) continue;
    context.fillStyle = '#9eb7ff';
    context.beginPath();
    context.arc(player.x, player.y - 8, 18, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#fff';
    context.textAlign = 'center';
    context.font = '600 13px system-ui';
    context.fillText(`${player.name} · Ур. ${player.level}`, player.x, player.y - 32);
  }

  if (localPlayer) {
    context.fillStyle = '#ffd166';
    context.beginPath();
    context.arc(localPlayer.x, localPlayer.y - 8, 20, 0, Math.PI * 2);
    context.fill();
    const mapCoords = document.querySelector('#mapCoords');
    if (mapCoords) mapCoords.textContent = `Позиция: ${Math.round(localPlayer.x)} : ${Math.round(localPlayer.y)}`;
  }

  context.restore();
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);

initGame();
