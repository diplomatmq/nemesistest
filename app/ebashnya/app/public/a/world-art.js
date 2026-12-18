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
  const biome=map.biome,home=biome===-1;
  const [shades,tree,glint]=[
    [['#45302b','#5b3e31','#684735'],['#773a26','#bb6033','#e79443'],'#efb45a'],
    [['#8499ad','#94adc1','#a2bdcd'],['#294655','#5a8595','#d7ecf2'],'#e6f4fa'],
    [['#493556','#533e5e','#62496c'],['#432849','#71436e','#c27eb7'],'#ea98bf'],
    [['#1a353c','#203f40','#244747'],['#163437','#285551','#5da982'],'#80f2c9'],
    [['#352635','#402b37','#4a3339'],['#362337','#6c3540','#ba4a37'],'#ff7236']
  ][home?3:biome];
  c.width=map.width;c.height=map.height;q.imageSmoothingEnabled=false;
  const ink='#161622', rock='#67627a', light='#9690a1', gold='#f5c46b', wood='#704334';
  const p=(x,y,w,h,color)=>{q.fillStyle=color;q.fillRect(Math.floor(x),Math.floor(y),w,h);};
  const scatter=(n,w,h,fn)=>{for(let i=0;i<n;i++)fn(Math.floor(R()*w),Math.floor(R()*h));};
  function path(x,y) {
    return Math.abs(y-350-12*Math.sin(x/54))<13 || Math.abs(x-478-10*Math.sin(y/38))<11 ||
      (home&&x>360&&x<593&&y>278&&y<368);
  }
  for(let y=0;y<c.height;y+=4)for(let x=0;x<c.width;x+=4){
    const patch=Math.sin(x/21)+Math.cos(y/20)+Math.cos((x-y)/9)+R();
    const colors=path(x,y)?['#775847','#805e4a','#87654e']:!home?shades:x>702?['#42324a','#49384d','#503e53']:
      y>450?['#19363b','#203c40','#244345']:['#234437','#294c3c','#30543e'];
    p(x,y,4,4,colors[patch<0?0:patch<2?1:2]);
  }
  scatter(home?9500:6200,960,720,(x,y)=>{
    if(path(x,y)){p(x,y,3,1,R()<.5?'#674837':'#a97c57');return;}
    const v=R(),a=!home?tree[1]:x>702?'#875166':v<.5?'#416748':'#3e5e47';
    p(x,y,4,1,'#193232');p(x,y-2,1,2,a);p(x+2,y-1,1,1,a);
    if(v<.09)p(x,y-3,2,1,home?v<.03?gold:'#d19aa4':glint);
  });
  const props=art.props();
  function pine(x,y){
    p(x-10,y-2,20,3,'#16272b');p(x-3,y-17,6,16,ink);p(x-1,y-15,2,13,wood);
    for(let i=0;i<3;i++)for(let j=0;j<13;j++){
      const w=Math.min(j+1,12-i*2), yy=y-20-i*8+j;
      p(x-w,yy,2*w,2,ink);p(x-w+1,yy,2*w-2,1,home?(j<9?'#164138':'#12312f'):tree[0]);
      if(j<9)p(x-w+1,yy,w,1,home?(j<5?'#448159':'#26604a'):(j<5?tree[2]:tree[1]));
      if(j===8)p(x-w+1,yy,2,2,home?'#386d4c':tree[2]);
    }
  }
  scatter(home?550:440,960,720,(x,y)=>{
    if(path(x,y)||(home&&Math.hypot(x-480,y-346)<150)||map.blocks.some(([a,b,w,h])=>x>a-8&&x<a+w+8&&y>b-6&&y<b+h+20))return;
    if((Math.sin(x/44)+Math.cos(y/37)>.88||x<35||y<40||y>690||x>927)&&
       !map.places.some(([a,b])=>Math.hypot(x-a,y-b)<36))pine(x,y);
    else q.drawImage(R()<.85?props.rock:props.bones,x,y);
  });
  function masonry(x,y,w,h){
    p(x-1,y-1,w+2,h+2,ink);
    for(let j=0;j<h;j+=5)for(let i=-((j%2)*5);i<w;i+=10){
      const a=Math.max(i,0),b=Math.min(i+9,w)-a;
      p(x+a,y+j,b,4,R()<.5?'#504b64':rock);p(x+a,y+j,b,1,light);
    }
  }
  for(const [x,y,w,h,kind] of map.blocks){
    p(x-3,y+h-4,w+6,7,'#192a29');
    if(kind==='lake'){
      const water=biome===4?['#ea542e','#942c2c','#ffbc4c']:biome===1?['#c8dce2','#588695','#96bcca']:['#568196','#245266','#42768a'];
      for(let j=0;j<h;j+=2){
        const d=Math.floor(3+Math.sin(j/5)*3);
        p(x+d,y+j,w-2*d,2,water[0]);p(x+d+2,y+j,w-2*d-4,2,water[1]);
      }
      scatter(80,w-14,h,(i,j)=>p(x+i+5,y+j,4,1,R()<.5?water[2]:water[1]));
      continue;
    }
    masonry(x,y,w,h);
    if(kind==='wall'){
      for(let i=0;i<w-8;i+=14)masonry(x+i,y-5,9,6);
      for(let i=7;i<w;i+=23)p(x+i,y+9,3,11,ink);
      q.drawImage(props.banner,x+13,y+1);
      continue;
    }
    const mid=x+Math.floor(w/2);
    p(mid-8,y+h-21,16,22,ink);p(mid-6,y+h-19,12,19,wood);p(mid+2,y+h-9,2,2,gold);
    for(const a of [x+8,x+w-20]){
      p(a,y+h-20,12,12,ink);p(a+2,y+h-18,8,8,gold);p(a+5,y+h-18,2,8,wood);p(a+2,y+h-15,8,2,wood);
    }
    masonry(x+w-16,y-21,9,22);
    for(let i=0;i<6;i++){
      const a=x+8-i*2,b=w-16+i*4,j=y-15+5*i;
      p(a-1,j,b+2,6,ink);p(a,j,b,4,kind==='house'?'#853939':'#304a68');
      p(a,j,b,1,kind==='house'?'#cc6644':'#567897');
      for(let k=4;k<b;k+=8)p(a+k,j+1,1,3,'#3b2734');
    }
    p(x-4,y+14,w+8,3,ink);
  }
  for(const [x,y,k] of map.places){
    if(k==='board'){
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
