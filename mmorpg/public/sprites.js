const PATTERNS = {
  hero: [
    '......oooo......',
    '.....ohhhho.....',
    '....ohhhhhho....',
    '....ohfffeho....',
    '.....offffoo.....',
    '......oaao.......',
    '...oooobbbbooo...',
    '..oobbbbabbboo...',
    '..oommbbbbmmoo...',
    '...oobbbbbboo....',
    '....osssssso.....',
    '....oo..oo.......',
    '....oo..oo.......',
    '...oo....oo......',
  ],
  humanoid: [
    '.....oooo.....',
    '....ohhhho....',
    '...ohfffeho...',
    '...offfffoo...',
    '....oaaaao....',
    '..ooobbbbbooo.',
    '.oobbbbbbabbbo',
    '.oobbbbbbabbbo',
    '..oobbbbbbo...',
    '...oss..sso...',
    '...oo....oo...',
    '..oo......oo..',
  ],
  slime: [
    '......oooo......',
    '....oommmmoo....',
    '...ommmmmmmmo...',
    '..ommmhmmmhhmo..',
    '.ommmmmeemmeemo.',
    '.ommmmmmmmmmmo.',
    'ommmmssmmmssmmmo',
    'ommmmmmmmmmmmmo.',
    'ommmmmmmmmmmmmo.',
    '.osssssssssssso.',
  ],
  rat: [
    '........oooo....',
    '......oommmmoo..',
    '...ooommmmmmmoo.',
    '..ommmhmmmmmmmo.',
    'oommmmmeemmmmmmo',
    '.ommmmmmmmmmmmo.',
    '..osss..osss....',
    '.oo..oo.oo..oo...',
  ],
  wolf: [
    '........oooo....',
    '......oommmmo...',
    '..ooommmmmmmmoo.',
    '.ommmhmmmmmmmeo.',
    'ommmmmmmmmmmmmo.',
    '.ommmssssmmmmo..',
    '..oos..oos..oo...',
    '.oo....oo....oo..',
  ],
  bat: [
    'o....oo....oo....o',
    'oooommmmoommmmmooo',
    '.oommmmmmmmmmmmmo.',
    '..ommmmeemmmmmo...',
    '...ommmmmmmmmmo...',
    '....oossssooo......',
    '.....oo..oo........',
  ],
  spider: [
    'oo..............oo',
    '.oo..oo....oo..oo.',
    '..ooommmmmmmmoo...',
    '.ommmhmmmmhhmmmo..',
    'ommmmmeemmeemmmo...',
    '.ommmmmmmmmmmmmo..',
    '..osss..ss..ss....',
  ],
  ghost: [
    '......oooo......',
    '....oommmmoo....',
    '...ommmmmmmmo...',
    '..ommmhmmmhhmo..',
    '..ommmmeemmeo...',
    '..ommmmmmmmmo...',
    '...osssssssso...',
    '..oo..oo..oo..o..',
  ],
  mushroom: [
    '.....oooooo.....',
    '...oommmmmmoo...',
    '..ommmhmmmhmmmo..',
    '.ommmmeemmmeemmo.',
    'ommmmmmmmmmmmmo.',
    '..osssssssssso...',
    '....oommmmoo.....',
    '....omffeemmo.....',
    '....osssssso......',
    '.....oo..oo.......',
  ],
  golem: [
    '.....oooooo.....',
    '...oommmmmmoo...',
    '..ommmmeemmeeeo..',
    '..ommmmmmmmmmo...',
    'oommmmmmmmmmmmmoo',
    'ommmssmmmmssmmmo.',
    'ommmmmmmmmmmmmmo.',
    '..oosss..sssoo...',
    '..oo......oo.....',
  ],
  orc: [
    '...o......o...',
    '..oommmmmmoo..',
    '.ommmhmmmhmmmo.',
    'ommmmmeemmeemmo',
    '.ommmmaaaammmmo.',
    '.ooobbbbbbbooo.',
    '...oobbbbboo...',
    '...oo....oo....',
  ],
};

const HERO_LOOKS = {
  knight:   { o:'#171321', b:'#3859ba', m:'#d5deef', h:'#5274d1', a:'#f4c95d', c:'#293c83', f:'#e9ae82', e:'#1b1721' },
  duelist:  { o:'#171321', b:'#a72e46', m:'#dc6680', h:'#c34661', a:'#f5d394', c:'#641a2b', f:'#e9ae82', e:'#1b1721' },
  berserker:{ o:'#171321', b:'#794d2c', m:'#ab7a43', h:'#9a6337', a:'#f07835', c:'#4a2d20', f:'#cf8d67', e:'#ff443c' },
  mage:     { o:'#171321', b:'#3844a8', m:'#6b7bea', h:'#5969d1', a:'#f4c95d', c:'#21296d', f:'#e9ae82', e:'#8fe7ff' },
  necro:    { o:'#171321', b:'#58358c', m:'#9a69d1', h:'#7546ad', a:'#98f2a4', c:'#2e1b4c', f:'#c3a0c4', e:'#8dff8d' },
  ranger:   { o:'#171321', b:'#47753a', m:'#77a950', h:'#5e8a43', a:'#d7b26a', c:'#29452a', f:'#e9ae82', e:'#e6edbe' },
  paladin:  { o:'#171321', b:'#b6b7c1', m:'#f0e2b4', h:'#ded3b6', a:'#f4c95d', c:'#d6d2c4', f:'#e9ae82', e:'#fff2bd' },
  assassin: { o:'#171321', b:'#342d43', m:'#625675', h:'#484056', a:'#e04a58', c:'#1b1824', f:'#d7a28a', e:'#ff5964' },
  monk:     { o:'#171321', b:'#c97832', m:'#f0a94f', h:'#df8b3c', a:'#f4d378', c:'#6f351d', f:'#e9ae82', e:'#fff0c1' },
  shaman:   { o:'#171321', b:'#796b4e', m:'#b7a982', h:'#958563', a:'#72e5df', c:'#463b34', f:'#d9ad88', e:'#baff9b' },
  gunner:   { o:'#171321', b:'#59635b', m:'#aa8052', h:'#7d775e', a:'#62c8df', c:'#3b3028', f:'#e9ae82', e:'#f6dfac' },
  orc:      { o:'#171321', b:'#537a38', m:'#88a84a', h:'#668c40', a:'#dfc27c', c:'#2d4828', f:'#8fbe57', e:'#ffe27a' },
  vampire:  { o:'#171321', b:'#412c54', m:'#754c81', h:'#58365e', a:'#e24a64', c:'#211427', f:'#d3c4d2', e:'#ff536a' },
  gladiator:{ o:'#171321', b:'#865637', m:'#c28c4c', h:'#a76c38', a:'#f4c95d', c:'#5d1e26', f:'#dfa681', e:'#fff0bd' },
  merchant: { o:'#171321', b:'#8a5a35', m:'#c18d54', h:'#aa7240', a:'#f4c95d', c:'#31516a', f:'#e9ae82', e:'#fff0bd' },
  smith:    { o:'#171321', b:'#51424a', m:'#a87548', h:'#79616a', a:'#f08a3c', c:'#30232d', f:'#e0a37c', e:'#fff0bd' },
  elder:    { o:'#171321', b:'#5a527c', m:'#a8a0bd', h:'#777091', a:'#f4c95d', c:'#342a4a', f:'#d8ad8e', e:'#d8f4ff' },
};

const MOB_LOOKS = {
  wolf:    ['wolf',    { o:'#171321', b:'#8d949e', m:'#a8b0bc', h:'#c4cfce', a:'#f4c95d', f:'#333343', e:'#ffd667', s:'#505765' }],
  rat:     ['rat',     { o:'#171321', b:'#81768f', m:'#a99ab3', h:'#c9b8c4', a:'#e889a4', f:'#382c40', e:'#ff5e76', s:'#55475f' }],
  skeleton:['humanoid',{ o:'#171321', b:'#d2c9ab', m:'#f1e8ce', h:'#e8dfc2', a:'#78e6a3', f:'#3c3540', e:'#78ffad', s:'#857d6b' }],
  slime:   ['slime',   { o:'#171321', b:'#5db65a', m:'#83df68', h:'#c4ff9b', a:'#e9ffad', f:'#246332', e:'#fff8ca', s:'#36793d' }],
  slimelet:['slime',   { o:'#171321', b:'#76c66a', m:'#a4ee83', h:'#d7ffb2', a:'#efffae', f:'#246332', e:'#fff8ca', s:'#36793d' }],
  bat:     ['bat',     { o:'#171321', b:'#7749a5', m:'#a26bd1', h:'#d1a7ef', a:'#f4c95d', f:'#322041', e:'#fff0a3', s:'#4b2d70' }],
  goblin:  ['orc',     { o:'#171321', b:'#6e9a43', m:'#9ec858', h:'#c6e67e', a:'#c77b43', f:'#34502a', e:'#ff4e46', s:'#45672f' }],
  spider:  ['spider',  { o:'#171321', b:'#4057b8', m:'#657ce0', h:'#9dbaff', a:'#ff5151', f:'#202c6b', e:'#ff4040', s:'#2e3c88' }],
  ghost:   ['ghost',   { o:'#171321', b:'#b8c0eb', m:'#dde4ff', h:'#ffffff', a:'#d4f3ff', f:'#676da8', e:'#fff5a8', s:'#858cbe' }],
  archer:  ['humanoid',{ o:'#171321', b:'#5c7e42', m:'#bfceb0', h:'#85ad5d', a:'#f4c95d', f:'#d9c8a9', e:'#ffb45c', s:'#3c5635' }],
  mushroom:['mushroom',{ o:'#171321', b:'#b23b52', m:'#e35c68', h:'#ff9a9f', a:'#fff0c4', f:'#ddd0bf', e:'#382432', s:'#772a3c' }],
  cultist: ['humanoid',{ o:'#171321', b:'#8c2330', m:'#bb3943', h:'#b34a50', a:'#f4c95d', f:'#dfc9b3', e:'#ff9a4f', s:'#4c1825' }],
  orc:     ['orc',     { o:'#171321', b:'#789e47', m:'#a8c665', h:'#c9dc7d', a:'#f0e3c2', f:'#45602d', e:'#ff5244', s:'#4b6532' }],
  gshaman: ['humanoid',{ o:'#171321', b:'#655342', m:'#b28c5f', h:'#97794e', a:'#70e1d3', f:'#80a64f', e:'#baff83', s:'#40332d' }],
  imp:     ['bat',     { o:'#171321', b:'#b83d36', m:'#e75a42', h:'#ff9a73', a:'#f4c95d', f:'#541e27', e:'#fff06c', s:'#76242b' }],
  golem:   ['golem',   { o:'#171321', b:'#777687', m:'#a7a5bb', h:'#d1cfdd', a:'#75f1ff', f:'#454456', e:'#69f4ff', s:'#565464' }],
  king:    ['humanoid',{ o:'#171321', b:'#d5d0c0', m:'#f4e7cd', h:'#fff4dc', a:'#f4c95d', f:'#53404d', e:'#ff6576', s:'#8a8290' }],
  zombie:  ['humanoid',{ o:'#171321', b:'#546b4a', m:'#7e9860', h:'#9cab76', a:'#d4d0a6', f:'#536444', e:'#ff4d4d', s:'#354536' }],
  cknight: ['humanoid',{ o:'#171321', b:'#48485e', m:'#828aa2', h:'#a8b2c7', a:'#70efaa', f:'#b9c9b4', e:'#71f29a', s:'#2d2c3d' }],
  sguard:  ['golem',   { o:'#171321', b:'#777785', m:'#b1b1bd', h:'#d9d4c6', a:'#ffad4f', f:'#494957', e:'#ffb451', s:'#4c4a59' }],
  statue:  ['golem',   { o:'#171321', b:'#8f8878', m:'#c0b9a5', h:'#e5ddc8', a:'#75dfff', f:'#504b43', e:'#70dcff', s:'#5f5a51' }],
  rogue:   ['humanoid',{ o:'#171321', b:'#47345d', m:'#8065a2', h:'#947db2', a:'#ed83ff', f:'#d8b8a2', e:'#ff74ed', s:'#2b203b' }],
  shade:   ['ghost',   { o:'#171321', b:'#332c45', m:'#584361', h:'#786080', a:'#ff596e', f:'#1f192c', e:'#ff536a', s:'#211c2e' }],
  dmage:   ['humanoid',{ o:'#171321', b:'#67379c', m:'#9c5dc7', h:'#c08be1', a:'#f4c95d', f:'#d2bbd0', e:'#ff7bfc', s:'#3e225f' }],
  enecro:  ['humanoid',{ o:'#171321', b:'#315f3b', m:'#649b68', h:'#92c897', a:'#ded5b4', f:'#c8d1b0', e:'#80ff9f', s:'#1e3c2a' }],
  rgoblin: ['orc',     { o:'#171321', b:'#bb5734', m:'#e07d46', h:'#ffb080', a:'#ffe35c', f:'#5b2b1f', e:'#ffef72', s:'#79391f' }],
  prat:    ['rat',     { o:'#171321', b:'#819a47', m:'#a9c45d', h:'#d9e986', a:'#f0ff95', f:'#36491e', e:'#f4ff69', s:'#53672d' }],
  tslime:  ['slime',   { o:'#171321', b:'#8846b7', m:'#b86be2', h:'#e3b2ff', a:'#f5d8ff', f:'#4e2577', e:'#fff1ff', s:'#592c82' }],
  borc:    ['orc',     { o:'#171321', b:'#9d693a', m:'#c78d4f', h:'#e6b778', a:'#d84a43', f:'#50371f', e:'#ff4740', s:'#674223' }],
  demon:   ['orc',     { o:'#171321', b:'#8e2635', m:'#c23b49', h:'#f46d5f', a:'#ffd05b', f:'#351622', e:'#ffe45e', s:'#5b1829' }],
};

const CLASS_ALIASES = {
  'рыцарь':'knight', 'дуэлянт':'duelist', 'берсерк':'berserker', 'маг':'mage',
  'некромант':'necro', 'следопыт':'ranger', 'паладин':'paladin', 'ассасин':'assassin',
  'монах':'monk', 'шаман':'shaman', 'стрелок':'gunner', 'орк':'orc',
  'вампир':'vampire', 'гладиатор':'gladiator',
};
const spriteCache = new Map();

function spriteCanvas(rows, palette) {
  const width = Math.max(...rows.map(row => row.length));
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = rows.length * scale;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      const color = palette[rows[y][x]];
      if (!color || rows[y][x] === '.') continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return canvas;
}

function getSprite(key, looks, pattern) {
  if (!spriteCache.has(key)) spriteCache.set(key, spriteCanvas(pattern, looks));
  return spriteCache.get(key);
}

function drawSprite(ctx, sprite, x, y, bob = 0) {
  ctx.drawImage(sprite, Math.round(x - sprite.width / 2), Math.round(y - sprite.height + bob));
}

function classKey(className) {
  const raw = String(className || '').toLowerCase();
  return HERO_LOOKS[raw] ? raw : CLASS_ALIASES[raw] || 'knight';
}

export function drawHeroSprite(ctx, x, y, className, bob = 0) {
  const key = classKey(className);
  drawSprite(ctx, getSprite(`hero:${key}`, HERO_LOOKS[key], PATTERNS.hero), x, y, bob);
}

export function drawMobSprite(ctx, mob, bob = 0) {
  const type = MOB_LOOKS[mob.type] ? mob.type : 'wolf';
  const [form, palette] = MOB_LOOKS[type];
  const sprite = getSprite(`mob:${type}`, palette, PATTERNS[form]);
  drawSprite(ctx, sprite, mob.x, mob.y, bob);
}

export function drawNpcSprite(ctx, npc, bob = 0) {
  if (npc.kind === 'portal') {
    const pulse = 0.7 + (Math.sin(performance.now() / 250) + 1) * 0.15;
    ctx.save();
    ctx.strokeStyle = `rgba(174,120,255,${pulse})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(npc.x, npc.y - 20, 20, 30, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }
  const key = npc.kind === 'merchant' ? 'merchant' : npc.kind === 'smith' ? 'smith' : 'elder';
  drawSprite(ctx, getSprite(`npc:${key}`, HERO_LOOKS[key], PATTERNS.humanoid), npc.x, npc.y, bob);
}

export const mobSpriteTypes = Object.freeze(Object.keys(MOB_LOOKS));
export const heroSpriteTypes = Object.freeze(Object.keys(HERO_LOOKS).filter(key => !['merchant', 'smith', 'elder'].includes(key)));
