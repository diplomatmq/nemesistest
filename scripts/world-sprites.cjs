// Rebuild the world atlas with "node scripts/world-sprites.cjs". No graphics dependencies.
// 4 frames per creator, 32x32, origin at the centre of the feet (16,31).
// The bottom row contain five relics, a map, a spark and a star (16x16).
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const W=128,H=112,raw=Buffer.alloc((W*4+1)*H);
const colors={
  k:'170f22',d:'372036',c:'5d3241',b:'914e38',t:'cf7837',a:'f6ac36',y:'ffda58',l:'fff09a',w:'fffbe1',
  s:'60506a',m:'9d96ae',i:'dbebed',j:'586e87',n:'24354e',o:'ef7a40',r:'b13843',f:'ffb774',
  u:'17414c',v:'227074',e:'41c7ad',g:'99ffdf',p:'4d326b',h:'8451a4',q:'d197e4',x:'fe7486'
};
let ox=0,oy=0;
function dot(x,y,c){
  if(c==='.')return;
  if(!colors[c]||x<0||x>=32||y<0||y>=32)throw Error([ox,oy,x,y,c].join(' '));
  raw.writeUInt32BE(parseInt(colors[c]+'ff',16),(oy+y)*(4*W+1)+1+4*(ox+x));
}
function stamp(x,y,rows){
  rows.trim().split(/\s+/).forEach((row,j)=>[...row].forEach((c,i)=>dot(x+i,y+j,c)));
}
// Small silhouettes match the Tower rigs. Each maker has a distinctive skyline,
// a material (verdigris, hot iron, amethyst), a moving tool and a blink frame.
const mantle=[
  `......kkggkk
   ....kkgeweeekk
   ...kggggeveevvk
   ..kgeevveevvuvvk
   .kgeevvvyvvuuuvk
   .kevvukkakkkuuvvk
   kevvkyyylyyyykvvk
   kuvkytkwggkbtakuk
   kuvkkkbgegkbkkkvk
   kukddkkbbkkdddkuk`,
  `..kk..........kk
   .kiik..kkkk..kiik
   .kmmkkkiiiikkksmk
   .kskismmimmjsikjk
   .kkmmijjsjjmimkk
   .kmmsssjojsjssmk
   kiiyyytyyytyyyiik
   kmmtbbkryrkbbtmmk
   ksjkkdkrrrkdkksjk
   kjnkddkkkkkddknjk`,
  `........kkk
   ....kkkkkyak
   ...kqqhhhqkk
   ..kqhppppphqkk
   .kqhhppppppphqk
   kqhqhhhyhyhhphhk
   khhppkywgykpphhk
   khpkakyggykakphk
   kpkhdkkbbkkdhkpk
   kkhhkdkkkkdkhhkk`
];
const robe=[
 `....kggggeek
   ..kkyevvevykk
   .kyatvvvvvtayk
   kevybkyyykbyvek
   kevuyklglkyuvek
   kuvukkygykkuvuk
   kkvvkdbbbdkvvkk
   .kvvyaayaatvuk
   .kuvyveyevytuk
   kevuyveyevytuvk
   kyabbttatttbayk
   .kkkkkkkkkkkkk`,
 `..kkmmiiimmkk
   .kmmsjjjjjssmk
   kiijbybcbbyjmik
   ksskrbyyybrkssk
   kjjkrbkakbrkjjk
   kkdkcbtatbckdkk
   .krrkdddddkrrk
   .kbbayyyayabbk
   .krckbrrrbkcck
   .kcckbtotbkcck
   ..kkddbbbddkk
   ....kkkkkkk`,
 `....kqqqqhk
   ..kkahqqqhakkk
   .kqhakpppkahqhk
   khpakygwgykaphk
   khpkhkygykhkphk
   kppkyhkykhykppk
   .kphkyyyykhhpk
   .khpkkpgpkkphk
   kqphyppepypahqk
   khppakpgpkapphk
   kyaaabbabbbaayk
   .kkkkkkkkkkkkk`
];
function creator(who,f){
  ox=f*32;oy=who*32;
  const bob=f===1?1:0, tool=f===3?1:0;
  stamp(9,26,`
   .kccck..kccck
   .kbbbk..kbbbk
   kttbbk..kbbttk
   kddcdk..kdccdk
   kkkkkk..kkkkkk`);
  stamp(6,15+bob,`
    ....kkkkkkkkkkkk
    .kkksssssssssssskkk
    kmiimmmmmmmmmmmmmiik
    kssjsssssssssssjsssk
    kjjkkkddddddddkkkjjk
    kddkkddddddddddkkddk
    kbbkkddddddddddkkbbk
    kyykkddddddddddkkyyk
    kbbk............kbbk
    .kk..............kk`);
  stamp(9,16+bob,robe[who]);
  stamp(8,9+bob,`
   .kkkkkkkkkkkkkk
   kmmkbdttttdbksmk
   kjkbyaaaaayybkjk
   kskatylyylaytkjk
   ksktaayyyyaatkdk
   .kdbtytyytytbdk
   ..kdbbbbbbbbdk
   ...kmmssssmmk
   ....kkjjjjkk
   ......kkkk`);
  if(who===0){
    stamp(9,13+bob,`
      .kmik....kimk
      kimmmkkkkmmjik
      kmmiiiddaimmjk
      .kjmmmiimmmjk
      ..ksjmmimjsjk
      ...kjjmimjsk
      ....kjmmjsk
      .....kmjsk
      ......ksk`);
    stamp(11,10+bob,f===2?'kkk..kkk': 'kkk..kkk kgk..kgk kwk..kwk');
  }else if(who===1){
    stamp(9,13+bob,`
      .krroo..oorrk
      krrottyyttorrk
      krottorrrottok
      kctrrcbbcrrotk
      .kcrroooorcck
      ..kcrrorrcck
      ...kbcrocbk
      ....kbyyyk
      .....kkkk`);
    stamp(11,10+bob,f===2?'kkk...kkk':'kkk...kkk kwk...kwk kkk...kkk');
  }else{
    stamp(8,11+bob,'kqhk khqk kqhk khpk kqhk khpk kyak .kk');
    stamp(21,11+bob,'khqk kqhk khqk kphk khqk kphk kyak .kk');
    stamp(11,10+bob,f===2?'kkk...kkk':'kkk...kkk kwk...kwk khk...khk');
    stamp(14,14+bob,'bxxb .bb.');
    stamp(19,5+bob,'...kk ..kigk .kigk kgek kkk');
  }
  stamp(8,1+bob,mantle[who]);
  if(who===0){
    stamp(0,8-tool,`
     ...k
     ..kgk
     .kgegk
     .kwevk
     k.kvk.k
     kykekyk
     .kayak
     ..kbk
     ..ktk
     ..kbk
     ..ktk
     ..kbk
     ..ktk
     ..kbk
     ..ktk
     ..kbk
     ..ktk
     ..kbk
     ..ktk
     ..kbk
     ..kyk
     ...k`);
    if(f===3)stamp(0,6,'g..w..g');
  }else if(who===1){
    stamp(0,14-2*tool,`
     .kkkkkkkk
     kiimimmimk
     kwmjjjjmmk
     kmjbyybjjk
     kjjbaabjjk
     .kkkkkkkk
     ...ktk
     ...kbk
     ...ktk
     ...kbk
     ...ktk
     ...kbk
     ...kkk`);
    if(tool)stamp(1,8,'..y .yly ..y..o');
  }else{
    stamp(0,14-tool,`
     .kkkkkk
     kywwwwyk
     kbyyyybk
     .klllyk
     .kybbak
     .klyyyk
     .kbbayk
     .klyyyk
     .kyyyak
     kywwwwyk
     kbyyyybk
     .kkkkkk`);
    stamp(24,7+tool,'....k ...kgk ..kegk .kgevk .kevk .kvk .kk k');
  }
  stamp(2,21-tool,'..kkk .kttbk kbbcck .kkkk');
  stamp(23,21+bob,'kkkk kttbk kbbck .kkk');
}
for(let i=0;i<3;i++)for(let f=0;f<4;f++)creator(i,f);
const icons=[
  '.kkkkkkkkkkk kyllllllllykb kdbbbbbbbtkk .kylllyyyk .klbbbyyyk .kylyylyyk .klbbbblyk .klyylllyk .klyyyrxyk .kylyyrryk kbyyyyyrryk kyllyyaayyk .kkkkkkkkk',
  '..kkkkkkkkkk .kggeeeeeegk kgeuvvvvvvek kvukkkkkkeek kvekkggekuvk kvekgveekvek kvekevvvkvek kggggggggggk kvvkevvvkvek kggggggggggk kveeevvveevk .kkkkkkkkkk',
  '......k .....kwk ....kwggk ...kwgggek ..kwggeevk .kwggeeevvk kgggeeeevvuk kvvveeeevvuk .kvveeevvuk ..kveevvuk ...keevuk ....kvuk .....kk',
  '...kkkkkk ..kyaaaayk .kyrxxrrryk kyrrxyrrrryk karrlyyrrrak karyywyyrrak karrlyyrrrak kyrrryrrrryk .kyrrrrrryk ..kyaaaayk ...kkrrkk ...krkkrk ..krk..krk' ,
  '.kkk....kkkk kyyyk..kyyyyk klyyakklyllak kleyyallyeyak kleyyalyveyak klyeyalevyyak klyyeaevyyrrk kylyveelyrrak klyvealyyrrok kyeeyallyyyak kyyyakkyyyyak kkkk....kkkk',
  '.....kk ....kyyk ...ktlltk ..ktyyyltk .ktayyyyltk kbbbbbbbbbbk kybtkkkktbyk kytkgeegktyk kytkevvektyk kytkeuuektyk kytekvvketyk kkkkkkkkkkkk',
  '.......kk ......kyk .....klyk ....klyk ...klyk ..klykk .klyyyykk kyyyyyyak kkkkaykk ...kyk ..kyk .kyk .kk',
  '.....kk .....kyk ....kylk ....kylk kkkkyllykkkk kylllllyyyak .ktyllyyyak ..ktyyyyakk ...ktyyak ...kyyyyk ..kyaakyyk ..kykkkkyk ..kk....kk'
];
icons.forEach((v,i)=>{ox=i*16;oy=96;stamp(2,1,v);});
function chunk(name,data){
  const tag=Buffer.from(name),out=Buffer.alloc(data.length+12);
  out.writeUInt32BE(data.length);tag.copy(out,4);data.copy(out,8);
  let crc=-1;
  for(const n of out.subarray(4,-4)){
    crc^=n;
    for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  out.writeUInt32BE(~crc>>>0,out.length-4);return out;
}
const hdr=Buffer.alloc(13);hdr.writeUInt32BE(W);hdr.writeUInt32BE(H,4);hdr.set([8,6],8);
fs.writeFileSync(path.join(__dirname,'../app/ebashnya/app/public/a/creators.png'),
  Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',hdr),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]));
