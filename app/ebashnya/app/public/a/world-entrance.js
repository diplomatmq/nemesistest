// The gate is painted in world pixels. Scenery is cached across frames, while
// the camera, doors, lights, particles and the actual party leader move independently.
window.worldEntrance = (() => {
  'use strict';
  const round=Math.round, clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>(x=clamp(x),x*x*(3-2*x));
  const ink='#151224', gold='#ffc56c', fire='#fff0a3';
  const sides=[-1,1];
  function surface(w,h){
    const c=document.createElement('canvas');
    c.width=w;c.height=h;
    return c;
  }
  function brush(q){
    return (x,y,w,h,color)=>{
      q.fillStyle=color;
      q.fillRect(round(x),round(y),round(w),round(h));
    };
  }
  const lights=new Map();
  function glow(q,x,y,r,color){
    if(!lights.has(color)){
      const light=surface(r*2,r*2),p=brush(light.getContext('2d'));
      for(let j=-r;j<r;j++)for(let i=-r;i<r;i++){
        const k=1-Math.hypot(i,j)/r;
        if(k<=0)continue;
        const level=Math.floor(6*k+((i+j)&1)*.5);
        const alpha=round(level*parseInt(color.slice(7),16)/6);
        if(alpha)p(i+r,j+r,1,1,color.slice(0,7)+alpha.toString(16).padStart(2,'0'));
      }
      lights.set(color,light);
    }
    q.drawImage(lights.get(color),x-r,y-r);
  }
  function landscape(width,height,art){
    const rng=art.rng(907), w=width+60+(width%2), mid=w/2;
    const offset=round((height-300)*.8),top=114+Math.max(0,offset),bottom=Math.max(306,height-offset+8);
    function layer(paint){
      const c=surface(w,top+bottom),g=c.getContext('2d');
      g.translate(mid,top);paint(g,brush(g));return c;
    }
    const sky=layer((g,p)=>{
      const sky=g.createLinearGradient(0,-95,0,180);
      ['#191636','#3b3068','#9e557d','#f68c66','#ffde91'].forEach((col,i)=>sky.addColorStop(i/4,col));
      p(-mid,-top,w,top+bottom,sky);
      const sun=Math.min(151,round(width*.37));
      glow(g,sun,86,103,'#ffb457dc');
      for(let y=-23;y<=23;y++){
        const d=round(Math.sqrt(529-y*y));
        p(sun-d,86+y,2*d,1,y<6?'#fff5b4':'#ffce87');
      }
      for(let n=0;n<width*.44;n++){
        const x=round((rng()-.5)*w),y=round(-top+rng()*(top+58));
        p(x,y,1,1,n%3?'#ffc38b':'#fcf1d9');
        if(n%14===0){p(x-1,y,3,1,'#ffe0ab');p(x,y-2,1,5,'#fff6ce');}
      }
      for(let n=0;n<width*.12;n++){
        const x=(rng()-.5)*w,y=-65+rng()*202,r=4+round(rng()*12);
        const col=y<25?'#69416b':y<76?'#b9566d':'#f48263';
        for(let i=0;i<5;i++){
          const a=x+rng()*r*3,h=1+round(rng()*r*.62);
          p(a-h,y-h,h*3,h,col);p(a-h-3,y-2,h*4+5,2,col);
        }
        p(x-6,y,r*4+9,1,y<30?'#b66585':'#ffcb83');
      }
      for(let i=0;i<4;i++){
        const col=['#c3656b','#884461','#573052','#32243e'][i];
        let noise=0;
        for(let x=-mid;x<mid;x++){
          noise=noise*.91+(rng()-.5)*4;
          const y=round(138+i*19+Math.sin(x*.041+i*4)*13+Math.sin(x*.087+i)*6+noise);
          p(x,y,1,110,col);
          if(i>1&&rng()<.22)pine(p,x,y+3,4+round(rng()*13),col);
        }
      }
    });
    function pine(p,x,y,h,c){
      p(x,y-h,1,h,c);
      for(let j=0;j<h*.9;j++){
        const d=round((j*.19+(j%(h*.22))*.5));
        p(x-d,y-h+j,d*2+1,1,c);
      }
    }
    const keep=layer((g,p)=>{
      // Waist of each tier and curvature of its course as seen from ground level.
      const radius=y=>Math.max(12,round(96*(y+175)/377));
      function band(y,extra,h,c){
        const r=radius(y)+extra;
        for(let x=-r;x<=r;x++)p(x,y+5*(x/r)**2,1,h,c);
      }
      function lancet(x,y,h,lit){
        const d=Math.max(1,round(h*.18));
        p(x-d-1,y,2*d+3,h+2,ink);p(x-d,y-2,2*d+1,2,ink);
        p(x-d,y,2*d+1,h,lit?'#e37445':'#332139');
        if(lit){p(x-d+1,y+1,Math.max(1,d),h-1,fire);p(x-d,y+h/3,2*d+1,1,'#743343');}
        p(x-d-2,y+h+1,2*d+5,1,'#8e5560');
      }
      for(const s of sides){
        // Narrow satellite spires and copper pinnacles frame the central shaft.
        for(const [x,top,r] of [[109,112,16],[78,60,13],[55,-4,9]]){
          const a=s*x;
          p(a-r,top,2*r,204-top,ink);p(a-r+2,top,2*r-4,204-top,'#38243d');
          p(a,top,r-2,204-top,'#684059');p(a+r-2,top,2,204-top,'#f29a64');
          for(let j=1;j<=r*3;j++){
            const d=round(j/3);
            p(a-d,top-3*r+j,2*d+1,1,ink);p(a,top-3*r+j,d,1,'#6e2a41');
            p(a+d,top-3*r+j,1,1,'#f38b51');
          }
          p(a,top-3*r-11,1,14,ink);p(a-1,top-3*r-5,3,3,gold);
          p(a-r-2,top,2*r+5,5,ink);p(a-r-2,top,2*r+5,1,gold);
          for(let j=top+11;j<195;j+=23)lancet(a,j,10,true);
        }
      }
      for(let y=-top;y<205;){
        const r=radius(y),h=Math.max(3,round(r*.1)),b=h*2;
        for(let j=-r;j<=r;j++){
          const val=(j/r)**2;
          p(j,y+5*val,1,h+1,ink);
        }
        for(let i=-r+1-round(rng()*b);i<r;i+=b){
          const shade=rng(),x=Math.max(1-r,i),end=Math.min(r,i+b-1);
          for(let j=x;j<end;j++){
            const d=j/r,k=round(y+5*d*d);
            const c=d>.86?'#bc6b58':d>.58?'#79485a':Math.abs(d)>.43?'#4c334d':'#362840';
            p(j,k,1,h-1,c);
            p(j,k,1,1,'#ffc98e29');
            if(shade<.34)p(j,k,1,h-1,'#0c091e44');
            if(shade>.87)p(j,k,1,h-1,'#d7a4991d');
          }
        }
        p(r-1,y+5,2,h,gold);y+=h;
      }
      for(let y=107;y>-top-12;y-=Math.max(10,round((y+175)*.179))){
        const r=radius(y),h=round(r*.25);
        for(let i=-3;i<=3;i++)lancet(round(i*r*.241),y-h-6+round(.31*i*i),h-1,rng()>.25);
        band(y-1,2,9,ink);band(y,4,4,'#805065');band(y,4,1,'#f79962');band(y+2,4,2,'#432637');
        for(let i=-4;i<=4;i++)p(round(i*r*.232)-1,y+4+round(.27*i*i),3,5,'#583249');
      }
      const haze=g.createLinearGradient(0,-95,0,85);
      haze.addColorStop(0,'#2d2850b8');haze.addColorStop(1,'#674c8300');
      p(-mid,-top,w,top+91,haze);
      for(const s of sides){
        for(let y=69;y<=201;y++){
          const x=s*round(radius(y)*.88),b=round(radius(y)*.093);
          p(x-b-2,y,b*2+4,1,ink);p(x-b,y,b*2,1,'#402942');
          p(x,y,b,1,'#895060');p(x+b-1,y,1,1,'#ffac69');
          if(y%13===0)p(x-b,y,b*2,1,ink);
        }
        const x=s*51;
        p(x-11,120,23,3,ink);p(x-11,120,23,1,gold);
        for(let j=-8;j<=8;j++){
          p(x+j,123,1,38-Math.abs(j),Math.abs(j)===8?gold:j<0?'#802039':'#ae2c3b');
          p(x+j,159-Math.abs(j),1,2,gold);
        }
        for(let j=-5;j<=5;j++)for(const d of sides)p(x+d*round((5-Math.abs(j))*.76),138+j,1,2,fire);
        p(x,130,1,17,gold);
      }
      // Arch stones, dark joints, inset brass trim and the keystone.
      for(let y=111;y<=204;y++){
        const dy=Math.max(0,151-y);
        for(const [r,c] of [[40,ink],[38,'#80536a'],[36,'#473449'],[30,ink],[28,'#b55e3c'],[27,gold],[26,ink]]){
          if(dy>r)continue;
          const d=round(Math.sqrt(r*r-dy*dy));p(-d,y,d*2+1,1,c);
        }
        if(y>151&&y%10===0)for(const s of sides)p(s*34-4,y,9,1,ink);
      }
      for(let i=1;i<12;i++){
        const a=i*Math.PI/12;
        for(let r=30;r<39;r++)p(Math.cos(a)*r,151-Math.sin(a)*r,1,1,ink);
      }
      for(let j=-8;j<=8;j++){
        const d=round((8-Math.abs(j))*.8);
        p(-d-1,116+j,d*2+3,1,ink);p(-d,116+j,2*d+1,1,gold);
        if(d>2)p(2-d,116+j,d*2-3,1,'#a12836');
      }
      for(const s of sides){
        p(s*40-4,172,9,26,ink);p(s*40-7,168,15,5,ink);p(s*40-6,169,13,1,gold);
        p(s*40-8,195,17,7,ink);p(s*40-8,195,17,1,'#9b6158');
      }
      p(-mid,202,w,bottom-202,ink);
      for(let j=0;j<7;j++){
        const d=52+j*6;
        p(-d,202+j*4,2*d,3,'#493044');p(-d,202+j*4,2*d,1,'#b26b58');
      }
      for(let y=230;y<bottom;){
        const h=round((y-195)*.14);
        for(let x=-mid-round(rng()*4*h);x<mid;x+=h*4){
          p(x,y,4*h-2,h-1,rng()>.5?'#332438':'#251d34');
          p(x+1,y,h*4-4,1,'#744152');
        }
        y+=h;
      }
      for(const s of sides)for(let j=76;j<mid+30;j+=6+round(rng()*10))
        pine(p,s*j,238,round((j-57)*.56+rng()*36),ink);
    });
    return {sky,keep,mid,top,offset,bottom,width,height};
  }
  function paint(q,sc,art,cls,t,pan,lift,kit){
    const p=brush(q), settle=ease(t/1.53), open=ease((t-.72)/1.07);
    const step=clamp((t-1.28)/2.07), walk=.42*step+.58*step*step;
    const rise=round(92*(1-settle)+lift);
    q.save();
    q.translate(Math.floor(sc.width/2),sc.offset);
    q.drawImage(sc.sky,-sc.mid+round(pan*.42),-sc.top+round(rise*.75));
    q.translate(round(pan),rise);
    q.drawImage(sc.keep,-sc.mid,-sc.top);
    const gap=round(25*open);
    for(let i=0;i<26;i++){
      const y=151-round(Math.sqrt(625-i*i));
      for(const s of sides){
        const x=s*i,j=i-gap;
        if(j<0){
          p(x,y,1,202-y,i<gap*.68?'#ffedab':'#ffb35a');
          continue;
        }
        p(x,y,1,202-y,j%5===0?ink:j%5===1?'#8a483b':'#552936');
        if(!j)p(x,y,1,202-y,gold);
        for(const z of [146,168,190]){
          if(z<y)continue;
          p(x,z,1,4,ink);p(x,z,1,1,'#ae6a46');
          if(j%6===2)p(x,z+2,1,1,gold);
        }
      }
    }
    for(const s of sides){
      const x=s*40;
      glow(q,x,162,28,'#ff7600a6');
      for(let j=-5;j<=5;j++){
        const h=round((6-Math.abs(j))*(2.5+.7*Math.sin(t*16+j*.82+s)));
        p(x+j,168-h,1,h,'#ff6935');p(x+j,168-h*.65,1,h*.65,gold);
        p(x+j,168-h*.36,1,h*.36,'#ffffac');
      }
    }
    if(open){
      q.globalAlpha=open;
      glow(q,0,175,80,'#ff8b28e6');
      for(let y=202;y<sc.bottom;y++){
        const d=round(25+(y-202)*.59);
        p(-d,y,d*2,1,y<230&&y%4===2?'#ffcd72b0':'#ff772b36');
      }
      q.globalAlpha=1;
    }
    if(step>0){
      const foot=round(201+walk*50);
      const x=round(pan*walk*.5+Math.sin(step*Math.PI*8)*1.6);
      q.globalAlpha=ease(step*6);
      for(let i=0;i<sc.bottom-foot;i++)p(x-7-i*.2,foot+i,14+i*.4,1,'#181426c0');
      const frame=art.hero(cls,step<1?'run':'idle',step<1?step*2.04:t,0,kit);
      for(const s of sides)q.drawImage(frame.white,x-32+s,foot-55);
      q.drawImage(frame.c,x-32,foot-54);
      q.globalAlpha=1;
    }
    for(let n=0;n<62;n++){
      const z=1+n%3,x=((n*103)%283)-141+round(Math.sin(n+t)*8+pan*z*.65);
      const y=round(304-(t*(13+5*z)+n*39)%330);
      p(x,y,z===3?2:1,z,n%2?'#ffae46':'#ffe699');
    }
    q.restore();
    const fade=1-ease(t/.28)+ease((t-3.78)/.48);
    if(fade){q.globalAlpha=fade;p(0,0,sc.width,sc.height,ink);q.globalAlpha=1;}
  }

  function play(root,art,cls,kit){
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return Promise.resolve();
    return new Promise(resolve=>{
      const layer=document.createElement('div');
      layer.id='owEntrance';
      layer.innerHTML='<canvas aria-label="Герой выходит за ворота Башни"></canvas><div>Удерживай, чтобы ускорить</div><button type="button">Пропустить »</button>';
      const canvas=layer.firstChild,button=layer.lastChild;
      const q=canvas.getContext('2d',{alpha:false});
      let sc,raf,t=0,last,pan=0,lift=0,tx=0,ty=0,held=false,finished=false;
      function finish(){
        if(finished)return;
        finished=true;cancelAnimationFrame(raf);
        document.removeEventListener('keydown',key,true);
        layer.remove();resolve();
      }
      function key(e){
        e.stopImmediatePropagation();
        if(['Escape','Space','Enter'].includes(e.code)){e.preventDefault();finish();}
      }
      function point(e){
        tx=16*(.5-e.clientX/innerWidth);
        ty=12*(.5-e.clientY/innerHeight);
      }
      function frame(now){
        try{
          if(!layer.isConnected)return finish();
          const dt=last==null?0:Math.min(.1,(now-last)/1000);
          const before=t;
          t+=dt*(held?2.75:1);last=now;
          if(before<.72&&t>=.72)art.play?.('gateOpen');
          if(t>=4.26)return finish();
          EmberPixels.viewport(canvas);
          if(!sc||sc.width!==canvas.width||sc.height!==canvas.height){
            sc=landscape(canvas.width,canvas.height,art);
          }
          pan+=(tx-pan)*.12;lift+=(ty-lift)*.12;
          paint(q,sc,art,cls,t,pan,lift,kit);
          layer.style.setProperty('--progress',t/4.26);
          raf=requestAnimationFrame(frame);
        }catch(e){console.warn('Entrance skipped',e);finish();}
      }
      canvas.onpointermove=point;
      canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);held=true;point(e);};
      canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=()=>{held=false;tx=ty=0;};
      button.onclick=finish;
      layer.skip=finish;
      root.appendChild(layer);
      document.addEventListener('keydown',key,true);
      button.focus({preventScroll:true});
      raf=requestAnimationFrame(frame);
    });
  }
  play.preview=(canvas,art,cls,banner=false)=>{
    const unit=EmberPixels.unit();
    canvas.width=banner?Math.ceil(canvas.parentElement.clientWidth/unit):Math.max(1,Math.floor((canvas.parentElement.clientWidth-38)/unit));
    canvas.height=banner?Math.max(1,Math.ceil((canvas.parentElement.clientHeight-42)/unit)):100;
    canvas.style.width=canvas.width*unit+'px';
    const q=canvas.getContext('2d');q.imageSmoothingEnabled=false;
    paint(q,landscape(canvas.width,canvas.height,art),art,cls,2.52,0,0);
  };
  return play;
})();
