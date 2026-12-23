// Run with node --test tests/world-motion.cjs. Synthetic 60 Hz render clock.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../app/public/a/world-field.js'),'utf8');
function scene(blocks=[]){
  let ms=1000;
  const window={};
  vm.runInNewContext(src,{window,performance:{now:()=>ms}});
  const party={x:480,y:349,active:0,heroes:[{}]};
  const field=window.worldField({},party);
  const a={mark:'visitor',x:400,y:310,at:1,vx:1,vy:0,face:1};
  const snapshot=(peer=a)=>field.accept({now:ms/1000,party,others:[peer],mobs:[]});
  field.accept({now:1,party,others:[a],mobs:[],map:{i:0,j:0,width:960,height:720,edge:1024,speed:90,
    zones:[{i:0,j:0,blocks,places:[]}]}});
  field.frame(ms,0,0);
  const frame=()=>{
    ms+=1000/60;
    const dt=field.frame(ms,0,0);
    return {...field.sample(a,dt)};
  };
  return {a,field,snapshot,frame,frames:n=>Array.from({length:n},frame)};
}

test('constant speed across a missed poll, duplicate snapshot and delayed response',()=>{
  const {a,field,snapshot,frame}=scene();
  let x=a.x;
  for(let i=1;i<72;i++){
    if(i===11)snapshot();
    if([17,26,38,53,64].includes(i))field.motion({...a,x:400+(i-1)*1.5,at:1+(i-1)/60});
    if(i===19)snapshot({...a,x:410,at:1.1});
    const v=frame();
    assert.ok(v.x-x>1.3&&v.x-x<1.7,'step '+i+' delta '+(v.x-x));
    assert.ok(v.running);
    x=v.x;
  }
  assert.equal(field.render.x,480);
});

test('release, reversal, teleport and stale updates',()=>{
  const {a,field,frames,frame,snapshot}=scene();
  frames(12);
  field.motion({...a,at:1.2,x:418,vx:-1,face:-1});
  assert.ok(frame().x<418);
  frames(5);
  field.motion({...a,at:1.3,x:409,vx:0});
  snapshot(a);
  const stop=frames(20).at(-1);
  assert.ok(!stop.running&&Math.abs(stop.x-409)<.1);
  field.motion({...a,at:2,x:660,vx:0});
  assert.equal(frame().x,660);
  field.motion({...a,at:3,x:660,vx:1});
  const gap=frames(100);
  assert.ok(Math.max(...gap.map(v=>v.x))<=693);
  assert.ok(!gap.at(-1).running&&Math.abs(gap.at(-1).x-660)<.1);
});

test('analog stick and solid objects constrain the extrapolated path',()=>{
  const {field,a,frames}=scene([[418,300,30,30]]);
  field.motion({...a,at:1.01,vx:.5});
  const trace=frames(27);
  assert.ok(Math.abs(trace[9].x-407.5)<.2);
  assert.ok(trace.every(v=>v.x<=412.01));
});

test('a late poll cannot roll back damage or restart a peer swing',()=>{
  const {a,field,frame}=scene();
  const accept=(now,hp)=>{
    const mob={id:0,x:385,y:345,hp,angry:true,paid:true};
    field.accept({now,party:{x:480,y:349,active:0,heroes:[{}]},others:[a],mobs:[mob]});
    return mob;
  };
  const first=accept(1,240);
  field.motion({mob:0,at:1.13,x:389,y:345,hp:202,angry:true,wind:1.65});
  assert.equal(first.hp,202);
  const delayed=accept(1.05,240);
  assert.equal(delayed.hp,202);
  assert.equal(delayed.paid,true);
  assert.equal(delayed.wind,1.65);
  field.motion({mob:0,at:1.15,x:389,y:345,hp:0,respawn:13});
  field.motion({mob:0,at:1.14,x:389,y:345,hp:130});
  assert.equal(delayed.hp,0);
  const event={...a,attack:1.1,cast:{id:'basic',x:389,y:345}};
  field.motion(event,1.1,1100);
  const strike=frame();
  field.motion(event,1.1,1350);
  assert.equal(frame().swing,strike.swing);
  assert.equal(strike.cast.id,'basic');
});

test('one-way transit advances a moving peer and a chasing mob, never a wind-up',()=>{
  const {field,a,frame}=scene();
  const m={id:77,x:420,y:310,angry:true,hp:255};
  field.accept({now:1,party:{x:480,y:349,active:0,heroes:[{}]},others:[a],mobs:[m]});
  field.motion({...a,x:409,at:1.1},1.19);
  field.motion({mob:77,x:429,y:310,hp:255,angry:true,at:1.1},1.19);
  const peer=frame(),mob=field.sample(m,1/60);
  assert.ok(peer.goal.x>417&&peer.goal.x<419);
  assert.ok(mob.goal.x>437&&mob.goal.x<439);
  field.motion({mob:77,x:430,y:310,hp:255,angry:true,at:1.2,wind:2},1.29);
  assert.equal(field.sample(m,1/60).goal.x,430);
});

test('a late idle response preserves the first step already on its way',()=>{
  const {field}=scene();
  field.frame(1050,1,0);
  const sent=field.take();
  field.frame(1100,1,0);
  const at=x=>({now:1.10,party:{x,y:349,active:0,heroes:[{}]},others:[],mobs:[]});
  field.accept(at(480),sent);
  field.frame(1150,0,0);
  assert.equal(field.render.x,489);
  field.accept(at(484.5));
  field.frame(1200,0,0);
  assert.equal(field.render.x,489);
  assert.deepEqual(Array.from(field.take()[0]),[1,0,.05]);
});
