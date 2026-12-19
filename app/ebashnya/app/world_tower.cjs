// Run the actual Mini App logic against server-owned saves, never request code.
const fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'public/index.html'),'utf8');
const L=new Function(src.match(/<script id="logic">([\s\S]*?)<\/script>/)[1]+';return Logic;')();
const check=(v,code)=>{if(!v)throw new Error(code);};
function run({hero:h,op,key,xp=0,drop,seed,legacy}){
  const cls=h.cls,c=L.CLASSES[cls],sk=h.skills||={},eq=h.eq||={},inv=h.inv||=[];
  const rng=L.mulberry32(seed);
  if(legacy?.length&&h.path){
    const nodes=L.pathOf(cls,h.path)?.nodes||{};
    Object.entries(nodes).forEach(([id,d],i)=>{
      if(h.level<d.unlock)return;
      const n=Math.min(legacy[i]||0,L.skillPoints(h),d.max-(sk[id]||0));
      if(n>0)sk[id]=(sk[id]||0)+n;
    });
  }
  if(op==='train'){
    const d=Object.hasOwn(L.SKILLS,key)&&L.SKILLS[key],lv=sk[key]||0;
    check(d&&(c.skills.includes(key)||(d.pcls===cls&&d.path===h.path)||d.lcls===cls),'path');
    check(h.level>=d.unlock&&(!d.late||(h.level>=L.LATE_REQ[lv]&&!sk[d.pair])),'level');
    check(lv<d.max&&L.skillPoints(h)>0,'points');
    sk[key]=lv+1;
  }
  if(op==='path'){
    check(!h.path&&L.pathOf(cls,key),'path');
    check(h.level>=L.pathLv(cls),'level');
    h.path=key;
  }
  if(op==='equip'){
    const item=inv.find(i=>i.uid===key);
    check(item,'empty');
    eq[item.slot]=key;
  }
  if(op==='temper'){
    const it=inv.find(i=>i.slot==='weapon'&&i.uid===eq.weapon);
    check(it,'unequipped');
    const before=it.stats.atk||0;
    while((it.up||0)<L.UP_MAX&&(it.stats.atk||0)<=before)L.upgradeItem(it);
    check(it.stats.atk>before,'maxed');
  }
  if(op==='forge'){
    const it=inv.find(i=>i.slot==='weapon'&&i.uid===eq.weapon);
    check(it&&(+it.up||0)<L.UP_MAX,'unequipped');
    L.upgradeItem(it);
  }
  L.MEL.p=cls==='mage'?h.path:null;
  L.KEL.p=cls==='samurai'?h.path:null;
  const items=inv.filter(i=>eq[i.slot]===i.uid);
  const stats=()=>L.heroStats(h.level,items,sk,cls,h.path);
  let s=stats(),gold=0,found=null;
  if(xp){
    gold=Math.round(xp*(1+s.gold/100));
    xp=Math.round(xp*(1+s.xpb/100));
    L.grantXp(h,xp);
    s=stats();
  }
  const cap=48+6*[25,50,75,100,125,150,200].filter(n=>h.level>=n).length+Math.min(30,sk.m_bag||0);
  if(drop&&inv.length<cap){
    const uid=Math.max(h.uid||1,...inv.map(i=>Number(i.uid)+1||1));
    found=L.makeItem(rng,Math.max(1,Math.min(h.level,drop.level)),drop.rarity,null,uid,drop.slot);
    inv.push(found);
    h.uid=uid+1;
  }
  const spells={};
  for(const [id,n] of Object.entries(s.sk)){
    const d=L.SKILLS[id];
    if(!d?.act)continue;
    const a=Object.fromEntries(Object.entries(d.act).map(([k,v])=>[k,typeof v==='function'?v(n):v]));
    spells[id]={...a,id,cd:d.cd(n)*(1-(s.px.cdr||0)/100)};
  }
  const gear=['weapon','armor'].map(slot=>{const it=items.find(i=>i.slot===slot);return it?1+it.rarity+(it.up||0):0;});
  const profile={cls,level:h.level,xp:h.xp,branch:h.path,gear,talent:L.skillPoints(h),skills:sk,
    levels:c.skills.map(k=>sk[k]||0),extra:Object.keys(spells).filter(k=>!c.skills.includes(k)),
    sheet:{maxhp:s.hp,atk:s.atk,def:s.def,crit:s.crit,cdmg:s.cdmg,aps:s.aps,px:s.px,need:L.xpNeed(h.level)},spells};
  return {profile,update:{level:h.level,xp:h.xp,path:h.path,skills:sk,eq,uid:h.uid||1,inv},xp,gold,found,full:!!drop&&!found};
}
require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
  try{console.log(JSON.stringify(run(JSON.parse(line))));}
  catch(e){console.log(JSON.stringify({error:e.message}));}
});
