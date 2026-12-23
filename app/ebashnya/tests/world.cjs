// Requires local_world.py, Playwright and a local browser. No real Telegram or payment calls.
const {chromium}=require('playwright');
const crypto=require('node:crypto'), assert=require('node:assert/strict');
const path=require('node:path'),os=require('node:os');
const user={id:55555,first_name:'Тест',allows_write_to_pm:true};
const hmac=(key,data)=>crypto.createHmac('sha256',key).update(data).digest();
function signed(who){
  const params=new URLSearchParams({auth_date:Math.floor(Date.now()/1000),user:JSON.stringify(who)});
  params.set('hash',hmac(hmac('WebAppData','local-only'),Array.from(params,kv=>kv.join('=')).join('\n')).toString('hex'));
  return String(params);
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
  const desktop=!!process.env.OW_DESKTOP;
  const page=await browser.newPage({viewport:desktop?{width:470,height:737}:{width:390,height:844},
    hasTouch:!desktop,deviceScaleFactor:Number(process.env.OW_DPR||1)});
  const errors=[],external=[];
  page.on('popup',()=>external.push('popup'));
  page.on('request',req=>{if(req.url().includes('/api/link/'))external.push(req.url());});
  page.setDefaultTimeout(18000);
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack.slice(0,480));});
  page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load'))console.log(m.text().slice(0,260));});
  let state;
  page.on('response',async r=>{
    if(!r.url().endsWith('/api/world'))return;
    const d=await r.json().catch(()=>({}));
    if(d.reason)console.log(r.status(),d.reason);
    if(d.party)state=d;
  });
  const click=selector=>page.locator(selector).first().click();
  const action=k=>click('[data-do="'+k+'"]');
  // Idle polling is slower than walking. Wait for the accepted position before releasing.
  const walk=async(key,reached,timeout=5000)=>{
    if(reached(state.party))return;
    await page.keyboard.down(key);
    try{
      await page.waitForResponse(async r=>r.url().endsWith('/api/world')&&r.ok()&&
        r.request().postDataJSON().cmd==='move'&&reached((await r.json()).party),{timeout});
    }finally{await page.keyboard.up(key);}
    await page.waitForTimeout(200);
  };
  const screenshot=name=>page.screenshot({path:path.join(os.tmpdir(),name+(desktop?'-pc':'')+'.png')});
  const grid=async selector=>{
    const [x,y]=await page.locator(selector).evaluate(el=>{
      const box=el.getBoundingClientRect();
      return [box.width*devicePixelRatio/el.width,box.height*devicePixelRatio/el.height];
    });
    console.log(selector,x,y);
    assert.ok(x>=.99&&Math.abs(x-y)<.005&&Math.abs(x-Math.round(x))<.005);
    return Math.round(x);
  };
  try{
    async function launch(client,who,desktop){
      await client.route('**/*',r=>r.request().resourceType()!=='media'&&r.request().url().startsWith('http://127.0.0.1:18763/')?r.continue():r.abort());
      await client.addInitScript(({initData,user,desktop})=>{
        const events={};
        window.audioEvents=[];
        const setValue=AudioParam.prototype.setValueAtTime;
        AudioParam.prototype.setValueAtTime=function(value,when){
          if(value>=80)window.audioEvents.push(value);
          return setValue.call(this,value,when);
        };
        window.fsCalls=[];
        window.Telegram={WebApp:{initData,initDataUnsafe:{user},platform:desktop?'tdesktop':'android',
          isVersionAtLeast:v=>desktop?Number(v)<=8:v==='6.1',ready(){},expand(){},setHeaderColor(){},setBackgroundColor(){},
          onEvent(name,fn){(events[name]??=[]).push(fn);},
          requestFullscreen(){
            window.fsCalls.push('request');
            this.isFullscreen=true;this.contentSafeAreaInset={top:40};
            events.fullscreenChanged.forEach(f=>f());
          },
          exitFullscreen(){
            window.fsCalls.push('exit');this.isFullscreen=false;
            events.fullscreenChanged.forEach(f=>f());
          },
          BackButton:{show(){},hide(){},onClick(fn){window.testBack=fn;}},
          openLink(){throw Error('External link');}}};
      },{initData:signed(who),user:who,desktop});
      await client.goto('http://127.0.0.1:18763/',{waitUntil:'domcontentloaded',timeout:60000});
      await client.waitForSelector('#title.pixelTitle #tcv',{state:'visible',timeout:30000});
    }
    await launch(page,user,desktop);
    if(process.env.OW_DUO){
      await require('./world-duo.cjs')(browser,page,launch,errors);
      assert.deepEqual(errors,[]);
      return;
    }
    if(desktop){
      assert.deepEqual(await page.evaluate(()=>window.fsCalls),[]);
    }
    await grid('#tcv');await screenshot('ow-title');
    await page.locator('#ttap').click({timeout:24000,force:true});
    await click('[data-act="t-continue"]');
    await page.waitForTimeout(2100);
    let pixels=await grid('#cv');
    await screenshot('ow-tower');
    if(process.env.OW_STORY||process.env.OW_GUIDE){
      if(await page.isVisible('[data-do=enter]'))await action('close');
      await click('[data-tab=hero]');await click('[data-act=tower-recruit]');
      await click('[data-act=tower-choice][data-id=paladin]');await click('[data-act=tower-confirm]');
      await page.locator('#v-hero .hclass').filter({hasText:'Паладин'}).waitFor();
      if(!process.env.OW_GUIDE){
        await click('[data-act=tower-swap]');
        await page.locator('#v-hero .hclass').filter({hasText:'Рыцарь'}).waitFor();
        await page.waitForTimeout(3200);await screenshot('ow-heroes456');
      }
      await click('[data-tab=tower]');
    }
    if(process.env.OW_PREVIEW)await page.evaluate(()=>{
      // Capture the game canvas only, with the synthetic test character.
      const video=document.createElement('canvas'),g=video.getContext('2d');
      video.width=624;video.height=1350;g.imageSmoothingEnabled=false;
      const rec=new MediaRecorder(video.captureStream(30),{mimeType:'video/webm',videoBitsPerSecond:3600000});
      window.preview=new Promise(done=>{
        rec.ondataavailable=async e=>{
          const reader=new FileReader();
          reader.onload=()=>done(reader.result.split(',')[1]);reader.readAsDataURL(e.data);
        };
        let end=0;
        function draw(now){
          const scene=document.querySelector('#owEntrance canvas');
          if(scene||rec.state==='recording'){
            if(rec.state==='inactive')rec.start();
            if(!scene&&!end)end=now+950;
            g.drawImage(scene||document.querySelector('#owScene'),0,0,video.width,video.height);
            if(!scene)g.drawImage(document.querySelector('#owLabels'),0,0,video.width,video.height);
            if(end&&now>end){rec.stop();return;}
          }
          requestAnimationFrame(draw);
        }
        requestAnimationFrame(draw);
      });
    });
    if(desktop){
      if(await page.isVisible('[data-do=enter]'))await action('close');
      assert.match(await page.locator('#roomTitle').innerText(),/53/);
      await screenshot('ow-wide');
      await click('[data-tab=path]');
      await screenshot('ow-path');
      const gate=page.locator('#owPathEntry');
      await page.route('**/api/world',r=>r.fulfill({status:503,body:'{}'}),{times:1});
      await gate.hover();await page.mouse.down();
      await page.locator('[data-pt=top]').evaluate(el=>el.click());
      await page.mouse.up();
      await page.getByText('Повторить',{exact:true}).waitFor();
      await page.route('**/api/world',r=>r.fulfill({json:{ok:false,reason:'locked',cleared:49}}),{times:1});
      await action('enter');
      await page.getByText(/49 из 50/).waitFor();
      assert.deepEqual(await page.evaluate(()=>window.fsCalls),[]);
      await action('tower');
      await page.waitForSelector('#owEntry',{state:'visible'});
      await click('[data-tab=path]');
      await gate.click();
      await page.waitForFunction(()=>Telegram.WebApp.isFullscreen);
      await page.setViewportSize({width:1366,height:768});
      await page.waitForFunction(()=>document.querySelector('#app').offsetWidth>=1300);
      assert.ok(await page.locator('.hud').first().evaluate(h=>h.getBoundingClientRect().top>=40));
      pixels=await page.evaluate(()=>Math.round(EmberPixels.unit()*devicePixelRatio));
    }else if(await page.isVisible('[data-do=enter]'))await action('enter');else await click('#owEntry');
    const frame=async p=>page.waitForFunction(p=>Number(document.querySelector('#owEntrance')?.style.getPropertyValue('--progress'))>=p,p);
    await frame(.72);
    assert.equal(await grid('#owEntrance canvas'),pixels);
    await screenshot('ow-entrance-mobile');
    assert.equal(await page.isVisible('#owScene'),false);
    await page.waitForSelector('#owScene',{state:'visible'});
    if(process.env.OW_PREVIEW)require('node:fs').writeFileSync(path.join(os.tmpdir(),'ow-preview.webm'),
      Buffer.from(await page.evaluate(()=>window.preview),'base64'));
    if(process.env.OW_RITUAL){
      const closed=()=>page.waitForSelector('#owShade',{state:'hidden'});
      const lands=async()=>{await click('#owMenu');await action('travel');};
      const card=i=>'.owRegion.r'+i;
      const follow=async i=>click(card(i)+' [data-do=ritual]');
      const checkStep=async(i,name)=>page.locator(card(i)+' .owStep.next').filter({hasText:name}).waitFor();
      await page.waitForTimeout(500);await lands();
      assert.equal(await page.locator('.r0 .owStep').count(),5);
      assert.equal(await page.locator('[data-do=arena]').count(),0);
      await checkStep(0,'Первый луч');
      await screenshot('ow-ritual459');
      await follow(0);await closed();
      assert.equal(state.track.state,'giver');
      await walk('a',p=>p.x<430);
      assert.equal(state.track.state,'work');
      await walk('w',p=>p.y<318);
      await walk('a',p=>p.x<274);
      await click('#owUse');
      await page.waitForFunction(()=>document.querySelector('#owGuide').textContent.includes('Сдать'));
      await lands();await checkStep(0,'Сдать · Мирон');
      await follow(0);await closed();assert.equal(state.track.state,'finish');
      // Walk back to Miron. A goblin may have put the hero in combat by the stump.
      await walk('d',p=>p.x>=537);
      await page.waitForTimeout(8400);
      await lands();await click('.r0 [data-do=mission]');await checkStep(0,'Пока горит огонь');
      await screenshot('ow-next459');
      await follow(0);await closed();assert.equal(state.track.id,1);
      await lands();await follow(1);await closed();
      assert.equal(state.track.id,2);assert.equal(state.track.n,1);
      await lands();await checkStep(1,'Две половины');await screenshot('ow-resume459');
      await follow(2);await page.getByText('Хранитель пробуждён',{exact:true}).waitFor();
      assert.equal(await page.locator('.r2 [data-do=arena]').count(),1);
      await screenshot('ow-open459');
      await click('.r2 [data-do=arena]');await closed();
      assert.equal(state.track.state,'boss');
      assert.ok(state.mobs.some(m=>m.kind==='lord'&&m.bio===2));
      assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
      console.log('PASS keeper quest start, submission, next step, cross-biome resume and final awakening');return;
    }
    if(process.env.OW_GUIDE){
      const inWorld=()=>page.waitForSelector('#owScene',{state:'visible',timeout:15000});
      const closed=()=>page.waitForSelector('#owShade',{state:'hidden'});
      const panelText=async(selector,part)=>page.locator(selector).filter({hasText:part}).first().waitFor();
      const entry=async()=>{await click('[data-tab=tower]');await click('#owEntry');await inWorld();};
      const towerHero=async name=>{
        await click('#owMenu');await action('exit');await page.waitForSelector('#ow',{state:'hidden'});
        await click('[data-tab=hero]');await panelText('#v-hero .hclass',name);
      };
      await page.waitForTimeout(500);
      assert.equal(state.party.active,1);
      await panelText('#owHero','Паладин');
      await click('#owGuide');await panelText('.owJob','Заказчик');
      await screenshot('ow-quests458');
      await click('[data-do=mission][data-value="take-0"]');await closed();
      await panelText('#owGuide','Заказчик');assert.equal(state.track.state,'giver');
      await page.waitForTimeout(2600);await screenshot('ow-arrow458');
      await click('#owGuide');await click('[data-do=pin][data-value="0"]');await closed();
      await panelText('#owGuide','Осмотреть');
      await click('#owGuide');await click('[data-do=mission][data-value="giver-0"]');await closed();
      await walk('a',p=>p.x<=427);await panelText('#owGuide','Осмотреть');
      await click('#owGuide');await action('unpin');await closed();
      assert.equal(state.track,null);
      await click('#owHero');await page.locator('.owRoster').waitFor();
      await page.waitForTimeout(2400);await screenshot('ow-slots458');
      for(const [slot,cls,price] of [[0,'vampire','бесплатно'],[1,'orc','25']]){
        await click('[data-do=recruitList][data-value="'+slot+'"]');
        await click('[data-do=replace][data-value="'+slot+'-'+cls+'"]');
        assert.match(await page.locator('#owShade').innerText(),/Баланс · 60/);
        assert.ok((await page.locator('[data-do=payClass]').innerText()).includes(price));
        await action('payClass');await page.locator('.owRoster').waitFor();
        assert.equal(state.party.heroes[slot].cls,cls);
        assert.equal(state.party.active,1);
      }
      await click('.owRoster [data-do=swap]');await closed();await panelText('#owHero','Вампир');
      await towerHero('Вампир');await screenshot('ow-main458');
      await click('#v-hero [data-act=pickclass]');await click('[data-act=cls][data-id=shaman]');
      await click('#clsokBtn');await click('[data-act=cf-ok]');
      await panelText('#v-hero .hclass','Шаман');
      await entry();await panelText('#owHero','Шаман');
      assert.equal(state.party.active,0);
      await towerHero('Шаман');
      await click('[data-act=tower-swap]');await panelText('#v-hero .hclass','Орк');
      await entry();await panelText('#owHero','Орк');
      assert.equal(state.party.active,1);
      await click('#owMenu');await action('travel');
      await panelText('.owStep.next','Первый луч');
      assert.equal(await page.locator('[data-do=arena]').count(),0);
      await click('.r0 [data-do=ritual]');await closed();
      await panelText('#owGuide','Осмотреть');assert.equal(state.track.id,0);
      assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
      console.log('PASS Tower and world slots, class changes, quest arrows and mandatory boss quests');return;
    }
    if(process.env.OW_STORY){
      await page.waitForTimeout(650);
      await screenshot('ow-village456');
      await page.evaluate(()=>{
        window.streams=0;
        const start=AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start=function(...args){
          if(Math.abs(this.buffer.duration-1.82)<.01)window.streams++;
          return start.apply(this,args);
        };
      });
      await walk('a',p=>p.x<=427);
      await click('#owUse');await action('jobs');
      await page.waitForSelector('[data-do=mission]');await screenshot('ow-quest456');
      await action('mission');await page.waitForSelector('#owShade',{state:'hidden'});
      assert.equal(state.track.state,'work');
      await walk('a',p=>p.x<=389);
      await walk('w',p=>p.y<=307);
      await click('#owUse');await page.waitForTimeout(2200);
      assert.equal(state.party.room.kind,'door');
      await screenshot('ow-inside456');
      await walk('s',p=>p.y>=389);await click('#owUse');
      await page.waitForTimeout(500);assert.ok(!state.party.room);
      await walk('a',p=>p.x<346);
      await page.waitForTimeout(960);
      assert.ok(await page.evaluate(()=>window.streams>=2),'stereo water layers');
      await screenshot('ow-water456');
      await walk('d',p=>p.x>=577);
      await page.waitForTimeout(8500);
      await click('#owUse');await page.waitForTimeout(2100);
      assert.equal(state.party.room.kind,'forge');
      await screenshot('ow-forge456');
      await click('#owUse');await page.getByText('Рада · мастер оружия',{exact:true}).waitFor();await action('close');
      await walk('s',p=>p.y>=385);await click('#owUse');await page.waitForTimeout(600);
      await click('#owMenu');await action('travel');
      await click('[data-do=go][data-value="4"]');await page.waitForTimeout(2300);
      assert.equal(Math.floor(state.party.x/960),512);
      await screenshot('ow-embers456');
      await walk('a',p=>Math.round(p.x)%960<356,6500);
      await screenshot('ow-lava456');
      await page.setViewportSize({width:1366,height:768});
      await page.waitForTimeout(400);await screenshot('ow-vale-wide456');
      assert.deepEqual(errors,[]);
      console.log('PASS Tower recruit, quest, cottage and travel');return;
    }
    if(process.env.OW_LORDS){
      await page.waitForTimeout(500);
      await click('#owMenu');await action('travel');
      await page.waitForSelector('.owKeeper');
      assert.equal(await page.locator('.owKeeper').count(),9);
      await screenshot('ow-keepers457');
      // Record the actual game atlas at native integer scale, outside the UI.
      const sheet=await page.evaluate(async()=>{
        const c=document.createElement('canvas'),g=c.getContext('2d');
        c.width=720;c.height=684;g.imageSmoothingEnabled=false;
        const names=Array.from(document.querySelectorAll('.owRegion p:first-of-type')).filter(e=>e.parentElement.classList.contains('owRegion'));
        for(const [i,el] of [...document.querySelectorAll('.owKeeper')].entries()){
          await el.decode();
          const x=i%3*240,y=Math.floor(i/3)*228;
          g.fillStyle='#100e19';g.fillRect(x,y,240,228);
          g.fillStyle=i%2?'#241e30':'#302339';g.fillRect(x+3,y+3,234,222);
          g.fillStyle='#171323';g.fillRect(x+66,y+163,108,9);
          g.drawImage(el,x+24,y+3,192,180);
          g.textAlign='center';g.fillStyle='#ffdc96';g.font='bold 15px "Ember Pixel", monospace';
          g.fillText(names[i].textContent,x+120,y+202);
        }
        return c.toDataURL().split(',')[1];
      });
      require('node:fs').writeFileSync(path.join(os.tmpdir(),'ow-atlas457.png'),Buffer.from(sheet,'base64'));
      // Test in short groups. The player takes real damage during each screenshot.
      const ids=process.env.OW_LORDS.split(',').map(Number);
      assert.ok(ids.every(i=>Number.isInteger(i)&&i>=0&&i<9));
      for(const i of ids){
        await click('[data-do=arena][data-value="'+i+'"]');
        await page.waitForTimeout(1000);
        const area=state.mobs.find(m=>m.kind==='lord');assert.equal(area.bio,i);
        await page.evaluate(()=>window.audioEvents.length=0);
        await walk('d',p=>p.x%960>=548);
        await page.waitForSelector('#owLord span.danger,#owLord span.clear');
        await page.waitForTimeout(440);
        await screenshot('ow-boss457-'+i);
        const info=state.mobs.find(m=>m.kind==='lord');
        assert.equal(info.spell.sig,1);assert.ok(info.rage);
        await page.waitForTimeout(1450);
        assert.ok(await page.evaluate(()=>window.audioEvents.length>=3));
        if(i!==ids.at(-1)){
          await walk('a',p=>p.x%960<380);
          await page.waitForTimeout(8700);await click('#owMenu');await action('travel');
        }
      }
      assert.deepEqual(errors,[]);
      console.log('PASS animated lords, signature warnings and audio',ids);return;
    }
    if(process.env.OW_GUNS){
      if(await page.isVisible('#owShade'))await action('close');
      await page.evaluate(()=>{
        const ctx=document.querySelector('#owScene').getContext('2d'),fill=ctx.fillRect.bind(ctx);
        window.flashes={};
        ctx.fillRect=(...args)=>{if(['#ffd468','#ffb346','#ff623f'].includes(ctx.fillStyle)){
          window.flashes[ctx.fillStyle]=true;
        }return fill(...args);};
      });
      for(const [i,color] of ['#ffd468','#ffb346','#ff623f'].entries()){
        const hit=page.waitForResponse(r=>r.url().endsWith('/api/world')&&r.request().postDataJSON().cmd==='hit');
        await page.keyboard.press(String(i+1));
        await page.waitForTimeout(110);
        await screenshot('ow-pg-'+i);
        const result=await (await hit).json();
        assert.ok(result.ok&&result.damage);
        assert.ok(await page.evaluate(k=>window.flashes[k],color));
        await page.waitForTimeout(400);
      }
      const sounds=await page.evaluate(()=>window.audioEvents);
      console.log('Audio frequencies',sounds.slice(-22));
      assert.ok(sounds.includes(88)&&sounds.includes(191)&&sounds.includes(175));
      assert.deepEqual(errors,[]);
      console.log('PASS three pistol attacks, particles, sound and damage');
      return;
    }
    if(process.env.OW_LOADOUT){
      const cls=process.env.OW_LOADOUT;
      if(!state.party.active){await click('#owSwap');await page.waitForTimeout(500);}
      await click('#owHero');
      await page.locator('.owEquipment').waitFor();
      await screenshot('ow-gear-'+cls);
      for(let i=0;i<2;i++){
        const update=page.waitForResponse(r=>r.url().endsWith('/api/world')&&r.request().postDataJSON().cmd==='equip');
        await action('equip');assert.ok((await (await update).json()).ok);
        await page.waitForTimeout(300);
      }
      assert.equal(state.party.heroes[1].outfit,3);
      await action('paths');await page.locator('.owRoute').last().waitFor();
      assert.equal(await page.locator('.owTalent').count(),6);
      await screenshot('ow-branches-'+cls);
      await click('[data-do=path][data-value="1"]');await action('commitPath');
      await page.waitForSelector('.owRoute.chosen');
      await action('learnPath');await page.waitForTimeout(450);
      assert.equal(state.party.heroes[1].talent,9);
      assert.equal(state.party.heroes[1].outfit,6);
      await action('close');await page.waitForTimeout(500);
      await screenshot('ow-dressed-'+cls);
      await click('#owMenu');await action('travel');
      await screenshot('ow-regions');
      await click('[data-do=arena][data-value="0"]');await page.waitForTimeout(600);
      assert.ok(state.mobs.some(m=>m.kind==='lord'));
      await walk('d',p=>p.x>2470,12000);
      await screenshot('ow-lord');
      await page.keyboard.press('Escape');await action('exit');
      await page.waitForSelector('#ow',{state:'hidden'});
      await click('[data-tab=hero]');
      await page.locator('#v-hero .hclass').filter({hasText:'Паладин'}).waitFor();
      await page.waitForTimeout(1400);await screenshot('ow-tower-second');
      await click('#v-hero [data-act=learn][data-id=holy_light]');
      await click('[data-act=tower-swap]');
      await page.locator('#v-hero .hclass').filter({hasText:'Рыцарь'}).waitFor();
      await click('[data-tab=tower]');await click('#owEntry');
      await page.waitForSelector('#owScene',{state:'visible',timeout:11000});
      assert.equal(state.party.heroes[1].levels[0],1);
      const paladin=state.party.heroes[1];
      await page.evaluate(()=>window.testBack());await page.waitForSelector('#ow',{state:'hidden'});
      await click('[data-tab=hero]');await click('[data-act=tower-swap]');
      await page.locator('#v-hero .hclass').filter({hasText:'Паладин'}).waitFor();
      const atk=await page.locator('#v-hero .st').filter({hasText:'Атака'}).first().locator('.v').innerText();
      assert.equal(Number(atk),paladin.atk);
      await click('[data-tab=tower]');
      const fight=page.waitForResponse(r=>r.url().endsWith('/api/fight/go'));
      await click('#btnFight');
      assert.ok((await (await fight).json()).ok);
      await page.waitForTimeout(1400);await screenshot('ow-tower-fight');
      assert.deepEqual(errors,[]);
      console.log('PASS unified Tower, equipment, path and gate',cls);
      return;
    }
    if(await page.isVisible('[data-do=select]')){
      await screenshot('ow-heroes');
      const cast=['paladin','vampire','orc','duelist','berserker','ranger','assassin','monk','gunner'];
      const checked=await page.evaluate(async ids=>{
        const matches=[];
        for(const cls of ids){
          const img=document.querySelector('[data-do=select][data-value='+cls+'] img');
          const sprite=new Image();sprite.src='a/heroes/'+cls+'-master.png';
          await Promise.all([img.decode(),sprite.decode()]);
          const c=document.createElement('canvas');c.width=c.height=34;
          const g=c.getContext('2d');
          g.drawImage(sprite,-15,-23);const expected=c.toDataURL();g.clearRect(0,0,34,34);
          g.drawImage(img,0,0);if(expected===c.toDataURL())matches.push(cls);
        }
        return matches;
      },cast);
      assert.deepEqual(checked,cast);
      if(process.env.OW_CAST){
        const cls=process.env.OW_CAST;
        assert.ok(cast.includes(cls));
        await click('[data-do=select][data-value='+cls+']');
        await action('previewPaths');
        assert.equal(await page.locator('.owRoute').count(),2);
        await action('select');await action('create');
        await page.waitForSelector('#owShade',{state:'hidden'});
        await click('#owSwap');
        await page.waitForSelector('#owSpells [data-skill='+({paladin:'holy_light',vampire:'bat_swarm',orc:'smash',
          ranger:'volley',monk:'chi_wave',assassin:'shadowstep',gunner:'snipe',berserker:'whirlwind',duelist:'lunge'})[cls]+']');
        assert.equal(state.party.active,1);
        assert.equal(state.party.heroes[1].cls,cls);
        await page.waitForTimeout(1000);
        await screenshot('ow-hero-'+cls);
        await walk('w',p=>p.y<328);
        await walk('s',p=>p.y>367);
        await click('#owHero');await action('train');await page.waitForTimeout(400);await action('close');
        await page.keyboard.press('1');await page.waitForTimeout(450);
        await screenshot('ow-action-'+cls);
        assert.deepEqual(errors,[]);
        console.log('PASS roster and mobile hero',cls);
        return;
      }
      await click('[data-do=select][data-value=shaman]');await action('create');
    }
    await page.waitForSelector('#owShade',{state:'hidden'});
    await page.waitForTimeout(600);
    assert.equal(await grid('#owScene'),pixels);
    await screenshot('ow-creators');
    const slots=()=>page.locator('#owSpells button').evaluateAll(bs=>bs.map(b=>b.dataset.skill));
    assert.deepEqual(await slots(),['basic','bash','guard','holy_blade','bastion']);
    if(desktop){
      assert.equal(await page.isVisible('#owPad'),false);
      assert.deepEqual(await page.evaluate(()=>window.fsCalls),['request']);
      // Hold the next HTTP response. The camera must already follow input.
      await page.evaluate(()=>{
        const q=document.querySelector('#owScene').getContext('2d');
        const translate=q.translate.bind(q);
        q.translate=(x,y)=>{window.cameraX=-x;translate(x,y);};
      });
      let release,started;
      const blocked=new Promise(done=>{release=done;});
      const waiting=new Promise(done=>{started=done;});
      await page.route('**/api/world',async route=>{
        started();await blocked;await route.continue();
      },{times:1});
      await waiting;
      const origin=await page.evaluate(()=>window.cameraX);
      await page.keyboard.down('d');
      try{
        await page.waitForFunction(x=>window.cameraX>x+4,origin,{timeout:1500});
      }finally{await page.keyboard.up('d');release();}
      await page.waitForTimeout(500);
      assert.ok(state.party.x>480);
      await walk('a',p=>p.x<=480);
      // Independent signed client, separate session, same world.
      const init=signed({id:55556,first_name:'Попутчик'});
      let guest,seq=0;
      const command=async(cmd,params={})=>{
        const reply=await page.request.post('http://127.0.0.1:18763/api/world',{
          headers:{'X-Init-Data':init},data:{sid:'playwright_guest',token:guest?.party.token,seq:++seq,cmd,...params}
        });
        guest=await reply.json();
        assert.ok(guest.ok,guest.reason);
      };
      await command('enter');
      assert.equal(guest.others[0].mark,state.party.mark);
      for(let n=0;n<3;n++){
        await page.waitForTimeout(210);
        await command('move',{steps:[[1,0,.2]],zone:[0,0]});
      }
      const visitor=guest.party;
      await page.waitForResponse(async r=>r.url().endsWith('/api/world')&&
        (await r.json()).others?.some(a=>a.mark===visitor.mark&&a.x===visitor.x&&a.vx===1));
      await command('say',{text:'Встретимся у арки!'});
      await page.waitForTimeout(450);await screenshot('ow-online');
      await command('leave');
      await page.keyboard.press('Escape');await action('controls');
      const bind=a=>click('[data-do=bind][data-value='+a+']');
      const stored=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ember.ow.keys.v1')));
      await click('[data-do=preset][data-value=arrows]');
      assert.equal((await stored()).up,'ArrowUp');
      await bind('use');await page.keyboard.press('i');
      assert.equal((await stored()).bag,'KeyE');
      await bind('use');await page.keyboard.press('Escape');
      assert.equal((await stored()).use,'KeyI');
      await bind('use');await page.keyboard.press('f');
      await bind('map');await page.keyboard.press('g');
      await bind('attack');await page.keyboard.press('q');
      assert.equal(await page.locator('#owSpells button').first().getAttribute('data-key'),'Q');
      await screenshot('ow-keys');
      await click('#owShade [data-do=menu]');
      await page.locator('#owSay').fill('тест');
      await page.keyboard.press('g');
      assert.equal(await page.locator('#owSay').inputValue(),'тестg');
      await page.keyboard.press('Escape');
      await page.keyboard.press('g');
      await page.getByText('Карта долины',{exact:true}).waitFor();
      await action('close');
    }
    await page.keyboard.press('Escape');await action('archive');
    assert.equal(await page.locator('.owCreator canvas').count(),3);
    assert.equal(await page.locator('.owCreator canvas').evaluateAll(nodes=>nodes.every(c=>{
      const data=c.getContext('2d').getImageData(0,0,32,32).data;
      return data.filter((v,i)=>i%4===3&&v>0).length>300;
    })),true);
    assert.match(await page.locator('.owCreator p').first().innerText(),/линзу/);
    await screenshot('ow-archive');await action('close');
    await click('#owMap');await page.locator('#owChart').waitFor();
    await screenshot('ow-chart');await action('wide');await action('atlas');
    await page.waitForSelector('[data-do=atlas].hot');await action('close');
    await walk(desktop?'ArrowRight':'d',p=>p.x>=501);
    await page.keyboard.press(desktop?'f':'e');
    await page.getByText('Лира · Летописец',{exact:true}).waitFor();
    await action('talk');await page.getByText(/Чернила проступают/).waitFor();
    await screenshot('ow-talk');
    await action('close');
    await walk(desktop?'ArrowLeft':'a',p=>p.x<=483);
    if(desktop){
      await page.keyboard.press('Escape');await action('controls');
      await click('[data-do=preset][data-value=default]');
      await action('close');
      await walk('d',p=>p.x>1240,25000);
      await screenshot('ow-frontier');
      await click('#owMap');await action('atlas');
      await page.waitForSelector('[data-do=atlas].hot');await screenshot('ow-route');
      await action('close');
    }
    if(process.env.ENERGY_PHASE==='off'){
      assert.equal(await page.isVisible('#owGauge'),false);
      assert.equal(state.energy,null);
      await page.evaluate(()=>window.testBack());
      await page.waitForSelector('#ow',{state:'hidden'});
      if(desktop){
        assert.deepEqual(await page.evaluate(()=>window.fsCalls),['request','exit']);
        await page.setViewportSize({width:470,height:737});
        await click('#btnGear');
        const toggle=page.locator('[data-act=fullscr]:visible');
        await toggle.click();
        assert.equal(await toggle.textContent(),'Включён');
        await toggle.click();
        assert.equal(await toggle.textContent(),'Выключен');
        assert.deepEqual(await page.evaluate(()=>window.fsCalls),['request','exit','request','exit']);
      }
      assert.equal(page.url(),'http://127.0.0.1:18763/');
      assert.deepEqual(external,[]);
      assert.deepEqual(errors,[]);
      console.log('PASS in-app entrance with cooldowns');
      return;
    }
    await screenshot('ow-mobile');
    await page.keyboard.press('Tab');await page.waitForTimeout(500);
    assert.equal(state.party.active,1);
    assert.deepEqual(await slots(),['basic','sh_thunder','sh_rage','sh_life','sh_voice']);
    await click('#owHero');await action('train');await page.waitForTimeout(500);await action('close');
    await page.keyboard.press('1');await page.waitForTimeout(500);
    assert.equal(state.party.effects[0].tk,'thunder');
    await screenshot('ow-totem');
    await page.keyboard.press('4');
    await page.getByText('Голос предков',{exact:true}).waitFor();
    await screenshot('ow-skills');await action('close');
    await page.waitForTimeout(1500);
    await click('#owSwap');await page.waitForTimeout(500);
    assert.deepEqual(state.party.effects,[]);
    assert.deepEqual(await slots(),['basic','bash','guard','holy_blade','bastion']);
    await page.waitForTimeout(1500);await page.keyboard.press('Tab');await page.waitForTimeout(500);
    assert.equal(state.party.active,1);
    await page.keyboard.press('i');await page.waitForTimeout(400);
    assert.equal(state.party.heroes[1].skills.sh_thunder,1);
    await action('close');
    await walk('w',p=>p.y<=324);
    await click('#owUse');await page.getByText('Летопись Башни',{exact:true}).first().waitFor();
    await action('period');await action('close');
    const pad=await page.locator('#owPad').boundingBox();
    const cdp=await page.context().newCDPSession(page);
    const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const a=await page.locator('[data-do=attack]').first().boundingBox();
    const pts=[{x:pad.x+53,y:pad.y+90,id:1},{x:a.x+32,y:a.y+32,id:2}];
    const y=state.party.y;
    await touch('touchStart',pts);await page.waitForTimeout(600);await touch('touchEnd',[]);
    await page.waitForTimeout(300);assert.ok(state.party.y>y);
    await click('#owGauge');await action('quote');await action('buy');await page.waitForTimeout(350);
    assert.match(await page.locator('.paper').innerText(),/Баланс · 11\s+★/);
    await action('close');await page.setViewportSize({width:1152,height:720});
    await walk('d',p=>p.x>=500);
    await page.waitForTimeout(400);await screenshot('ow-desktop');
    await page.route('**/api/world',r=>r.abort(),{times:1});
    await page.getByText('Связь прервалась',{exact:false}).waitFor();
    await page.getByText('Связь восстановлена',{exact:false}).waitFor();
    const before=state.energy.value;
    const mob=state.mobs.find(m=>m.id===1);
    await grid('#owScene');
    const scale=await page.locator('#owScene').evaluate(el=>Number(el.dataset.pixel));
    // The local swing must appear before the authoritative damage response.
    await page.evaluate(()=>{
      const ctx=document.querySelector('#owScene').getContext('2d');
      const fill=ctx.fillRect.bind(ctx);
      ctx.fillRect=(x,y,w,h)=>{
        if(w===2&&h===2&&ctx.fillStyle==='#5695ea')window.localSwing=true;
        fill(x,y,w,h);
      };
    });
    let releaseHit;
    const hold=new Promise(done=>{releaseHit=done;});
    const delayHit=async route=>{
      if(route.request().postDataJSON().cmd==='hit')await hold;
      return route.continue();
    };
    await page.route('**/api/world',delayHit);
    await page.mouse.click(576+(mob.x-state.party.x)*scale,360+(mob.y-state.party.y)*scale);
    try{
      await page.waitForFunction(()=>window.localSwing,null,{timeout:2000});
      assert.equal(state.mobs.find(m=>m.id===mob.id).hp,mob.hp);
    }finally{releaseHit();await page.unroute('**/api/world',delayHit);}
    await page.waitForTimeout(800);
    assert.ok(state.mobs.find(m=>m.id===mob.id).hp<mob.hp);
    assert.ok(state.energy.value<=before);
    await page.keyboard.press('m');await page.locator('.paper canvas').waitFor();
    await action('close');
    await page.keyboard.press('Escape');await action('exit');await page.waitForSelector('#ow',{state:'hidden'});
    await click('[data-tab=path]');
    await click('[data-act=ow-enter]');
    await frame(.37);
    await grid('#owEntrance canvas');
    await page.mouse.move(840,345);
    await frame(.76);
    await screenshot('ow-entrance-desktop');
    await click('#owEntrance button');
    await page.waitForSelector('#owScene',{state:'visible'});
    await page.evaluate(()=>window.testBack());
    await page.waitForSelector('#ow',{state:'hidden'});
    await click('[data-tab=tower]');
    await click('#owEntry');
    await frame(.08);
    await page.mouse.move(400,200);await page.mouse.down();
    await page.waitForSelector('#owScene',{state:'visible',timeout:3300});
    await page.mouse.up();
    await page.evaluate(()=>window.testBack());
    await page.emulateMedia({reducedMotion:'reduce'});
    await click('#owEntry');
    await page.waitForSelector('#owScene',{state:'visible',timeout:3000});
    assert.equal(await page.locator('#owEntrance').count(),0);
    await page.evaluate(()=>window.testBack());
    await click('[data-tab=tower]');
    assert.equal(page.url(),'http://127.0.0.1:18763/');
    assert.deepEqual(external,[]);
    const next=page.waitForResponse(r=>r.url().endsWith('/api/fight/go'));
    await click('#btnAuto');
    const permit=await (await next).json();
    assert.ok(permit.ok&&permit.energy.value===state.energy.value-5);
    await click('#btnAuto');
    assert.deepEqual(errors,[]);console.log('PASS signed browser journey');
  }catch(e){
    await screenshot('ow-failed');
    console.error((await page.locator('body').innerText()).slice(-450));throw e;
  }finally{await browser.close();}
})().catch(e=>{console.error(e.message.slice(0,550));process.exitCode=1;});
