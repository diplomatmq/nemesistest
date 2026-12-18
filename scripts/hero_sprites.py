"""Build the nine world-only heroes with Agent Sprite Forge (7c9266a).
Run python scripts/hero_sprites.py <path-to-agent-sprite-forge> [ids ...].
The editable masters below are the pixel-looks designs redrawn as articulated
PixelSpec layers. Coordinates are native pixels relative to the planted foot.
"""
import argparse
import json
import math
from pathlib import Path
import subprocess
import sys
import tempfile

from PIL import Image

OUT = Path(__file__).resolve().parents[1]/'app/ebashnya/app/public/a/heroes'
PALETTE = dict(k='0c0d11',d='2e222f',n='3e3546',s='625565',m='7f708a',i='9babb2',
               w='c7dcd0',W='ffffff',t='9e4539',b='6e2727',o='cd683d',a='fbb854',
               y='fbff86',f='e4af91',u='be5d5d',e='ffceac',r='ae2334',h='571d32',
               p='e9d8d1',v='ba939a',g='82b747',z='40752a',G='bbdd79',
               B='4d9be6',C='8fd3ff',D='25455f',T='0b5e65',L='1ebc73',
               P='673b8b',V='b382ed')
HEROES = {}


def hero(name, **parts):
    HEROES[name] = parts


# Editable 1x masters. The near-black contour, steel, leather and skin ramps
# come from the executioner and fairy. Origin is the centre of the feet.
hero('paladin', stance=4, width=6, sleeve='sii', hand='sii', boot='nsi', heavy=True,
     head=(-5,-26,"""
       ...wwwww
       ..wwwiiwi
       .wwwiaiiii
       wwiaaaaaiis
       wiiaiaiiiis
       iaaaaaaaaas
       isfeeeeffas
       iaffkffkfas
       iafffffffas
       isufffffuas
       .ssuuuuuss
     """),
     back=(-5,-26,"""
       ...wwwww
       ..wwwwiii
       .wwwwiiiii
       wwwiiiiiiis
       wwiiiiiiiis
       wiiiiiiiiss
       iiiiiiiiiss
       iiiiiiiisss
       saaaaaaaaas
       sssssssssss
       .sssssssss
     """),
     body=(-7,-15,"""
       .www.......www
       wwwwaaawaaawwwi
       wiwwiiiiiiiiiis
       aiaawiiiiisaais
       ...wiiiiiiss
       ...iiiiiiiss
       ...sssssisss
       ..ndddaaadddn
       ..iiisaDasiii
       .iiissaDasisss
       .sssssaDasssss
       .....saDas
     """),
     cloak=(-6,-14,"""
       .DDDDDDDDDDD
       .DDBBBBBBDDD
       .DBBBBBBBDDD
       .DBBBBBBBDDD
       .DBBBBBBDDDD
       DDBBBBBBDDDDD
       DDBBBDBBDDDDD
       DDBBDDBBDDDDD
       DDBBDDDBDDDDD
       aaaaaaaaaaaaa
     """),
     grip=(-11,-8),other=(9,-9),angle=-8,
     weapon=(4,13,"""
       ...aaa
       .ayyyyyaa
       .aywwiwaa
       .awiwiiaa
       .aiiiiiaa
       .aaaaaaaa
       ....b
       ....o
       ....o
       ....b
       ....o
       ....o
       ....b
       ....o
       ....o
       ....b
       ....a
     """),
     shield=(-3,-6,"""
       aaaaaaaaa
       awwwwwwia
       awiiyiiia
       awiiyiiia
       awyyyyyia
       aiiiyiiia
       aiiiyiiia
       .aiiyiia
       .aiiyiia
       ..aiyia
       ...aaa
     """))
hero('vampire', stance=3,width=4,sleeve='dns',hand='vpp',boot='ddn',
     head=(-5,-26,"""
       ...nnnn
       .nnnnnnnn
       nnsnnnnddd
       nnnnnndddd
       nddpdddppd
       dppppdpppv
       dppppppppv
       vppkpppkpv
       vppppppppv
       .ppwpwpvv
       ..vvvvvv
     """),
     back=(-5,-26,"""
       ...nnnn
       .nnnnnnnn
       nnsnnnnddd
       nnnnnndddd
       nnnnnddddd
       nnnddddddd
       nndddddddd
       nddddddddd
       .ddnddddd
       ..ddddd.
     """),
     body=(-4,-15,"""
       .r.ppp.r
       rrrppprrr
       ndnrarndn
       nnnpppndd
       .nnnpndd
       .nnnnndd
       .nnddndd
       .dddaad.
       .nnndddd
       .nnd.ddd
     """),
     cloak=(-11,-18,"""
       rrr...............rrr
       .rrrr...........rrrr
       ..hrrrr.......rrrrh
       ...hrrrrr...rrrrrh
       ....hhrrrrrrrrrhh
       .....hhrrrrrrrhh
       .....hrrrrrrrrhh
       .....hrrhrrrrrhh
       ....hrrrhrrrrrhhh
       ....hrrhhrrrhhrhh
       ...hrrrhhrrrhhrhhh
       ...hrrhhrrrrhhrhhh
       ..hrrrhhrrrrhhhrrhh
       .hrrrhhhrrrhhhhrrhhh
       hrrrh..hrhh..hhhrrrhh
       hrh....hh.....hh..rhh
       h...................h
     """),
     grip=(8,-9),other=(-7,-8),angle=25,thrust=True,
     weapon=(2,13,"""
       ..r
       ..r
       ..ur
       ..ur
       ..ur
       ..ur
       ..ur
       ..ur
       ..ur
       ..ur
       ..rr
       aaayaa
       ..b
       ..b
       ..b
       ..a
     """))
hero('orc', stance=5,width=7,sleeve='zgg', hand='zgg', boot='dbt', heavy=True,
     head=(-8,-26,"""
       .w.............w
       wi....tooot....iw
       wi..tooooooot..iw
       wwi.tooooootttiiw
       .iitoooottttttii
       ...ottotttttt
       ..tttggtggtggt
       gggggggggggggzgzz
       .zzggkgggggkgzz.
       ...ggggggggggz
       ...gWgggggggWz
       ...gWkzzzzzkWz
       ....zggggggzz
     """),
     back=(-8,-26,"""
       .w.............w
       wi....tooot....iw
       wi..tooooooot..iw
       wwi.tooooootttiiw
       .iitoooottttttii
       ...ottotttttt
       ..tttottottttt
       gggtttttttttttgzz
       .zztttbtbttbtzz
       ...zzbbbbbttzz
       ....zzgggggzz
       ....zzzzzzzzz
     """),
     body=(-9,-15,"""
       .eff...........ff
       eeffeffffffffefffe
       .uffuffffuffufffu
       .ggzguufuuuffggzg
       ..ffefeffeffeezg
       ...ufuggttgufgz
       ...zzggttggggzz
       ..bbtttbbbbbbbbb
       ..bbbbbiibbbbbbb
       ..ttoottttooottt
       .tttttbbttttbttt
       ....b.bttbtb.b
     """),
     spine=(-4,-13,'tgggggggt gtgggggtg ggtgggtgg gggtttggg gggtttggg ggtgggtgg gtgggggtg bbbbmbbbb'),
     grip=(10,-9),other=(-11,-7),angle=5,
     weapon=(1,14,"""
       .o..w
       .b.wwi
       wiissw
       sissiw
       .b.siw
       .o.siw
       .o.iw
       .b.w
       .o
       .o
       .b
       .o
       .o
       .b
       .o
       .o
       .b
       .o
     """))

hero('duelist',stance=3,width=4,sleeve='vpp',hand='uff',boot='ddn',thrust=True,
     head=(-10,-26,"""
       .pppp
       ppvvpp
       v...vvp.rrr
       ......prrrrh....rr
       ......ayyyyyrarrh
       .....rrrrrrraaah
       ...rrrrrraaattt
       .rrraaaatttefftb
       aaaaahhttfeefftb
       .hhhhttbfkffkftb
       .....tbbffffffbtb
       ....tttbuffffubtb
       ....tbtt.uuuu.btb
       .....bb.......bb
     """),
     back=(-10,-26,"""
       .pppp
       ppvvpp
       v...vvp.rrr
       ......prrrrh....rr
       ......ayyyyyrarrh
       .....rrrrrrraaah
       ...rrrrrraaahhh
       .rrraaaattttttb
       aaaaarhttttttttb
       .hhhhttbbttttbtb
       .....tbbttttbbbtb
       ....tttbtttbbbtbb
       ....tbttbtbbtbbtb
       .....bb..bb..bbb
     """),
     body=(-5,-14,"""
       .rrpppprr
       rrrvppvrrr
       rrhrvvrhrr
       .rrhprhhr
       .rrhahhhr
       .dddadddd
       .rrahharr
       rrannnnarr
       rannddddar
       a........a
     """),
     cloak=(-6,-12,"""
       .rrrrrrrrrr
       .rrrhhrrrrh
       .rrrhrrrrrh
       ..rrhrrrrh
       ..hhhhhhhh
       .rrrhrrrrrh
       .rrrh.hrrrh
       rrrh....hrrh
       rrah....harr
       aa........aa
     """),grip=(8,-10),other=(-6,-9),angle=25,
     weapon=(2,14,"""
       ..W
       ..w
       ..w
       ..w
       ..w
       ..w
       ..w
       ..w
       ..w
       ..w
       ..w
       ..w
       aaaaa
       ..t.a
       ..t.a
       ..aaa
     """))
hero('berserker',stance=5,width=6,sleeve='uff',hand='uff',boot='dbt',heavy=True,
     head=(-6,-27,"""
       ....r..r
       ....rooor
       ...roooor
       ....roooor
       ....rrooor
       ...ffroooff
       ..feefrrfff
       ..ffffffffu
       .ffkffffffkf
       .uffkfffkffu
       ..ufnfffnfu
       ..ttooooott
       ..toobbbott
       ...oooooot
       ...ootoott
       ...tt..tt
       ...aa..aa
       ...ot..ot
     """),
     back=(-6,-27,"""
       ....r..r
       ....rooor
       ...roooor
       ....roooor
       ....rrooor
       ...ffroooff
       ..ffuroortf
       ..ffuroortf
       .fffuromrtff
       .uffuroortfu
       ..uffroortf
       ...ufrooru
       ....froor
       .....rot
       ......t
     """),
     body=(-9,-15,"""
       .fff..........fff
       ffffffffffffffffff
       fuffffffuffffffuff
       .uuufuuuuuuufuufu
       ...uffffuffffuu
       ...ufufffffufuu
       ...uffffuffffuu
       ...ddddsiisdddd
       ..bttoooootttttb
       ..tttttbbttttbbb
       ..tb.bttttbb..bb
       ......ttttb
     """),
     spine=(-6,-14,'ffffffffffff fffffuffffff ffffufufffff fffufffuffff fuffffffufff uffffffffffu uuffffffffuu dddddddddddd'),
     grip=(-10,-10),other=(10,-7),angle=-5,
     weapon=(4,13,"""
       .w.....w
       wiw.o.wiw
       wiissiisw
       wismnmsiw
       wis.t.siw
       .w..o..w
       ....o
       ....b
       ....o
       ....o
       ....b
       ....o
       ....o
       ....b
       ....o
       ....o
       ....i
     """))
hero('ranger',stance=3,width=4,sleeve='uff',hand='btt',boot='dbt',aim=True,
     head=(-11,-26,"""
       ....LLLL
       ..LLLTTTa
       .LLTT..aaaLLL
       .LTT..LLLLLTTTT
       LTT..LLLLTTTTTTT
       LTT..LLLTTffTTTT
       LT.e.LLTTffffTTT..e
       T..eeTTTfffffffTfee
       T...fTffkffkfffTf
       ...T.TufffffffuT
       ...T.TTuffffuuTT
       ..T...T.uuuu.TT
       ..T
     """),
     back=(-11,-26,"""
       ....LLLL
       ..LLLTTTa
       .LLTT..aaaLLL
       .LTT..LLLLLTTTT
       LTT..LLLTTTTTTTT
       LTT..LLTTTTTTTTT
       LT.e.LLTTTTTTTTT..e
       T..eeTTTTTTTTTTTfee
       T...fTTTTTTTTDTTf
       ...T.TTTTTTTDDTT
       ...T.TTTTTTDDDTT
       ..T...T.TTTDDTT
       ..T
     """),
     body=(-8,-15,"""
       .w.w.LLLLLLL
       .iwiiTTLLLTTT
       ..bbTTTTTTTtT
       ..btTTTTTttTT
       ..btTTTttTTT
       ...bTttTTTTT
       ....tTTTTTTT
       ....bbbbaabb
       ...TTTLLTTTTT
       ...TTLTTTTTTT
       ..aaaTTTTTTaaa
       .....aTTTTa
       ......aaaa
     """),
     spine=(-7,-16,'w.w.w.. .i.i.i. .ttttt. ..btto. ..bttt. ...bttt ...btttt ....btttt .....btbt'),
     grip=(9,-12),other=(-7,-7),angle=0,
     weapon=(0,11,"""
       a
       ia
       i.a
       i..a
       i...a
       i...a
       i...a
       i..a
       i.a
       ia
       it
       it
       it
       ia
       i.a
       i..a
       i...a
       i...a
       i..a
       i.a
       ia
     """))
hero('assassin',stance=6,width=4,sleeve='dns',hand='nsn',boot='dns',thrust=True,
     head=(-6,-23,"""
       ...ww....w
       ...wiwwwwww
       ..iwwwwiwwwi
       .wwwiwwiwiwii
       wwiiwwiifiiwi
       .wiiwiffeffii
       .iwiifkffkfii
       .iiindddddndi
       ..indnnnnnd
       ....nddddd
     """),
     back=(-6,-23,"""
       ...ww....w
       ...wiwwwwww
       ..iwwwwiwwwi
       .wwwiwwiwiwii
       wwiiwwiiiiiii
       .wiiwiiiiiiii
       .iiwiiiiisiii
       .iiiiiisssssi
       ..iisissssi
       ....ssssss
     """),
     body=(-6,-14,"""
       ...smmmsmmms
       .uunnsmmsnnfu
       uufnnsnmnndff
       .undnnnndnd
       ..nnnndddd
       .nnnddnnd
       .PPPVVPPP
       nnVPndddnnn
       nnVPndddnnnn
       .nP....nnnnd
       .VP.....nddd
     """),
     cloak=(-14,-22,"""
       .www
       wiiiii
       i...iiii
       ......iiii
       ........iiii
       ...ii.....iiiii
       ..iwwii.....iim
       .ii..iiiiiiimm
       ii.......mmm
     """),
     grip=(9,-8),other=(-9,-9),angle=40,
     weapon=(2,7,'..V ..V ..VP ..VP ..VP .sms ..n ..d ..d ..m'),
     offhand=(-6,1,'.....ms ....mV ...sV ..VP .VP V'))
hero('monk',stance=5,width=5,sleeve='uff',hand='vpp',boot='nvi',heavy=True,thrust=True,
     head=(-5,-25,"""
       ...eeeee
       .eeefffff
       .eefffffff
       eefufffuffu
       effufffuffu
       fffffffffff
       fffkfffkfff
       ufffffffffu
       .ufffffffu
       ..uufffuu
     """),
     back=(-5,-25,"""
       ...eeeee
       .eeefffff
       .eefffffff
       eeffffffffu
       efffffffffu
       ffffffffffu
       fffffffffuu
       uffffffffuu
       .uffffffuu
       ..uufffuu
     """),
     body=(-7,-15,"""
       ..fT.......Ta
       .ffLTfffffTLa
       ffffLTfffTLaaa
       .ufufLTTTLaaao
       ..ufffLLaaaaoo
       ..ufffaaaaao.o
       ..ffaaaaaooo.o
       ..aaaaoooooot
       ..nnnndddnnn
       .aaaoondnaaaa
       aaaaoondnaaaao
       aaaaoondnoaaao
       oooooondnooooo
     """),
     spine=(-4,-14,'TTTTTTTT fffffaao ffffaayo fffaayoo ffaayooo faayaooo aaayoooo nnnnnnnn'),
     grip=(8,-16),other=(-9,-12),angle=0,
     offhand=(-2,-2,'uffu efff pppp vvvv pppp'))
hero('gunner',stance=4,width=6,sleeve='nsi',hand='btt',boot='dbt',heavy=True,aim=True,
     head=(-8,-24,"""
       ....tttttttt
       ...ttoottttbb
       ..tbbatbbatbbt
       ..baCCBaaCCBab
       .tbaCBBaaCBBabt
       .bbtaabbbbaatbb
       .ttfffffffffutb
       .bffkffffffkffb
       .bufffuuuufffub
       wwwwfffuufffwwww
       .wwwwwwwwwwwwwi
       ..iiiwwwwwiiii
       .....iwwwii
       ......iiwi
     """),
     back=(-8,-24,"""
       ....tttttttt
       ...ttoottttbb
       ..ttoottttbbbt
       ..ttttttbbbbbb
       .tttttttbbbbbbt
       .bbbbbbbbbbbbbb
       .ttbbbbbbbbbbbt
       .bwwwwwwwwwwwwb
       .bwwwwwwwwwwiib
       wwwwwwwwiiiiiiii
       .iiiiiiiiiiiiii
       ..iiiiiiiiiiii
     """),
     body=(-9,-13,"""
       .DDD..........DDD
       BBBBBDDDDDDDDBBBBB
       aaaBDDDDDDDDDBaaaa
       .iwBDDDDDDtDDDBwi
       .siDDDDDttDDDDisi
       ...DDDttDDDDDDD
       ...DttDDDaaDDDD
       ..bbbbbbbaabbbbb
       .oyaBBBBBDDBBBBB
       .aytaaaaaaaaaaaa
     """),
     spine=(-6,-12,'BBBBBBBBBBBB DDBBBBBBBBDDD DDDDBBBBBBDDD DDDBBBBBBDDDD bbbbbbbbbbbbb DDDBBBBBBDDDD'),
     grip=(6,-8),other=(-8,-8),angle=36,
     weapon=(2,11,"""
       ayaaya
       .aaaa
       .aia
       .iBD
       .iBD
       .iBD
       .iBD
       .aaa
       .btb
       bttoa
       .btb
       .btb
       .btb
       .ttb
       .ttb
       .bb
     """))


def grid(rows):
    return rows.strip().split()


def sprite(name, back=False, state='idle', frame=0, outfit=0):
    h = HEROES[name]
    if outfit:
        from hero_gear import dress
        h=dress(name,h,outfit)
    canvas = [['.']*64 for _ in range(60)]
    direction = -1 if back else 1
    run, attack = state=='run', state=='attack'
    step = (0,1,2,0,-1,-2)[frame] if run else 0
    lift = (0,1,0,0,1,0)[frame] if run else 0
    weight = h.get('heavy')
    bounce = -lift if run else (0,-1,-1,0)[frame] if not attack else (0,-1,-1,0,1,0)[frame]
    lean = ((-1,-1,1,2,2,1)[frame] if attack else int(run))*direction

    def draw(pixels, border=True):
        if border:
            for x,y in pixels:
                for dx,dy in ((0,-1),(0,1),(-1,0),(1,0)):
                    canvas[54+y+dy][32+(x+dx)*direction]='k'
        for (x,y),c in pixels.items():
            canvas[54+y][32+x*direction]=c

    def stamp(part, dx=0, dy=0):
        ox,oy,rows=part
        points={(ox+i+dx,oy+j+dy):c for j,row in enumerate(grid(rows))
                for i,c in enumerate(row) if c!='.'}
        draw(points)

    def cloth():
        if 'cloak' in h:
            x,y,rows=h['cloak']
            flutter=(1 if step>0 else -1 if step<0 else 0) if run else int(frame==2)
            draw({(x+i+lean+round(j*flutter/12),y+j+min(0,bounce)):c
                  for j,row in enumerate(grid(rows)) for i,c in enumerate(row) if c!='.'})

    if not back:
        cloth()
    for side in (-1,1):
        up=0 if not run else ((0,2,3,1,0,0) if side<0 else (1,0,0,0,2,3))[frame]
        dx=step*side if run else (side*int(attack and frame in (3,4)))
        x=side*h['stance']+dx
        a,b,c=h['boot']
        boot=[b+b+b+a,b+b+b+a,a+a+a+a,b+b+b+a,c+b+b+b+a,a+a+a+a+a]
        if not weight:
            boot=[row[1:] for row in boot]
        stamp((x-len(boot[-1])//2,-6-up,' '.join(boot)))
    stamp(h['body'],lean,bounce)
    if back:
        if 'cloak' in h:
            cloth()
        else:
            stamp(h['spine'],lean,bounce)
    if 'front' in h:
        stamp(h['rear' if back else 'front'],lean,bounce)
    stamp(h['back' if back else 'head'],lean,bounce)
    if 'crest' in h:
        stamp(h['crest'],lean,bounce)
    for main in (False,True):
        x,y=h['grip' if main else 'other']
        side=1 if x>0 else -1
        shoulder=(side*h['width']+lean,-13+bounce)
        x+=lean
        y+=bounce
        angle=h['angle']
        if run:
            x+=side*int(lift)
            y+=step*side
            angle+=step*(3 if weight else 5)
        elif attack:
            if main:
                if name=='ranger':
                    angle=0
                    x+=(0,1,2,3,2,1)[frame]
                    y-=(0,1,2,2,1,0)[frame]
                elif h.get('aim'):
                    angle=(26,54,78,90,90,55)[frame]
                    x+=side*(0,0,1,3,1,0)[frame]
                    y-=(0,1,3,4,3,1)[frame]
                elif h.get('thrust'):
                    x+=side*(-1,-2,3,5,3,1)[frame]
                    y-=(0,1,1,2,2,1)[frame]
                    angle=(25,55,80,90,86,52)[frame]
                else:
                    angle=side*(43,22,-9,55,100,58)[frame]
                    x+=side*(0,0,0,3,3,1)[frame]
                    y-=(2,4,6,3,2,1)[frame]
            elif name=='ranger':
                x+=(3,7,9,10,7,3)[frame]
                y-=(1,3,5,5,3,1)[frame]
            else:
                x+=side*(0,1,1,0,-1,0)[frame]
                y-=(0,1,2,2,1,0)[frame]
        elif frame==3 and main:
            angle+=side*5
            y-=1
        radius=2 if weight else 1
        arm={}
        for i in range(12):
            cx=round(shoulder[0]+(x-shoulder[0])*i/11)
            cy=round(shoulder[1]+(y-shoulder[1])*i/11)
            for u in range(-radius,radius+1):
                for v in range(-radius,radius+1):
                    if abs(u)+abs(v)<=radius+1 and (not weight or u<2):
                        arm[cx+u,cy+v]=h['sleeve'][0 if u==(1 if weight else radius) or v==radius else 1]
        if name=='monk' and not attack:
            elbow = (x,y+4) if main else (x+1,y+3)
            for i in range(5):
                cx=round(shoulder[0]+(elbow[0]-shoulder[0])*i/4)
                cy=round(shoulder[1]+(elbow[1]-shoulder[1])*i/4)
                for u in (-1,0,1):
                    for v in (-1,0,1):
                        arm[cx+u,cy+v]='u' if v==1 else 'f'
            for v in range(5):
                for u in (-1,0,1):
                    arm[x+u,y+v]='p' if v in (1,3) else 'v'
        draw(arm)
        if main and 'weapon' in h:
            ax,ay,rows=h['weapon']
            rows=grid(rows)
            cos,sin=math.cos(math.radians(angle)),math.sin(math.radians(angle))
            points={}
            for v in range(-22,23):
                for u in range(-22,23):
                    a,b=round(ax+cos*u+sin*v),round(ay+cos*v-sin*u)
                    if 0<=b<len(rows) and 0<=a<len(rows[b]) and rows[b][a]!='.':
                        points[x+u,y+v]=rows[b][a]
            if name=='ranger' and attack and frame<4:
                for u in range(-10,6):
                    points[u,-2]='w'
            draw(points)
        a,b,c=h['hand']
        fist=[b+b,b+a] if not weight else [b+b+b,b+b+a,a+a+a]
        draw({(x-len(fist[0])//2+u,y-len(fist)//2+v):col
              for v,row in enumerate(fist) for u,col in enumerate(row)},border=main and 'weapon' in h)
        if main and 'fist' in h:
            stamp(h['fist'],x,y)
        if not main and 'shield' in h:
            stamp(h['shield'],x,y)
        if not main and 'offhand' in h:
            stamp(h['offhand'],x,y)
    return [''.join(row) for row in canvas]


def render(tool, folder, name, frames):
    spec=dict(schema='codeart2d.pixelspec.v1',name=name,canvas=[64,60],anchor_px=[32,54],
              palette=PALETTE,layers=[dict(name='figure',origin=[0,0],rows=frames[0])])
    if len(frames)>1:
        spec['frames']=[dict(name=f'f{i:02}',layers=dict(figure=dict(rows=rows))) for i,rows in enumerate(frames)]
    source=folder/(name+'.json')
    source.write_text(json.dumps(spec))
    dest=folder/name
    subprocess.run([sys.executable,str(tool),'--spec',str(source),'--output-dir',str(dest),
                    '--strict-qc'],check=True,stdout=subprocess.DEVNULL)
    files=list(dest.glob('*/frames/*.png'))
    images={f.stem:Image.open(f).convert('RGBA') for f in files}
    if len(frames)==1:
        return [next(iter(images.values()))]
    return [images[f'f{frames.index(f):02}'] for f in frames]


def build(tool, folder, name):
    master=sprite(name)
    still=render(tool,folder,name+'_master',[master])[0]
    frames=[sprite(name,back,state,i) for back in (False,True)
            for state,count in [('idle',4),('run',6),('attack',6)] for i in range(count)]
    frames[0]=master
    images=render(tool,folder,name,frames)
    sheet=Image.new('RGBA',(16*64,2*60))
    assert images[0].tobytes()==still.tobytes()
    for i,im in enumerate(images):
        x,y,r,b=im.getbbox()
        if i==0:
            assert x>=15 and r<=49 and y>=23, (name, 'portrait cropped')
        assert x>0 and y>0 and r<64 and b==55,(name,i,(x,y,r,b))
        assert set(im.getchannel('A').tobytes())=={0,255}
        sheet.paste(im,(i%16*64,i//16*60))
    still.save(OUT/(name+'-master.png'))
    sheet.save(OUT/(name+'.png'),optimize=True)
    print(name,still.getbbox(),len(set(im.tobytes() for im in images)),'unique frames')


def build_gear(tool,folder,name):
    # Two sets with independent weapon, armor and combined states.
    frames=[sprite(name,back,state,i,outfit)
            for outfit in range(1,7) for back in (False,True)
            for state,count in [('idle',4),('run',6),('attack',6)] for i in range(count)]
    sheet=Image.new('RGBA',(16*64,12*60))
    for i,im in enumerate(render(tool,folder,name+'_gear',frames)):
        x,y,r,b=im.getbbox()
        assert 0<x and r<64 and y>0 and b==55,(name,i,(x,y,r,b))
        if i%32==0:
            assert x>=15 and r<=49 and y>=23,(name,i,'portrait cropped')
        sheet.paste(im,(i%16*64,i//16*60))
    sheet.save(OUT/(name+'-gear.png'),optimize=True)
    print(name,len(frames),'equipment frames',flush=True)


if __name__=='__main__':
    OUT.mkdir(exist_ok=True)
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('forge',type=Path)
    parser.add_argument('--gear',action='store_true')
    parser.add_argument('classes',nargs='*')
    parser.add_argument('--audit-dir',type=Path,help='Keep PixelSpec files, individual PNGs and Forge QA reports')
    args=parser.parse_args()
    tool=args.forge/'skills/codeart2d/scripts/render_pixelspec.py'
    if args.audit_dir:
        args.audit_dir.mkdir(parents=True,exist_ok=False)
    with tempfile.TemporaryDirectory() as d:
        for cls in args.classes or HEROES:
            (build_gear if args.gear else build)(tool,args.audit_dir or Path(d),cls)
