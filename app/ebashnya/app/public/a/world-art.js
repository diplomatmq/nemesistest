// One logical pixel occupies an integer number of device pixels in both modes.
window.EmberPixels = (() => {
  const dpr=()=>window.devicePixelRatio||1;
  const fit=maxScale=>Math.max(1,Math.floor(maxScale*dpr()+1e-5))/dpr();
  let room;
  function tower(maxScale){
    const scale=fit(maxScale);
    room={w:innerWidth,h:innerHeight,dpr:dpr(),unit:scale};
    return scale;
  }
  function unit(){
    return room&&room.w===innerWidth&&room.h===innerHeight&&room.dpr===dpr()
      ?room.unit:fit(Math.min(6,innerWidth/164,innerHeight/300));
  }
  function viewport(canvas,container=null){
    const zoom=unit();
    const w=Math.ceil((container?.clientWidth||innerWidth)/zoom),h=Math.ceil((container?.clientHeight||innerHeight)/zoom);
    if(canvas.width!==w||canvas.height!==h||canvas.dataset.pixel!==String(zoom)){
      canvas.width=w;canvas.height=h;
      canvas.style.width=w*zoom+'px';canvas.style.height=h*zoom+'px';
      canvas.dataset.pixel=zoom;
      canvas.getContext('2d').imageSmoothingEnabled=false;
    }
    return zoom;
  }
  function arena(V){
    const cv=V.cv;
    viewport(cv,cv.parentElement);
    V.dpr=cv.width/cv.getBoundingClientRect().width;
    V.q=cv.getContext('2d');
    V.q.imageSmoothingEnabled=false;
  }
  // Sample the original title and its poster on the game grid. Never scale the UI text.
  function title(canvas,active){
    let time=-1,previous;
    function render(){
      if(!active())return;
      const video=document.getElementById('tvid'),poster=document.getElementById('tpost');
      const src=video?.videoWidth&&video.readyState>=2?video:poster;
      if(src&&(src.videoWidth||src.naturalWidth)){
        const key=[canvas.parentElement.clientWidth,canvas.parentElement.clientHeight,unit()].join('/');
        if(previous!==key||time!==src.currentTime){
          viewport(canvas,canvas.parentElement);
          const w=canvas.width,h=canvas.height,g=canvas.getContext('2d');
          const ratio=(src.videoWidth||src.naturalWidth)/(src.videoHeight||src.naturalHeight);
          const dw=Math.min(w,Math.round(h*ratio)),dh=Math.round(dw/ratio);
          g.fillStyle='#100c19';g.fillRect(0,0,w,h);
          g.drawImage(src,Math.floor((w-dw)/2),0,dw,dh);
          canvas.hidden=false;canvas.parentElement.classList.add('pixelTitle');
          previous=key;time=src.currentTime;
        }
      }
      requestAnimationFrame(render);
    }
    requestAnimationFrame(render);
  }
  return {tower,fit,unit,viewport,arena,title};
})();

// The same logical pixel and foot anchor as the tower's massacre arena.
window.worldLand = function(map, art) {
  const c=document.createElement('canvas'), q=c.getContext('2d'), R=art.rng(map.seed);
  const biome=map.biome,home=map.hub;
  const [shades,tree,glint]=[
    ['254238 30583e 3d6745','5c3029 a44826 d56a2e f39b3d ffce61','ffbd57'],
    ['839aaa 98b6cc b3cdda','1e394b 325b69 549390 99c6ca eff7ff','f9ffff'],
    ['453355 594267 674d72','392542 713764 9d4881 d878aa ffa3b5','ff9cba'],
    ['17343a 204343 30534a','112b37 17524a 347659 70ae62 a9da82','81ffcf'],
    ['281d2c 392633 47303a','201b31 473046 783845 ce4931 ff8f2f','ff7f29'],
    ['916044 b98453 d39d5c','423133 534c39 748338 a0ac4c e8cc65','ffe49c'],
    ['183854 23556a 2b6b78','133850 14616b 208a80 45bc96 92eec5','8bffed'],
    ['211d36 2b2543 3b2b55','1a172e 38244b 623682 955ac3 e28efa','cd87fc'],
    ['554e73 73678b 8b81a2','303455 45517c 747ead b7c7ea fff6d2','ffec94']
  ].map(([s,t,g])=>[s.split(' ').map(v=>'#'+v),t.split(' ').map(v=>'#'+v),'#'+g])[biome];
  c.width=map.width;c.height=map.height;q.imageSmoothingEnabled=false;
  const ink='#161426',rock='#67627a',light='#9690a1',gold='#f5c46b',wood='#704334';
  const p=(x,y,w,h,color)=>{if(w>0&&h>0){q.fillStyle=color;q.fillRect(Math.floor(x),Math.floor(y),Math.floor(w),Math.floor(h));}};
  const pick=a=>a[Math.floor(R()*a.length)],rand=n=>Math.floor(R()*n);
  function oval(x,y,w,h,k){
    for(let i=-h;i<=h;i++){
      const n=Math.round(w*Math.sqrt(1-i*i/(h+.35)**2));p(x-n,y+i,n*2+1,1,k);
    }
  }
  function halo(x,y,r,color){
    for(let d=r;d>2;d-=4)oval(x,y,d,d,color);
  }
  function line(x,y,u,v,color,w=1){
    const n=Math.max(Math.abs(x-u),Math.abs(y-v),1);
    for(let j=0;j<=n;j++)p(Math.round(x+(u-x)*j/n),Math.round(y+(v-y)*j/n),w,w,color);
  }
  function lamp(x,y){
    oval(x,y,6,2,'#14152188');p(x-2,y-18,5,19,ink);p(x-1,y-16,2,16,'#a86a41');
    p(x-5,y-24,11,11,ink);p(x-3,y-26,7,3,ink);p(x-1,y-28,3,3,gold);
    p(x-4,y-23,9,1,'#bc8651');p(x-3,y-21,7,6,'#dd6130');p(x-2,y-21,5,5,'#ffb63d');
    p(x-1,y-20,3,4,'#fff5b0');halo(x,y-18,22,'#ff98250c');
  }
  function pot(x,y){
    p(x-5,y-8,11,8,ink);p(x-4,y-7,9,5,'#ab5032');p(x-3,y-7,2,5,'#e18a4a');
    p(x-6,y-9,13,3,ink);p(x-5,y-9,11,2,'#ed9357');
    for(let i=-5;i<6;i+=2){
      const h=3+rand(6);p(x+i,y-9-h,2,h,'#376b44');p(x+i-1,y-9-h,3,2,'#8dc35a');
      if(i%3)p(x+i,y-10-h,2,2,pick([gold,'#ff9288','#fff3ad']));
    }
  }
  function boards(x,y,w,h){
    p(x,y,w,h,ink);
    for(let j=1;j<h-3;j+=6)for(let i=1;i<w-3;){
      const n=Math.min(13+rand(20),w-i-1);
      p(x+i,y+j,n,5,pick(['#623c37','#784a3c','#704339']));p(x+i,y+j,n,1,'#915742');
      p(x+i+1,y+j+2,1,1,'#432d32');i+=n+1;
    }
  }
  if(map.interior){
    const fire=map.places[1][2]==='artisan';
    p(0,0,c.width,c.height,'#100d1c');
    p(384,245,192,174,'#38233a');boards(392,290,176,121);
    for(let j=250;j<298;j+=6)for(let i=392;i<565;i+=12){
      p(i,j,11,5,pick(['#40334b','#524158','#493950']));p(i,j,11,1,'#6c5264');
    }
    for(const i of [387,446,507,564]){
      p(i,246,9,54,ink);p(i+2,247,5,52,wood);p(i+2,248,2,51,'#aa6340');
      p(i-1,291,11,5,ink);p(i,292,9,2,rock);
    }
    for(const a of [398,517]){
      p(a,255,41,38,ink);
      for(let j=256;j<291;j+=12){
        for(let i=a+2;i<a+37;i+=5){
          const h=5+rand(5);p(i,j+10-h,4,h,pick(['#438584','#ad5340','#67608f','#cd9955']));p(i,j+8,4,1,gold);
        }
        p(a,j+10,41,2,wood);
      }
    }
    p(458,255,44,44,ink);p(461,258,38,38,fire?'#8f3227':'#407c9a');
    if(fire){
      for(let x=463;x<495;x+=3){const h=rand(17)+11;p(x,295-h,4,h,'#ed5823');p(x,304-h,3,h-9,'#ffbb36');}
      halo(480,288,32,'#ff902415');
    }else{p(462,259,36,14,'#89dacf');p(478,256,4,41,wood);p(460,275,40,4,wood);}
    for(const [x,y,w,h,k] of map.blocks)if(k==='bench'){
      boards(x,y,w,h);p(x,y+h-5,w,5,ink);p(x+1,y+h-5,w-2,2,'#e69b5a');
      if(!fire)pot(x+12,y+16);
      for(let i=0;i<5;i++){
        const a=x+4+rand(w-10),b=y+5+rand(h-12);
        p(a,b,6,7,ink);p(a+1,b+1,4,5,pick(['#458884','#dd5565','#8875bf']));p(a+2,b-2,2,3,gold);p(a+1,b+2,2,2,'#fee4c0');
      }
    }
    p(453,341,54,68,ink);p(455,343,50,64,fire?'#853844':'#18645a');
    for(let j=0;j<16;j++){p(458,344+4*j,2,3,gold);p(500,344+4*j,2,3,gold);}
    for(let i=0;i<3;i++){const n=14-i*5;for(const dx of [-1,1])for(const dy of [-1,1])line(480+dx*n,375,480,375+dy*n,gold);}
    if(fire){p(409,307,22,6,ink);p(414,311,12,8,rock);p(410,319,20,3,light);p(409,307,22,2,'#c5c6cf');}
    lamp(441,336);lamp(518,336);boards(466,408,28,12);
    return c;
  }
  // Paint in continuous world space so the grass and the road meet at the seam.
  const X=map.i*c.width,Y=map.j*c.height,ice=biome===1,hot=biome===4;
  const dry=hot||biome===5||biome===7;
  const field=[
    ['#214939','#28533c','#315e40','#427048','#66954f'],
    ['#829fb8','#96b4ca','#aac6d6','#c3dbe3','#e5f6f7'],
    ['#46344f','#513e5b','#604868','#765570','#b57990'],
    ['#163539','#1b403e','#254a43','#395e48','#5e8853'],
    ['#271f30','#302335','#3e2937','#53323b','#925046'],
    ['#a36b47','#bc844f','#cf9759','#dda962','#f6ca7e'],
    ['#163a51','#1e4a5b','#225969','#2d706e','#52a289'],
    ['#221c35','#2b2340','#362b4d','#473057','#774a8d'],
    ['#554e70','#675f80','#766d8f','#8a81a0','#beb8cb']
  ][biome];
  // The settlement road bends north of the pond and east of the old wall.
  const bend=(x,lo,hi,r)=>{
    const t=Math.max(0,1-Math.max(lo-x,x-hi,0)/r);
    return home?t*t*(3-2*t):0;
  };
  const roadY=x=>350+8*Math.sin(x*Math.PI/160)-27*bend(x,217,305,68);
  const roadX=y=>478+8*Math.sin(y*Math.PI/120)+68*bend(y,522,585,94);
  function trail(x,y){
    return Math.min(Math.abs(y-roadY(x))-13,Math.abs(x-roadX(y))-11,
      home?46*(Math.hypot((x-480)/90,(y-335)/46)-1):100,
      home&&y>265&&y<350?Math.min(Math.abs(x-379),Math.abs(x-581))-10:100);
  }
  p(0,0,c.width,c.height,field[2]);
  for(let y=0;y<c.height;y+=5)for(let x=0;x<c.width;x+=6){
    const u=X+x,v=Y+y;
    const t=Math.sin(u/53+Math.cos(v/26))+Math.cos(v/39)+Math.cos((u-v)/25)*.47+R()*.38;
    if(t<-.54||t>1.3){
      const tone=field[t<-.54?1:3];
      p(x,y,6,5,tone);
      if(R()<.26)p(x-2,y+rand(4),10,1+rand(3),tone);
    }
  }
  function tuft(x,y,k){
    p(x-3,y,7,1,field[0]);p(x-1,y-2,2,3,k);p(x+1,y-3,1,2,k);
    p(x-2,y-1,2,1,k);p(x-3,y-2,1,1,k);p(x+1,y-1,2,1,k);p(x+3,y-2,1,1,k);
  }
  for(let j=0;j<390;j++){
    const a=rand(960),b=rand(720),bloom=!dry&&!ice&&R()<.22;
    const tone=pick([field[1],field[3],field[4]]),bud=pick([glint,tree[3],'#ff906e','#baa3fa']);
    const size=5+rand(7);
    for(let i=0;i<size;i++){
      const x=a+rand(29)-14,y=b+rand(16)-8;
      if(trail(x,y)<2)continue;
      if(bloom&&i%2===0){
        p(x-1,y,3,1,field[0]);p(x,y-2,1,2,field[4]);p(x-1,y-3,3,2,bud);p(x,y-4,1,2,bud);p(x,y-3,1,1,'#fff0bd');
      }else if(!dry&&i%3===0)tuft(x,y,tone);
      else{const n=rand(5)+2;p(x,y,n,1,field[1]);p(x+1,y-1,n-1,1,tone);}
    }
  }
  const clay=ice?['#687d95','#8592a0','#a2adba','#c5cfd4']:hot||biome===7?
    ['#332238','#533443','#744653','#905359']:['#664639','#875840','#a2704a','#c99761'];
  for(let j=0;j<720;j+=4)for(let i=0;i<960;i+=6){
    const x=i+(j%8?3:0),d=trail(x,j);
    if(d>7||d>1+rand(6))continue;
    if(d>1){p(x,j,2+rand(3),1,pick(clay));continue;}
    p(x-1,j-1,8,6,clay[1]);p(x,j,6,4,d<0?clay[2]:clay[1]);
  }
  for(let j=0;j<720;j+=5)for(let i=0;i<960;i+=9){
    const x=i+(j%2)*4,edge=trail(x,j);
    if(edge>-3||R()<.1)continue;
    const n=4+rand(5),v=j-1+rand(3);
    p(x,v,n,3,clay[1]);p(x+1,v+3,n-2,1,clay[0]);
    p(x+1,v,n-2,2,clay[2]);p(x+1,v,n-3,1,clay[3]);
  }
  if(home){
    for(const [r,k] of [[27,ink],[26,'#c9955c'],[24,'#684549'],[22,'#967565'],[20,'#675568'],[18,'#3c3449'],[12,'#534960']])oval(480,347,r,Math.floor(r*.72),k);
    for(let i=0;i<8;i++){
      const t=i*Math.PI/4,u=Math.round(480+Math.sin(t)*21),v=Math.round(347+Math.cos(t)*15);
      line(480,347,u,v,'#da9e56');p(u-1,v-1,3,3,gold);p(u,v,1,1,'#fff4bd');
    }
    for(const a of [379,581]){lamp(a-18,322);pot(a+15,303);pot(a+29,307);}
    lamp(444,367);lamp(511,313);
    for(const x of [399,546]){
      p(x,378,35,3,ink);p(x,378,35,1,'#c68753');
      for(let a=0;a<=33;a+=11){p(x+a,373,4,11,ink);p(x+a+1,374,2,9,wood);p(x+a,373,4,2,gold);}
    }
  }
  for(let i=0;i<6;i++){const x=62+i*161;if(!home||Math.abs(x-480)>145)lamp(x,Math.round(roadY(x))-18);}
  // Pixel polygons with a single stepped edge. No vector antialiasing.
  function face(color,...points){
    let top=Infinity,bottom=-Infinity;
    for(let i=1;i<points.length;i+=2){
      top=Math.min(top,points[i]);bottom=Math.max(bottom,points[i]);
    }
    const cut=[];
    for(let y=Math.floor(top);y<bottom;y++){
      cut.length=0;
      for(let i=0,u=points.length-2;i<points.length;u=i,i+=2){
        const a=points[u+1],b=points[i+1];
        if((a>y+.5)!==(b>y+.5))cut.push(Math.round(points[u]+(points[i]-points[u])*(y+.5-a)/(b-a)));
      }
      cut.sort((a,b)=>a-b);
      for(let i=1;i<cut.length;i+=2)p(cut[i-1],y,cut[i]-cut[i-1],1,color);
    }
  }
  const basalt=['#282334','#433347','#644055','#8e5963','#bd7968'];
  const granite=ice?['#33475d','#49617d','#648397','#c2e0eb','#f5ffff']:
    biome===5?['#663839','#9e5541','#c47846','#e8a05b','#ffcf80']:
    dry?basalt:['#312d43','#47465a','#676676','#969390','#bcb7a1'];
  function stone(x,y,w,h){
    const [rim,shade,slate,top,sun]=granite;
    const a=x+Math.floor(w*(.24+R()*.23)),b=x+w-3-rand(Math.max(1,w>>2));
    const r=x+w,t=y+Math.max(2,Math.floor(h*(.26+R()*.25))),base=y+h;
    const mid=Math.floor((a+b)/2)+rand(3)-1;
    oval(x+(w>>1)+1,base-1,(w>>1)+2,2,'#12162c66');
    face(rim,x,base-2,x+1,t+1,a,y,b,y+1,r,t,r-1,base-1,mid,base+1,x+2,base);
    face(shade,x+1,base-2,x+2,t+1,a,y+1,b,y+2,r-1,t+1,r-2,base-2,mid,base,x+3,base-1);
    face(slate,x+1,base-3,x+2,t,a,y+1,b,y+2,mid+1,t,mid-1,base-2,x+4,base-2);
    face(top,x+2,t+1,a,y+1,b,y+2,mid,t+1,a,t);
    p(a,y+1,Math.max(2,b-a-1),1,sun);p(x+2,t+1,2,1,top);
    if(w>12){
      line(mid,t+1,mid-2,base-3,shade);
      p(r-5,t+2,3,1,slate);p(mid+2,base-2,4,1,rim);
      if(!dry&&!ice&&R()<.68){
        p(x+2,t,5,2,field[3]);p(x+3,t-1,3,1,field[4]);p(x+2,t+2,2,2,field[2]);
      }
      if(!dry&&R()<.6)tuft(x+w-3,base,field[4]);
      for(let i=0;i<2;i++){
        const u=(i?r:x)-rand(3),v=base-rand(3);
        p(u-1,v,4,2,rim);p(u,v-1,2,2,slate);p(u,v-1,1,1,top);
      }
    }
  }
  // Each stamp is a small overlapping bough. The broken rim and shadow
  // pockets stay aligned with the upper-left light across every palette.
  const leaves=[
    ['....2222....','..22343322..','.2333333322.','224332233321','233222223221','122222122211','.1121122111.','...11..11...'],
    ['...22.......','..2332.222..','.2433223332.','233322243322','123223332221','122222122211','.1122111211.','..11...11...'],
    ['.....22.....','....23432...','..22333322..','.2333222332.','233223322221','122222221211','.111221111..','...111......']
  ];
  function stamp(cx,cy,pattern,ramp,shade,mask){
    for(let j=0;j<pattern.length;j++){
      const row=pattern[j];
      for(let i=0;i<row.length;){
        let e=i+1;
        while(e<row.length&&row[e]===row[i])e++;
        if(row[i]!=='.'){
          const u=cx+i-6,v=cy+j-4;
          if(mask){p(u-1,v,e-i+2,1,ink);p(u,v-1,e-i,3,ink);}
          else p(u,v,e-i,1,ramp[Math.max(0,+row[i]-shade)]);
        }
        i=e;
      }
    }
  }
  function plant(x,y,w,h){
    const a=x+(w>>1),b=y+h-1,lean=rand(5)-2,m=a+lean;
    const copper=biome===0,pine=ice||biome===8||copper&&R()<.23;
    const ramp=copper?pine?['#123336','#1a4940','#296347','#438654','#8bbc5b']:
      pick([tree,['#4b352d','#804425','#c66121','#ee922b','#ffcf58'],['#332f2b','#66512d','#9c7327','#dba134','#fbea82']]):tree;
    oval(a+1,b-2,w>>1,4,'#10162a55');oval(a,b-2,w>>2,2,'#10162a99');
    if(hot||biome===7){
      for(const i of [1,-1,0]){
        const u=a+i*7,t=y+(i?11+rand(9):1),v=u+i*(3+rand(3))+lean;
        const e=b-(i?3:1),l=v-4,k=v+4;
        face(ink,u-4,e,l,t+7,v+1,t,k+1,t+6,u+4,e-1,u,e+1);
        face(ramp[1],u-3,e-1,l+1,t+7,v+1,t+2,k,t+7,u+3,e-2,u,e);
        face(ramp[2],u-3,e-1,l+1,t+7,v+1,t+2,v,t+10,u,e);
        face(ramp[3],l+1,t+7,v+1,t+2,k,t+7,v,t+11);
        line(l+1,t+7,v,t+10,ramp[4]);line(v,t+10,u,e-3,ramp[3]);
        p(v,t+3,2,3,'#fff5cd');p(u-3,e-3,2,2,ramp[4]);
      }
      stone(a-7,b-4,9,6);stone(a+2,b-3,7,5);return;
    }
    const top=y+Math.floor(h*.38);
    // Flared roots, lit bark and a fork instead of a vertical pole.
    face(ink,a-10,b,a-5,b-5,m-3,top,m+4,top,a+4,b-6,a+9,b,a+3,b-1,a,b+1,a-4,b-1);
    face('#643634',a-7,b-1,a-4,b-6,m-2,top,m+2,top,a+3,b-5,a+6,b-1,a+2,b-3,a,b,a-2,b-3);
    line(a-5,b-2,a-2,b-7,'#a35833');line(a-2,b-7,m-2,top,'#aa6541',2);
    line(a,b-1,a+1,b-7,ink);p(a-2,b-5,1,3,'#e19750');
    if(biome===5){
      for(let j=0;j<b-top-4;j+=4)p(m-2,top+j,4,1,'#482733');
      const fan=Math.floor(w*.45);
      for(const [reach,rise,drop] of [[-fan+3,10,-5],[fan-3,10,-5],[-fan,6,2],[fan,6,3],[-8,2,10],[8,2,10],[2,12,-5]]){
        const u=m+reach,v=top+drop+rand(3),t=top-rise+rand(3),side=Math.sign(reach),k=m+reach*.62;
        face('#393233',m-1,top+1,k-2*side,t-1,u,t+1,u,v+1,u-side*4,t+6,k,t+5,m+1,top+2);
        face(ramp[2],m,top,k-side,t,u-side,t+1,u-side,v-2,k,t+4,m,top+1);
        line(m,top,k,t,ramp[3],2);line(k,t,u-side,t+2,ramp[4]);
        for(let i=1;i<4;i++)p(u-side*i,t+3+(i%2),1,2+rand(3),ramp[i]);
      }
      p(m-2,top-1,5,3,'#924524');p(m-1,top-1,2,1,gold);return;
    }
    if(pine){
      const size=w>>1;
      for(let i=3;i>=0;i--){
        const r=Math.floor(size*(.42+.18*i)),t=y+Math.floor(i*(h-9)/4),u=m-Math.round(i*lean/3);
        const d=t+Math.floor((h-9)/4)+4;
        face(ink,u,t,u+r-3,d-6,u+r-5,d-6,u+r,d-1,u+4,d-2,u+1,d+1,u-2,d-1,u-r,d,u-r+4,d-5,u-r+2,d-5);
        face(ramp[1],u,t+1,u+r-2,d-2,u+3,d-4,u+1,d,u-2,d-3,u-r+2,d-1);
        face(ramp[2],u,t+1,u+2,d-4,u-1,d-5,u-3,d-3,u-3,d-5,u-r+2,d-2);
        const snow=ice||biome===8;
        face(ramp[snow?4:3],u,t+1,u+Math.floor(r*.6),d-5,u+2,d-6,u,d-4,u-2,d-6,u-r+3,d-4);
        line(u-1,t+2,u-r+3,d-5,ramp[4]);
        if(i>0){p(u+r-5,d-5,2,1,ramp[3]);p(u-r+3,d-3,3,1,ramp[2]);}
      }
    }else{
      const width=(w>>1)-6,low=b-14,cx=m+rand(3)-1;
      for(const s of [-1,1]){
        const u=a+s*width;
        line(a-1,b-10,u-1,low-4,ink,3);line(a,b-10,u,low-4,wood);
      }
      const clumps=[];
      const branch=(u,v,shade)=>clumps.push([u,v,pick(leaves),ramp,shade]);
      branch(a,low,2);
      for(let v=low-1;v>y+6;v-=6){
        const span=Math.min(width,Math.floor((v-y)*.77));
        branch(a-span,v-rand(4),v>=low-2?1:0);
        branch(a+span,v-rand(3),1);
        branch(cx+rand(3)-1,v-3,v>low-4?1:0);
      }
      branch(cx,y+5,0);
      for(const mask of [true,false])for(const clump of clumps)stamp(...clump,mask);
      if(biome===3||biome===6){
        for(const s of [-1,1])for(let i=0;i<4;i++){
          const u=a+s*(width+4-i*2),length=rand(8)+5;
          p(u,low,1,length,ramp[0]);p(u,low,1,length-1,ramp[2]);p(u-1,low+length-2,2,2,ramp[3]);
        }
      }
      if(copper||biome===2)for(let i=0;i<6;i++)p(a+rand(w)-(w>>1),b-4+rand(7),2,1,ramp[2+rand(2)]);
    }
    tuft(a-7,b,field[4]);tuft(a+6,b-2,field[3]);
  }
  function pool(x,y,w,h){
    const pal=hot?['#211829','#4e2935','#9a3025','#ff6920','#ffb332','#f74a17']:
      ice?['#586f8a','#a7c7da','#efffff','#9cdbec','#65b0cb','#427fa5']:
      biome===7?['#18142f','#393258','#8062a6','#9a88db','#6550a0','#3d346a']:
      biome===6?['#143849','#307270','#96d197','#73e2c4','#33b7b6','#197b97']:
      biome===8?['#34314a','#5e577a','#a599a1','#b6c8e3','#798cc0','#565f9e']:
      biome===5?['#77473a','#af6e48','#efd077','#aabb74','#58a699','#2c7d85']:
      biome===3?['#162635','#344c3a','#7f9952','#4e986c','#256963','#204952']:
      ['#1a3037','#526044','#a69856','#57b89c','#298b91','#215f80'];
    // Independent banks with shelf, shallows and a deeper channel.
    const phase=R()*6,rows=[];
    for(let j=0;j<h;j++){
      const v=(j+.5)/h,span=Math.pow(1-Math.pow(Math.abs(v*2-1),2.6),.45)*w*.48;
      const left=Math.round(w*.5-span+2.6*Math.sin(v*11+phase)+1.4*Math.cos(v*24));
      const right=Math.round(w*.5+span+2.2*Math.sin(v*14+phase)-2*Math.cos(v*21));
      const l=x+Math.max(0,left),r=x+Math.min(w,right);
      rows.push([l,r]);
      for(let n=0;n<6;n++){
        const dx=[0,1,2,3,6,11][n],dy=[0,1,2,4,6,10][n],edge=Math.min(j,h-1-j);
        if(edge<dy)break;
        const inset=dx+Math.max(0,dy*2-edge)+Math.round(n*.39*Math.sin(v*13+n*.5));
        p(l+inset,y+j,r-l-2*inset,1,pal[n]);
      }
    }
    for(let i=0;i<w*.63;i++){
      const v=6+rand(h-12),[l,r]=rows[v],u=l+7+rand(Math.max(1,r-l-19));
      if(hot){
        const d=rand(7)+3;
        face('#ffbf32',u-d,y+v,u-3,y+v-4,u+d,y+v-3,u+3,y+v+2);
        face('#792737',u-d+1,y+v,u-3,y+v-3,u+d-1,y+v-2,u+2,y+v+2);
        p(u-3,y+v-2,4,1,'#a33a2d');
      }else{
        p(u,y+v,2+rand(5),1,pick(['#87d9d285','#163f5955','#bdf3f776']));
        if(!ice&&i%13===1){oval(u,y+v,4,2,'#184052');p(u-3,y+v-1,6,2,'#76aa53');p(u,y+v-2,3,2,'#ffbfa2');}
      }
    }
    for(let i=0;i<9;i++){
      const v=4+rand(h-8),u=rows[v][i%2]-4;
      if(hot||ice||i%3===0)stone(u,y+v-4,7+rand(5),6);
      else{
        for(let k=0;k<4;k++)p(u+2*k,y+v-6-rand(6),1,8,'#739449');
        p(u+1,y+v-12,2,5,gold);tuft(u+5,y+v,field[4]);
      }
    }
    if(hot)for(let i=0;i<4;i++)halo(x+13+i*(w-26)/3,y+h-9,15,'#ff571117');
  }
  function masonry(x,y,w,h){
    p(x-1,y-1,w+2,h+2,ink);
    for(let j=0;j<h;j+=5)for(let i=-((j%2)*5);i<w;i+=10){
      const a=Math.max(i,0),b=Math.min(i+9,w)-a;
      p(x+a,y+j,b,4,R()<.5?'#504b64':rock);p(x+a,y+j,b,1,light);
    }
  }
  function house(x,y,w,h,forge){
    const mid=x+(w>>1),base=y+h,ridge=y+4;
    const tiles=forge?['#222137','#304262','#446087','#7092af']:['#431d2b','#772534','#ac3c2a','#ea7141'];
    if(!forge&&biome>0){
      const roof=[
        null,['#282a50','#46527c','#5d799c','#95c9d3'],['#371f36','#702d47','#ac466a','#dc7990'],
        ['#182c37','#205050','#376f58','#81a656'],['#271e34','#46304a','#642939','#e96136'],
        ['#4e2930','#995234','#c88044','#ffd484'],['#161947','#264269','#226a88','#6cd2cf'],
        ['#241638','#362058','#513681','#ba78f6'],['#40354e','#725774','#af7982','#ffe4a3']
      ];
      tiles.splice(0,4,...roof[biome]);
    }
    masonry(x+w-16,y+2,8,17);p(x+w-18,y,12,4,ink);p(x+w-17,y+1,10,1,light);
    p(x+3,y+22,w-6,h-22,ink);p(x+5,y+25,w-10,h-28,'#bd8052');
    masonry(x+4,base-8,w-8,7);
    for(const a of [x+5,x+w-10,mid-11,mid+7]){
      p(a,y+25,5,h-25,ink);p(a+1,y+25,2,h-26,wood);p(a+1,y+33,1,h-37,'#a35839');
    }
    for(const a of [x+12,x+w-24]){
      p(a-1,base-23,13,14,ink);p(a+1,base-21,9,10,'#da642b');p(a+1,base-21,8,7,gold);
      p(a+1,base-21,8,3,'#fff6b3');p(a+5,base-22,1,11,wood);p(a,base-17,11,1,wood);
      p(a-2,base-10,15,2,wood);halo(a+4,base-17,14,'#ffad3711');
    }
    p(mid-8,base-22,17,22,ink);boards(mid-6,base-20,13,20);
    for(let j=0;j<2;j++)p(mid-5,base-14+9*j,5,2,ink);
    p(mid+3,base-9,2,2,gold);p(mid-10,base-2,21,2,light);
    for(let j=0;j<6;j++){
      const a=x+10-j*2,b=w-20+4*j,t=ridge+j*5;
      p(a,t,b,8,ink);p(a+1,t+1,b-2,5,tiles[0]);
      for(let i=2;i<b-2;i+=7){
        const n=Math.min(6,b-i-1);
        p(a+i,t+1,n,4,tiles[rand(2)+1]);p(a+i,t+1,n,1,biome===1?'#d2f3ff':tiles[3]);
      }
    }
    p(x+9,ridge-2,w-18,3,ink);p(x+10,ridge-1,w-20,1,tiles[3]);
    for(let j=0;j<16;j++){
      const t=y+12+j;p(mid-j,t,j*2+1,3,ink);p(mid-j+1,t,j*2-1,1,wood);
      if(j>2)p(mid-j+2,t,2*j-3,1,tiles[1]);
    }
    oval(mid,y+24,6,5,ink);oval(mid,y+24,4,4,gold);
    if(forge){p(mid-4,y+22,9,3,ink);p(mid-1,y+24,3,4,ink);}
    else{p(mid-4,y+24,9,1,wood);p(mid,y+20,1,9,wood);}
    pot(x+6,base);pot(x+w-7,base);
  }
  for(const [x,y,w,h,kind] of map.blocks){
    if(kind==='tree'){plant(x,y,w,h);continue;}
    if(kind==='rock'){stone(x,y,w,h);continue;}
    if(kind==='lake'){pool(x,y,w,h);continue;}
    p(x-2,y+h-4,w+4,7,'#15132688');
    if(kind!=='wall'){house(x,y,w,h,kind==='forge');continue;}
    masonry(x,y+6,w,h-6);
    for(let i=1;i<w-4;i+=5){
      const d=rand(7);
      p(x+i,y+6,5,d,'#19172762');
      if(!dry&&d>2){
        p(x+i,y+5,6,3,field[2]);p(x+i,y+5,6,1,field[4]);
        for(let j=0;j<3;j++){
          const u=x+i+rand(5),n=rand(9)+d;
          p(u,y+6,1,n,field[1]);p(u-1,y+6+n,2,2,field[4]);
        }
      }
    }
    for(let i=0;i<w-8;i+=14){
      masonry(x+i,y+1,9,6);p(x+i,y,9,2,ice?'#f0fcff':light);
    }
    for(let i=7;i<w;i+=23){
      p(x+i,y+15,3,11,ink);p(x+i-1,y+18,5,3,ink);
      p(x+i+3,y+15,1,11,light);p(x+i,y+26,4,1,light);
    }
    for(let i=2;i<w-6;i+=5+rand(9)){
      if(!dry)tuft(x+i,y+h,field[4]);
      if(R()<.28)stone(x+i,y+h-5,8,6);
    }
    q.drawImage(art.props().banner,x+13,y+7);
  }
  for(const [slot,[x,y,k]] of map.places.entries()){
    if(k==='find'){
      oval(x,y,13,4,'#12172899');
      if(slot===14){
        for(const a of [-13,10]){p(x+a,y-25,5,26,ink);p(x+a+1,y-22,2,21,wood);}
        p(x-16,y-27,34,6,ink);p(x-14,y-26,30,2,gold);
        p(x-1,y-22,3,7,wood);oval(x,y-12,9,9,ink);oval(x,y-12,8,8,gold);
        oval(x,y-12,6,6,'#a05236');oval(x,y-12,4,4,tree[0]);oval(x,y-12,2,2,glint);
        line(x+4,y-19,x+1,y-16,ink);line(x+1,y-16,x+4,y-14,ink);
      }else if(slot===12){
        for(const a of [-9,7])pot(x+a,y-1);
        p(x-8,y-10,17,9,ink);p(x-7,y-10,15,7,wood);
        for(let i=0;i<5;i++)oval(x+rand(12)-6,y-9-rand(6),3,3,tree[2]);
        for(let i=-1;i<=1;i++){oval(x+i*4,y-13,2,3,ink);oval(x+i*4,y-14,1,2,glint);}
      }else if(slot===11){
        masonry(x-11,y-10,22,10);oval(x,y-10,13,5,ink);oval(x,y-10,12,4,light);oval(x,y-10,9,3,ink);
        p(x-5,y-9,9,1,glint);
        for(const a of [-11,9]){p(x+a,y-23,4,15,ink);p(x+a+1,y-22,2,12,wood);}
        p(x-12,y-23,25,4,ink);p(x-12,y-22,25,2,'#b56b45');p(x,y-20,1,10,gold);
      }else{
        line(x-11,y-1,x-5,y-8,wood,3);line(x+9,y-2,x+4,y-9,wood,3);
        p(x-8,y-10,17,11,ink);p(x-7,y-10,15,10,wood);
        for(let i=-6;i<7;i+=3)p(x+i,y-9,1,rand(6)+4,'#442736');
        oval(x,y-11,9,4,ink);oval(x,y-11,8,3,'#da8844');oval(x,y-11,5,2,'#945033');
        oval(x,y-11,2,1,glint);p(x+4,y-17,2,12,glint);p(x+4,y-15,4,1,'#fffada');
        halo(x,y-11,16,glint+'0c');
      }
    }else if(k==='mist'){
      oval(x,y,39,9,ink);oval(x,y,36,7,'#705584');oval(x,y,30,6,'#262338');
      for(let j=0;j<20;j++){
        const w=Math.round(Math.sqrt(400-j*j));
        p(x-w,y-24-j,w*2,2,'#64517c');
      }
      p(x-20,y-25,40,25,'#4e406b');
      for(let j=0;j<14;j++){
        const d=Math.round(13*Math.sin(j/4));p(x+d,y-37+j*3,2,2,'#c7abff');p(x-d,y-37+j*3,2,2,'#c7abff');
      }
      lamp(x-36,y);lamp(x+36,y);
      for(const dx of [-28,17]){masonry(x+dx,y-43,11,43);p(x+dx-2,y-46,15,4,gold);}
      for(let i=-17;i<=17;i++)p(x+i,y-43+Math.floor(i*i/28),1,6,ink);
      oval(x,y-41,7,7,ink);oval(x,y-41,5,5,glint);oval(x,y-41,3,3,tree[1]);
    }else if(k==='board'){
      for(const a of [-13,10])p(x+a,y-20,4,21,ink);
      p(x-18,y-25,36,21,ink);p(x-17,y-24,34,19,wood);p(x-19,y-26,38,2,gold);
      for(let i=-13;i<=9;i+=10){
        p(x+i,y-21,7,12,'#e2be86');for(let j=0;j<3;j++)p(x+i+1,y-19+j*3,5,1,'#85513b');
      }
    }else if(k==='gate'||k==='vault'){
      masonry(x-21,y-38,10,38);masonry(x+11,y-38,10,38);masonry(x-23,y-42,46,9);
      p(x-10,y-31,20,31,'#302249');p(x-7,y-29,14,29,'#654583');p(x-2,y-40,4,5,'#85fff0');
      for(let i=-9;i<10;i+=3)p(x+i,y-24+Math.abs(i),2,2,'#98e2ef');
    }else if(k==='cache'){
      p(x-10,y-13,20,13,ink);p(x-9,y-12,18,11,wood);p(x-9,y-8,18,2,gold);p(x-2,y-8,4,5,gold);
    }
  }
  return c;
};
