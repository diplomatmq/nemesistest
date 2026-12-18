// Export the Tower's level-dependent functions for the Python world server.
const fs=require('node:fs'),path=require('node:path');
const app=path.join(__dirname,'../app/ebashnya/app');
const html=fs.readFileSync(path.join(app,'public/index.html'),'utf8');
const logic=html.match(/<script id="logic">([\s\S]*?)<\/script>/)[1];
const {CLASSES,SKILLS}=new Function(logic+';return Logic;')();
const lines=[];
for(const [id,c] of Object.entries(CLASSES)){
  const skills=c.skills.map(key=>{
    const s=SKILLS[key],levels=[];
    if(s.kind==='active')for(let rank=1;rank<=s.max;rank++){
      const values={...s.act,cd:s.cd};
      levels.push(Object.fromEntries(Object.entries(values).map(([k,v])=>
        [k,typeof v==='function'?+v(rank).toFixed(5):v])));
    }
    return {id:key,unlock:s.unlock,levels};
  });
  const data={aps:c.mods.aps,crit:c.mods.crit,range:c.range,proj:c.proj,cleave:c.cleave,skills};
  lines.push('  '+JSON.stringify(id)+': '+JSON.stringify(data));
}
const json='{\n'+lines.join(',\n')+'\n}\n',file=path.join(app,'world_skills.json');
if(process.argv.includes('--check')){
  if(fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n')!==json)throw Error('Run node scripts/world-skills.cjs');
}else fs.writeFileSync(file,json);
