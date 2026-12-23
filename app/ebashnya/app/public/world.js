(() => {
  'use strict';
  const id=s=>document.getElementById(s), ui=window.WorldUI={active:false};
  const atlas=new Image();
  const nameplates=new Map();
  atlas.src='a/creators.png?v=453';
  const creators={
    elder:{row:0,name:'Ивар',job:'Хранитель света',line:'Я поставил первую линзу на вершину Башни. Теперь каждый новый этаж уносит её выше.'},
    smith:{row:1,name:'Мирон',job:'Мастер горна',line:'Я выковал петли для ворот. Прошло семь веков, а скрипит до сих пор только левая.'},
    scribe:{row:2,name:'Лира',job:'Летописец',line:'Мы строили Башню сверху вниз. Не веришь? На первом чертеже лестница ведёт в облака.'}
  };
  const tales={
    elder:[
      ['Зачем нужен маяк?', 'В тумане путники теряют дорогу. Мы зажигали огонь на каждой сотой лестнице. Теперь с равнины виден только первый.'],
      ['Где искать реликвии?', 'Пойдёшь от ворот на запад — увидишь пруд. На северном берегу в траве стоит сундук. Береги пальцы, там гоблин.']
    ],
    smith:[
      ['Откуда взять оружие?', 'Начни со слизня на юго-западе. Пусть новичок сам выйдет против него. За первую победу ему достанется оружие, за вторую — доспех.'],
      ['Как разжечь горн?', 'Под решёткой остыли угли. Помоги клану восстановить горн и принеси два сердца линзы. Я вплавлю их в кромку клинка.']
    ],
    scribe:[
      ['Что за туман на карте?', 'Чернила проступают под ногами. Пройди по дороге, и я нанесу её на карту. Даже если вернёшься в Башню, след останется.'],
      ['Куда ведёт восточная дорога?', 'За пурпурными камнями лежит Зеркальный зал. Я нашла там своё имя под чертежом, которого ещё не рисовала.']
    ]
  };
  function conversation(place,topic=-1){
    const c=creators[place.name],lines=tales[place.name];
    const services={elder:'Восстановить здоровье',smith:'Закалить · 2 сердца линзы',scribe:'Показать находки'};
    const reply=lines[topic]?.[1]||c.line;
    panel('Древние создатели',creatorCard(place.name,reply)+
      '<div class="owChoices">'+lines.map(([ask],i)=>btn('talk',ask,place.i+'-'+i,topic===i)).join('')+
      btn('jobs','Поручения · '+c.name,place.i%16,true)+btn('confirmUse',services[place.name],place.i,true)+btn('close','До встречи')+'</div>');
  }
  function creatorCard(key,line=creators[key].line){
    const c=creators[key];
    return `<div class="owCreator"><canvas width="32" height="32" data-row="${c.row}" aria-label="${c.name}"></canvas><div><strong>${c.name} · ${c.job}</strong><p>${line}</p></div></div>`;
  }
  function paintPanel(){
    if(!atlas.naturalWidth||!paper)return;
    for(const c of paper.querySelectorAll('canvas[data-row],canvas[data-icon]')){
      const g=c.getContext('2d'),n=c.width;
      g.clearRect(0,0,n,n);
      if(c.dataset.row!==undefined)g.drawImage(atlas,0,32*c.dataset.row,32,32,0,0,32,32);
      else g.drawImage(atlas,16*c.dataset.icon,96,16,16,0,0,16,16);
    }
  }
  atlas.onload=()=>{nameplates.clear();paintPanel();};
  document.fonts?.addEventListener('loadingdone',()=>nameplates.clear());
  const escape=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const msg={ritual:'Сначала выполни сюжетные задания в меню «Девять земель»',clan:'Вступи в клан, чтобы брать контракты',role:'Участник уже записан или роль занята',inside:'Сначала выйди из дома',maxed:'Это оружие уже достигло предела',quest:'Проверь задание и вернись к нужному Создателю',roster:'Герой в Башне изменился. Дождись синхронизации и повтори вход.',gate:'Проход закрыт. Победи хранителя',balance:'Не хватает звёзд на балансе',cls_lock:'Смена классов временно закрыта',totem:'Сначала поставь тотем',price:'Цена изменилась. Войди снова',class:'Класс недоступен',path:'Путь недоступен этому герою',previous:'Изучи предыдущий талант',level:'Нужен более высокий уровень',points:'Нет свободных очков или ранг уже максимальный',village:'Вернись в деревню, чтобы сменить путь',combat:'Заверши бой и дождись окончания эффектов',unequipped:'Сначала добудь и надень предмет за этого героя',restricted:'Аккаунт ограничен античитом',energy:'Не хватает энергии',locked:'Пройди 50-й этаж',dead:'Герой возвращается в деревню',range:'Подойди ближе',empty:'Тайник уже открыт',materials:'Не хватает материалов',gold:'Не хватает золота или достигнут предел',session:'Сессия изменена. Войди снова',save:'Нужно сохранение героя Башни',project:'Заверши исследование клана',cooldown:'Восстановление ещё идёт',replay:'Команда уже учтена',stars:'Недостаточно звёзд',gone:'Цель повержена',refresh:'Обнови данные перед покупкой'};
  const basics={katana:'Катана',sword:'Меч',rapier:'Укол',bow:'Стрела',gun:'Выстрел',axe:'Топор',hammer:'Молот',
    fists:'Кулак',claws:'Когти',knuckles:'Кулак',daggers:'Клинки',twin:'Клинки',staff:'Магия',scythe:'Тьма'};
  const skillsOf=h=>art.classes[h.cls].skills.map(key=>art.skills[key]);
  function skillsPanel(h){
    const drain=['vampire','necro','berserker','shaman'].includes(h.cls)?
      '<p>Лечение от урона за секунду ограничено '+Math.round(game.drainCap*h.maxhp)+' HP. Лимит общий для всех целей и призывов.</p>':'';
    return drain+skillsOf(h).concat(Object.values(art.skills).filter(s=>s.late&&s.lcls===h.cls&&h.level>=s.unlock)).map((s,i)=>{
      const level=h.skills[s.id]||0,passive=s.kind==='passive',locked=h.level<s.unlock;
      const desc=s.info(level||1),cd=passive?'Пассивный':s.cd(level||1).toFixed(1)+' с';
      const train=locked?'С ур. '+s.unlock:level>=s.max?'Макс.':btn('train',level?'Улучшить +':'Изучить',s.id);
      return '<article class="owSkill"><img alt="" src="'+art.icon(s.icon)+'"> <strong>'+escape(s.ru)+
        '</strong> · '+level+'/5<p>'+escape(desc)+'</p>'+cd+' · '+train+'</article>';
    }).join('');
  }
  function loadBar(h){
    const c=art.classes[h.cls],skills=skillsOf(h).concat(h.extra.map(k=>art.skills[k]));
    const bar=id('owSpells');
    bar.querySelectorAll('.extra').forEach(e=>e.remove());
    h.extra.forEach((k,i)=>{bar.insertAdjacentHTML('beforeend',btn('attack','',i+5));const b=bar.lastElementChild;b.classList.add('extra');b.style.right=(i*53)+'px';});
    const basic=({shaman:'Молния',orc:'Топор',vampire:'Клинок'})[h.cls]||basics[c.weapon]||'Удар';
    id('owSpells').querySelectorAll('button').forEach((el,i)=>{
      const s=skills[i-1],passive=i===4,locked=s&&!h.skills[s.id];
      const title=s?s.ru+(passive?' · пассивный':''):basic;
      el.dataset.skill=s?s.id:'basic';
      el.setAttribute('aria-label',title);
      el.innerHTML=(s?'<img alt="" src="'+art.icon(s.icon)+'">':'')+'<span></span>';
      el.dataset.label=locked?(h.level<s.unlock?'Ур. '+s.unlock:'Изучить'):passive?'Пассив':s?'':basic;
      el.classList.toggle('locked',!!locked);
      names[i?'skill'+i:'attack']=title;
    });
    refreshHints();
  }
  let art,root,scene,q,letters,shade,paper,land,game,party,power,powerTime=0,stamp=0,seq=0;
  let queue=Promise.resolve(),generation=0,drawId=0,timer=0,noticeTimer,announced=false,entering=false;
  let offline=false,lastSend=0,sending=false,attackBusy=false,hitTime=0;
  let sentX=0,sentY=0,nextPoll=0,lastHitSent=0;
  const kit=(h,second)=>Number.isInteger(h.outfit)?h.outfit:!second?'steel':!h.gear[0]?(h.gear[1]?'tunic':'bare'):!h.gear[1]?'blade':
    h.gear[1]>=7?'guardian':h.gear[1]>=3?'steel':'leather';
  let stick=null, keys={},dx=0,dy=0,held=false,camX=0,camY=0,zoom=2,actor={},swing=0,hurt=0,flash=0,face=1,aim=null;
  const hero=()=>party.heroes[party.active];
  const distance=m=>Math.hypot(m.x-actor.x,m.y-actor.y);
  const closest=()=>land.places.reduce((a,b)=>distance(a)<distance(b)?a:b);
  const serverNow=()=>game.now+(performance.now()-stamp)/1000;
  // Measure real gameplay deliveries, outside the ordered acknowledgement
  // queue. The display is raw RTT. Only the animation clock uses a filter.
  let ping=null,resetAt=0,transit=0;
  function resetPing(){
    resetAt=performance.now();ping=null;transit=0;
    const el=id('owPing');
    el.textContent='— мс';el.dataset.quality='unknown';
    el.setAttribute('aria-label','Пинг недоступен');
  }
  function measure(start,received,r){
    if(document.hidden||start<resetAt)return;
    const elapsed=received-start,ms=Math.round(elapsed);
    const work=Number.isFinite(r.workMs)?Math.min(elapsed,Math.max(0,r.workMs)):null;
    const oneWay=Math.min(.14,(elapsed-(work??0))/2000);
    transit=ping?transit+.2*(oneWay-transit):oneWay;
    ping={ms,received,work};
    const el=id('owPing');
    el.textContent=ms+' мс';
    el.dataset.quality=ms<90?'good':ms<150?'fair':'slow';
    el.setAttribute('aria-label','Пинг '+ms+' мс. Подробнее');
  }
  function pingDetails(){
    if(!ping)return note(offline?'Нет связи с сервером':'Ждём ответ сервера');
    const {ms,work}=ping;
    note('Пинг '+ms+' мс'+(work===null?'':' · сервер '+Math.round(work)+' мс · сеть и клиент ≈'+Math.max(0,ms-Math.round(work))+' мс'));
  }
  const btn=(action,text,arg='',hot=false)=>`<button type="button" class="${hot?'hot':''}" data-do="${action}" data-value="${arg}">${text}</button>`;
  const picture=(cls,outfit)=>`<img src="${art.portrait(cls,outfit)}" alt="">`;
  const label=cls=>escape(art.classes[cls].ru);
  const bar=(n,max)=>`<progress value="${n}" max="${max}"></progress>`;
  function note(t) {
    if(root.hidden)return art.notify(t);
    const el=id('owNote');el.hidden=false;el.textContent=t;clearTimeout(noticeTimer);
    noticeTimer=setTimeout(()=>el.hidden=true,2300);
  }
  function stop(){keys={};binding=null;held=false;dx=dy=0;stick=null;id('owKnob').style.transform='';}
  function panel(title,html){
    stop();root.hidden=shade.hidden=false;
    root.style.setProperty('--unit',EmberPixels.unit()+'px');
    paper.innerHTML=btn('close','×').replace('class=""','class="close"')+'<h2>'+title+'</h2>'+html.replaceAll('⚡','<i class="owBolt" role="img" aria-label="энергия"></i>').replaceAll('★','<i class="owStar" aria-hidden="true"></i><span class="owAlt">★</span>');
    paintPanel();
    paper.scrollTop=0;
  }
  function close(){
    binding=null;
    if(shade.contains(document.activeElement))document.activeElement.blur();
    shade.hidden=true;root.hidden=!ui.active;
  }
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
      if(el.hidden)el.hidden=false;
      const percent=100*v/power.maximum+'%';
      if(el.style.getPropertyValue('--pc')!==percent)el.style.setProperty('--pc',percent);
      const tower=el.id==='owPower'&&power.phase==='full'?' · бой '+(r%50===0?c.boss:r%10===0?c.elite:c.floor):'';
      const text=v+'/'+power.maximum+' +'+power.reserve+tower;
      if(el.textContent!==text)el.textContent=text;
    }
    if(id('owClock'))id('owClock').textContent=full?'Следующая через '+next+' с · полная через '+money(full):'Шкала заполнена';
  }
  ui.energy=e=>{
    if(!e)return;
    if(game&&e.stars!=null)game.balance=e.stars;
    power={...power,...e};powerTime=performance.now();meter();
  };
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
        ui.hasSecond=r.hasSecond;ui.reserve=r.reserve;ui.unlocked=r.unlocked;art.roster();
        id('owDock').hidden=!r.world&&!r.energy;
        for(const entry of [id('owEntry'),id('owPathEntry')]){
          entry.hidden=!r.world;
          (entry.querySelector('span')||entry).textContent='Открытый мир'+(r.unlocked?'':' · 50-й этаж');
        }
        ui.energy(r.energy);
        if(r.world&&r.intro&&!announced){
          const show=()=>{if(ui.active||announced)return;if(!art.ready()||!root.hidden)return setTimeout(show,1500);
            announced=true;
            panel('За пределами Башни обнаружен новый мир',`<canvas class="reveal" width="202" height="70"></canvas><p>На старой дороге горят огни. Выбери второго героя и отправляйся на поиски Создателей.</p>${btn('enter','Открытый мир','',true)} ${btn('close','Позже')}`);
            worldEntrance.preview(paper.querySelector('.reveal'),art,art.current());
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
  function apply(r,ahead,received=performance.now()) {
    if(!land){
      game={};land=worldField(art,r.party);actor=land.render;
      sentX=sentY=nextPoll=lastHitSent=0;
      resetPing();
      swing=hitTime=hurt=flash=0;face=1;aim=null;sending=attackBusy=false;
    }
    if(r.sync){ui.reserve=r.sync.owReserve;art.syncTower(r.sync);}
    stamp=received;
    const now=(r.sentAt??r.now)+transit;
    land.accept(r,ahead,now+Math.max(0,performance.now()-received)/1000);
    if(r.others.length&&!r.party.room)watch(r.party.token);
    else unwatch();
    const changed=!party||party.active!==r.party.active||hero().cls!==r.party.heroes[r.party.active].cls;
    const refresh=changed||!!r.sync||hero().level!==r.party.heroes[r.party.active].level;
    if(changed){
      if(party)flash=performance.now();
      actor.target=actor.victim=null;swing=hitTime=hurt=0;held=false;delete keys.attack;
    }
    if(party&&hero().hp>r.party.heroes[party.active].hp){hurt=performance.now();art.play('owClash');}
    if(r.loot)art.play('level');
    party=r.party;Object.assign(game,r);game.now=now;game.sealed=r.sealed;ui.energy(r.energy);
    if(r.loot)note(r.loot.map(([xp,i,gold,n,it,full])=>label(party.heroes[n].cls)+' · +'+xp+' опыта · +'+gold+' золота'+(it?' · '+art.itemName(it,party.heroes[n].cls):full?' · сумка полна':'')).join(' / '));
    if(r.secret)note('Открыто тайное задание · смотри журнал');
    if(r.victory!=null)note(game.lords[r.victory]+' повержен! '+(game.access.includes((r.victory+1)%9)?'Проход открыт':'Смотри летопись'));
    const h=hero(),other=party.heroes[1-party.active];
    if(refresh)loadBar(h);
    const head=`${picture(h.cls,kit(h,party.active))}<span>${label(h.cls)} · ${h.level}<br>♥ ${h.hp} / ${h.maxhp}</span>`;
    if(id('owHero').innerHTML!==head)id('owHero').innerHTML=head;
    const portrait=other?picture(other.cls,kit(other,!party.active))+'<span>Сменить · '+other.level+'</span>':'+ Герой';
    if(id('owSwap').innerHTML!==portrait)id('owSwap').innerHTML=portrait;
  }
  const atSeal=()=>game.sealed&&distance(game.sealed)<=126;
  function updateInteraction(){
    const spot=closest(),use=id('owUse');
    const hide=!atSeal()&&distance(spot)>42;
    if(use.hidden!==hide)use.hidden=hide;
    const guide=id('owGuide'),edge=land.border;
    const tip=edge===null?trackText(game.track):game.biomes[edge]?'Туман · нужен '+game.lords[(edge+8)%9]:'Край земель';
    const action=edge===null&&game.track?.state!=='boss'?'journal':'travel';
    if(guide.dataset.do!==action)guide.dataset.do=action;
    if(guide.textContent!==tip)guide.textContent=tip;
    if(use.hidden)return;
    const prompt=atSeal()?'Задания хранителя':(EmberFS.desktop()?keyLabel(bindings.use)+' · ':'')+(creators[spot.name]?'Поговорить · ':'')+spot.label+(spot.name==='gate'&&power?' · ⚡'+power.cost.expedition:'');
    if(use.textContent!==prompt)use.textContent=prompt;
  }
  const axis=(stick,plus,minus)=>Math.max(-1,Math.min(1,stick+(keys[plus]?1:0)-(keys[minus]?1:0)));
  const inputX=()=>axis(dx,'right','left'),inputY=()=>axis(dy,'down','up');
  // Two inputs may be in flight, plus an older empty poll. Only movement
  // may be overtaken. Rewards and zone changes stay in sequence.
  let moveFlight=null,secondMove=null;
  function dispatch(cmd,params,previous){
    const body={cmd,...params,token:party.token,seq:++seq};
    const start=performance.now(),tag=generation;
    if(cmd==='hit')lastHitSent=start;
    nextPoll=Math.max(nextPoll,start-300)+135;
    if(previous?.steps.length)body.carry=previous.steps;
    if(cmd==='move'||body.carry||((cmd==='hit'||cmd==='use'||cmd==='quest')&&land.moving)){
      body.steps=land.take();
      sentX=body.steps.length?inputX():0;sentY=body.steps.length?inputY():0;
      if((body.steps.length||body.carry)&&!sentX&&!sentY)body.stopped=true;
      if(cmd==='move'){body.zone=land.zone;body.rev=art.revision();body.inside=!!party.room;}
    }
    const request={body};
    request.reply=EmberNet.world(body).then(r=>{
      request.received=performance.now();
      if(tag===generation&&r&&(cmd==='move'||cmd==='hit'))measure(start,request.received,r);
      return r;
    }).catch(()=>null);
    return request;
  }
  function send(cmd,params={}){
    const tag=generation;
    const waiting=secondMove;
    const prior=cmd==='hit'&&waiting?.afterEmpty?waiting:moveFlight;
    moveFlight=secondMove=null;
    let early=prior&&!offline&&(cmd==='hit'||cmd==='move'&&(land.moving||sentX||sentY))
      ?dispatch(cmd,params,prior.body):null;
    if(early)prior.follow=early;
    if(early&&cmd==='move'&&game.moveOverlap){
      early.afterEmpty=!prior.body.steps.length&&!prior.body.carry;
      secondMove=early;
    }
    // Both slots occupied by steps? Launch the hit as soon as the first
    // slot clears instead of waiting for both round trips.
    if(waiting&&!early&&cmd==='hit'&&!offline)waiting.onSlot=()=>{
      if(tag===generation&&ui.active&&!offline)early=waiting.follow=dispatch(cmd,params,waiting.body);
    };
    const job=queue.then(async()=>{
      if(!ui.active||tag!==generation||(!early&&offline&&cmd!=="move"))return;
      const request=early||dispatch(cmd,params),{body}=request;
      if(secondMove===request)secondMove=null;
      request.onSlot?.();
      if(cmd==='move'&&(!body.steps.length||game.moveOverlap)&&queue===job)moveFlight=request;
      try{
        const r=await request.reply;
        if(tag!==generation)return;
        if(!r){
          if(request.follow)return;
          throw Error('world offline');
        }
        if(!r.ok){
          if(request.follow&&r.reason==='replay')return;
          if(r.reason==='session'||r.reason==='restricted'){leave();art.notify(msg[r.reason]);return;}
          if(cmd!=='move'&&body.steps)land.restore(body.steps);
          if(r.reason==='energy'){held=false;ui.shop();}
          if(r.reason!=='cooldown'||cmd!=='hit')note(msg[r.reason]||'Действие недоступно');
          return;
        }
        if(offline){offline=false;note('Связь восстановлена');}
        const ahead=request.follow?.body.steps,extra=request.follow?.follow?.body.steps;
        apply(r,extra?ahead.concat(extra):ahead,request.received);
        if(r.interrupted){close();return;}
        return r;
      }catch{if(tag!==generation)return;offline=true;resetPing();stop();note('Связь прервалась · подключаемся');}
      finally{if(moveFlight===request)moveFlight=null;}
    });
    queue=job;
    return job;
  }
  function fullscreen(){EmberFS.set(!EmberFS.active(),note);}
  function retry(message){
    panel('Открытый мир','<p>'+escape(message)+'</p>'+btn('enter','Повторить','',true)+btn('close','Назад'));
  }
  function busyPanel(){
    const auto=art.auto();
    panel('Башня',auto?'<p>Для выхода в мир останови автофарм.</p>'+btn('stopAuto','Остановить автофарм','',true):
      '<p>Заверши текущий бой или забери награду в Башне.</p>'+btn('tower','В Башню','',true));
  }
  ui.enter=async()=>{
    if(entering||ui.active)return;
    if(!art.ready())return busyPanel();
    art.audio();entering=ui.pending=true;close();root.hidden=false;id('owLoading').hidden=false;
    try{
      if(!(await art.flush()))return retry('Не удалось синхронизировать героя с сервером. Проверь соединение и повтори вход.');
      if(!art.ready())return busyPanel();
      const enter=()=>EmberNet.world({cmd:'enter',slot:art.slot(),cls:art.current()});
      let r=await enter();
      // A background upload may still be in flight when the gate is pressed.
      if(r.reason==='roster'||(r.reason==='locked'&&art.cleared()>=50&&r.cleared<50)){
        if(!await art.flush(true))return retry(r.reason==='roster'?msg.roster:'Не удалось подтвердить пройденные этажи. Повтори синхронизацию.');
        if(!art.ready())return busyPanel();
        r=await enter();
      }
      if(!r.ok){
        if(r.reason==='locked'){
          const hint=r.cleared>=50?'Сервер пока не подтвердил победу над боссом 50-го этажа.':
            'Победи босса на 50-м этаже Башни.'+(Number.isInteger(r.cleared)?' Пройдено этажей — '+r.cleared+' из 50.':'');
          return panel('Ворота закрыты','<p>'+hint+'</p>'+btn('tower','В Башню','',true)+btn('enter','Проверить снова'));
        }
        return retry(msg[r.reason]||'Сервер не разрешил вход.');
      }
      try{await Promise.all([art.loadWorldCast(),WorldLords.ready()]);}
      catch{return retry('Не удалось загрузить героев. Проверь соединение и повтори вход.');}
      offline=false;generation++;ui.active=true;seq=0;announced=true;
      apply(r);art.nav();EmberFS.enterWorld(note);
      id('owLoading').hidden=true;
      await window.worldEntrance?.(root,art,hero().cls,kit(hero(),party.active));
      if(!ui.active)return;
      id('owStage').hidden=false;draw();tick();
      if(party.heroes.length===1)choose();
    }catch(e){
      if(ui.active)leave();
      const reason={401:'Войди в игру заново через Telegram.',423:'Доступ временно закрыт.',429:'Слишком много запросов. Подожди несколько секунд.'};
      retry(reason[e.message]||'Не удалось открыть мир. Проверь соединение и повтори вход.');
    }finally{
      entering=ui.pending=false;id('owLoading').hidden=true;
      root.hidden=!ui.active&&shade.hidden;
    }
  };
  ui.back=()=>{
    if(entering){id('owEntrance')?.skip();return true;}
    if(!root||root.hidden)return false;
    if(!shade.hidden)close();else leave();
    return true;
  };
  function leave(){
    moveFlight=secondMove=null;resetPing();
    unwatch();retryMotion=0;
    nameplates.clear();
    if(ui.active&&party)EmberNet.world({cmd:'leave',token:party.token,seq:++seq}).catch(()=>{});
    stop();generation++;ui.active=false;party=game=land=null;
    clearTimeout(timer);cancelAnimationFrame(drawId);close();id('owStage').hidden=true;
    EmberFS.leaveWorld();art.nav();ui.sync();
  }
  // Read only approved peer positions. No game command waits for this channel.
  let stream=null,retryMotion=0,live=false;
  function unwatch(){
    stream?.abort();stream=null;live=false;
  }
  async function watch(token){
    if(stream||document.hidden||performance.now()<retryMotion||!window.ReadableStream)return;
    const ctl=stream=new AbortController();
    let watchdog=setTimeout(()=>ctl.abort(),4500);
    try{
      const response=await EmberNet.motion(token,ctl.signal);
      if(!response.ok||!response.body)return;
      const reader=response.body.getReader(),decoder=new TextDecoder();
      let buffer='';
      while(stream===ctl){
        const {value,done}=await reader.read();
        if(done||stream!==ctl)break;
        buffer+=decoder.decode(value,{stream:true});
        const frames=buffer.split('\n\n');
        buffer=frames.pop();
        for(const frame of frames){
          if(!frame.startsWith('data:'))continue;
          const now=serverNow();
          for(const a of JSON.parse(frame.slice(5)))land.motion(a,now);
          live=true;
          clearTimeout(watchdog);
          watchdog=setTimeout(()=>ctl.abort(),3500);
        }
      }
    }catch{/* Ordinary world responses keep supplying the same positions. */}
    finally{
      clearTimeout(watchdog);
      if(stream===ctl){unwatch();retryMotion=performance.now()+8000;}
    }
  }
  // Render at the display cadence. Network samples are coalesced, never queued in a backlog.
  async function tick(urgent=false){
    if(!ui.active||sending)return;
    const tag=generation;
    clearTimeout(timer);
    // A hit carries pending input and returns the same full state. Do not
    // park a redundant poll ahead of the next swing.
    // Let a direction edge borrow up to one interval. dispatch still charges
    // that interval, so rapid tapping cannot sustain a higher request rate.
    const remaining=(urgent?nextPoll-135:Math.max(nextPoll,lastHitSent+105))-performance.now();
    if(attackBusy||remaining>1){
      timer=setTimeout(tick,attackBusy?40:Math.ceil(remaining));
      return;
    }
    sending=true;lastSend=performance.now();
    if(!document.hidden)await send('move');
    if(!ui.active||tag!==generation)return;
    sending=false;
    const busy=land.moving||inputX()||inputY();
    const nearby=party.effects.length||(!live&&game.others.length)||game.mobs.some(m=>m.angry);
    const period=offline?1100:busy?145:live&&game.others.length?225:nearby?155:325;
    timer=setTimeout(tick,Math.max(8,Math.max(nextPoll,lastSend+period)-performance.now()));
  }

  const slotName=i=>i?'Второй герой':'Основной герой';
  const classPrice=i=>i?game.price:game.mainPrice;
  const costText=n=>n?n+' ★':'бесплатно';
  function roster(){
    return '<div class="owRoster">'+[0,1].map(i=>{
      const h=party.heroes[i],active=i===party.active;
      return '<div class="owMember'+(active?' selected':'')+'"><small>'+slotName(i)+'</small>'+
        (h?picture(h.cls,kit(h,i))+'<strong>'+label(h.cls)+' · '+h.level+'</strong>'+
        (active?'<span>В игре</span>':btn('swap','Играть','',true))+
        btn('recruitList','Сменить класс<br>'+costText(classPrice(i)),i):
        '<p>Уровень 1<br>без вещей</p>'+btn('choose','Выбрать бесплатно','',true))+'</div>';
    }).join('')+'</div>';
  }
  function choose(slot=null){
    const replace=slot!==null;
    const choices=game.classes.filter(c=>!party.heroes.some(h=>h.cls===c));
    panel(replace?slotName(slot):'Второй герой',
      '<p>'+(replace?label(party.heroes[slot].cls)+' · смена класса '+costText(classPrice(slot))+
          '. Уровень, опыт и вещи останутся. Очки умений вернутся, путь можно выбрать заново.':
        'Новый герой начинает с 1-го уровня без вещей. Его можно развивать и в Башне. Смена класса позже стоит '+game.price+' ★.')+
      '</p><div class="grid">'+choices.map(c=>btn(replace?'replace':'select',picture(c,0)+label(c),replace?slot+'-'+c:c)).join('')+'</div>'+
      (replace?btn('bag','К героям'):''));
  }
  function replacement(value){
    const slot=+value[0],cls=value.slice(2),price=classPrice(slot);
    panel(slotName(slot),picture(party.heroes[slot].cls,kit(party.heroes[slot],slot))+label(party.heroes[slot].cls)+' → '+picture(cls,0)+label(cls)+
      '<p>Смена класса в Башне и мире · '+costText(price)+'. Умения и путь сбросятся. Уровень, опыт и вещи сохранятся.</p>'+
      '<p>Баланс · '+game.balance+' ★</p>'+
      (game.balance<price?btn('fillClass','Пополнить на '+(price-game.balance)+' ★',value,true):
        btn('payClass','Подтвердить · '+costText(price),value,true))+btn('recruitList','Назад',slot));
  }
  async function payClass(button,value){
    if(button.disabled)return;
    const slot=+value[0],cls=value.slice(2);
    button.disabled=true;
    try{
      const r=await send('reclass',{slot,cls,price:classPrice(slot)});
      if(r?.changed){art.refresh();inventory();note(slotName(slot)+' · '+label(cls));}
    }finally{button.disabled=false;}
  }
  function routeCard(cls,route,i,selectable){
    const h=hero(),picked=h.cls===cls&&route.id===h.branch,set=game.sets[cls]?.[i];
    const nodes=Object.entries(route.nodes).map(([key,d])=>{
      const rank=picked?h.skills[key]||0:0;
      const train=picked&&selectable&&rank<d.max&&h.talent&&h.level>=d.unlock;
      return '<div class="owTalent"><span><strong>'+escape(d.ru)+' · '+rank+'/'+d.max+
        '</strong><br>'+escape(d.info(rank||1))+'</span><small>'+(train?btn('learnPath','+1',key,true):'с ур. '+d.unlock)+'</small></div>';
    }).join('');
    const action=!selectable||h.branch?'':h.level<art.pathLv(cls)?'<p>С уровня '+art.pathLv(cls)+'</p>':
      btn('path','Выбрать путь',i,true);
    return '<article class="owRoute'+(picked?' chosen':'')+'"><header>'+picture(cls,set?3*(i+1):'steel')+
      '<div><strong>'+escape(route.ru)+'</strong><br>'+escape(route.desc)+
      (set?'<p>'+escape(set.outfit)+' · '+set.items.map(escape).join(' · ')+'</p>':'')+'</div></header>'+nodes+action+'</article>';
  }
  function pathsPanel(cls=hero().cls,selectable=true){
    const h=hero(),routes=art.paths[cls];
    panel('Пути · '+label(cls),'<p>'+(selectable?'Общие очки умений · '+h.talent:'Предпросмотр класса')+
      '. Путь открывается на уровне '+art.pathLv(cls)+'. Сброс доступен в Башне.</p>'+
      routes.map((route,i)=>routeCard(cls,route,i,selectable)).join('')+
      (selectable?btn('bag','К герою'):btn('select','К выбору',cls)));
  }
  function confirmPath(i){
    const h=hero(),route=art.paths[h.cls][i];
    panel(escape(route.ru),routeCard(h.cls,route,i,false)+
      '<p>Путь станет общим для Башни и открытого мира.</p>'+
      btn('commitPath','Подтвердить',route.id,true)+btn('paths','Назад'));
  }
  async function changePath(cmd,data,button){
    const offset=paper.scrollTop;
    button.disabled=true;
    const r=await send(cmd,data);
    button.disabled=false;
    if(!r||!paper.contains(button))return;
    pathsPanel();paper.scrollTop=offset;
  }
  function gearPanel(h){
    const saved=art.profile(party.active);
    const set=game.sets[h.cls]?.[art.paths[h.cls]?.[1]?.id===h.branch?1:0];
    const worn=it=>saved.eq[it.slot]===it.uid;
    return '<article class="owEquipment"><strong>'+escape(set?.outfit||'Снаряжение')+' · '+saved.inv.length+' предм.</strong>'+
      (saved.inv.length?saved.inv.slice().reverse().sort((a,b)=>worn(b)-worn(a)).map(it=>{
        const url=art.item(it.tid),stats=Object.entries(it.stats||{}).map(([k,v])=>escape(art.stat(k,v))).join(' · ');
        return '<div>'+(url?'<img alt="" src="'+url+'">':'')+'<span>'+escape(art.itemName(it,h.cls))+
          (it.up?' +'+it.up:'')+' · ур. '+Number(it.ilvl||1)+'<br>'+stats+'<br>'+(worn(it)?'Надето':btn('equip','Надеть',escape(String(it.uid)),true))+'</span></div>';
      }).join(''):'<p>Первые две победы дадут оружие и броню. Ищи вещи и в тайниках.</p>')+'</article>';
  }
  function inventory(){
    const h=hero(),routes=art.paths[h.cls],chosen=routes?.find(p=>p.id===h.branch);
    panel('Герои и снаряжение',picture(h.cls,kit(h,party.active))+' <strong>'+label(h.cls)+' · ур. '+h.level+'</strong> · '+party.gold+' золота'+
      '<p>Опыт '+h.xp+' / '+h.need+' · атака '+h.atk+' · защита '+h.def+' · здоровье '+h.hp+' / '+h.maxhp+'</p>'+bar(h.xp,h.need)+
      (routes?btn('paths',chosen?escape(chosen.ru):'Пути героя','',true):'')+
      roster()+
      '<h3>Умения · свободно '+h.talent+'</h3>'+skillsPanel(h)+gearPanel(h));
  }
  const trackText=(a,origin=actor)=>{
    if(!a)return 'Журнал заданий';
    const dx=a.x-origin.x,dy=a.y-origin.y,d=Math.round(Math.hypot(dx,dy));
    if(a.state==='boss'&&a.respawn>serverNow())return a.task+' · вернётся через '+Math.ceil(a.respawn-serverNow())+' с';
    const arrow=['В','ЮВ','Ю','ЮЗ','З','СЗ','С','СВ'][(Math.round(Math.atan2(dy,dx)*4/Math.PI)+8)%8];
    const tip=a.state==='boss'?'Подойди · '+a.task:a.task;
    return (d<=42?'◆':arrow+' · '+d)+'  '+tip+(a.state==='work'&&!party.room?'  '+a.n+'/'+a.total:'');
  };
  function jobCard(a,near){
    const pinned=game.track?.id===a.id;
    const giver=pinned&&game.track.state==='giver';
    const finish=a.state==='finish',take=a.state==='take';
    const atNPC=near||(!party.room&&distance(a)<=42&&closest().i%16===a.who);
    const accept=take?btn('mission',atNPC?'Принять':'Взять задание','take-'+a.id,true):
      finish&&atNPC?btn('mission','Сдать и получить награду','finish-'+a.id,true):'';
    const lead=take?'К заказчику':finish?'К получателю':'К цели';
    return '<article class="owJob'+(pinned?' marked':'')+'"><small>'+(a.chapter?'СЮЖЕТ':a.secret?'ТАЙНА':'ПОРУЧЕНИЕ')+
      ' · '+a.reward+' опыта и золота</small><h3>'+escape(a.name)+'</h3>'+
      '<div class="owBy">Заказчик · '+escape(a.giver)+(a.recipient!==a.giver?'　Сдать · '+escape(a.recipient):'')+'</div>'+
      '<p>'+escape(a.line)+'</p><strong>'+escape(trackText(a))+'</strong><br>'+accept+
      ((!pinned||giver)?btn('pin',lead,a.id,!accept):'')+
      (!take&&!finish&&!giver&&!near?btn('mission','К заказчику','giver-'+a.id):'')+
      (pinned?btn('unpin','Убрать стрелку'):'')+'</article>';
  }
  async function journal(who=null){
    const r=await send('quest',{op:'view'});if(!r)return;
    const j=r.journal;
    const rows=j.rows.filter(a=>who==null||a.who===who);
    rows.sort((a,b)=>Number(b.id===game.track?.id)-Number(a.id===game.track?.id));
    panel(escape(j.chapter),'<p>'+escape(game.biomes[game.map.bio])+' · '+j.done+' / 12</p>'+bar(j.done,12)+
      (who===null?'<p>Для встречи с хранителем пройди сюжет. Поручения и тайны можно пропустить.</p>':'')+
      (game.track?.state==='boss'?btn('unpin','Убрать стрелку к хранителю'):'')+
      (j.ending?'<article>'+escape(j.ending)+'</article>':'')+
      rows.map(a=>jobCard(a,who!=null)).join('')+
      (!rows.length?'<p>Новых поручений пока нет.</p>':'')+
      '<p>Ищи следы в тайниках, навещай мастеров и прислушивайся к старым колоколам.</p>'+
      (who!==null?btn('journal','Весь журнал'):'')+btn('contracts','Контракты клана')+btn('travel','Девять земель'));
  }
  async function mission(v){
    const [op,n]=v.split('-'),who=closest().i%16;
    const r=await send('quest',n===undefined?{op}:{op,id:+n});if(!r)return;
    if(op!=='finish'){
      close();
      note(op==='unpin'?'Стрелка скрыта':(op==='take'?'Задание принято · ':'')+trackText(r.track));
      return;
    }
    if(+n<game.rituals[game.map.bio].length-1)return keeper(game.map.bio,'Задание выполнено',r.loot?.[0]);
    if(r.journal.rows.some(a=>a.who===who&&a.state==='take'))return journal(who);
    panel('Задание выполнено','<p>'+escape(+n===4?r.journal.ending:trackText(r.track))+'</p>'+btn('journal','Журнал')+btn('close','В путь','',true));
  }
  async function contracts(op='view',v=''){
    const [i,role]=v.split('-').map(Number);
    const r=await send('contracts',op==='view'?{op}:{op,id:i,role});if(!r)return;
    panel('Контракты клана','<p>Три разных игрока берут по одной роли. Вклад учитывается после записи, во всех землях. Выход из задания стирает твой вклад.</p>'+
      r.contracts.map((c,i)=>'<article class="owJob"><h3>'+escape(c.name)+'</h3><small>Каждому · '+(300*(i+1))+' опыта и золота</small>'+
        c.seats.map((s,k)=>'<p>'+(s.mine?'Ты · ':s.taken?'Союзник · ':'')+s.task+' '+s.n+'/'+s.total+
          (!c.joined&&!s.taken?btn('join','Взять роль',i+'-'+k):'')+'</p>').join('')+
        (c.closed?(c.paid?'Награда получена':c.joined?btn('claim','Забрать награду',i,true):'Завершён'):c.joined?btn('drop','Освободить роль',i):'')+'</article>').join('')+btn('contracts','Обновить'));
  }
  function gateHint(i){
    const dest=(i+1)%game.biomes.length;
    const name='«'+escape(game.biomes[dest])+'»';
    if(game.access.includes(dest))return 'Проход в '+name+' уже открыт. За победу над хранителем ты получишь добычу.';
    return 'Чтобы открыть '+name+', последний удар должен нанести ты или твой соклановец. Добычу получат все участники.';
  }
  function ritualList(i){
    const steps=game.rituals[i],last=steps.length-1,progress=game.ritualProgress[i];
    const ready=game.awakened.includes(i),current=progress?.id??-1;
    return '<div class="owSteps"><div class="owStepTitle">'+(ready?'Бой открыт':progress?'Сдано заданий · '+current+' / '+last:'Задания хранителя')+'</div>'+
      steps.map((step,n)=>{
        const done=n<current||ready,active=n===current&&!done,final=n===last;
        let hint='';
        if(active){
          const finish=progress.state==='finish';
          const counter=step.total>1?' · '+progress.n+'/'+step.total:'';
          const task=progress.remaining?'Осмотри «'+escape(progress.remaining)+'»':escape(step.task);
          hint=finish?'Задание выполнено. Сдай его в поселении.':task+counter;
          if(!final)hint+='<br>'+(finish?'Сдать · '+step.recipient:'Заказчик · '+step.issuer+'　Сдать · '+step.recipient);
        }
        return '<div class="owStep '+(active?'next':done?'done':'')+'"><i>'+(done?'':final?'◆':n+1)+'</i><div>'+
          (final?'Принять «'+escape(step.name)+'»':escape(step.name))+
          (hint?'<small>'+hint+'</small>':'')+'</div></div>';
      }).join('')+'</div>';
  }
  function ritualButton(i){
    const p=game.ritualProgress[i],steps=game.rituals[i];
    const away=i!==game.map.bio;
    if(!away&&p.state==='finish'&&game.track?.id===p.id&&game.track.state==='finish'&&
        distance(game.track)<=42&&closest().i%16===game.track.who){
      return btn('mission','Сдать задание','finish-'+p.id,true);
    }
    const label=p.state==='finish'?'К месту сдачи':p.state==='work'?'Продолжить задание':
      p.id===steps.length-1?'Принять «'+escape(steps[p.id].name)+'»':p.id?'Взять задание':'Начать цепочку';
    return btn('ritual',(away?'Перейти в поселение · ':'')+label,i+'-'+p.id,true);
  }
  function keeperCard(i,expanded=false){
    const here=i===game.map.bio,open=game.access.includes(i),prev=(i+8)%9;
    const ready=game.awakened.includes(i),name=escape(game.lords[i]);
    const details=game.techniques[i].map(([title,hint])=>'<p><b>'+escape(title)+'</b> · '+escape(hint)+'</p>').join('');
    const mark=game.track?.state==='boss'&&here;
    const m=here&&game.mobs.find(a=>a.kind==='lord');
    const status=m&&m.respawn>serverNow()?'Вернётся через '+Math.ceil(m.respawn-serverNow())+' с. ':'';
    const list=expanded&&!ready?ritualList(i):
      '<details><summary>'+(ready?'Задания · бой открыт':'Все задания хранителя')+'</summary>'+ritualList(i)+'</details>';
    let path;
    if(open){
      const action=ready?btn('arena','К хранителю',i,true)+
        (here?btn(mark?'unpin':'bossPath',mark?'Убрать стрелку':'Показать путь'):''):ritualButton(i);
      path=list+action+(!here?btn('go','В поселение',i):'')+
        '<p>'+status+gateHint(i)+'</p><details><summary>Приёмы хранителя</summary>'+details+'</details>';
    }else{
      path='<p>Сначала открой эту землю. В земле «'+escape(game.biomes[prev])+'» тебе или соклановцу нужно нанести последний удар. Хранитель · '+escape(game.lords[prev])+'.</p>'+
        (game.access.includes(prev)?btn('keeper',(game.awakened.includes(prev)?'К хранителю · ':'К заданиям · ')+escape(game.lords[prev]),prev):'')+list;
    }
    return '<article class="owRegion r'+i+'"><img class="owKeeper" src="'+WorldLords.portrait(i)+'" alt=""><strong>'+(i+1)+' · '+escape(game.biomes[i])+(here?' · здесь':'')+
      '</strong><p>'+name+'</p>'+path+'</article>';
  }
  function keeper(i,title='Путь к хранителю',reward=null){
    id('owNote').hidden=true;
    const earned=reward?'<strong>+'+reward[0]+' опыта · +'+reward[2]+' золота</strong>':'';
    panel(title,earned+keeperCard(i,true)+btn('travel','Девять земель')+(i===game.map.bio?btn('go','В поселение',i):''));
  }
  async function followRitual(value,button){
    const [destination,id]=value.split('-').map(Number);
    const away=destination!==game.map.bio;
    button.disabled=true;
    try{
      const r=await send('quest',{op:'ritual',destination,id});
      if(!r)return;
      if(r.awakened.includes(destination))return keeper(destination,'Хранитель пробуждён');
      if(away)arrival();else close();
      note((r.accepted?'Задание принято · ':'')+trackText(r.track,r.party));
    }finally{button.disabled=false;}
  }
  function travel(){
    const bio=game.map.bio;
    if(party.room)return note('Сначала выйди из дома');
    const order=[bio,...game.biomes.map((_,i)=>i).filter(i=>i!==bio)];
    id('owNote').hidden=true;
    panel('Девять земель','<p>Для боя сдай четыре сюжетных задания этой земли и прими «Огонь маяка».</p>'+
      btn('go','Вернуться в поселение',-1)+order.map(i=>keeperCard(i,i===bio)).join(''));
  }
  function arrival(){
    close();art.play('door');
    const strip=id('owArrival');strip.textContent=game.track?.state==='boss'?trackText(game.track,party):land.title;
    strip.getAnimations().forEach(a=>a.cancel());
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)strip.animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,offset:.2},{opacity:1,offset:.72},{opacity:0}],{duration:1950});
    else note(land.title);
  }
  function archive(){
    panel('Архив Создателей',`Расшифровано · ${party.found.filter(Boolean).length} / ${game.book.length}
      ${bar(party.found.filter(Boolean).length,game.book.length)}
      <h3>Древние создатели</h3>${Object.keys(creators).map(key=>creatorCard(key)).join('')}
      <h3>Реликвии</h3>
      ${game.book.map(([name,story],i)=>`<article><canvas width="16" height="16" data-icon="${i}" class="${party.found[i]?'':'unread'}"></canvas>
      <strong>${party.found[i]?name:'Запись закрыта'}</strong> × ${party.bag[i]}<p>${party.found[i]?story:'Найди следы Создателей в тайниках и боях.'}</p></article>`).join('')}
      ${game.projects[3]?.done?'<article>Последняя смена<br>Город уцелел под землёй. Свет маяка поддерживают те, кто однажды закрыл врата. У восточной стены осталась их карта.</article>':''}
      ${btn('projects','Исследования клана')}`);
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
    if(atSeal())return keeper(game.map.bio);
    const place=closest();
    if(distance(place)>42)return note('Подойди к объекту');
    if(creators[place.name]&&period!=='yes')return conversation(place);
    if(place.name==='mist'&&!game.access.includes((game.map.bio+1)%9)){
      return keeper(game.map.bio,'Туманная застава');
    }
    if(place.name==='gate'&&period!=='yes')return panel('Арка семи жил','Карта глубин, золото и опыт. '+btn('confirmUse','Отправиться'+(power?' · ⚡'+power.cost.expedition:''),place.i));
    const r=await send('use',{place:place.i,period});if(!r)return;
    if(['door','forge','outside','mist'].includes(r.place))return arrival();
    if(r.place==='find'){art.play('loot');return note(r.secret?'В звоне слышен голос · новая тайна в журнале':'Осмотрено · '+r.discovery+' · '+trackText(r.track));}
    if(r.place==='herbal')return panel('Тим · травник','<p>Чай из вереска. Пей, пока не исчез пар. В старых сундуках иногда прячут записки, которые читаются только у горна.</p><strong>Здоровье восстановлено</strong>');
    if(r.place==='artisan'){
      const h=art.profile(party.active),it=h.inv.find(a=>a.uid===h.eq.weapon&&a.slot==='weapon');
      return panel('Рада · мастер оружия','<p>Бесплатно усилю надетое оружие до следующей прибавки к атаке, максимум до +10. Горн остывает восемь часов на оба слота.</p>'+
        (it?'<strong>'+escape(art.itemName(it,h.cls))+' +'+(it.up||0)+' · атака '+(it.stats.atk||0)+'</strong><br>':'<p>Сначала надень оружие.</p>')+
        (r.wait?'Горн остынет через '+money(r.wait):it&&(it.up||0)<10?btn('temper','Усилить бесплатно','',true):it?'Предельная заточка':'')+btn('close','До встречи'));
    }
    if(r.place==='board')panel('Летопись Башни',Object.entries({today:'Сегодня',three:'3 дня',week:'7 дней',season:'Сезон',all:'Все времена'}).map(([v,t])=>{v=({three:'3',week:'7'})[v]||v;return btn('period',t,v,v===period);}).join('')+
      '<details><summary>Башня · лучшие герои</summary>'+r.leaders.map((a,i)=>'<p>'+(i+1)+'. '+escape(a.name)+' · '+escape(a.cls)+' · ур. '+a.level+' · этаж '+a.floor+'</p>').join('')+'</details>'+
      (r.events.map(e=>`<article><details><summary>${escape(e.title)}</summary>${escape(e.detail)}<p>${new Date(e.moment*1000).toLocaleString('ru')}</p></details></article>`).join('')||'<p>За этот период записей пока нет.</p>'));
    else if(r.place==='elder')panel('Древние создатели',creatorCard('elder')+'Здоровье восстановлено. Ищи чертежи к западу от деревни.<br>'+btn('archive','Открыть архив'));
    else if(r.place==='scribe')panel('Древние создатели',creatorCard('scribe')+'Расшифровано записей · '+r.decoded+' / '+game.book.length+'<br>'+btn('archive','Открыть архив','',true));
    else {close();note(r.place==='smith'?'Оружие закалено':r.place==='gate'?'Карта глубин · +40 золота и опыта':'Находка в Архиве Создателей');}
  }
  // Physical codes keep the same layout when the player switches between RU and EN.
  const keyStore='ember.ow.keys.v1';
  const defaults={up:'KeyW',down:'KeyS',left:'KeyA',right:'KeyD',attack:'Space',swap:'Tab',
    skill1:'Digit1',skill2:'Digit2',skill3:'Digit3',skill4:'Digit4',skill5:'Digit5',skill6:'Digit6',use:'KeyE',bag:'KeyI',map:'KeyM',menu:'Escape'};
  const names={up:'Вверх',down:'Вниз',left:'Влево',right:'Вправо',attack:'Атака',swap:'Смена героя',
    skill1:'Навык 1',skill2:'Навык 2',skill3:'Навык 3',skill4:'Пассивный навык',skill5:'Навык пути',skill6:'Высшее умение',use:'Действие',bag:'Герои',map:'Карта',menu:'Меню'};
  const keyNames={ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',Space:'Пробел',Escape:'Esc',
    ShiftLeft:'L Shift',ShiftRight:'R Shift',Backquote:'~',Minus:'−',Equal:'=',BracketLeft:'[',BracketRight:']',
    Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/',Backslash:'\\',Backspace:'⌫',NumpadAdd:'Num +',NumpadSubtract:'Num −'};
  const validKey=k=>typeof k==='string'&&(Object.hasOwn(keyNames,k)||/^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Tab|Enter|Home|End|PageUp|PageDown|Insert|Delete)$/.test(k));
  const keyLabel=k=>keyNames[k]||k.replace(/^(Key|Digit)/,'').replace('Numpad','Num ');
  const actions=Object.keys(defaults);
  let bindings={...defaults},binding=null;
  try{
    const saved=JSON.parse(localStorage.getItem(keyStore));
    if(saved){for(const id of ["skill5","skill6"])if(!saved[id])saved[id]=[defaults[id],"KeyZ","KeyX","KeyC","KeyV"].find(code=>!Object.values(saved).includes(code));}
    if(saved&&actions.every(a=>validKey(saved[a])&&(a==='menu'||saved[a]!=='Escape'))&&
      new Set(actions.map(a=>saved[a])).size===actions.length)
      bindings=Object.fromEntries(actions.map(a=>[a,saved[a]]));
  }catch{}
  const actionFor=code=>actions.find(a=>bindings[a]===code);
  function refreshHints(){
    if(!EmberFS.desktop())return;
    for(const [idName,action] of [['owHero','bag'],['owMenu','menu'],['owMap','map'],['owSwap','swap']])
      id(idName).title=names[action]+' · '+keyLabel(bindings[action]);
    id('owSpells').querySelectorAll('button').forEach((el,i)=>{
      if(i>4&&!bindings['skill'+i])return;
      const key=keyLabel(bindings[i?'skill'+i:'attack']);
      el.dataset.key=key;el.title=(el.getAttribute('aria-label')||'')+' · '+(i?key:'ЛКМ или '+key);
    });
  }
  function controls(message='Выбери действие и нажми новую клавишу.'){
    const rows=actions.map(a=>'<button type="button" data-do="bind" data-value="'+a+'"><span>'+names[a]+'</span><kbd>'+
      escape(keyLabel(bindings[a]))+'</kbd></button>').join('');
    panel('Управление', '<div class="owLayouts">'+btn('preset','WASD','wasd')+btn('preset','Стрелки','arrows')+
      '</div><p id="owBindPrompt" role="status">'+escape(message)+'</p><div class="owBindings">'+rows+'</div>'+
      '<p>ЛКМ тоже атакует. Занятые клавиши меняются местами. Настройки сохраняются на этом устройстве.</p>'+
      btn('menu','Готово','',true)+btn('preset','Сбросить','default'));
  }
  function saveKeys(message){
    try{localStorage.setItem(keyStore,JSON.stringify(bindings));}
    catch{message='Память недоступна. Настройки действуют до перезапуска.';}
    refreshHints();controls(message);
  }
  function preset(layout){
    if(layout==='default'){
      bindings={...defaults};
      return saveKeys('Восстановлено стандартное управление.');
    }
    const arrows={up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'};
    for(const a of Object.keys(arrows)){
      const code=layout==='arrows'?arrows[a]:defaults[a],other=actionFor(code);
      if(other)bindings[other]=bindings[a];
      bindings[a]=code;
    }
    saveKeys(layout==='arrows'?'Выбрано движение стрелками.':'Выбрано движение WASD.');
  }
  function capture(a){
    if(!actions.includes(a))return;
    binding=a===binding?null:a;
    for(const b of paper.querySelectorAll('[data-do=bind]'))b.setAttribute('aria-pressed',String(b.dataset.value===binding));
    id('owBindPrompt').textContent=binding?names[a]+' · нажми клавишу или Esc для отмены.':'Назначение отменено.';
  }
  function rebind(code){
    if(code==='Escape')return capture(binding);
    if(!validKey(code)){
      id('owBindPrompt').textContent='Выбери букву, цифру, стрелку или другую игровую клавишу.';
      return;
    }
    const a=binding,other=actionFor(code);
    if(other&&bindings[a]==='Escape'){
      id('owBindPrompt').textContent='Для меню выбери свободную клавишу. Esc зарезервирован для выхода.';
      return;
    }
    if(other)bindings[other]=bindings[a];
    bindings[a]=code;
    const hint=k=>names[k]+' — '+keyLabel(bindings[k]);
    saveKeys(hint(a)+(other&&other!==a?' · '+hint(other):''));
  }
  function menu(){
    const pc=EmberFS.desktop(),shortcut=a=>names[a]+(pc?' · '+escape(keyLabel(bindings[a])):'');
    const info=pc?['up','left','down','right'].map(a=>escape(keyLabel(bindings[a]))).join(' ')+' · движение, ЛКМ · удар, '+
      escape(keyLabel(bindings.use))+' · действие.':'Удерживай атаку для серии по ближайшей цели.';
    panel(land.title,btn('journal','Журнал заданий','',true)+btn('contracts','Контракты клана')+btn('travel','Девять земель','',true)+btn('bag',shortcut('bag'))+btn('map',shortcut('map'))+btn('archive','Архив Создателей')+
      btn('projects','Проекты клана')+(pc?btn('controls','Управление','',true):'')+
      btn('fs',EmberFS.active()?'Выйти из полного экрана':'Полный экран')+
      '<p>'+info+'</p><input id="owSay" maxlength="60" placeholder="Сказать рядом">'+btn('say','Сказать')+
      '<article>'+btn('exit','Вернуться в Башню','',true)+'</article>');
  }
  function minimap(wide=false,history=null){
    panel('Карта долины','<strong>'+land.title+'</strong> · '+Math.round(actor.x)+', '+Math.round(actor.y)+
      '<canvas id="owChart" aria-label="Исследованные земли"></canvas>'+
      '<p>Белая точка — ты. Голубые — игроки, красные — враги, золотые — места интереса. Туман скрывает неизведанные земли.</p>'+
      btn('travel','Хранители и переходы','',true)+btn('map','Рядом','',!wide&&!history)+btn('wide','Окрестности','',wide)+btn('atlas','Мой путь','',!!history));
    land.chart(id('owChart'),wide,game,history);
  }
  let swapping=false;
  async function swap(){
    if(swapping)return;
    if(party.heroes.length===1)return choose();
    swapping=true;
    try{if(await send('switch')){close();note(art.classes[hero().cls].ru+' · ур. '+hero().level);}}
    finally{swapping=false;}
  }
  async function click(e){
    const button=e.target.closest('[data-do]');if(!button)return;
    const k=button.dataset.do,v=button.dataset.value;
    const actions={close,enter:ui.enter,exit:leave,ping:pingDetails,
      tower:()=>{close();art.tower();},stopAuto:()=>{art.stopAuto();ui.enter();},
      controls:()=>controls(),bind:()=>capture(v),preset:()=>preset(v),
      atlas:async()=>{const r=await send('atlas');if(r?.atlas&&!shade.hidden&&paper.contains(button))minimap(false,r.atlas);},
      choose,bag:inventory,archive,projects,menu,fs:fullscreen,map:minimap,wide:()=>minimap(true),swap,use:()=>interact(),shop:ui.shop,
      talk:()=>{const [i,n]=v.split('-').map(Number),p=closest();if(p.i===i&&distance(p)<=42)conversation(p,n);},
      confirmUse:()=>{if(+v===closest().i)interact('yes');},period:()=>interact(v),
      say:()=>{send('say',{text:id('owSay').value});close();},
      select:()=>panel(label(v),picture(v,'bare')+escape(({orc:'Топор, толстая шкура и боевой клич',vampire:'Клинок, рой летучих мышей и жажда крови'})[v]||art.classes[v].role)+'<br>'+(art.paths[v]?btn('previewPaths','Пути и комплекты',v):'')+btn('create','Выбрать героя',v,true)+btn('choose','Назад')),
      create:async()=>{if(await send('create',{cls:v}))close();},
      paths:()=>pathsPanel(),previewPaths:()=>pathsPanel(v,false),path:()=>confirmPath(+v),
      commitPath:()=>changePath('path',{key:v},button),learnPath:()=>changePath('train',{what:v},button),
      fillClass:async()=>{button.disabled=true;const need=classPrice(+v[0])-game.balance;
        await art.pay(need);const bal=await art.starBalance();
        if(game&&paper.contains(button)){game.balance=bal;replacement(v);}},
      recruitList:()=>choose(+v),replace:()=>replacement(v),payClass:()=>payClass(button,v),
      unpin:()=>mission('unpin'),bossPath:()=>mission('boss'),
      journal:()=>journal(),jobs:()=>journal(+v),mission:()=>mission(v),pin:()=>mission('pin-'+v),
      contracts:()=>contracts(),join:()=>contracts('join',v),claim:()=>contracts('claim',v),drop:()=>contracts('drop',v),
      temper:async()=>{if((await send('temper'))?.crafted){close();art.play('level');note('Оружие усилено · горн остывает 8 ч');}},
      keeper:()=>keeper(+v),ritual:()=>followRitual(v,button),
      travel,go:async()=>{if(await send('travel',{destination:+v}))arrival();},
      arena:async()=>{if(await send('travel',{destination:+v,arena:true}))arrival();},
      equip:async()=>{if(await send('equip',{slot:+v}))inventory();},
      train:async()=>{if(await send('train',{what:v}))inventory();},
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

  // Pixel coordinates throughout. Melee basics use the Tower's weapon pose alone.
  const colors={lightning:'#9feaff',arcane:'#c69aff',arrow:'#ffd580',shadow:'#a578dc',poison:'#8fea65',
    bullet:'#ffde84',grenade:'#ff8d48',energy:'#75dfff',petal:'#ff9bb8',candle:'#ff973e',bone:'#fff2d6',drain:'#ef6076'};
  function spark(x,y,color,size=1){
    q.fillStyle=color;q.fillRect(Math.round(x),Math.round(y),size,size);
  }
  const circle=Array.from({length:48},(_,i)=>[Math.cos(i*Math.PI/24),Math.sin(i*Math.PI/24)*.55]);
  let particleStep=1;
  function ring(x,y,r,color){
    q.fillStyle=color;
    for(let i=0;i<48;i+=particleStep){
      const size=i%4?1:2;
      q.fillRect(Math.round(x+r*circle[i][0]),Math.round(y+r*circle[i][1]),size,size);
    }
  }
  function bolt(x,y,tx,ty,age){
    const steps=Math.max(2,Math.ceil(Math.hypot(tx-x,ty-y)/particleStep));
    for(let i=0;i<=steps;i++){
      const p=i/steps,jitter=Math.sin(i*.4+Math.floor(age*25))*Math.sin(p*Math.PI)*3;
      const bx=x+(tx-x)*p+jitter,by=y+(ty-y)*p-jitter;
      spark(bx,by,'#5695ea',2);spark(bx,by,'#d7faff');
    }
  }
  function effects(a,x,y,now){
    for(const e of a.effects||[]){
      const left=e.end-now;
      if(left<=0)continue;
      if(e.tk){
        const sprite=art.totem(e.tk),sx=Math.round(e.x),sy=Math.round(e.y);
        const color={thunder:'#81cdff',rage:'#ff8837',life:'#96f889'}[e.tk];
        ring(sx,sy,7+Math.round((left*7)%7),color);
        if(sprite)q.drawImage(sprite,sx-(sprite.width>>1),sy-sprite.height);
        if(now-e.zap<.3)bolt(sx,sy-19,e.tx,e.ty-10,now-e.zap);
        spark(sx,sy-23-Math.sin(now*6)*2,color,2);
      }else if(e.ally){
        const f=e.ally==='wax'?art.hero(a.cls||hero().cls,'idle',now,0,0):art.ally(e.ally,now);if(!f)continue;
        for(let i=0;i<e.n;i++){
          const phase=now*2+i*6.28/e.n,leap=now-e.zap<.45?Math.sin((now-e.zap)*7):0;
          const sx=x+(leap?(e.tx-x)*leap:0)+Math.cos(phase)*17;
          const sy=y+(leap?(e.ty-y)*leap:0)+Math.sin(phase)*8;
          q.drawImage(sx>x?f.flip:f.c,Math.round(sx-f.w/2),Math.round(sy-f.h));
        }
      }else if(e.k==='comet'){
        ring(e.x,e.y,e.r,'#ffb051');
        for(let i=0;i<11;i++)spark(e.x+left*36+i,e.y-left*110-2*i,i<4?'#ffe997':'#ef793f',5);
      }else{
        const color=e.type==='hot'?'#9cf887':e.type==='shield'?'#9befff':'#ffe795';
        ring(x,y,e.type==='aura'?e.r:13,color);
        for(let i=0;i<5;i++)spark(x+12*Math.sin(now*4+i*8),y-(left*19+i*7)%24,color);
      }
    }
  }
  function castFx(cls,b,x,y,age){
    const a=art.skills[b.id]?.act||{},proj=b.id==='basic'?art.classes[cls].proj:a.proj||(a.k==='bolt'?'arcane':null);
    const p=Math.min(1,Math.max(0,age/.34)),tx=b.x,ty=b.y;
    const id=b.id;
    if(proj==='bullet'){
      const twin=id==='pg_twin',fan=id==='pg_fan',fused=id==='pg_fuse'||id==='L_p_dead'||id==='L_g_headshot';
      const n=twin?2:fan?Math.max(4,b.n||4):1;
      const dx=tx-x,dy=ty-y+6,len=Math.hypot(dx,dy)||1;
      const ux=dx/len,uy=dy/len;
      for(let j=0;j<n;j++){
        const progress=Math.min(1,Math.max(0,(age-(twin?j*.095:0))/.24));
        if(!progress)continue;
        const across=(j-(n-1)/2)*(fan?13:6);
        const mid=x+ux*10-uy*across*.42,top=y-15+uy*10+ux*across*.42;
        const end=b.extra?.[j-1]||[tx-uy*across,ty+ux*across];
        const tint=fused?'#ff623f':fan?'#ffb346':'#ffd468';
        for(let i=0;i<(fused?32:11);i+=particleStep){
          const d=Math.max(0,progress-i*.024);
          spark(mid+(end[0]-mid)*d,top+(end[1]-10-top)*d,i<2?'#fffbd9':tint,i===0||fused?3:1);
        }
        if(progress<.52)for(let k=-3;k<=3;k++)spark(mid+k*ux,top+k*uy,tint,5-Math.abs(k));
        if(progress>.72)for(let k=0;k<8;k++)spark(end[0]+Math.cos(k*2.4)*progress*8,end[1]-10+Math.sin(k*2.4)*progress*8,tint,2);
      }
      return;
    }
    if(a.type==='ult'){
      for(let i=0;i<12;i++){
        const u=i*.524+p*2,r=6+29*p;
        spark(tx+Math.cos(u)*r,ty-10+Math.sin(u)*r*.6,i%2?'#fff2bb':'#af8cff',3);
      }
      return ring(tx,ty-10,6+22*p,'#ffb966');
    }
    if(proj==='lightning')return bolt(x,y-17,tx,ty-9,age);
    if(proj){
      const color=colors[proj]||'#fff3bd';
      for(const [u,v] of [[tx,ty],...(b.extra||[])]){
        for(let i=0;i<7;i+=particleStep){
          const d=Math.max(0,p-i*.025);
          spark(x+(u-x)*d,y-15+(v-y+6)*d-(proj==='grenade'?Math.sin(d*Math.PI)*14:0),i?color:'#fffde8',i<3?2:1);
        }
      }
    }else if(b.id==='basic'){
      const angle=Math.atan2(ty-y+5,tx-x);
      for(let i=0;i<12;i+=particleStep){
        const u=angle-1.1+p*2.2-i*.068;
        spark(x+Math.cos(u)*17,y-14+Math.sin(u)*14,i<4?'#fff8cd':'#b4b1d1',i<3?2:1);
      }
    }else if(a.type==='aoe'||a.k==='cres'||a.k==='wave'||a.type==='fbloom'||a.type==='fsleep'){
      const sleep=a.type==='fsleep';
      ring(sleep?tx:x,sleep?ty-9:y-8,a.r*p,sleep?'#dc9aff':a.k==='cres'?'#e7fbff':'#fed583');
    }else if(a.type==='multi'||a.k==='flurry'||a.type==='strike'||a.type==='dash'||a.k==='iai'){
      const n=typeof a.n==='function'?a.n(1):a.n||1,phase=Math.floor(p*n);
      for(let j=-9;j<=9;j++)spark(tx+j,ty-11+(phase%2?j:-j)+phase%3*3,a.fx==='blood'?'#ff785f':'#faf3d1',2);
    }else if(a.k!=='comet'){
      ring(x,y,6+14*p,a.type==='heal'?'#95ffb5':'#ffd489');
    }
  }
  function attack(skill){
    if(!party||swapping||!shade.hidden||skill>=hero().ranges.length)return;
    const h=hero(),s=skill>4?art.skills[h.extra[skill-5]]:skill?skillsOf(h)[skill-1]:null;
    if(skill===4)return panel('Навыки · '+label(h.cls),'Очки таланта · '+h.talent+skillsPanel(h));
    if(attackBusy||offline||h.dead||(!skill&&performance.now()-lastHitSent<85))return;
    if(s&&!h.skills[s.id])return inventory();
    if(h.ready[skill]>serverNow()||party.next>serverNow())return;
    const reach=h.ranges[skill];
    let target,best=Infinity;
    if(reach)for(const m of game.mobs){
      if(!m.hp)continue;
      const d=(m.x-actor.x)**2+(m.y-actor.y)**2;
      if(d>reach*reach)continue;
      const score=aim?(m.x-aim.x)**2+(m.y-aim.y)**2:d;
      if(score<best){best=score;target=m;}
    }
    if(reach&&!target){if(!(held||keys.attack)||skill)note(msg.range);return;}
    if(target)face=target.x>=actor.x?1:-1;
    const tag=generation;
    attackBusy=true;swing=performance.now();
    actor.target={id:s?.id||'basic',x:target?.x??actor.x,y:target?.y??actor.y};
    if(s)note(s.ru);
    const shot=s?.act?.proj||(!skill&&art.classes[h.cls].proj);
    art.play(shot==='bullet'?(s?.act?.n?'owVolley':'owGun'):shot==='lightning'||s?.act?.type==='totem'?'owThunder':shot||s&&!['strike','multi','dash'].includes(s.act.type)?'owSpell':'swing');
    send('hit',target?{mob:target.id,skill}:{skill}).then(r=>{
      if(tag!==generation)return;
      attackBusy=false;
      if(!r||h.cls!==hero().cls)return;
      actor.target=r.party.cast;
      if(target&&r.damage){if(!shot)art.play('owClash');hitTime=performance.now();actor.hit=r.damage;actor.victim=target;}
    });
  }
  let nextStep=0,nextBird=0,nextWater=0,nextMob=0;
  function ambient(t,walk){
    if(!art.sound()||document.hidden||!shade.hidden)return;
    if(walk&&t>nextStep){nextStep=t+260;art.play('owStep');}
    if(t>nextWater){const d=land.water;nextWater=t+(d?885:180);if(d)art.stream(d,game.map.bio===4);}
    if(t>nextBird){nextBird=t+5200+Math.random()*6100;if([0,2,3,6].includes(game.map.bio))art.play('owBird');}
    if(t>nextMob){
      const m=game.mobs.find(a=>a.angry&&a.hp&&distance(a)<116);
      nextMob=t+(m?2200:340);
      if(m)art.play(['rat','slime','spider'].includes(m.sprite)?'owHiss':'owGrowl');
    }
  }
  function draw(t=performance.now()){
    if(!ui.active)return;
    drawId=requestAnimationFrame(draw);
    const w=innerWidth,h=innerHeight;
    const unit=EmberPixels.viewport(scene);
    if(zoom!==unit||!root.style.getPropertyValue('--unit'))root.style.setProperty('--unit',unit+'px');
    zoom=unit;
    const W=scene.width,H=scene.height;
    if(letters.canvas.width!==w||letters.canvas.height!==h){letters.canvas.width=w;letters.canvas.height=h;}
    letters.clearRect(0,0,w,h);
    const moving=!offline&&!hero().dead&&shade.hidden&&!document.hidden;
    const vx=moving?inputX():0,vy=moving?inputY():0;
    const oldX=actor.x,oldY=actor.y,dt=land.frame(t,vx,vy);
    updateInteraction();
    const walk=!!(vx||vy)&&Math.hypot(actor.x-oldX,actor.y-oldY)>.01;
    ambient(t,walk);
    if(vx&&t-swing>320)face=Math.sign(vx);
    const edge=!!(vx||vy)!==!!(sentX||sentY)||Math.hypot(vx-sentX,vy-sentY)>.85;
    if(moving&&(held||keys.attack))attack(0);
    if(ping&&t-ping.received>2500)resetPing();
    const urgent=edge&&(land.moving||!vx&&!vy);
    if(!offline&&!document.hidden&&!attackBusy&&
       (urgent&&t>=nextPoll-135||land.moving&&t>=Math.max(nextPoll,lastSend+145,lastHitSent+105))){
      if(moveFlight&&moving){
        lastSend=t;send('move');
      }else if(!sending)tick(urgent);
    }
    camX=Math.round(actor.x-W/2);camY=Math.round(actor.y-H/2);
    q.fillStyle='#111422';q.fillRect(0,0,W,H);q.save();q.translate(-camX,-camY);
    land.draw(q,camX,camY,W,H);
    const time=t/1000,now=serverNow();
    const lord=game.mobs.find(a=>a.kind==='lord'&&a.hp&&distance(a)<(a.spell?204:177));
    const banner=id('owLord');
    WorldLords.hud(banner,lord,now,actor,art.bossSfx);
    const guide=id('owGuide');
    if(guide.hidden!==!!lord)guide.hidden=!!lord;
    for(const a of game.mobs)if(a.kind==='lord'&&a.hp&&a.spell&&distance(a)<420)WorldLords.ground(q,a,now);
    const plates=[];
    const text=(x,y,s,color='#ffdc96',energyCost=0,optional=false)=>{
      x=Math.round((x-camX)*zoom);y=Math.round((y-camY)*zoom);
      if(x<0||x>w||y<0||y>h)return;
      const size=zoom<=2?12:14,key=size+color+'|'+energyCost+'|'+s;
      let tile=nameplates.get(key);
      if(!tile){
        const font='bold '+size+'px "Ember Pixel", monospace';
        letters.font=font;
        const base=Math.ceil(letters.measureText(s).width);
        tile=document.createElement('canvas');
        tile.width=base+8+(energyCost?16+Math.ceil(letters.measureText(String(energyCost)).width):0);
        tile.height=19;
        const g=tile.getContext('2d');
        g.font=font;g.fillStyle='#121021de';g.fillRect(0,1,tile.width,17);
        g.fillStyle=color;g.fillText(s,4,14);
        if(energyCost){
          if(atlas.naturalWidth)g.drawImage(atlas,96,96,16,16,base+5,1,16,16);
          g.fillText(String(energyCost),base+20,14);
        }
        if(nameplates.size>=192)nameplates.delete(nameplates.keys().next().value);
        nameplates.set(key,tile);
      }
      const left=Math.max(2,Math.min(w-tile.width-2,Math.round(x-tile.width/2)));
      const overlaps=()=>plates.some(b=>Math.abs(b.y-y)<18&&left<b.right+2&&left+tile.width+2>b.left);
      if(overlaps()){
        y-=19;
        if(overlaps()){
          if(optional)return;
          y-=19;
        }
      }
      plates.push({left,right:left+tile.width,y});
      letters.drawImage(tile,left,y-14);
    };
    if(game.sealed){
      const {x,y,task}=game.sealed;
      ring(x,y,22,'#bb835a');ring(x,y,15,'#f8cb7b');
      for(let j=0;j<4;j++){
        const a=Math.PI*j/2;
        spark(x+Math.cos(a)*22,y+Math.sin(a)*22,'#ffe9a8',3);
      }
      text(x,y-38,task+' · нужна цепочка заданий');
    }
    function person(cls,x,y,state,flip=false,anim=0,white=false,outfit='steel',back=false){
      x=Math.round(x);y=Math.round(y);const f=art.hero(cls,state,time,anim,outfit,back?-1:1);
      q.fillStyle='#10101b88';q.fillRect(x-9,y-2,18,4);
      if(f.leftHanded)flip=!flip;
      q.drawImage(white?(flip?f.whiteF:f.white):(flip?f.flip:f.c),x-(state==='dead'?17:32),y-(state==='dead'?14:54));
    }
    for(const {x,y,name:k,label} of land.places){
      if(x<camX-50||x>camX+W+50||y<camY-50||y>camY+H+50)continue;
      const npc=creators[k],resident=k==='artisan'||k==='herbal';
      if(resident){
        const smith=k==='artisan';
        person(smith?'orc':'monk',x,y,smith&&time%2<.35?'attack':'idle',false,time%2,false,0);
        if(smith){
          const a=x-21,b=y-8;
          q.fillStyle='#161421';q.fillRect(a-11,b,22,6);q.fillRect(a-5,b+5,10,5);q.fillRect(a-8,b+10,16,2);
          q.fillStyle='#8c8aa4';q.fillRect(a-10,b,20,2);q.fillRect(a-3,b+6,5,4);
          q.fillStyle='#ffae3c';q.fillRect(a-6,b-2,12,2);
          const f=time%2;
          if(f<.52)for(let i=0;i<9;i++)spark(a+Math.sin(i)*f*35,b-1-26*f+i*f*2,'#ffb541',1);
        }
      }
      if(k==='mist'||k==='find'){
        q.fillStyle='#ffeca5';
        for(let i=0;i<5;i++)q.fillRect(x-9+(i*7)%18,y-Math.floor((time*9+i*5)%24),1,2);
      }
      if(npc&&atlas.naturalWidth){
        const frame=[0,1,0,3,0,1,0,2][(Math.floor(time*5)+npc.row*3)%8];
        q.fillStyle='#11132199';q.fillRect(x-11,y-2,22,4);
        q.drawImage(atlas,32*frame,32*npc.row,32,32,x-16,y-31,32,32);
      }
      if(k==='gate'||k==='vault'){
        q.fillStyle='#77ffe3';
        for(let i=0;i<8;i++)q.fillRect(x-9+(i*5)%18,y-Math.floor((time*12+i*7)%29),1,2);
      }
      const pinned=game.track?.x===x&&game.track?.y===y;
      const house=k==='door'||k==='forge';
      if(pinned||npc||resident||k==='mist'||distance({x,y})<64)
        text(x,y-(npc||resident?32:house?87:k==='outside'?-12:k==='cache'?19:k==='find'||k==='board'?31:47),(pinned?'◆ ':'')+label,pinned?'#9ff6da':'#ffdc96');
      if(npc&&Math.hypot(x-actor.x,y-actor.y)<=42){
        q.fillStyle='#ffdc96';q.fillRect(x+11,y-29,10,7);q.fillRect(x+12,y-22,2,2);
        q.fillStyle='#20162d';for(let i=0;i<3;i++)q.fillRect(x+13+i*3,y-26,1,1);
      }
    }
    for(const m of game.mobs){
      if(!m.hp&&m.kind==='lord'&&m.respawn>now){
        text(m.x,m.y-15,'Возвращение · '+Math.ceil(m.respawn-now)+' с','#c7b5ee');
      }
      if(!m.hp||m.x<camX-50||m.x>camX+W+50||m.y<camY-50||m.y>camY+H+50)continue;
      const boss=m.kind==='lord',frame=boss?null:art.mob(m.sprite,m.id,time);
      if(!boss&&!frame)continue;
      const pos=land.sample(m,dt,now);
      const lunge=m.last&&now-m.last<.22?Math.sin((now-m.last)*14)*5:0;
      const x=Math.round(pos.x+Math.sign(actor.x-pos.x)*lunge),y=Math.round(pos.y);
      if(m.wind&&m.wind>now&&m.wind-now<.5){
        q.fillStyle='#ff632e';q.fillRect(x-11,y+2,Math.ceil(22*(1-(m.wind-now)*2)),2);
      }
      q.fillStyle='#0c102066';q.fillRect(x-9,y-2,18,4);
      if(boss){
        WorldLords.sprite(q,m,now,x,y,actor.victim?.id===m.id&&t-hitTime<85);
        if(m!==lord)text(x,y-55,m.title,'#ffde84');
        continue;
      }
      const sprite=x>actor.x?frame.flip:frame.c;
      if(actor.victim?.id===m.id&&t-hitTime<85)q.filter='brightness(2)';
      q.drawImage(sprite,x-Math.floor(frame.w/2),y-frame.h,frame.w,frame.h);q.filter='none';
      let top=y-frame.h-5;
      if(Math.abs(x-actor.x)<36&&top>actor.y-33&&top<actor.y+9)top=Math.floor(actor.y-35);
      q.fillStyle='#31192b';q.fillRect(x-13,top,26,3);q.fillStyle='#ef6b52';q.fillRect(x-12,top+1,Math.ceil(24*m.hp/m.maximum),1);
      const price=power&&!m.paid?power.cost[m.kind]:0;
      text(x,top-3,(m.angry?'! ':'')+(m.kind==='guardian'?'Страж':art.enemies[m.sprite].ru),m.angry?'#ff8b67':'#ffd3ab',price);
    }
    let activeEffects=0;
    for(const a of game.others){
      const pos=land.sample(a,dt,now);
      if(pos.x<camX-35||pos.x>camX+W+35||pos.y<camY-25||pos.y>camY+H+45)continue;
      const since=pos.swing==null?Infinity:Math.max(0,(t-pos.swing)/1000),run=pos.running;
      if(since<.36||a.effects?.length)activeEffects++;
      particleStep=activeEffects>16?3:activeEffects>6?2:1;
      effects(a,pos.x,pos.y,now);
      person(a.cls,pos.x,pos.y,a.dead?'dead':since<.36?'attack':run?'run':'idle',pos.face<0,since,false,kit(a,a.second),run&&pos.vy<-.35&&!(since<.36));
      if(pos.cast&&!a.dead&&since<.36)castFx(a.cls,pos.cast,pos.x,pos.y,since);
      text(pos.x,pos.y-32,a.until>now?a.bubble:a.name,'#9bdefb',0,!(a.until>now));
    }
    particleStep=1;
    const x=Math.round(actor.x),y=Math.round(actor.y);
    effects(party,x,y,now);
    const hit=(t-swing)/1000,attacking=actor.target&&hit<.36;
    person(hero().cls,x,y,hero().dead?'dead':attacking?'attack':walk?'run':'idle',face<0,hit,t-hurt<90,kit(hero(),party.active),walk&&vy<-.35&&!attacking);
    if(flash&&t-flash<400){
      q.fillStyle='#aafbe6';for(let i=0;i<10;i++)q.fillRect(x+((i*13)%26)-12,y-Math.floor((t-flash)/12+i),2,3);
    }
    if(!lord&&game.track&&!hero().dead&&distance(game.track)>42){
      const theta=Math.atan2(game.track.y-y,game.track.x-x);
      const u=Math.cos(theta),v=Math.sin(theta);
      for(let n=0;n<2;n++){
        q.fillStyle=n?'#95ffe0':'#141124';
        for(let i=-5+n;i<=5-n;i++){
          const d=42+Math.sin(time*3)*2-Math.abs(i);
          q.fillRect(x+Math.round(u*d-v*i)-2+n,y+Math.round(v*d+u*i)-2+n,4-n*2,4-n*2);
        }
      }
    }
    if(attacking)castFx(hero().cls,actor.target,x,y,hit);
    if(actor.victim&&t-hitTime<520){
      const b=actor.victim;
      text(b.x,b.y-25-Math.floor((t-hitTime)*.039),'−'+actor.hit);
    }
    if(party.until>now)text(x,y-35,party.bubble);
    if(hero().dead)text(x,y-20,'Возвращение · '+Math.max(0,Math.ceil(hero().dead-now)));
    q.restore();land.reveal(q,W,H,t);
    id('owSpells').querySelectorAll('button').forEach((b,i)=>{
      const left=i===4?0:hero().ready[i]-now,span=b.lastElementChild;
      const txt=left>0?Math.ceil(left)+' с':b.dataset.label;
      if(span.textContent!==txt)span.textContent=txt;
      b.classList.toggle('cooling',left>0||!!hero().dead);
    });
  }
  function control(e){
    if(entering||!ui.active||e.isComposing||e.ctrlKey||e.altKey||e.metaKey)return;
    const code=e.code;
    if(binding){
      e.preventDefault();e.stopImmediatePropagation();
      if(!e.repeat)rebind(code);
      return;
    }
    if(!shade.hidden&&e.target.tagName==='INPUT'&&code!=='Escape')return;
    const a=actionFor(code);
    const cancel=code==='Escape'&&!shade.hidden;
    if(!cancel&&(!a||(!shade.hidden&&a!=='menu')))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(e.repeat)return;
    if(cancel||a==='menu')return shade.hidden?menu():close();
    if(a==='swap')return swap();
    if(a==='bag')return inventory();
    if(a==='map')return minimap();
    if(a==='use')return interact();
    if(a.startsWith('skill'))return attack(Number(a.slice(-1)));
    keys[a]=true;
    if(a==='attack')attack(0);
  }
  ui.init=api=>{
    if(root)return;
    art=api;root=document.createElement('div');root.id='ow';root.hidden=true;
    root.innerHTML=`<div id="owLoading" role="status" hidden>Открываем ворота…</div>
      <div id="owStage" hidden><canvas id="owScene"></canvas><canvas id="owLabels" style="position:absolute;inset:0;pointer-events:none"></canvas>
      <div class="hudline"><button id="owHero" data-do="bag"></button><button id="owGauge" data-do="shop" hidden></button><button id="owMap" data-do="map" aria-label="Карта"></button>
      <div class="owTools"><button id="owMenu" data-do="menu">☰ Меню</button><button id="owPing" data-do="ping">— мс</button></div></div>
      <div id="owLord" hidden><strong></strong><i></i><span></span></div>
      <button id="owGuide" data-do="journal"></button><div id="owArrival"></div><div class="pad" id="owPad"><i id="owKnob"></i></div><div class="spells" id="owSpells">${Array.from({length:5},(_,i)=>btn('attack','',i)).join('')}</div>
      <button id="owSwap" data-do="swap" aria-label="Сменить героя"></button><button id="owUse" data-do="use"></button></div>
      <div id="owShade" hidden><div class="paper" role="dialog"></div></div><div id="owNote" hidden></div>`;
    document.documentElement.appendChild(root);shade=id('owShade');paper=shade.firstElementChild;
    letters=id('owLabels').getContext('2d');scene=id('owScene');q=scene.getContext('2d');q.imageSmoothingEnabled=false;
    id('owPathEntry').hidden=!window.OW_FLAGS.world;
    const vista=id('owVista');
    new ResizeObserver(()=>{
      if(vista.clientWidth&&art.current())worldEntrance.preview(vista,art,art.current(),true);
    }).observe(id('owEntry'));
    id('owPathEntry').onclick=e=>{e.stopPropagation();ui.enter();};
    id('owEntry').onclick=ui.enter;id('owPower').onclick=ui.shop;root.onclick=click;
    document.addEventListener('keydown',control,true);
    window.addEventListener('keyup',e=>{delete keys[actionFor(e.code)];});
    refreshHints();
    window.addEventListener('blur',stop);document.addEventListener('visibilitychange',()=>{
      stop();if(document.hidden){unwatch();resetPing();}
    });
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
