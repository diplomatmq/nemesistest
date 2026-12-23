// A bounded terrain cache and the player's local movement simulation.
// Only direction + elapsed time leave the client. Replay unsent input on each acknowledgement.
window.worldField = (art,start) => {
  const pos={x:start.x,y:start.y},render={...pos},delta={x:0,y:0};
  const cache=new Map(),fog=new Map(),tracks=new Map();
  let veil=0,zones=new Map(),pending=[],lastFrame=0,map,places=[],pendingTime=0;
  const key=(i,j)=>i+','+j;
  const area=(x,y)=>zones.get(key(Math.floor(x/map.width),Math.floor(y/map.height)));
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
  function step([dx,dy,seconds],cursor=pos){
    const speed=map.speed, count=Math.max(1,Math.ceil(seconds*speed/5));
    const stride=seconds*speed/Math.max(1,Math.hypot(dx,dy))/count;
    for(let n=0;n<count;n++){
      for(const axis of ['x','y']){
        const size=axis==='x'?map.width:map.height,d=axis==='x'?dx:dy;
        if(!d)continue;
        const old=cursor[axis];
        cursor[axis]=clamp(old+d*stride,-map.edge*size+9,(map.edge+1)*size-9);
        const z=area(cursor.x,cursor.y);
        if(!z){cursor[axis]=old;continue;}
        const x=cursor.x-z.i*map.width,y=cursor.y-z.j*map.height;
        if(z.blocks.some(([a,b,w,h])=>x>a-6&&x<a+w+6&&y>b-5&&y<b+h+5))cursor[axis]=old;
      }
    }
  }
  function frame(t,dx,dy){
    const dt=lastFrame?clamp((t-lastFrame)/1000,0,.075):0;
    lastFrame=t;
    if((dx||dy)&&dt&&pending.length<32&&pendingTime<.5){
      const seconds=Math.min(.5-pendingTime,dt);
      step([dx,dy,seconds]);
      const prev=pending.at(-1);
      if(prev&&prev[0]===dx&&prev[1]===dy)prev[2]+=seconds;
      else pending.push([dx,dy,seconds]);
      pendingTime+=seconds;
    }
    const ease=Math.exp(-dt*17);
    for(const a of ['x','y']){
      delta[a]*=ease;
      render[a]=pos[a]+delta[a];
    }
    return dt;
  }
  function take(){
    const steps=pending;
    pending=[];pendingTime=0;
    return steps;
  }
  function restore(steps){
    // A refused action rolls back its attached movement on the server as well.
    pending=steps.concat(pending).slice(-32);
    pendingTime=pending.reduce((sum,s)=>sum+s[2],0);
  }
  function applyMob(m,update){
    m.x=update.x;m.y=update.y;m.hp=update.hp;m.respawn=update.respawn;
    m.angry=update.angry;m.wind=update.wind;m.last=update.last;
  }
  function mobStep(obj,m,at,received,now){
    if(at<=obj.updated)return;
    const elapsed=at-obj.updated,dx=m.x-obj.sx,dy=m.y-obj.sy;
    const chase=m.hp&&m.angry&&!m.spell&&!m.wind&&!(m.stun>at)&&elapsed>0&&elapsed<.5;
    const length=chase?Math.max(map.speed*elapsed,Math.hypot(dx,dy)):1;
    Object.assign(obj,{updated:at,sx:m.x,sy:m.y,received,age:Math.max(0,now-at),goal:{x:m.x,y:m.y},ahead:0,
      vx:chase?dx/length:0,vy:chase?dy/length:0});
  }
  function motion(a,now=a.at,received=performance.now()){
    const obj=tracks.get(a.mark??a.mob);
    if(!obj)return;
    if(a.mob!=null){
      if(a.at<=obj.updated)return;
      obj.event=a;
      applyMob(obj.entity,a);
      mobStep(obj,obj.entity,a.at,received,now);
      return;
    }
    if(a.attack&&a.cast&&a.attack>(obj.attack||0)){
      obj.attack=a.attack;obj.cast=a.cast;
      obj.swing=received-1000*Math.max(0,now-a.attack);
      obj.face=a.face;
    }
    if(a.at<obj.at)return;
    const vx=a.dead?0:a.vx||0,vy=a.dead?0:a.vy||0;
    // A snapshot can arrive later than a live update. Neither a duplicate
    // nor a cast may extend the prediction window for the same movement.
    if(obj.at===a.at&&obj.vx===vx&&obj.vy===vy&&obj.sx===a.x&&obj.sy===a.y)return;
    if(Math.hypot(a.x-obj.x,a.y-obj.y)>85||a.dead){obj.x=a.x;obj.y=a.y;}
    Object.assign(obj,{at:a.at,sx:a.x,sy:a.y,vx,vy,face:a.face,received,
      age:Math.max(0,now-a.at),goal:{x:a.x,y:a.y},ahead:0});
  }
  function accept(r,ahead,now=r.now){
    if(r.map){
      if(map&&(r.map.bio!==map.bio||!!r.map.zones[0].interior!==!!map.zones[0].interior)&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
        veil=performance.now()+820;
      if(map&&(r.map.zones[0].interior||map.zones[0].interior))cache.clear();
      map=r.map;
      zones=new Map(map.zones.map(z=>[key(z.i,z.j),z]));
      for(const k of cache.keys())if(!zones.has(k))cache.delete(k);
      places=map.zones.flatMap(z=>z.places.map(([x,y,name,label],n)=>({
        x:x+z.i*map.width,y:y+z.j*map.height,name,label,i:z.base+n
      })));
      fog.clear();
    }
    for(const [zone,bits] of Object.entries(r.fog||{}))fog.set(+zone,BigInt('0x'+bits));
    const hero=r.party.heroes[r.party.active];
    if(r.place&&["door","forge","outside","mist"].includes(r.place)||hero.dead||Math.hypot(pos.x-r.party.x,pos.y-r.party.y)>95)take();
    pos.x=r.party.x;pos.y=r.party.y;
    if(ahead&&!hero.dead)for(const command of ahead)step(command);
    for(const command of pending)step(command);
    for(const a of ['x','y']){
      const off=render[a]-pos[a];
      delta[a]=Math.abs(off)<50?off:0;
    }
    const active=new Set(),received=performance.now();
    function track(id,a){
      active.add(id);
      const old=tracks.get(id);
      const obj=old||{x:a.x,y:a.y};
      tracks.set(id,obj);
      if(a.mark)motion(a,now,received);
      else{
        // A delayed full response still owns personal flags (paid, mine).
        // A newer impact owns shared health and coordinates.
        obj.entity=a;
        if(obj.event?.at>r.now)applyMob(a,obj.event);
        else{mobStep(obj,a,r.now,received,now);obj.event=null;}
        if(Math.hypot(a.x-obj.x,a.y-obj.y)>85){obj.x=a.x;obj.y=a.y;}
      }
    }
    r.others.forEach(a=>track(a.mark,a));
    r.mobs.forEach(a=>track(a.id,a));
    for(const k of tracks.keys())if(!active.has(k))tracks.delete(k);
  }
  function sample(a,dt){
    const v=tracks.get(a.mark??a.id);
    if(a.mark){
      // Advance with the last accepted velocity on the local frame clock.
      // Taper after a missed update, then return to the last confirmed point.
      const age=v.age+Math.max(0,lastFrame-v.received)/1000;
      const tail=clamp(age-.26,0,.20);
      const ahead=Math.min(age,.26)+tail*(1-tail/.4);
      const prevX=v.goal.x,prevY=v.goal.y;
      if((v.vx||v.vy)&&ahead>v.ahead){
        step([v.vx,v.vy,ahead-v.ahead],v.goal);
        v.ahead=ahead;
      }
      v.running=!!(v.vx||v.vy)&&age<.46;
      const stale=age>.55,blend=1-Math.exp(-dt*(v.running?10:stale?7:23));
      // Carry a frame's stride directly and smooth only the residual error.
      const dx=v.goal.x-prevX,dy=v.goal.y-prevY;
      const weight=v.running?Math.min(1,dt*map.speed/Math.max(.001,Math.hypot(dx,dy))):0;
      v.x+=dx*weight;
      v.y+=dy*weight;
      v.x+=((stale?v.sx:v.goal.x)-v.x)*blend;
      v.y+=((stale?v.sy:v.goal.y)-v.y)*blend;
      return v;
    }
    // A chase uses a short lead only. Freeze it on wind-up, stun or death.
    const age=v.age+Math.max(0,lastFrame-v.received)/1000;
    const ahead=Math.min(.115,age);
    if((v.vx||v.vy)&&ahead>v.ahead){
      step([v.vx,v.vy,ahead-v.ahead],v.goal);
      v.ahead=ahead;
    }
    const blend=1-Math.exp(-dt*(a.angry?20:14));
    v.x+=((age>.32?a.x:v.goal.x)-v.x)*blend;
    v.y+=((age>.32?a.y:v.goal.y)-v.y)*blend;
    return v;
  }
  function terrain(z){
    const k=key(z.i,z.j);
    if(!cache.has(k))cache.set(k,worldLand({...z,width:map.width,height:map.height},art));
    return cache.get(k);
  }
  let warming=false;
  function draw(q,left,top,w,h){
    for(const z of zones.values()){
      const x=z.i*map.width,y=z.j*map.height;
      const gap=Math.max(x-left-w,left-x-map.width,y-top-h,top-y-map.height);
      if(gap>0){
        if(gap<95&&!warming&&!cache.has(key(z.i,z.j))&&window.requestIdleCallback){
          warming=true;
          requestIdleCallback(()=>{
            if(zones.get(key(z.i,z.j))===z)terrain(z);
            warming=false;
          },{timeout:500});
        }
        continue;
      }
      q.drawImage(terrain(z),x,y);
      if(z.interior)continue;
      const time=performance.now()/1000;
      for(const [a,b,r,s,k] of z.blocks){
        if(x+a>left+w||x+a+r<left||y+b>top+h||y+b+s+20<top)continue;
        if(k==='house'||k==='forge'){
          for(let i=0;i<5;i++){
            const t=(time*.38+i*.2)%1,n=3+Math.floor(t*5);
            q.fillStyle=t>.65?'#e7dcdc26':'#f9dfbb55';
            q.fillRect(x+a+r-14+Math.round(t*10+Math.sin(time+i)*2),y+b-Math.round(28*t),n,n-1);
          }
        }
        if(k==='tree'&&a%3===0){
          const t=(time*.24+b)%1;
          q.fillStyle=['#ffc364','#eefbff','#ffabcd','#67bf86','#ffb332','#edc678','#ffacc0','#cc92e3','#e5efff'][z.biome];
          q.fillRect(x+a+Math.floor(6*Math.sin(time+a)+t*8),y+b+Math.round(t*s),2,1);
        }
        if(k!=='lake')continue;
        for(let i=0;i<5;i++){
          const phase=(time*.48+i*.618)%1,hot=z.biome===4;
          const cx=x+a+13+(i*29)%(r-26),cy=y+b+10+(i*17)%(s-20),size=1+Math.floor(phase*5);
          q.fillStyle=hot?'#ffde69':'#bde6eb88';
          if(phase<.75){
            q.fillRect(cx-size,cy-1,size*2,1);q.fillRect(cx-size,cy+1,size*2,1);
            q.fillRect(cx+size,cy,1,1);q.fillRect(cx-size-1,cy,1,1);
          }
          if(hot)q.fillRect(cx,cy-Math.floor(Math.sin(phase*Math.PI)*9),2,2);
        }
        q.fillStyle=z.biome===4?'#ffcd71':'#92d7df';
        for(let i=0;i<9;i++){
          const phase=(time*.7+i*.37)%1;
          q.fillRect(x+a+8+(i*29+Math.floor(phase*6))%(r-20),y+b+5+(i*13)%(s-10),1+Math.floor(5*Math.sin(phase*Math.PI)),1);
        }
      }
      for(const [a,b,k] of z.places){
        if(k!=='mist')continue;
        for(let i=0;i<23;i++){
          q.fillStyle=i%2?'#e9d8fa44':'#9986d744';
          q.fillRect(x+a-25+Math.floor(Math.sin(i+time*.9)*12),y+b+3-(i*7%44),42+i%9,3);
        }
      }
      if((z.west||z.east)&&!zones.has(key(z.i+(z.east?1:-1),z.j))){
        const edge=x+(z.east?map.width:0),dir=z.east?-1:1;
        for(let j=Math.max(y,top);j<Math.min(y+map.height,top+h);j+=4)
          for(let i=1;i<=5;i++){
            const d=12*i+Math.floor(6*Math.cos(time+j/24+i));
            q.fillStyle='#827cbe56';q.fillRect(edge+(dir<0?-d:-w),j,w+d,4);
          }
      }
      q.fillStyle=['#ffc16a','#fafbff','#ffabee','#aaffe4','#ff7437','#edd67e','#84e6ff','#d7a2ff','#fff1a7'][Math.max(0,z.biome)];
      for(let i=0;i<120;i++){
        const sx=x+(i*73+Math.floor(6*Math.sin(time+i))+20)%map.width;
        const sy=y+(i*31+Math.floor(time*(z.biome===1?10:2))+z.seed)%map.height;
        if(sx>left&&sy>top&&sx<left+w&&sy<top+h&&Math.sin(i+time)>.25)q.fillRect(sx,sy,1,1);
      }
    }
  }
  function reveal(q,w,h,t){
    if(veil<t)return;
    const k=(veil-t)/820,accent=['#e59849','#c5f7ff','#f08cee','#56d3a9','#fd7734','#ffc272','#62f9ed','#b078e4','#fff2c0'][map.bio];
    for(let y=0;y<h;y+=4){
      const n=Math.max(0,Math.floor(w*.6*k+Math.sin(y*.08+t*.01)*5+Math.cos(y*.25)*3-10));
      for(let i=0;i<2;i++){
        q.fillStyle='#1d192f';q.fillRect(i?w-n:0,y,n,4);
        q.fillStyle='#64508088';q.fillRect(i?w-n-8:n,y,8,4);
        if(n>0&&y%12===0){q.fillStyle=accent;q.fillRect(i?w-n-3:n+1,y,2,2);}
      }
    }
  }
  function known(z,col,row){
    return !!z&&(((fog.get(z.base)||0n)>>BigInt(row*30+col))&1n)===1n;
  }
  function chart(canvas,wide,game,history){
    const g=canvas.getContext('2d'),W=canvas.width=360,H=canvas.height=270;
    let scale=wide?W/(map.width*2.7):W/map.width;
    let left=render.x-W/2/scale,top=render.y-H/2/scale;
    let layers=zones.values(),masks=fog;
    if(history){
      masks=new Map();
      const span=2*map.edge+1;
      let x1=map.i,x2=map.i,y1=map.j,y2=map.j;
      layers=history.map(([base,hex])=>{
        const n=base/16-1;
        const i=base?n%span-map.edge:0,j=base?Math.floor(n/span)-map.edge:0;
        masks.set(base,BigInt('0x'+hex));
        x1=Math.min(i,x1);x2=Math.max(i,x2);y1=Math.min(j,y1);y2=Math.max(j,y2);
        return {i,j,base};
      });
      scale=Math.min(W/((x2-x1+1.25)*map.width),H/((y2-y1+1.25)*map.height));
      left=(x1+x2+1)*map.width/2-W/2/scale;
      top=(y1+y2+1)*map.height/2-H/2/scale;
    }
    const px=x=>Math.round((x-left)*scale),py=y=>Math.round((y-top)*scale);
    g.imageSmoothingEnabled=false;
    g.fillStyle='#141320';g.fillRect(0,0,W,H);
    for(const z of layers){
      const ox=z.i*map.width,oy=z.j*map.height;
      const mask=masks.get(z.base);
      if(!mask)continue;
      const image=cache.get(key(z.i,z.j));
      for(let y=0;y<24;y++)for(let x=0;x<30;x++){
        if(!((mask>>BigInt(y*30+x))&1n))continue;
        const a=px(ox+32*x),b=py(oy+30*y);
        const w=Math.max(1,px(ox+32*(x+1))-a),h=Math.max(1,py(oy+30*(y+1))-b);
        if(image)g.drawImage(image,x*32,y*30,32,30,a,b,w,h);
        else {g.fillStyle='#43644c';g.fillRect(a,b,w,h);}
      }
    }
    const seen=(x,y)=>known(area(x,y),((Math.floor(x/32)%30)+30)%30,((Math.floor(y/30)%24)+24)%24);
    if(!history)for(let y=0;y<H;y+=4)for(let x=0;x<W;x+=4){
      if(seen(left+x/scale,top+y/scale))continue;
      const wave=Math.sin((x+y*2)/21)+Math.cos((x-y)/14)+Math.sin(y/11);
      g.fillStyle=wave>1.3?'#35314c':wave>0?'#2d2941':wave>-.9?'#252339':'#201d31';
      g.fillRect(x,y,4,4);
    }
    for(let x=0;x<W;x+=18)for(let y=0;y<H;y+=18){
      g.fillStyle='#a5a0ca36';g.fillRect(x,y,1,1);
    }
    function marker(a,color,size=3){
      if(!seen(a.x,a.y))return;
      const x=px(a.x),y=py(a.y),r=size>>1;
      g.fillStyle='#100e19';g.fillRect(x-r-1,y-r-1,size+2,size+2);
      g.fillStyle=color;g.fillRect(x-r,y-r,size,size);
    }
    if(!history&&game.track){
      const x=clamp(px(game.track.x),6,W-7),y=clamp(py(game.track.y),6,H-7);
      g.fillStyle='#faee9f';for(let i=-5;i<=5;i++)g.fillRect(x-5+Math.abs(i),y+i,11-2*Math.abs(i),1);
    }
    places.forEach(a=>marker(a,'#ffcc65',5));
    game.mobs.filter(a=>a.hp).forEach(a=>marker(a,'#ff615d'));
    game.others.forEach(a=>marker(a,'#69d3ff'));
    g.save();g.translate(px(render.x)-180,py(render.y)-135);
    g.fillStyle='#16272c';g.fillRect(174,129,13,13);
    g.fillStyle='#92ffe8';g.fillRect(175,130,11,11);
    g.fillStyle='#126156';g.fillRect(177,132,7,7);
    g.fillStyle='#fff';g.fillRect(179,134,3,3);
    g.restore();
  }
  return {frame,take,restore,accept,motion,sample,draw,chart,render,reveal,
    get water(){
      const z=area(pos.x,pos.y);
      if(!z||z.interior)return 0;
      let d=96;
      for(const [a,b,w,h,k] of z.blocks)if(k==='lake')
        d=Math.min(d,Math.hypot(Math.max(0,Math.abs(pos.x-z.i*map.width-a-w/2)-w/2),Math.max(0,Math.abs(pos.y-z.j*map.height-b-h/2)-h/2)));
      return 1-d/96;
    },
    get border(){
      const z=area(pos.x,pos.y);if(!z||z.interior)return null;
      const x=pos.x-z.i*map.width;
      const dir=z.west&&x<70?-1:z.east&&x>map.width-70?1:0;
      return dir&&!zones.has(key(z.i+dir,z.j))?z.biome+dir:null;
    },
    get places(){return places;},get zone(){return [map.i,map.j];},
    get title(){return area(pos.x,pos.y)?.title||'';},
    get moving(){return pending.length>0;}};
};
