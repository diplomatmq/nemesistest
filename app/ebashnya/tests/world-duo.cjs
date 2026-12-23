// OW_DUO=1 python tests/local_world.py --browser --engine --cooldown
// Two independent WebApps, real movement responses, uneven request and response delays.
const assert=require('node:assert/strict');

module.exports=async function duo(browser,phone,launch,errors){
  const rtt=Number(process.env.OW_RTT||0);
  const pc=await browser.newPage({viewport:{width:880,height:640}});
  pc.on('response',async r=>{
    if(r.url().endsWith('/api/world')){
      const b=await r.json().catch(()=>({}));
      if(!b.ok)console.log('Guest error',r.status(),b.reason);
    }
  });
  pc.on('pageerror',e=>errors.push(e.message));
  await launch(pc,{id:55556,first_name:'Попутчик',allows_write_to_pm:true},true);
  const clients=[phone,pc];
  await Promise.all(clients.map(async p=>{
    await p.locator('#ttap').click({force:true});
    await p.locator('[data-act=t-continue]').click();
    await p.waitForTimeout(2100);
    await p.evaluate(rtt=>{
      const field=window.worldField,world=EmberNet.world;
      const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
      const jitter=[35,15,70,30,22,50,16,24,90,25];
      let n=0;
      window.samples=[];window.timings=[];window.pushed=[];window.strikes=[];
      window.overlaps=0;window.inFlight=0;window.peak=0;window.hitsInMotion=0;
      window.addEventListener('keydown',e=>{if(e.code==='Space')window.pressed=performance.now();},true);
      const connect=EmberNet.motion;
      EmberNet.motion=async (token,signal)=>{
        const ctl=new AbortController();
        window.disconnect=()=>ctl.abort();
        signal.addEventListener('abort',window.disconnect);
        const r=await connect(token,ctl.signal);
        window.connected=r.status;
        return r;
      };
      EmberNet.world=async b=>{
        if(b.cmd!=='move'&&b.cmd!=='hit')return world(b);
        const start=performance.now();
        if(b.cmd==='move'&&b.steps?.length)window.movingNow=true;
        if(b.carry&&inFlight)overlaps++;
        if(b.cmd==='hit'){
          window.hitDelay??=start-window.pressed;
          if(b.carry&&inFlight)hitsInMotion++;
        }
        peak=Math.max(peak,++inFlight);
        if(window.hold)await new Promise(resolve=>window.release=resolve);
        await wait(rtt?rtt/2:jitter[n++%jitter.length]);
        const r=await world(b);
        await wait(rtt?rtt/2:jitter[(n+3)%jitter.length]);
        inFlight--;
        timings.push(performance.now()-start);
        if(!Number.isFinite(r.workMs)||r.workMs<0||r.ok&&r.sentAt<r.now)throw Error('missing server timing');
        return r;
      };
      window.worldField=(art,start)=>{
        const land=field(art,start),{sample,frame,accept,motion}=land;
        land.motion=(a,now)=>{
          const deliver=()=>{pushed.push({...a,received:Date.now()});motion(a,now+rtt/2000);};
          if(rtt)setTimeout(deliver,rtt/2);else deliver();
        };
        let time;
        land.accept=(r,...args)=>{
          accept(r,...args);
          window.peers=r.others;
          window.me=r.party;
          window.lord=r.mobs.find(m=>m.kind==='lord');
        };
        land.frame=(t,...args)=>{
          time=t;
          return frame(t,...args);
        };
        land.sample=(a,...args)=>{
          const v=sample(a,...args);
          if(a.mark){
            samples.push([time,v.x,land.render.x]);
            if(v.swing!=null&&v.cast)strikes.push(v.attack);
          }
          return v;
        };
        return land;
      };
    },rtt);
  }));
  const enter=async p=>{
    await p.evaluate(()=>{if(window.__emberNav.modalOpen())window.__emberNav.closeModal();});
    if(await p.isVisible('[data-do=enter]'))await p.locator('[data-do=enter]').click();
    else await p.locator('#owEntry').click();
    await p.waitForFunction(()=>document.querySelector('#owEntrance')||!document.querySelector('#owStage').hidden||document.querySelector('[data-do=tower]'));
    await p.evaluate(()=>document.querySelector('#owEntrance')?.skip());
    await p.waitForSelector('#owScene',{state:'visible',timeout:10000}).catch(async e=>{
      console.log(await p.locator('#ow').innerText(),errors,await p.locator('#modal').innerText());throw e;
    });
    await p.waitForSelector('#owShade',{state:'hidden'});
  };
  if(process.env.OW_BRAWL){
    await Promise.all(clients.map(enter));
    await Promise.all(clients.map(p=>p.waitForFunction(()=>window.connected===200&&window.lord)));
    await phone.waitForTimeout(600);
    await Promise.all(clients.map(async p=>{
      if(rtt){
        await p.keyboard.down('d');
        await p.waitForFunction(()=>window.movingNow);
      }
      await p.keyboard.down('Space');
      if(rtt)await p.keyboard.up('d');
    }));
    await phone.waitForTimeout(2700);
    await Promise.all(clients.map(p=>p.keyboard.up('Space')));
    await phone.waitForTimeout(600);
    for(const p of clients){
      const state=await p.evaluate(()=>({
        hp:lord.hp,damage:lord.maximum-lord.hp,frames:samples.length,hitsInMotion,peak,hitDelay:Math.round(hitDelay),
        impacts:pushed.filter(a=>a.mob===lord.id&&a.hp<lord.maximum).length,
        actions:pushed.filter(a=>a.attack&&a.cast&&strikes.includes(a.attack)).length
      }));
      console.log('live combat',state);
      assert.ok(state.impacts>0&&state.actions>0&&state.damage>0);
      if(rtt)assert.ok(state.hitsInMotion>0&&state.peak>=2&&state.peak<=3);
    }
    console.log('PASS simultaneous attacks and live boss health');
    return;
  }
  await enter(phone);
  console.log('phone ready');
  await phone.keyboard.down('a');
  await phone.waitForFunction(()=>me.x<473);
  const joining=enter(pc);
  await phone.waitForFunction(()=>peers.length);
  await phone.keyboard.up('a');
  await joining;
  console.log('desktop ready');
  await Promise.all(clients.map(p=>p.waitForFunction(()=>window.samples?.length>5)));
  await Promise.all(clients.map(p=>p.waitForFunction(()=>window.connected===200)));
  await phone.waitForTimeout(600);
  for(const p of clients){
    await p.waitForFunction(()=>window.timings?.length&&/^\d+ мс$/.test(document.querySelector('#owPing').textContent));
    const data=await p.evaluate(()=>{
      const el=document.querySelector('#owPing'),rect=el.getBoundingClientRect();
      const clear=['#owHero','#owMenu','#owMap','#owGuide','#owLord'].every(sel=>{
        const b=document.querySelector(sel).getBoundingClientRect();
        return b.right<=rect.left||b.left>=rect.right||b.top>=rect.bottom||b.bottom<=rect.top;
      });
      return {ms:parseInt(el.textContent),last:timings.at(-1),quality:el.dataset.quality,
        fits:clear&&rect.right<=innerWidth&&rect.top>=0&&el.scrollWidth<=el.clientWidth+1};
    });
    console.log('ping badge',data);
    assert.ok(data.fits&&Math.abs(data.ms-data.last)<6);
    if(rtt)assert.ok(data.ms>=rtt-4&&data.quality==='slow');
    if(process.env.OW_SHOT)await p.screenshot({path:p===pc?process.env.OW_SHOT:process.env.OW_SHOT.replace('.png','-mobile.png')});
    await p.locator('#owPing').click();
    assert.match(await p.locator('#owNote').textContent(),/Пинг \d+ мс · сервер \d+ мс · сеть и клиент/);
  }
  const move=async (p,key,ms)=>{
    await p.keyboard.down(key);
    await p.waitForTimeout(ms);
    await p.keyboard.up(key);
  };
  await Promise.all(clients.map(p=>p.evaluate(()=>{samples.length=0;timings.length=0;pushed.length=0;})));
  await Promise.all(clients.map(p=>move(p,'d',1170)));
  await phone.waitForTimeout(750);
  const trace=await Promise.all(clients.map(p=>p.evaluate(()=>({samples,timings,pushed,actual:me.x,observed:peers[0]?.x,overlaps,peak}))));
  for(const [i,{samples,timings,pushed,actual,observed}] of trace.entries()){
    const last=samples.at(-1),other=trace[1-i].actual;
    const delays=timings.map(Math.round);
    const delivery=pushed.filter(a=>a.vx>0).map(a=>Math.round(a.received-a.at*1000));
    const peak=Math.max(...samples.map(s=>s[1]));
    const begin=samples.find(s=>s[1]>samples[0][1]+1);
    console.log('client',i,'RTT',delays,'frames',samples.length,'stream ms',delivery,'start ms',Math.round(begin?.[0]-samples[0][0]),
      'overshoot px',+(peak-other).toFixed(2),'last px',+last[1].toFixed(2),'server',other);
    assert.ok(delivery.length>=2);
    if(rtt>=175)assert.ok(trace[i].overlaps>0&&trace[i].peak===2);
    assert.ok(actual>samples[0][2]+55&&other>samples[0][1]+55);
    assert.equal(observed,other);
    assert.ok(Math.abs(last[1]-other)<1);
  }
  await phone.evaluate(()=>window.disconnect());
  await Promise.all(clients.map(p=>move(p,'a',1080)));
  await phone.waitForTimeout(800);
  await Promise.all(clients.map(p=>p.waitForFunction(()=>Math.abs(samples.at(-1)[1]-peers[0].x)<1&&me.x<535)));
  await pc.evaluate(()=>window.testBack());
  await phone.waitForFunction(()=>!peers.length);
  if(rtt){
    await phone.evaluate(()=>{window.hold=true;});
    await phone.waitForFunction(()=>window.release&&document.querySelector('#owPing').textContent==='— мс');
    await phone.evaluate(()=>{hold=false;release();});
    await phone.waitForFunction(()=>parseInt(document.querySelector('#owPing').textContent)>0);
    console.log('PASS stale RTT cleared and recovered');
  }
  console.log('PASS two-way movement, direction change, stop and exit');
};
