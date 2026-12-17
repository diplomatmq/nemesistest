(() => {
  'use strict';
  const id=s=>document.getElementById(s), ui=window.WorldUI={active:false};
  const escape=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const msg={restricted:'Аккаунт ограничен античитом',energy:'Не хватает энергии',locked:'Пройди 50-й этаж',dead:'Герой возвращается в деревню',range:'Подойди ближе',empty:'Тайник уже открыт',materials:'Не хватает материалов',gold:'Не хватает золота или достигнут предел',session:'Сессия изменена. Войди снова',save:'Нужно сохранение героя Башни',project:'Заверши исследование клана',cooldown:'Восстановление ещё идёт',replay:'Команда уже учтена',stars:'Недостаточно звёзд',gone:'Цель повержена',refresh:'Обнови данные перед покупкой'};
  const titles=['Атака','Натиск','Охват','Обет','Гроза'];
  const styles={ward:['Блок','Первый навык блокирует ответный удар.'],spirit:['Душа','Гроза лечит ещё на 10.'],shot:['Залп','Охват сильнее на дистанции свыше 60.'],blade:['Иай','Натиск сильнее против цели с половиной здоровья.']};
  function technique(i){return ({ward:1,spirit:4,shot:2,blade:1})[hero().style]===i?styles[hero().style][0]:titles[i];}
  let art,root,scene,q,letters,shade,paper,land,game,party,map,power,powerTime=0,stamp=0,seq=0;
  let queue=Promise.resolve(),generation=0,drawId=0,timer=0,noticeTimer,announced=false,entering=false;
  let wasFullscreen=false, offline=false;
  let stick=null, keys={},dx=0,dy=0,held=false,camX=0,camY=0,zoom=2,actor={},swing=0,hurt=0,flash=0,face=1,aim=null;
  const hero=()=>party.heroes[party.active];
  const distance=m=>Math.hypot(m.x-party.x,m.y-party.y);
  const closest=()=>map.places.map(([x,y,name,label],i)=>({x,y,name,label,i})).sort((a,b)=>distance(a)-distance(b))[0];
  const serverNow=()=>game.now+(performance.now()-stamp)/1000;
  const btn=(action,text,arg='',hot=false)=>`<button type="button" class="${hot?'hot':''}" data-do="${action}" data-value="${arg}">${text}</button>`;
  const picture=cls=>`<img src="${art.portrait(cls)}" alt="">`;
  const label=cls=>escape(art.classes[cls].ru);
  const bar=(n,max)=>`<progress value="${n}" max="${max}"></progress>`;
  function note(t) {
    if(root.hidden)return art.notify(t);
    const el=id('owNote');el.hidden=false;el.textContent=t;clearTimeout(noticeTimer);
    noticeTimer=setTimeout(()=>el.hidden=true,2300);
  }
  function stop(){keys={};held=false;dx=dy=0;stick=null;id('owKnob').style.transform='';}
  function panel(title,html){
    stop();root.hidden=shade.hidden=false;
    paper.innerHTML=btn('close','×').replace('class=""','class="close"')+'<h2>'+title+'</h2>'+html;
    paper.scrollTop=0;
  }
  function close(){shade.hidden=true;root.hidden=!ui.active;}
  const money=n=>Math.ceil(n/60)+' мин';
  function balance(){
    const elapsed=(performance.now()-powerTime)/1000;
    const gain=elapsed<power.next?0:1+Math.floor((elapsed-power.next)/power.interval);
    const v=Math.min(power.maximum,power.value+gain);
    return {v,next:v===power.maximum?0:Math.ceil(power.next+gain*power.interval-elapsed),full:Math.max(0,power.full-elapsed)};
  }
  function meter(){
    if(!power)return;
    const {v,next,full}=balance(),c=power.cost,r=art.next();
    for(const el of [id('owGauge'),id('owPower')]){
      el.hidden=false;el.style.setProperty('--pc',100*v/power.maximum+'%');
      const tower=el.id==='owPower'&&power.phase==='full'?' · бой '+(r%50===0?c.boss:r%10===0?c.elite:c.floor):'';
      el.textContent='⚡ '+v+'/'+power.maximum+' +'+power.reserve+tower;
    }
    if(id('owClock'))id('owClock').textContent=full?'Следующая через '+next+' с · полная через '+money(full):'Шкала заполнена';
  }
  ui.energy=e=>{if(!e)return;power={...power,...e};powerTime=performance.now();meter();};
  function wallet(e){
    ui.energy(e);
    panel('Запас энергии',`<strong>⚡ ${e.value} / ${e.maximum} · резерв ${e.reserve}</strong>${bar(e.value,e.maximum)}
      <p id="owClock"></p><p>${e.auto?'Резерв расходуется автоматически.':'Резерв переносится вручную.'}
      ${e.phase==='full'?'Башня · '+e.cost.floor+' / элита '+e.cost.elite+' / босс '+e.cost.boss:'В Башне действует обычный отдых.'}</p>
      ${e.reserve&&e.value<e.maximum?btn('refill','Из резерва +'+Math.min(e.reserve,e.maximum-e.value)):''}
      ${e.rate&&e.skips?btn('exchange','Обменять пропуски · '+e.skips):''}
      <article>Баланс · ${e.stars} ★<br>${Object.entries(e.packs).map(([n,price])=>btn('quote','+'+n+' ⚡ · '+price+' ★',n)).join('')}</article>
      <p>Можно дождаться восстановления. Карта, архив, клан и смена героя бесплатны.</p>${btn('close','Вернуться')}`);
    meter();
  }
  async function account(cmd,params={}){
    try{
      const r=await EmberNet.world({cmd,...params});
      if(!r.ok){note(msg[r.reason]||'Операция недоступна');return;}
      if(cmd==='status'){
        id('owDock').hidden=!r.world&&!r.energy;
        id('owEntry').hidden=!r.world;
        id('owEntry').textContent='🌍 Открытый мир'+(r.unlocked?'':' · 50');
        ui.energy(r.energy);
        if(r.world&&r.intro&&!announced){
          const show=()=>{if(ui.active||announced)return;if(!art.ready()||!root.hidden)return setTimeout(show,1500);
            announced=true;
            panel('За пределами Башни обнаружен новый мир',`<canvas class="reveal" width="202" height="70"></canvas><p>На старой дороге горят огни. Выбери спутника и отправляйся на поиски Создателей.</p>${btn('enter','🌍 Открытый мир','',true)} ${btn('close','Позже')}`);
            const g=paper.querySelector('canvas').getContext('2d');
            for(let i=0;i<202;i++){
              const y=43+Math.round(6*Math.sin(i/15)+3*Math.cos(i/6));
              g.fillStyle='#386354';g.fillRect(i,y,1,70);
              if(i%5===0){g.fillStyle='#faac53';g.fillRect(i,y-5,1,2);}
            }
            const f=art.hero('knight','idle',0,0);g.drawImage(f.c,66,2);
            for(let i=0;i<5;i++)g.drawImage(art.props().brazier,5+43*i,40);
          };show();
        }
      }else {wallet(r.energy);if(cmd!=='shop')art.refresh();}
    }catch{note('Нет связи. Проверь баланс после подключения');}
  }
  ui.sync=()=>account('status');
  ui.shop=()=>account('shop');
  async function pay(cmd,params,button){
    button.disabled=true;
    const key=button.dataset.key ||= Array.from(crypto.getRandomValues(new Uint32Array(4))).join('_');
    await account(cmd,{...params,key,version:power.version});
    button.disabled=false;
  }
  function apply(r) {
    if(r.map){game=r;map=r.map;land=worldLand(map,art);actor={x:r.party.x,y:r.party.y};}
    if(party&&party.active!==r.party.active)flash=performance.now();
    if(party&&hero().hp>r.party.heroes[party.active].hp)hurt=performance.now();
    party=r.party;stamp=performance.now();Object.assign(game,r);ui.energy(r.energy);
    if(r.loot)note(r.loot.map(([n,i])=>'+'+n+' опыта и золота · '+game.book[i][0]).join(' / '));
    const h=hero(),other=party.heroes[1-party.active];
    const head=`${picture(h.cls)}<span>${label(h.cls)} · ${h.level}<br>♥ ${h.hp} / ${h.maxhp}</span>`;
    if(id('owHero').innerHTML!==head)id('owHero').innerHTML=head;
    const portrait=other?picture(other.cls):'+ Герой';
    if(id('owSwap').innerHTML!==portrait)id('owSwap').innerHTML=portrait;
    const spot=closest(),use=id('owUse');
    use.hidden=distance(spot)>42;
    use.textContent='E · '+spot.label+(spot.name==='gate'&&power?' · ⚡'+power.cost.expedition:'');
  }
  function send(cmd,params={}){
    const tag=generation;
    queue=queue.then(async()=>{
      if(!ui.active||tag!==generation||(offline&&cmd!=="move"))return;
      const body={cmd,...params,token:party.token,seq:++seq};
      try{
        const r=await EmberNet.world(body);
        if(tag!==generation)return;
        if(!r.ok){
          if(r.reason==='session'||r.reason==='restricted'){leave();art.notify(msg[r.reason]);return;}
          if(r.reason==='energy'){held=false;ui.shop();}
          if(r.reason!=='cooldown'||cmd!=='hit')note(msg[r.reason]||'Действие недоступно');
          return;
        }
        if(offline){offline=false;note('Связь восстановлена');}
        apply(r);return r;
      }catch{offline=true;stop();note('Связь прервалась · подключаемся');}
    });
    return queue;
  }
  function fullscreen(){
    const tg=window.Telegram?.WebApp;
    try{tg?.expand();if(tg?.isVersionAtLeast?.('8.0')&&tg.requestFullscreen){tg.requestFullscreen();return;}}catch{}
    document.documentElement.requestFullscreen?.().catch(()=>note('Полный экран недоступен'));
  }
  ui.enter=async()=>{
    if(entering||ui.active)return;
    if(!art.ready())return art.notify('Заверши бой и останови автофарм');
    entering=true;close();
    try{
      if(!(await art.flush()))return;
      const r=await EmberNet.world({cmd:'enter'});
      if(!r.ok)return art.notify(msg[r.reason]||'Мир недоступен');
      offline=false;wasFullscreen=!!(document.fullscreenElement||window.Telegram?.WebApp?.isFullscreen);
      generation++;ui.active=true;seq=0;root.hidden=id('owStage').hidden=false;
      apply(r);fullscreen();draw();tick();
      if(party.heroes.length===1)choose();
    }catch(e){console.error(e);leave();art.notify('Не удалось открыть мир');}
    finally{entering=false;}
  };
  function leave(){
    if(ui.active&&party)EmberNet.world({cmd:'leave',token:party.token,seq:++seq}).catch(()=>{});
    stop();generation++;ui.active=false;party=game=land=null;
    clearTimeout(timer);cancelAnimationFrame(drawId);close();id('owStage').hidden=true;
    if(!wasFullscreen){
      if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
      try{if(window.Telegram?.WebApp?.isFullscreen)window.Telegram.WebApp.exitFullscreen?.();}catch{}
    }
    ui.sync();
  }
  async function tick(){
    const tag=generation;
    if(!document.hidden){
      const x=dx+(keys.KeyD?1:0)-(keys.KeyA?1:0),y=dy+(keys.KeyS?1:0)-(keys.KeyW?1:0);
      await send('move',{x:Math.min(1,Math.max(-1,x)),y:Math.min(1,Math.max(-1,y))});
      if(held&&ui.active&&shade.hidden)attack(0);
    }
    if(ui.active&&tag===generation)timer=setTimeout(tick,offline?1100:dx||dy||Object.keys(keys).length||held?145:420);
  }

  function choose(){
    panel('Кто пойдёт с тобой?',`<p>Второй герой начинает с 1-го уровня. Выбор постоянный.</p><div class="grid">${game.classes.filter(c=>c!==party.heroes[0].cls).map(c=>btn('select',picture(c)+label(c),c)).join('')}</div>`);
  }
  function inventory(){
    const h=hero(),g=h.gear;
    panel('Походный набор',`${picture(h.cls)} <strong>${label(h.cls)} · ур. ${h.level}</strong> · ${party.gold} золота
    <p>Опыт ${h.xp} / ${h.need} · урон ${h.atk} · здоровье ${h.hp} / ${h.maxhp}<br>Победы ${h.kills} · поражения ${h.losses}</p>${bar(h.xp,h.need)}
    ${h.tower?`<article>Башня · ур. ${h.tower.level} · опыт ${h.tower.xp}<br>${h.tower.kit.map(t=>art.item(t)).filter(Boolean).map(url=>'<img alt="" src="'+url+'">').join('')} +${h.tower.edge} урона · +${h.tower.armor} здоровья</article>`:''}
    <article>Очки характеристик · ${h.points}<br>${btn('train','Сила '+h.power+' +','power')}${btn('train','Стойкость '+h.vitality+' +','vitality')}</article>
    <article>Таланты · ${h.talent}<br>${titles.slice(1).map((t,i)=>btn('train',technique(i+1)+' '+h.ranks[i]+'/5 +',i)).join('')}
    <p>Натиск усиливает удар, Охват увеличивает дальность, Обет лечит, Гроза наносит усиленный урон. ${styles[h.style][1]}</p></article>
    <article>Специализация · ${h.spec? h.spec==='ward'?'Оплот':'Ярость':h.level<2?'со 2-го уровня':btn('train','Оплот −2 урона','ward')+btn('train','Ярость +18%','fury')}</article>
    <article>Снаряжение · до 10 ступеней<br>${['Оружие','Доспех'].map((t,i)=>btn('train',t+' '+g[i]+' → '+(g[i]===10?'макс.':25*(g[i]+1)+' зол.'),i?'armor':'weapon')).join('')}</article>
    <article>Спутник<br>${party.heroes.length<2?btn('choose','Выбрать героя'):['Следовать','Защищать','Помогать'].map((t,i)=>{const k=['follow','guard','assist'][i];return btn('stance',t,k,k===party.stance);}).join('')}</article>`);
  }
  function archive(){
    panel('Архив Создателей',`Расшифровано · ${party.found.filter(Boolean).length} / ${game.book.length}
      ${bar(party.found.filter(Boolean).length,game.book.length)}
      ${game.book.map(([name,story],i)=>`<article><canvas width="24" height="22" data-icon="${i}"></canvas>
      <strong>${party.found[i]?name:'Запись закрыта'}</strong> × ${party.bag[i]}<p>${party.found[i]?story:'Найди следы Создателей в тайниках и боях.'}</p></article>`).join('')}
      ${game.projects[3]?.done?'<article>Последняя смена<br>Город уцелел под землёй. Свет маяка поддерживают те, кто однажды закрыл врата. У восточной стены осталась их карта.</article>':''}
      ${btn('projects','Исследования клана')}`);
    paper.querySelectorAll('canvas').forEach((el,i)=>{
      const ctx=el.getContext('2d');ctx.fillStyle=party.found[i]?['#f5d399','#dd996a','#6fe9ec','#ec7288','#aac581'][i]:'#635874';
      for(let y=0;y<16;y++){const d=Math.floor(Math.abs(y-8)*(i===2?.76:i===3?.48:.12));ctx.fillRect(4+d,3+y,15-d*2,1);}
      ctx.fillStyle='#594253';for(let j=0;j<3;j++)ctx.fillRect(8,7+j*3,7-j,1);
    });
  }
  async function projects(){
    const r=await send('projects');if(!r)return;
    panel('Исследования клана',r.projects.length?game.plans.map(([title,bonus,goals],i)=>{
      const row=r.projects[i];
      return `<article><strong>${title}</strong><p>${bonus}</p>
      ${goals.map((n,j)=>n?game.book[j][0]+' '+row.total[j]+'/'+n+bar(row.total[j],n):'').join('')}
      <details><summary>Мой вклад · ${row.mine}</summary>${row.members.map(m=>escape(m.name)+' · '+m.n).join('<br>')}</details>
      ${row.done?'✓ Завершено':btn('give','Внести нужные материалы',i)}</article>`;
    }).join(''):'Вступи в клан в Башне, чтобы восстанавливать технологии.');
  }
  async function interact(period='today'){
    const place=closest();
    if(distance(place)>42)return note('Подойди к объекту');
    if(place.name==='smith'&&period!=='yes')return panel('Кузнец Мирон','После открытия горна можно закалять оружие. '+btn('confirmUse','Закалить · 2 сердца линзы',place.i));
    if(place.name==='gate'&&period!=='yes')return panel('Арка семи жил','Карта глубин, золото и опыт. '+btn('confirmUse','Отправиться'+(power?' · ⚡'+power.cost.expedition:''),place.i));
    const r=await send('use',{place:place.i,period});if(!r)return;
    if(r.place==='board')panel('Летопись Башни',Object.entries({today:'Сегодня',three:'3 дня',week:'7 дней',season:'Сезон',all:'Все времена'}).map(([v,t])=>{v=({three:'3',week:'7'})[v]||v;return btn('period',t,v,v===period);}).join('')+
      (r.events.map(e=>`<article><details><summary>${escape(e.title)}</summary>${escape(e.detail)}<p>${new Date(e.moment*1000).toLocaleString('ru')}</p></details></article>`).join('')||'<p>За этот период записей пока нет.</p>'));
    else if(r.place==='elder')panel('Хранитель','Я исцелил тебя. Ищи чертежи к западу от деревни. Печати охраняют сильные противники. <br>'+btn('archive','Открыть архив'));
    else {close();note(r.place==='smith'?'Оружие закалено':r.place==='gate'?'Карта глубин · +40 золота и опыта':'Находка в Архиве Создателей');}
  }
  function menu(){
    panel('Долина Создателей',btn('bag','Герои · I')+btn('map','Карта · M')+btn('archive','Архив Создателей')+btn('projects','Проекты клана')+btn('fs','Полный экран')+
      '<p>WASD · движение, ЛКМ · удар, 1–4 · навыки, Tab · смена, E · действие. На телефоне удерживай атаку для серии по ближайшей цели.</p><input id="owSay" maxlength="60" placeholder="Сказать рядом">'+btn('say','Сказать')+
      '<article>'+btn('exit','Вернуться в Башню','',true)+'</article>');
  }
  function minimap(){
    panel('Карта долины','<canvas width="480" height="360" style="width:100%"></canvas><p>Белая точка — ты. Алые — противники. Золотые — места интереса.</p>'+map.places.map(([x,y,,t])=>escape(t)+' · '+x+', '+y).join('<br>'));
    const g=paper.querySelector('canvas').getContext('2d');g.imageSmoothingEnabled=false;g.drawImage(land,0,0,480,360);
    function point(x,y,c){g.fillStyle=c;g.fillRect(Math.floor(x/2)-3,Math.floor(y/2)-3,7,7);}
    map.places.forEach(([x,y])=>point(x,y,'#ffcc44'));game.mobs.forEach(m=>point(m.x,m.y,'#fa4949'));point(party.x,party.y,'white');
  }
  const swap=()=>party.heroes.length===1?choose():send('switch');
  async function click(e){
    const button=e.target.closest('[data-do]');if(!button)return;
    const k=button.dataset.do,v=button.dataset.value;
    const actions={close,enter:ui.enter,exit:leave,choose,bag:inventory,archive,projects,menu,fs:fullscreen,map:minimap,swap,use:()=>interact(),shop:ui.shop,
      confirmUse:()=>{if(+v===closest().i)interact('yes');},period:()=>interact(v),
      say:()=>{send('say',{text:id('owSay').value});close();},
      select:()=>panel(label(v),picture(v)+escape(art.classes[v].role)+'<br>'+btn('create','Выбрать навсегда',v,true)+btn('choose','Назад')),
      create:async()=>{if(await send('create',{cls:v}))close();},
      train:async()=>{if(await send('train',{what:/^\d$/.test(v)?+v:v}))inventory();},
      stance:async()=>{if(await send('stance',{mode:v}))inventory();},
      give:async()=>{button.disabled=true;if(await send('give',{project:+v}))projects();else button.disabled=false;},
      exchange:()=>panel('Обмен пропусков','Будут использованы все пропуски · '+power.skips+'. Новый резерв · '+(power.reserve+power.skips*power.rate)+' ⚡<br>'+btn('convert','Подтвердить',power.skips)),
      convert:()=>pay(k,{quote:+v},button),refill:()=>pay(k,{},button),
      quote:()=>{
        const price=power.packs[v],sum=power.value+Number(v);
        panel('Покупка энергии',`+${v} ⚡ за ${price} ★ · на счёте ${power.stars} ★<p>После покупки · ${Math.min(power.maximum,sum)} / ${power.maximum}, резерв ${power.reserve+Math.max(0,sum-power.maximum)}.</p>`+
        (price>power.stars?btn('topup','Пополнить на '+(price-power.stars)+' ★',price-power.stars):btn('buy','Купить за '+price+' ★',v,true))+btn('shop','Назад'));
      },buy:()=>pay(k,{pack:v},button),topup:async()=>{button.disabled=true;await art.pay(+v);ui.shop();}
    };
    if(actions[k])await actions[k]();
  }

  function attack(skill){
    if(!party||offline||!shade.hidden||hero().dead||hero().ready[skill]>serverNow()||party.next>serverNow())return;
    const valid=game.mobs.filter(m=>m.hp>0&&distance(m)<=hero().reach+(skill===2?30:0));
    const score=m=>aim?Math.hypot(m.x-aim.x,m.y-aim.y):distance(m);
    const target=valid.sort((a,b)=>score(a)-score(b))[0];
    if(!target){if(!held||skill)note(msg.range);return;}
    face=target.x>=party.x?1:-1;
    send('hit',{mob:target.id,skill}).then(r=>{if(r){swing=performance.now();actor.target=target;actor.hit=r.damage;actor.special=skill;}});
  }
  function draw(t=performance.now()){
    if(!ui.active)return;
    drawId=requestAnimationFrame(draw);
    const w=innerWidth,h=innerHeight;
    zoom=w<630?2:w<1600?3:4;
    const W=Math.ceil(w/zoom),H=Math.ceil(h/zoom);
    if(scene.width!==W||scene.height!==H){scene.width=W;scene.height=H;q.imageSmoothingEnabled=false;}
    if(letters.canvas.width!==w||letters.canvas.height!==h){letters.canvas.width=w;letters.canvas.height=h;}
    letters.clearRect(0,0,w,h);
    const walk=Math.hypot(actor.x-party.x,actor.y-party.y)>1;
    actor.x+=(party.x-actor.x)*.22;actor.y+=(party.y-actor.y)*.22;
    camX=Math.round(actor.x-W/2);camY=Math.round(actor.y-H/2);
    q.fillStyle='#111422';q.fillRect(0,0,W,H);q.save();q.translate(-camX,-camY);q.drawImage(land,0,0);
    const time=t/1000,now=serverNow();
    const text=(x,y,s,color='#ffdc96')=>{
      const g=letters;
      x=Math.round((x-camX)*zoom);y=Math.round((y-camY)*zoom);
      if(x<0||x>w||y<0||y>h)return;
      g.font='bold '+(zoom===2?11:13)+'px system-ui';g.textAlign='center';g.fillStyle='#121021de';
      const width=Math.ceil(g.measureText(s).width);
      x=Math.max(width/2+6,Math.min(w-width/2-6,x));
      g.fillRect(Math.floor(x-width/2)-4,y-13,width+8,17);g.fillStyle=color;g.fillText(s,x,y);
    };
    function person(cls,x,y,state,flip=false,anim=0,white=false){
      x=Math.round(x);y=Math.round(y);const f=art.hero(cls,state,time,anim);
      q.fillStyle='#10101b88';q.fillRect(x-9,y-2,18,4);
      q.drawImage(white?(flip?f.whiteF:f.white):(flip?f.flip:f.c),x-(state==='dead'?17:32),y-(state==='dead'?14:54));
    }
    for(const [x,y,k,label] of map.places){
      const npc=k==='elder'||k==='smith';
      if(npc)person(k==='elder'?'mage':'orc',x,y,'idle');
      if(k==='gate'||k==='vault'){
        q.fillStyle='#77ffe3';
        for(let i=0;i<8;i++)q.fillRect(x-9+(i*5)%18,y-Math.floor((time*12+i*7)%29),1,2);
      }
      text(x,y-(npc?32:k==='cache'?17:k==='board'?31:47),label);
    }
    for(const m of game.mobs){
      if(!m.hp||m.x<camX-50||m.x>camX+W+50||m.y<camY-50||m.y>camY+H+50)continue;
      const frame=art.mob(m.sprite,m.id,time);if(!frame)continue;
      const x=m.x,y=m.y;
      q.fillStyle='#0c102066';q.fillRect(x-9,y-2,18,4);
      q.drawImage(x>actor.x?frame.flip:frame.c,x-Math.floor(frame.w/2),y-frame.h);
      const top=y-frame.h-5;
      q.fillStyle='#31192b';q.fillRect(x-13,top,26,3);q.fillStyle='#ef6b52';q.fillRect(x-12,top+1,Math.ceil(24*m.hp/m.maximum),1);
      const price=power&&!m.paid?' ⚡'+power.cost[m.kind]:'';
      text(x,top-3,(m.kind==='guardian'?'Страж':art.enemies[m.sprite].ru)+price,'#ffd3ab');
    }
    for(const a of game.others){
      person(a.cls,a.x,a.y,a.dead?'dead':'idle');
      text(Math.round(a.x),Math.round(a.y)-32,a.until>now?a.bubble:a.name,'#9bdefb');
    }
    const a=party.heroes[1-party.active],x=Math.round(actor.x),y=Math.round(actor.y);
    if(a)person(a.cls,x-21*face,y+8,a.dead?'dead':walk?'run':'idle',face<0);
    const hit=(t-swing)/1000,attacking=actor.target&&hit<.36;
    person(hero().cls,x,y,hero().dead?'dead':attacking?'attack':walk?'run':'idle',face<0,hit,t-hurt<90);
    if(flash&&t-flash<400){
      q.fillStyle='#aafbe6';for(let i=0;i<10;i++)q.fillRect(x+((i*13)%26)-12,y-Math.floor((t-flash)/12+i),2,3);
    }
    if(attacking){
      const b=actor.target;
      for(let i=0;i<8;i++){
        const d=Math.min(1,hit*4+i/20);
        q.fillStyle=actor.special?'#87ffe6':'#ffce73';
        q.fillRect(Math.round(x+(b.x-x)*d),Math.round(y-12+(b.y-y)*d),2,actor.special?4:2);
      }
      text(b.x,b.y-25-Math.floor(hit*42),'−'+actor.hit);
    }
    if(party.until>now)text(x,y-35,party.bubble);
    if(hero().dead)text(x,y-20,'Возвращение · '+Math.max(0,Math.ceil(hero().dead-now)));
    q.restore();
    id('owSpells').querySelectorAll('button').forEach((b,i)=>{
      const left=hero().ready[i]-now,txt=left>0?Math.ceil(left)+' с':technique(i);
      if(b.textContent!==txt)b.textContent=txt;
      b.style.opacity=left>0||hero().dead?'.55':'1';
    });
  }
  function control(e){
    if(!ui.active)return;
    if(e.target.tagName==='INPUT'&&e.code!=='Escape')return;
    if(!shade.hidden&&e.code!=='Escape')return;
    const action={Tab:swap,KeyE:()=>interact(),KeyI:inventory,KeyM:minimap,Escape:()=>shade.hidden?menu():close()}[e.code];
    if(!action&&!/^Digit[1-4]$|^Key[WASD]$/.test(e.code))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(e.repeat)return;
    if(action)action();else if(e.code.startsWith('Digit'))attack(+e.code.slice(-1));else keys[e.code]=true;
  }
  ui.init=api=>{
    if(root)return;
    art=api;root=document.createElement('div');root.id='ow';root.hidden=true;
    root.innerHTML=`<div id="owStage" hidden><canvas id="owScene"></canvas><canvas id="owLabels" style="position:absolute;inset:0;pointer-events:none"></canvas>
      <div class="hudline"><button id="owHero" data-do="bag"></button><button id="owGauge" data-do="shop" hidden></button><button id="owMenu" data-do="menu">☰ Меню</button></div>
      <div class="pad" id="owPad"><i id="owKnob"></i></div><div class="spells" id="owSpells">${titles.map((v,i)=>btn('attack',v,i)).join('')}</div>
      <button id="owSwap" data-do="swap" aria-label="Сменить героя"></button><button id="owUse" data-do="use"></button></div>
      <div id="owShade" hidden><div class="paper" role="dialog"></div></div><div id="owNote" hidden></div>`;
    document.body.appendChild(root);shade=id('owShade');paper=shade.firstElementChild;
    letters=id('owLabels').getContext('2d');scene=id('owScene');q=scene.getContext('2d');q.imageSmoothingEnabled=false;
    id('owEntry').onclick=ui.enter;id('owPower').onclick=ui.shop;root.onclick=click;
    document.addEventListener('keydown',control,true);
    window.addEventListener('keyup',e=>delete keys[e.code]);
    window.addEventListener('blur',stop);document.addEventListener('visibilitychange',stop);
    const pad=id('owPad');
    pad.onpointermove=e=>{
      if(e.pointerId!==stick)return;
      const r=pad.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2,n=Math.max(32,Math.hypot(x,y));
      dx=x/n;dy=y/n;id('owKnob').style.transform=`translate(${dx*31}px,${dy*31}px)`;
    };
    pad.onpointerdown=e=>{if(stick!==null)return;stick=e.pointerId;pad.setPointerCapture(stick);pad.onpointermove(e);};
    pad.onlostpointercapture=pad.onpointercancel=pad.onpointerup=e=>{if(e.pointerId===stick){stick=null;dx=dy=0;id('owKnob').style.transform='';}};
    scene.onpointermove=e=>{if(e.pointerType==='mouse')aim={x:camX+e.clientX/zoom,y:camY+e.clientY/zoom};};
    let finger=null;
    const press=e=>{
      if(e.button!==0)return;
      const i=+e.target.dataset.value||0;
      if(e.target!==scene)aim=null;else scene.onpointermove(e);
      if(!i){held=true;finger=e.pointerId;e.target.setPointerCapture(finger);}
      attack(i);
    };
    scene.onpointerdown=press;id('owSpells').onpointerdown=e=>{if(e.target.tagName==='BUTTON')press(e);};
    root.onpointerup=root.onpointercancel=root.onlostpointercapture=e=>{if(e.pointerId===finger)held=false;};
    setInterval(meter,1000);ui.started=true;
  };
})();
