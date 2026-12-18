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
// Each character has its own body, face, costume and prop. The feet stay planted.
function creator(who,f){
  ox=f*32;oy=who*32;
  const bob=+(f===1),lift=+(f===3);
  if(who===0){
    // Ivar. Swept-back silver hair, brass monocle, forked beard and sun dial.
    stamp(7,22,`
      .kuvvvvvvvvuk
      .kuvevvvvvvuk
      .kuvevvuuvvuk
      kuvvevuaauvvik
      kuvegvtyytvvek
      kayyyyyttyyyak
      .kkkkk..kkkkk
      .kcbck..kcbcck
      .kkkkk..kkkkkk`);
    stamp(4,13+bob,`
      ....kkk....kkk
      ..kkayakkkkayakkk
      .kyevvvyyyyvvveyak
      .kavgevvaavvvevvak
      kueevvukaykuuvvvek
      kuevvvukalkuvkvevuk
      kuvvikuvkayvukkuvak
      kyaaakuvvkvvuk.kyyk
      .kffbkuevavvuk.kffbk
      .kfobkuevavvuk.kobk
      ..kk.kuvvavvuk..kk`);
    stamp(6,2+bob,`
      ......kkk..kk
      ...kkkiwikklik
      .kkiwwwwiwiik
      kiwwwwiiwiwiik
      .kiijjffffiiik
      .kijffffffofik
      kijiwwfooyayak
      .kifkkffkaigak
      .kifkkffkagwak
      .kjioofbbkakk
      ..kiwwwiiwiik
      ..kiwijkjiwik
      ...kiwwiwiik
      ...kjiiwikk
      ....kiwiki
      .....kiik
      .....kjk`);
    if(f===2)stamp(10,9,'ff');
    stamp(24,11,`
      kak kak ktk ktk kak kak ktk ktk kak kak ktk ktk kak kak ktk ktk kak kak ktk`);
    stamp(20,1+lift,`
      .....y
      ....kyk
      ..kkylakk
      .kaykekyak
      .kykgegkak
      kayegwgeyak
      .kakgegkyk
      .kaykekyak
      ..kkayakk
      ....kyk
      ....ktk`);
    stamp(22,20+bob,'kfffbk kfoobk .kkkk');
    if(lift)stamp(3,8,'.g. gwg .g.');
  }else if(who===1){
    // Miron. Square jaw, copper beard, bare forearms, leather apron, riveted maul.
    stamp(4,23,`
      ..kbbttbbbcccbttbbk
      ..kbbbtbbbbbbtbbcbk
      ..kccccbbkkbbccccck
      ..knnnnck..kcnnnnnk
      .kkccccck..kcccccckk
      .kbttbbck..kcbbttbbk
      kcbbybbck..kcbbbybbck
      kkkkkkkkk..kkkkkkkkkk`);
    stamp(1,12+bob,`
      ......kkk.......kkk
      ...kkkfoakkkkkkkyaokkk
      ..kfffooktbbbbbtkoofffk
      .kffoofokybbbbbykofooffk
      .kfoooobktyyyyyykboofofk
      kboobbckbtbbbbbtbkcboobk
      kaayyakbbbtbbbbbbbkyaayak
      kjsssmkbbbbyabbbbbkmsssjk
      ksnnsjkbbbyyyabbbbkjsnnsk
      kboofbkcccayyyaccckboofbk
      .kboobkyyyyyyyyyyykboobk
      ..kkk.kbbbkllkbbbk.kkk
      ......kbbbkaykbbbk`);
    stamp(5,3+bob,`
      ....kkk..kk.k
      ...ktoakkoakoa
      ..ktoyoytoooak
      .kbotttttoottbk
      .kbbofffffffobk
      .kborrrffrrrobk
      kfbfoffvofffofbk
      koofkkfoofkkfook
      .kboffoffoffobk
      .krttoobboottbk
      .krotayttaytork
      ..krttkkkttbrk
      ..krotototobck
      ...krotatatbk
      ....krooytbk
      .....krrrbk
      ......kyak
      ......kkk`);
    if(f===2)stamp(9,10,'ff....ff');
    stamp(24,11-lift,'kack kack ktck ktck ktck kack ktck ktck kack ktck ktck ktck ktck ktck ktck kack kack kkkk');
    stamp(20,5-lift,`
      .kkkkkkkkkk
      kmikmmmmkik
      kjmknjjnkmk
      kjjkayyakjk
      knnknttnknk
      kddkddddkdk
      .kkkaaaakk`);
    stamp(22,19+bob,'kbbfffbk kboooobk .kbbbbk ..kkkk');
    if(lift)stamp(21,1,'..o....y. y.....o.. ..a.....y');
  }else{
    // Lyra. High plum ponytail, pointed ears, doublet, open folio and quill.
    stamp(4,21,`
      ..kphhhhpppppppppk
      .kphqhhpppppphphhk
      kphhhppkyyyykpphhpk
      khhppkkknnnnkkkpphk
      kppkk.kcbbckbbk.kkk
      kk....kcbckkcbk
      ......kayakkyak
      .....kccbbkkcbck
      ....kccbbckkcbbck
      ....kkkkkk.kkkkkk`);
    stamp(3,12+bob,`
      .....kkk....kkk
      ...kkihqkkkkqhikk
      ..kipphhhkkhhhpik
      .kiwipphkaykhppwik
      .kmikphhkykhhpkimk
      .kijjkhhpyphhkjjik
      .kkyakphhyhhpkaykk
      ..kfokpppypppkofk
      ..kfbkayyyyyakbfk
      ...kkkppphpppkkk
      ....kphhqhqhhpk`);
    stamp(1,1+bob,`
      ....kkk
      ..kkqqhkk
      .kqhhhhhpk
      kqhhpppppakkkkkk
      khpphkkyahhqqhhhkk
      khppkkkphhqqqhqhhhk
      kphpk.khhqqhphhhqhk
      kppk.khhhqhpofpphhk
      kphk.khhhpfffffohpk
      kppk.kphoffffoffopk.k
      kphkfkphffkkffkkofkfk
      .kphkfohffvgffvgfook
      .kppkkbhoxffoffxobk
      .khhkkkboffccffobk
      .kphk..kkbofffobk
      kppk.....kkbbbkk
      khk
      kk`);
    if(f===2)stamp(11,12+bob,'ff..ff');
    stamp(22,7-lift,`
      ......kkk
      .....kgwk
      ....kgwik
      ...kgwwik
      ...kewikk
      ..kgwik
      ..kwik
      .kekk
      .kak
      ktk
      kk`);
    stamp(7,17+bob,`
      kk.............kk
      kawikk.....kkiwak
      .kiwwwikkkiwwwik
      .kaiijwikwijjiak
      .kriwwwikiwwwirk
      ..kajjiikiiijak
      ..krayyykyyyark
      ...krrrayarrrk
      ....kkkkykkkk`);
    stamp(5,19+bob,'kfffk kfoobk .kbbk');
    stamp(22,18+bob-lift,'kfffk kfoobk kbbbk');
    if(lift)stamp(26,3,'.y. ywy .y.');
  }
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
