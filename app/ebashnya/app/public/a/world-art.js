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
  function path(x,y) {
    return Math.abs(y-350-8*Math.sin(x*Math.PI/160))<13 || Math.abs(x-478-8*Math.sin(y*Math.PI/120))<11 ||
      (home&&(((x-480)/90)**2+((y-335)/46)**2<1||y>265&&y<350&&(Math.abs(x-379)<11||Math.abs(x-581)<11)));
  }
  for(let y=0;y<c.height;y+=4)for(let x=0;x<c.width;x+=4){
    const t=Math.sin(x/33)+Math.cos(y/21)+Math.cos((x-y)/15)+R()*.6;
    p(x,y,4,4,shades[t<-.6?0:t<1.6?1:2]);
  }
  for(let j=0;j<720;j+=5)for(let i=0;i<960;i+=9){
    const x=i+(j%2)*4;
    if(!path(x,j))continue;
    p(x-2,j-1,12,7,'#513639');p(x,j,8,4,pick(['#88594a','#916149','#986b50','#835648']));
    p(x+1,j,6,1,'#b98560');p(x+3,j+3,4,1,'#71463e');
  }
  for(let i=0;i<9000;i++){
    const x=rand(960),y=rand(720);
    if(path(x,y))continue;
    const k=R()<.8?shades[2]:tree[2];
    p(x-1,y+1,5,1,'#0e1c2a61');p(x,y-1,1,2,k);p(x+2,y,2,1,k);
    if(i%13===0){
      p(x-1,y-3,3,2,pick([glint,'#f8937a','#ffd28b']));p(x,y-4,1,2,'#ffe8a6');
    }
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
  for(let i=0;i<6;i++){const x=62+i*161;if(!home||Math.abs(x-480)>145)lamp(x,332+Math.round(8*Math.sin(x*Math.PI/160)));}
  function stone(x,y,w,h){
    const colors=biome===4||biome===7?['#261d32','#423048','#664456','#9b6170']:['#383248','#56516a','#736d80','#a59c9d'];
    for(let i=0;i<h;i++){
      const left=x+Math.max(0,Math.floor(w*.32)-i),right=x+w-Math.max(0,Math.floor(w*.21)-i);
      p(left,y+i,right-left,1,ink);
      if(!i||i===h-1)continue;
      const m=Math.floor(x+.52*w+i*.24);
      p(left+1,y+i,m-left,1,colors[i<h*.33?3:i<h*.76?2:1]);
      p(m,y+i,right-1-m,1,colors[i<h*.26?2:i<h*.65?1:0]);
    }
    p(x+w*.28,y+2,Math.floor(w/4),1,biome===1?'#edfaff':'#ccc0ab');
    line(x+w*.38,y+h*.35,x+w*.24,y+h*.58,colors[0]);
    p(x+w*.3,y+h*.45,w*.22,1,colors[1]);
  }
  function plant(x,y,w,h){
    const a=x+(w>>1),b=y+h-1,ice=biome===1;
    oval(a,b-2,w>>1,3,'#10162a80');
    line(a-6,b-2,a,b-11,ink,3);line(a+6,b-2,a,b-11,ink,3);
    p(a-4,b-h*.7,9,h*.7,ink);p(a-2,b-h*.69,5,h*.67,'#633637');p(a-2,b-h*.5,2,h*.45,'#ad6841');
    line(a-7,b-1,a-2,b-8,wood,2);
    function crown(cx,cy,r){
      oval(cx,cy,r,r-1,ink);oval(cx,cy-1,r-1,r-2,tree[0]);
      oval(cx-1,cy-2,r-2,r-3,tree[1]);oval(cx-2,cy-3,r-3,r-4,tree[2]);
      for(let j=0;j<9;j++){
        const u=cx-r+2+rand(2*r-4),v=cy-Math.floor(Math.sqrt(Math.max(0,(r-1)**2-(u-cx)**2)))+rand(4);
        p(u,v,2,2,u<=cx?tree[3]:tree[2]);if(j%3===0)p(u,v,2,1,tree[4]);
      }
    }
    if([4,7].includes(biome)){
      for(let i=-1;i<=1;i++){
        const top=y+(i?10+rand(8):1),end=b-3,u=a+i*8;
        for(let j=top;j<end;j++){
          const r=Math.min(5,j-top+1);
          p(u-r,j,r*2+1,1,ink);p(u-r+1,j,r,1,tree[j<top+6?4:2]);p(u+1,j,r-1,1,tree[1]);
        }
        line(u-1,top+3,u-3,end-3,tree[3]);p(u,top+1,1,2,'#fffada');
      }
    }else if(biome===5){
      for(let i=-2;i<=2;i++){
        const k=y+8+Math.abs(i)*3;
        for(let j=0;j<13;j++){
          const t=Math.floor(k+(j-6)**2*.18);
          p(a+j*Math.sign(i)-2,t,5,5,ink);p(a+j*Math.sign(i)-1,t,3,4,tree[2]);p(a+j*Math.sign(i)-1,t,3,1,tree[4]);
        }
      }
    }else if(ice||biome===8||(!biome&&R()<.25)){
      for(let i=2;i>=0;i--){
        const r=(w>>1)-1-(2-i)*3,top=y+1+i*8;
        for(let j=0;j<=r+2;j++){
          const n=Math.min(r,j+1),t=top+j;
          p(a-n,t,2*n+1,3,ink);p(a-n+1,t,2*n-1,2,tree[1]);
          p(a-n+1,t,n,1,tree[2]);p(a-n+1,t,Math.min(n,4),2,tree[3]);
          if(j<5||ice&&j%6<2)p(a-n+1,t,Math.max(1,n+1),2,tree[4]);
        }
        for(let u=-r+2;u<r;u+=4)p(a+u,top+r+1,2,3,tree[2]);
      }
    }else{
      const r=Math.floor(w*.28),cy=y+Math.floor(h*.50);
      line(a-8,cy,a,b-9,ink,2);line(a+7,cy+1,a,b-8,ink,2);
      crown(a+5,cy+3,r);crown(a-6,cy+2,r);crown(a,cy-3,r+2);
      crown(a+6,y+r+5,r-1);crown(a-3,y+r+1,r);
      // Broken leaf edges catch the light between the larger boughs.
      for(let j=0;j<20;j++){
        const u=a+rand(w-8)-(w>>1)+4,v=y+r+rand(13);
        const t=rand(3)+1;
        p(u,v,3,2,tree[t]);p(u+2,v-1,2,2,tree[t+1]);p(u+1,v+2,1,1,tree[t-1]);
      }
      for(let j=0;j<6;j++){
        const u=a-7+rand(14),v=b-rand(3);
        p(u,v,2,1,tree[2]);
      }
      if(biome===3||biome===6)for(let i=-10;i<=11;i+=4){
        const n=7+rand(8);p(a+i,cy,1,n,tree[1]);p(a+i,cy+n-2,2,3,tree[3]);
      }
    }
  }
  function pool(x,y,w,h){
    const hot=biome===4,ice=biome===1;
    const pal=hot?['#341c2c','#862639','#f34721','#ffb42c','#ff6b15','#cb391f']:
      ice?['#53657e','#c5edf5','#e7ffff','#89cadd','#4984a4','#35658c']:
      ['#29283c','#947259','#8ad2ad','#3fa49e','#277493','#1f496e'];
    for(let j=0;j<h;j++){
      const edge=Math.min(j,h-1-j),radius=Math.min(h*.45,26);
      const rim=radius-Math.sqrt(radius**2-Math.max(0,radius-edge)**2);
      const d=Math.round(4+rim+2*Math.sin(j/5)+2*Math.cos(j/9));
      for(let i=0;i<6;i++){
        const n=[0,2,4,6,9,15][i],m=d+n+Math.floor(i*.55*Math.sin(j/4+i));
        if(j>=n&&j<h-n)p(x+m,y+j,w-2*m,1,pal[i]);
      }
    }
    for(let i=0;i<w;i++){
      const a=x+14+rand(w-28),b=y+9+rand(h-18);
      if(hot){
        oval(a,b,3+rand(4),2,pick(['#ab2926','#e94114','#ff7a19']));p(a,b,3,1,'#ffb422');
        if(i%5===1)line(a-5,b+3,a+3,b-3,'#ffe85c');
      }else{
        p(a,b,3+rand(7),1,pick(['#5dd4ca77','#14375255','#c5ffff88']));
        if(!ice&&i%19===1){oval(a,b,4,2,'#154b53');p(a-3,b-1,6,2,'#549c56');p(a,b-2,3,2,'#f294a9');}
      }
    }
    for(let i=0;i<6;i++){
      const a=x+9+rand(w-26),b=y+h-6+rand(4);
      if(hot||ice||i%2===0)stone(a,b-4,8+rand(6),6);
      else{for(let k=0;k<4;k++)p(a+2*k,b-6-rand(6),1,8,'#739449');p(a,b-12,2,5,gold);}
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
    for(let i=2;i<w-6;i+=7){
      const d=3+rand(10);p(x+i,y+6,4,d,tree[0]);p(x+i+1,y+6,2,d-1,tree[2]);p(x+i+2,y+d+5,2,2,tree[3]);
    }
    for(let i=0;i<w-8;i+=14)masonry(x+i,y+1,9,6);
    for(let i=7;i<w;i+=23)p(x+i,y+15,3,11,ink);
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
