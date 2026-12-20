// The sprites use the same 64x60 grid and 32x54 anchor as the heroes.
// The server supplies frozen shapes and the instant of impact, also for spectators.
window.WorldLords=(()=>{
  const atlas=new Image();
  atlas.src='a/heroes/lords.png?v=457';
  const colors=['#ffc66b','#91ecff','#ff7ba6','#8bff94','#ff8449','#ffe45d','#5affd2','#cb8dff','#ffeab7'];
  const notes=[110,523,293,146,82,220,392,123,329];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const tau=Math.PI*2;
  const round=Math.round;
  function paint(g,x,y,w,h,c){g.fillStyle=c;g.fillRect(round(x),round(y),w,h);}
  function line(g,x,y,u,v,c,n=1){
    const steps=Math.ceil(Math.max(Math.abs(x-u),Math.abs(y-v),1));
    g.fillStyle=c;
    for(let i=0;i<=steps;i++)g.fillRect(round(x+(u-x)*i/steps),round(y+(v-y)*i/steps),n,n);
  }
  function circle(g,x,y,r,c,n=1,skip=0){
    const steps=Math.max(16,Math.ceil(r*tau));
    g.fillStyle=c;
    for(let i=0;i<steps;i++){
      if(skip&&i%skip<skip/2)continue;
      const a=i/steps*tau;
      g.fillRect(round(x+Math.cos(a)*r),round(y+Math.sin(a)*r),n,n);
    }
  }
  function star(g,x,y,r,c){
    paint(g,x-r,y,2*r+1,1,c);paint(g,x,y-r,1,2*r+1,c);paint(g,x-1,y-1,3,3,'#fff5ce');
  }
  function ray(g,x,y,a,start,end,c,n=1){
    const u=Math.cos(a),v=Math.sin(a);
    line(g,x+u*start,y+v*start,x+u*end,y+v*end,c,n);
  }
  function contains([kind,x,y,a,b,w],p){
    if(kind==='beam'){
      const u=a-x,v=b-y;
      const t=Math.max(0,Math.min(1,((p.x-x)*u+(p.y-y)*v)/(u*u+v*v)));
      return Math.hypot(p.x-x-t*u,p.y-y-t*v)<=w;
    }
    const d=Math.hypot(p.x-x,p.y-y);
    return kind==='disk'?d<=a:d>=a&&d<=b;
  }
  // Rasterize each shared cast once. Run-lengths are merged across overlapping
  // shapes so crossings don't turn opaque or imply multiple damage ticks.
  let mask,last;
  function raster(spell,m){
    if(last===spell.start)return mask;
    last=spell.start;
    const c=document.createElement('canvas'),size=416,ox=round(m.x)-208,oy=round(m.y)-208;
    c.width=c.height=size;
    const g=c.getContext('2d'),spans=Array.from({length:size},()=>[]);
    for(const zone of spell.zones){
      const [kind,x,y,a,b,w]=zone;
      function disk(u,v,r,inner=0){
        for(let j=-r;j<=r;j++){
          const row=spans[v-oy+j];if(!row)continue;
          const h=Math.floor(Math.sqrt(r*r-j*j)),k=u-ox;
          if(Math.abs(j)<inner){
            const d=Math.ceil(Math.sqrt(inner*inner-j*j));
            row.push([k-h,k-d],[k+d,k+h]);
          }else row.push([k-h,k+h]);
        }
      }
      if(kind==='beam'){
        // A capsule cuts one interval per scanline. Test its endpoints using
        // the same projection as the HUD instead of rounding intermediate disks.
        const lo=Math.min(x,a),hi=Math.max(x,a),p={x:0,y:0};
        for(let j=Math.min(y,b)-w;j<=Math.max(y,b)+w;j++){
          const row=spans[j-oy];if(!row)continue;
          let l=lo-w,r=hi+w;
          if(y!==b){
            const center=x+(a-x)*(j-y)/(b-y);
            const reach=w*Math.hypot(a-x,b-y)/Math.abs(b-y);
            l=Math.max(l,Math.floor(center-reach));
            r=Math.min(r,Math.ceil(center+reach));
          }
          p.y=j;
          while(l<=r){p.x=l;if(contains(zone,p))break;l++;}
          while(l<=r){p.x=r;if(contains(zone,p))break;r--;}
          if(l<=r)row.push([l-ox,r-ox]);
        }
      }else if(kind==='ring')disk(x,y,b,a);
      else disk(x,y,a);
    }
    const pixels=g.createImageData(size,size),data=pixels.data;
    const fill=(i,r,v,b,a)=>{data[i]=r;data[i+1]=v;data[i+2]=b;data[i+3]=a;};
    for(let j=0;j<size;j++){
      const row=spans[j].sort((a,b)=>a[0]-b[0]);let end=-1;
      for(const [a,b] of row){
        for(let i=Math.max(0,a,end+1);i<=b&&i<size;i++)
          fill((j*size+i)*4,240,46,74,(i+j)%9<2?150:84);
        end=Math.max(end,b);
      }
    }
    for(let i=size*4;i<data.length-size*4;i+=4){
      if(data[i+3]&&(!data[i-1]||!data[i+7]||!data[i-size*4+3]||!data[i+size*4+3]))fill(i,255,190,126,255);
    }
    g.putImageData(pixels,0,0);
    return mask={c,ox,oy};
  }
  function ground(g,m,now){
    const s=m.spell,b=m.bio,x=round(m.x),y=round(m.y),color=colors[b];
    if(!s)return;
    const age=now-s.at,p=Math.max(0,Math.min(1,1+age/(s.at-s.start)));
    if(age>.72)return;
    const {c,ox,oy}=raster(s,m);
    g.save();
    g.globalAlpha=age>0?Math.max(0,1-age/.72):.8+.2*p;
    g.drawImage(c,ox,oy);
    if(b===7&&s.sig){
      circle(g,x,y,29,color,1,5);
      for(let i=0;i<14;i++)ray(g,x,y,i*tau/14,17,23,'#bc7cfa');
    }
    for(const [kind,u,v,a,z,w] of s.zones){
      if(kind==='beam'){
        const t=Math.min(p*1.35,1);
        line(g,u,v,u+(a-u)*t,v+(z-v)*t,color,age<0?1:3);
        if(age>=0){
          line(g,u,v,a,z,'#fffbea',2);
          for(let i=0;i<14;i++){
            const t=i/14,h=12*Math.sin(Math.PI*age/.73+i*.1);
            const sx=u+(a-u)*t,sy=v+(z-v)*t;
            if(b===0){
              line(g,sx,sy,sx+3,sy-h-6,'#543039',4);
              line(g,sx+1,sy,sx+4,sy-h-8,'#feb94c',2);
            }else if(b===1){
              line(g,sx-4,sy,sx,sy-h-10,'#7cceff',3);line(g,sx,sy-h-10,sx+3,sy,'#efffff',2);
            }else if(b===6){
              circle(g,sx,sy-h,4,'#9bfff2',2);
            }else star(g,sx,sy-h,3,color);
          }
        }
      }else{
        const r=kind==='disk'?a:z;
        circle(g,u,v,Math.max(1,round(r*(age<0?p:1-age*.46))),color,1,age<0?6:0);
        if(kind==='ring')circle(g,u,v,a-2,'#83ffdd');
        if(b===1)for(let i=0;i<12;i++)ray(g,u,v,i*tau/12,a-9,a-3,'#e7ffff',2);
        if(age>=0){
          const n=Math.max(9,Math.ceil(r*.55));
          for(let i=0;i<n;i++){
            const t=i*tau/n,rad=r*(.74+.26*Math.cos(i*13+age*7)),
              a=u+Math.cos(t)*rad,d=v+Math.sin(t)*rad;
            const h=round((7+Math.sin(17*i)*4+r*.2)*Math.sin(age*4.3));
            if(b===0||b===4||b===5){
              line(g,a,d,a+2,d-h,color,3);
              line(g,a,d,a-1,d-h*.7,'#fff6b8',1);
            }else if(b===3||b===6){
              circle(g,a,d-h,3+i%4,color,1);paint(g,a-1,d-h-2,2,1,'#ffffff');
            }else star(g,a,d-h,2,color);
          }
        }
      }
    }
    g.restore();
  }

  function crest(g,b,x,y,t,s,age){
    const c=colors[b],p=Math.min(1,1+age/(s.at-s.start));
    // Foreground emblems are always above the caster. Keep the floor legible.
    if(age>.38)return;
    const h=y-25;
    if(b===0){
      for(let i=0;i<6;i++){
        const a=t+i*tau/6;
        ray(g,x,h,a,24,33,'#f8ae52',2);ray(g,x,h,a+.12,26,30,'#b4e970',2);
      }
    }else if(b===1){
      circle(g,x,h,28,c,1,7);
      for(let j=0;j<12;j++)ray(g,x,h,j*tau/12,29,33,'#e1fbff',1);
      ray(g,x,h,p*tau-Math.PI/2,0,27,'#fbd678',2);
      ray(g,x,h,p*Math.PI-Math.PI/2,0,16,'#fbd678',2);
    }else if(b===2){
      for(const d of [-1,1]){
        const a=x+d*(24+Math.round(7*p)),k=h+6-Math.round(13*p);
        line(g,a,k+12,a,k-35,'#63102d',5);
        line(g,a+1,k+7,a+1,k-36,'#ff496a',3);line(g,a+1,k,a+1,k-36,'#fffada');
        line(g,a-5,k+1,a+8,k+1,'#ffcf6a',2);
        for(let i=0;i<8;i++){
          const q=(t*.9+i*.23)%1;
          paint(g,a+Math.cos(i+t*2)*9,k+8-42*q,2,3,'#ff6195');
        }
      }
    }else if(b===3||b===6){
      for(let j=0;j<12;j++){
        const a=j*tau/12+t*.9,r=4+round(2*Math.sin(t*5+j));
        const u=x+35*Math.cos(a),v=h+26*Math.sin(a);
        circle(g,u,v,r,c);paint(g,u-r/2,v-r/2,2,1,'#ffffff');
      }
    }else if(b===4){
      const [,u,v]=s.zones[0];
      const px=u+35*(1-p),py=v-35-55*(1-p);
      for(let j=0;j<13;j++){
        const dx=round(Math.cos(j*2.7)*12);
        line(g,px+dx,py,px+dx+6,py-18-Math.cos(t*11+j)*10,'#f85a28',3);
      }
      for(let j=0;j<12;j++)circle(g,px,py,1+j,j>8?'#ff8a24':'#ffef76',2);
    }else if(b===5){
      for(let j=0;j<4;j++){
        const side=j%2?1:-1,base=x+side*(21+9*Math.sin(t*13+j));
        for(let i=0;i<5;i++){
          const dx=Math.cos(i*4+Math.floor(t*13)+j)*7;
          line(g,base+dx,y-13*i,base-dx,y-13*(i+1),'#fff4a8');
        }
      }
    }else if(b===7){
      for(let i=0;i<8;i++){
        const a=i*tau/8+t*.22;
        const u=round(x+65*Math.cos(a)),v=round(y+63*Math.sin(a));
        for(let j=-5;j<=5;j++){
          const w=12-2*Math.abs(j);
          paint(g,u-w,v+j,2*w+1,1,Math.abs(j)===5?c:'#291334');
          paint(g,u-w,v+j,2,1,c);paint(g,u+w,v+j,2,1,c);
        }
        circle(g,u,v,3,'#ff7cce',2);paint(g,u,v-2,1,6,'#ffe9fe');
      }
    }else{
      for(let j=0;j<9;j++){
        const a=j*tau/9+t*.5,d=a+4*tau/9;
        const u=x+40*Math.cos(a),v=h+40*Math.sin(a);
        line(g,u,v,x+40*Math.cos(d),h+40*Math.sin(d),'#ffe79972');
        star(g,u,v,4,'#ffe783');
      }
    }
  }
  function sprite(g,m,t,x,y,flash){
    const b=m.bio,c=colors[b],s=m.spell,age=s?t-s.at:9;
    const phase=reduced.matches?0:t;
    const frame=age<0?4+(age>-.62?1:0):age<.45?6:age<.82?7:Math.floor(phase*4)%4;
    if(s?.sig)crest(g,b,x,y,phase,s,age);
    if(m.rage||age<0){
      const size=m.rage?31:24;
      for(let i=0;i<19;i++){
        const a=tau*i/19,k=(phase*1.4+i*.39)%1;
        const u=x+Math.cos(a)*size,v=y+Math.sin(a)*8;
        if(b===5&&s?.sig){
          line(g,u,v,u+Math.sin(a)*6,v-8-42*k,'#ffb93488',3);
          line(g,u,v,u+Math.sin(a)*5,v-32*k,'#fffcb7',1);
        }else paint(g,u,v-k*38,2,3,c);
      }
    }
    if(s&&age>=0&&age<.5){
      if(b===2||b===7){
        for(let i=0;i<3;i++){
          const a=phase*5+i*2.1;
          for(let j=0;j<90;j++){
            const r=32+age*35+j*.13;
            paint(g,x+Math.cos(a+j/52)*r,y-20+Math.sin(a+j/52)*r*.55,2,2,j<75?c:'#ffffff');
          }
        }
      }
      if(b===4&&s.sig){
        const [,tx,ty]=s.zones[0];
        for(let i=0;i<10;i++)line(g,tx+i-6,ty,tx+35+i-6,ty-96,i%2?c:'#ffaa43',2);
      }
    }
    if(flash)g.filter='brightness(2)';
    g.drawImage(atlas,64*frame,60*b,64,60,x-32,y-54,64,60);
    g.filter='none';
    if(age<0){
      const n=1+age/(s.at-s.start);
      for(let i=0;i<6;i++)star(g,x+(39-n*15)*Math.cos(phase*3+i*1.047),y-23+(32-n*13)*Math.sin(phase*3+i*1.047),2,c);
    }
  }

  // Short original motifs, emitted once per cast through the game's FX bus.
  function sound(fx,b,event){
    if(!fx.on||!fx.ctx||document.hidden||fx.away||!fx.ok('lord-'+event))return;
    const f=notes[b];
    if(event==='impact'){
      const boom=[155,670,1930,310,175,288,840,2350,1500][b];
      fx.noise(.38,.16,0,boom);
      fx.tone(88+b*4,.42,'triangle',.135,-67);
      if(b===2||b===7)for(let i=0;i<3;i++)fx.tone(1420+i*200,.21,'sine',.032,-1070,.072*i);
      if(b===1||b===8)for(let i=1;i<=4;i++)fx.tone(f*i,.9,'sine',.052/i,1,.04*i);
      if(b===3||b===6)for(let i=0;i<5;i++)fx.tone(f*(1+i*.36),.24,'sine',.041,215,.048*i);
      if(b===0||b===4||b===5)for(let i=0;i<3;i++)fx.noise(.31,.17,.09*i,210+156*i);
      return;
    }
    const pattern=[[0,7,3],[12,7,0],[0,1,7],[0,-5,2],[0,0,-12],[0,4,7],[7,2,9],[0,6,-1],[0,7,12]][b];
    if(event==='rage')pattern.concat([12,19]).forEach((n,i)=>fx.tone(f*2**(n/12),.52,'triangle',.052,0,.082*i));
    else pattern.forEach((n,i)=>fx.tone(f*2**(n/12),.52,b%2?'sine':'triangle',.065,0,.155*i));
    fx.tone(f*.5,.8,'sine',.053,f*.38);
  }
  let heard='',sounded='';
  function hud(el,m,now,hero,play){
    el.hidden=!m;
    if(!m){heard=sounded='';return;}
    const s=m.spell,b=m.bio,danger=s?.zones.some(z=>contains(z,hero));
    el.style.setProperty('--tint',colors[b]);
    const [title,bar,help]=el.children;
    const label=m.title+(m.rage?' · II':'')+'   '+Math.ceil(100*m.hp/m.maximum)+'%';
    if(title.textContent!==label)title.textContent=label;
    bar.style.setProperty('--hp',(100*m.hp/m.maximum)+'%');
    const age=s?now-s.at:9;
    const line=age<.62?s.title+' · '+(age<0?(-age).toFixed(1)+' с':'удар')+'\n'+s.hint:
      m.mine?m.fighters+' бойц. · твой урон '+m.mine:
      'Подойди и атакуй · уклоняйся от меток\nПроход получит автор последнего удара и его клан';
    if(help.textContent!==line)help.textContent=line;
    help.className=age<0?(danger?'danger':'clear'):'';
    if(age<0&&heard!==s.start){
      heard=s.start;play(b,s.charged&&s.sig?'rage':'wind');
    }
    if(age>=0&&age<.42&&sounded!==s.start){
      sounded=s.start;play(b,'impact');
    }
  }
  function portrait(i){
    const c=document.createElement('canvas');c.width=64;c.height=60;
    c.getContext('2d').drawImage(atlas,0,i*60,64,60,0,0,64,60);
    return c.toDataURL();
  }
  return {ready:()=>atlas.decode(),ground,sprite,hud,sound,portrait,contains};
})();
