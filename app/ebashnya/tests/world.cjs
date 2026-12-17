// Requires local_world.py, Playwright and a local browser. No real Telegram or payment calls.
const {chromium}=require('playwright');
const crypto=require('node:crypto'), assert=require('node:assert/strict');
const path=require('node:path'),os=require('node:os');
const user={id:55555,first_name:'Тест',allows_write_to_pm:true};
const hmac=(key,data)=>crypto.createHmac('sha256',key).update(data).digest();
const params=new URLSearchParams({auth_date:Math.floor(Date.now()/1000),user:JSON.stringify(user)});
params.set('hash',hmac(hmac('WebAppData','local-only'),Array.from(params,kv=>kv.join('=')).join('\n')).toString('hex'));
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  const errors=[];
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
  const screenshot=name=>page.screenshot({path:path.join(os.tmpdir(),name+'.png')});
  try{
    await page.route('**/*',r=>r.request().resourceType()!=='media'&&r.request().url().startsWith('http://127.0.0.1:18763/')?r.continue():r.abort());
    await page.addInitScript(({initData,user})=>{
      window.Telegram={WebApp:{initData,initDataUnsafe:{user},platform:'android',isVersionAtLeast:()=>false,ready(){},expand(){},onEvent(){},setHeaderColor(){},setBackgroundColor(){}}};
    },{initData:String(params),user});
    await page.goto('http://127.0.0.1:18763/',{waitUntil:'domcontentloaded'});
    await page.locator('#ttap').click({timeout:24000,force:true});
    await click('[data-act="t-continue"]');
    await page.waitForTimeout(2100);
    if(await page.isVisible('[data-do=enter]'))await action('enter');else await click('#owEntry');
    await page.waitForSelector('#owScene',{state:'visible'});
    if(await page.isVisible('[data-do=select]')){
      await click('[data-do=select][data-value=shaman]');await action('create');
    }
    await page.waitForSelector('#owShade',{state:'hidden'});
    await page.waitForTimeout(600);
    await screenshot('ow-mobile');
    await page.keyboard.press('Tab');await page.waitForTimeout(500);
    assert.equal(state.party.active,1);
    await page.keyboard.press('i');await action('train');await page.waitForTimeout(400);
    assert.equal(state.party.heroes[1].power,1);
    await action('close');
    await page.keyboard.down('w');await page.waitForTimeout(470);await page.keyboard.up('w');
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
    assert.match(await page.locator('.paper').innerText(),/11 ★/);
    await action('close');await page.setViewportSize({width:1152,height:720});
    await page.waitForTimeout(400);await screenshot('ow-desktop');
    await page.route('**/api/world',r=>r.abort(),{times:1});
    await page.getByText('Связь прервалась',{exact:false}).waitFor();
    await page.getByText('Связь восстановлена',{exact:false}).waitFor();
    const before=state.energy.value;
    const mob=state.mobs.find(m=>m.id===1);
    const scale=3;
    await page.mouse.click(576+(mob.x-state.party.x)*scale,360+(mob.y-state.party.y)*scale);
    await page.waitForTimeout(800);
    assert.ok(state.mobs[1].hp<mob.maximum);
    assert.ok(state.energy.value<=before);
    await page.keyboard.press('m');await page.locator('.paper canvas').waitFor();
    await action('close');
    await page.keyboard.press('Escape');await action('exit');await page.waitForSelector('#ow',{state:'hidden'});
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
