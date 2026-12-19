// Standalone QA for the actual attack masks, sprite renderer and Web Audio cues.
// Run with Playwright, TEST_PYTHON (optional), and the same browser as world.cjs.
const {chromium}=require('playwright');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const app=path.resolve(__dirname,'../app');
const patterns=JSON.parse(execFileSync(process.env.TEST_PYTHON||'python',['-B','-c',`
import json, world_lords as l
def sample(b,s,r):
    zones=l.areas(b,s,r,208,208,135,237,s+2*r)
    test=[[x,y,any(l.covers(z,x,y) for z in zones)] for x in range(8,416,7) for y in range(7,416,7)]
    return dict(bio=b,sig=s,rage=r,zones=zones,test=test)
print(json.dumps([sample(b,s,r) for b in range(9) for s in range(2) for r in range(2)]))
`],{cwd:app,encoding:'utf8',maxBuffer:8000000}));
const html=fs.readFileSync(path.join(app,'public/index.html'),'utf8');
const clip=html.slice(html.indexOf('  tone(f,d,type,vol,slide,delay){'),html.indexOf('  play(n){if(!this.ctx||!this.on||window.__catching'));
const script=fs.readFileSync(path.join(app,'public/a/world-lords.js'),'utf8');
const atlas=fs.readFileSync(path.join(app,'public/a/heroes/lords.png')).toString('base64');
const rate=24000;
function wav(pcm){
  const buf=Buffer.alloc(44+pcm.length*2);
  buf.write('RIFF');buf.writeUInt32LE(buf.length-8,4);buf.write('WAVEfmt ',8);
  buf.writeUInt32LE(16,16);buf.writeUInt16LE(1,20);buf.writeUInt16LE(1,22);
  buf.writeUInt32LE(rate,24);buf.writeUInt32LE(rate*2,28);buf.writeUInt16LE(2,32);
  buf.writeUInt16LE(16,34);buf.write('data',36);buf.writeUInt32LE(buf.length-44,40);
  pcm.forEach((v,i)=>buf.writeInt16LE(v,44+i*2));
  fs.writeFileSync(path.join(os.tmpdir(),'ow-lords457.wav'),buf);
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
  try{
    const page=await browser.newPage();
    await page.addScriptTag({content:'window.cues={'+clip+'};'+script
      .replace('a/heroes/lords.png?v=457','data:image/png;base64,'+atlas)
      .replace('return {ready:','return {raster,ready:')});
    const result=await page.evaluate(async({patterns,rate})=>{
      const l=window.WorldLords;await l.ready();
      const c=document.createElement('canvas');c.width=c.height=416;
      const g=c.getContext('2d');let start=1,count=0;
      for(const {bio,sig,rage,zones,test} of patterns){
        const spell={sig,zones,start:start++,at:start+1};
        const m={x:208,y:208,bio,rage,spell};
        const mask=l.raster(spell,m).c.getContext('2d').getImageData(0,0,416,416).data;
        for(const [x,y,inside] of test){
          const marked=!!mask[(y*416+x)*4+3];
          if(inside!==marked||inside!==zones.some(z=>l.contains(z,{x,y})))
            throw Error('Wrong mask '+[bio,sig,rage,x,y,inside,marked]);
          count++;
        }
        for(const t of [-1,-.3,.1,.56,1]){
          g.clearRect(0,0,416,416);
          l.ground(g,m,spell.at+t);l.sprite(g,m,spell.at+t,208,208,false);
        }
      }
      const pcm=[],peaks=[];
      for(const b of [2,7,5,0,1,3,4,6,8]){
        const ctx=new OfflineAudioContext(1,rate*3.4,rate);
        const fx={...cues,ctx,on:true,out:()=>ctx.destination,ok:()=>true};
        l.sound(fx,b,'rage');
        l.sound({...fx,tone:(a,b,c,d,e,t=0)=>fx.tone(a,b,c,d,e,t+2.13),
          noise:(a,b,t,c)=>fx.noise(a,b,t+2.13,c)},b,'impact');
        const samples=(await ctx.startRendering()).getChannelData(0);
        const peak=buf=>buf.reduce((p,x)=>Math.max(p,Math.abs(x)),0);
        const attack=peak(samples.subarray(0,rate)),hit=peak(samples.subarray(2*rate));
        if(!(attack>.01&&hit>.01&&attack<1&&hit<1))throw Error('Missing/clipped audio '+b);
        peaks.push(+Math.max(attack,hit).toFixed(3));
        if(peaks.length<=3)for(const v of samples)pcm.push(Math.round(32767*v));
      }
      return {count,peaks,pcm};
    },{patterns,rate});
    wav(result.pcm);
    console.log('PASS',patterns.length,'patterns,',result.count,'points, audio peaks',result.peaks);
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
