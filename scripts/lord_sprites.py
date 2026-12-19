"""Original 1x boss masters for Agent Sprite Forge. Run lord_sprites.py <forge root>."""
from pathlib import Path
import math
import sys
import tempfile
from hero_sprites import render, PALETTE, OUT
from PIL import Image

NAMES=('heartwood','hourglass','inkking','marsh','kiln','sunlion','tide','eclipse','architect')
PALETTE.update(j='3f252b',l='99512f',A='ffc458',F='fff5bd',R='ff4931',Y='ffe64c',
               H='2d193f',M='ee61a7',J='254744',q='74f8cf',U='56a2ac',S='95ecff',
               N='24304a',I='798dd9',X='411e28',O='ff8529',E='ecf5ff',Z='8b5aaf')


class Pixels:
    def __init__(self):
        self.rows=[['.']*64 for _ in range(60)]

    def put(self,x,y,col):
        assert 0<=x+32<64 and 0<=y+54<60,(x,y,col)
        self.rows[54+y][32+x]=col

    def layer(self,dots,border=True):
        if border:
            for x,y in dots:
                for a,b in ((1,0),(0,1),(-1,0),(0,-1)):
                    self.put(x+a,y+b,'k')
        for (x,y),c in dots.items():
            self.put(x,y,c)

    def line(self,x,y,u,v,ramp,width=1,border=True):
        n=max(abs(x-u),abs(y-v),1)
        dots={}
        for i in range(n+1):
            for j in range(width):
                for l in range(width):
                    a=round(x+(u-x)*i/n)+j-width//2
                    b=round(y+(v-y)*i/n)+l-width//2
                    dots[a,b]=ramp[min(len(ramp)-1,(j+l)*len(ramp)//(width*2))]
        self.layer(dots,border)

    def gem(self,x,y,w,h,ramp,point=False,border=True):
        dots={}
        for j in range(-h,h+1):
            r=round(w*(1-abs(j)/h if point else math.sqrt(1-(j/(h+.26))**2)))
            for i in range(-r,r+1):
                f=.5+.24*i/w+.27*j/h+.22*((i/w)**2+(j/h)**2)-.18
                dots[x+i,y+j]=ramp[max(0,min(len(ramp)-1,int(f*len(ramp))))]
        self.layer(dots,border)

    def mask(self,x,y,art):
        # Left half including centre. The middle pixel is written once.
        d={}
        for j,row in enumerate(art.split('/')):
            for i,c in enumerate(reversed(row)):
                if c!='.':
                    d[x-i,y+j]=d[x+i,y+j]=c
        self.layer(d)

    def arc(self,x,y,r,c):
        for deg in range(360):
            a=math.radians(deg)
            self.put(x+round(math.cos(a)*r),y+round(math.sin(a)*r),c)


def paint(index,frame):
    s=Pixels()
    L,G,M=s.line,s.gem,s.mask
    # y=0 is the planted foot. Raise weapons, brace, then follow through.
    dy=(0,-1,-2,-1,-2,-3,2,1)[frame]
    arm=(0,-1,-2,1,-7,-11,5,3)[frame]
    bend=(0,1,2,1,2,3,-2,-1)[frame]
    glint='W' if frame in (2,5,6) else 'F'
    sides=(-1,1)
    def feet(span,ramp):
        for d in sides:
            L(d*(span-2),-12+dy,d*span,-3,ramp,7)
            G(d*(span+1),-3,5,2,ramp)
    def crown(y):
        for d in sides:
            L(d*4,y+3,d*8,y-2,'yal',3)
            L(d*3,y+3,d*4,y-3,'yal',2)
        G(0,y,2,4,'Fao',True)
        L(-6,y+3,6,y+3,'yal',2)
        G(0,y+3,1,1,'MR')

    if index==0:  # Thorn stag. Branching antlers, amber heart, stone fists.
        feet(8,'olbj')
        for d in sides:
            L(7*d,-30+dy,17*d,-38+dy,'alb',4)
            L(17*d,-38+dy,19*d,-46+dy,'olb',3)
            L(16*d,-37+dy,24*d,-40+dy,'olb',2)
            L(24*d,-40+dy,25*d,-44+dy,'aol',2)
            L(13*d,-36+dy,11*d,-43+dy,'olb',2)
            G(d*20,-42+dy,3,2,'Ggz')
            G(d*25,-45+dy+frame%2,2,2,'agz')
            L(10*d,-22+dy,d*20,-12+arm,'lbj',6)
            G(16*d,-23+dy,7,6,'GgzzJ')
            G(12*d,-26+dy,5,4,'Ggz')
            x=22*d
            G(x,-10+arm,6,6,'ismnd')
            L(x-4,-11+arm,x+4,-11+arm,'aol',2)
            for i in (-3,0,3):
                L(x+i,-8+arm,x+i,-5+arm,'snn',2)
        M(0,-25+dy,'looooollo/lllaollloj/ljlololllj/lloljjjll/llojagggg/lblaggzz/llozzzjj/looljol/loljjoj/llolll/zzgzg/ggjgj/ljblj/bjjbb')
        G(0,-17+dy,4,5,'alzj',True)
        G(0,-17+dy,2,3,glint+'YO',True)
        M(0,-36+dy,'...gggg/gzggzzggg/.zzlllol/..loollla/.lbojlllo/.lbjjjlo/.lbqqjll/..ljjjjl/...jblol/....jloj/....looj/.....jkk')
        L(0,-38+dy,0,-34+dy,'Y',1,False)
    elif index==1:  # Owl with a clock for a breastplate
        for d in sides:
            for n in range(4):
                x=(26-n*3)*d
                y=-24+n*6+arm
                L(7*d,-19+dy+n,x,y,'ECBD',5)
                L(x,y,x+d*2,y-5,'SCB',2)
            G(d*11,-15+dy,5,8,'iBDN',True)
            G(d*5,-3,3,1,'EBS')
        M(0,-35+dy,'E......./CE....EE/SCE..EECC/.SCBECECS/.SBDDCBBC/.BDDNNNDB/..BDNNNN/..CCBDDDB/..ECCCCCE/..SECCCCB/...SBBBB/...SCBB/...SCC')
        for d in sides:
            G(d*5,-28+dy,4,4,'CEBD')
            G(d*5,-28+dy,2,2,'SBBN')
            s.put(d*5,-29+dy,'W')
        G(0,-25+dy,1,2,'yao',True)
        G(0,-14+dy,10,9,'yalo')
        G(0,-14+dy,8,7,'NDD')
        for i in range(12):
            t=i*math.pi/6
            s.put(round(7*math.sin(t)),-14+dy+round(6*math.cos(t)),'F')
        L(0,-14+dy,0,-19+dy,'W',1,False)
        L(0,-14+dy,4,-12+dy-bend,'a',1,False)
        G(0,-14+dy,1,1,'F')
    elif index==2:  # The king who erased his own name
        feet(6,'nHd')
        for d in sides:
            L(d*5,-23+dy,d*14,-6,'rhb',6)
            L(d*13,-7,d*18,-4-bend,'tr',2)
        M(0,-26+dy,'..rrhrh/...hMbh/...dprp/...ddpr/....ndp/....nnd/..oaaoa/..bbbbb/...nHHH/...snnH/..snndH/..snddH/.sndnHH/.sndnHH/sndnnHH/sndnnHH/nndnnHH/nndnnHH/.brrbrr')
        L(4,-22+dy,11,-19+arm//2,'snH',5)
        L(-6,-21+dy,-12,-15+arm//2,'snH',5)
        # Ink sword. In the strike frames the cutting edge sweeps down.
        x,y=-12,-15+arm//2
        tip=(-27,-37+dy) if frame<4 else (-18,-46) if frame<6 else (-28,-4)
        L(x,y,*tip,'EMr',3)
        L(x+1,y-1,*tip,'W',1,False)
        L(x-5,y+1,x+4,y-5,'aol',2)
        G(x,y,3,2,'pud')
        G(10,-18+arm//2,3,3,'yal')
        M(0,-38+dy,'...nnnn/..snsnn/.snnnnd/.nndddd/.ndpppu/.nupkkp/.nupppe/.nnpppu/..dnupp/..brrtrr/.rrMrrhh/..hrhrh')
        for d in sides:
            L(d*6,-35+dy,d*14,-27+dy,'nH',2)
        crown(-40+dy)
        L(6,-29+dy,17,-34+dy,'Mrh',3)
        L(17,-34+dy,27,-31+dy+bend,'rh',2)
    elif index==3:  # Walking salt shrine carried by a giant toad
        for d in sides:
            G(16*d,-9+dy,9,7,'gzJJ')
            G(20*d,-3,7,2,'GzJ')
            L(15*d,-20+dy,18*d,-24+arm,'lbj',3)
            G(18*d,-24+arm,4,4,'aol')
            G(18*d,-24+arm,2,2,'qLT')
        G(0,-12+dy,17,10,'qLzJJ')
        G(0,-9+dy,12,7,'Faw')
        for d in sides:
            L(11*d,-12+dy,10*d,-4,'zJJ',5)
            G(10*d,-3,4,2,'Ggz')
        M(0,-27+dy,'...Gggzzzzzzzz/...gggggggggg/..gGgggzzzzzzz/.ggggzzggggzzzz/gggzzzzzgggzzzz/zzzzzzzzzzzzzzzz/JJJJJJJJJJJJJJJJ/Jkkkkkkkkkkkkkkk/.Jwrrhhhhhhhhhh/.JJwwrrrrrrrrr/..zzzGGGGGggg/....zzzzzzzzz')
        for d in sides:
            G(9*d,-26+dy,5,5,'GgzJ')
            G(9*d,-26+dy,3,3,'FYao')
            L(9*d,-28+dy,9*d,-25+dy,'k',1,False)
        M(0,-40+dy,'....yy/....ao/...JTT/..JTTTT/.JTTTTTT/Ggzzzzzzz/yyaaaaaaa/..lbaulo/..lbaulo/..lbaulo/..lbaulo/..aaaaaaaa')
        G(0,-32+dy,2,3,'SqT',True)
        G(0,-11+dy,3,3,'yal');s.put(0,-11+dy,'k')
    elif index==4:  # A smelter whose two gauntlets double as furnaces
        feet(10,'snd')
        for d in sides:
            for i in range(3):
                x=(8+4*i)*d
                L(x,-22+dy,x+d*2,-34+dy-i*3,'snn',4)
                G(x+d*2,-35+dy-i*3,2,2,'aR')
                L(x+2*d,-36+dy-i*3,x+d*(1+bend),-39+dy-i*3-frame%3,'OR',2,False)
            G(13*d,-23+dy,7,6,'snnH')
            L(12*d,-22+dy,22*d,-14+arm,'Obn',6)
            a=arm if d<0 else round(arm*.64)
            x=22*d
            G(x,-13+a,7,7,'snnd')
            G(x,-13+a,5,5,'ROb')
            G(x,-13+a,3,3,glint+'YO')
            for i in [-4,0,4]:
                L(x+i,-9+a,x+i,-7+a,'smn',3)
        M(0,-29+dy,'...nnnnnnnn/..snsnnnnnn/.snndsnnnnnn/nnnbbbbnnnnn/.nnbROObbbb/..nbORRROb/..nbOYRROb/..nbROYRRb/..nnnRRbn/..onnnnnn/..nnononn/..nnnnnnn/..nnsnsnn/...nnnnnn/...ssnsns/...nnbbnn/....nnnnn')
        G(0,-21+dy,6,6,'RORb')
        for i in (-3,0,3):L(i,-24+dy,i,-18+dy,'Y',1)
        M(0,-37+dy,'.snnnnnn/.nnnsnnn/.nndnnnn/nnnnnddd/nbkkkknn/nkYYRknn/nnbbbnbb/.noonno/.nnbobo/..nnnnn')
    elif index==5:  # Solar lion with a mane like a shattered sun
        for d in sides:
            L(10*d,-12+dy,19*d,-8+dy,'ol',3)
            L(19*d,-8+dy,25*d,-16+arm,'ol',2)
            G(25*d,-17+arm,3,6,'FYO',True)
            G(13*d,-11+dy,6,7,'alj')
            L(8*d,-15+dy,11*d,-4,'yol',5)
            G(12*d,-3,6,2,'yao')
            for i in range(3):s.put(8*d+3*d*i,-2,'F')
        y=-25+dy
        for j in range(13):
            a=math.pi*2*j/13
            r=17+bend if math.cos(a)>-.3 else 16
            u,v=round(math.sin(a)*r),-round(math.cos(a)*r)
            L(round(u*.53),y+round(v*.53),u,y+v,'Yao',5)
            L(u,y+v,round(u*1.11),y+round(v*1.11),'FY',2)
        G(0,y,14,14,'Yaol')
        for d in sides:
            G(d*10,y-7,4,4,'aol')
            G(d*10,y-7,2,2,'j')
        M(0,y-9,'...yyyyyy/..yyaaaaya/.yaaaaaaya/yaallaaaya/yaakklally/aalCkklala/aaaallaaaa/aaooooffff/.alowwwwww/..lokwwkkk/..lowwhhhk/...owjhrhr/....lwhrrr/.....lolll')
        G(0,y-7,2,3,glint+'a',True)
        G(0,-8+dy,3,4,'FYO',True)
    elif index==6:  # Tidal queen, pearl and articulated tentacles
        for d in sides:
            for j in range(3):
                x=(9+j*5)*d
                a=-6-j*5+round((arm if j==2 else bend)*.7)
                L(d*4,-18+dy,x,a,'ULDT',5)
                L(x,a,x+d*5,a-3,'qUT',4)
                L(x+d*5,a-3,x+d*7,a-10,'qUT',2)
                G(x+d*7,a-10,2,2,'FqB')
            G(d*6,-4,4,3,'UJD')
        G(0,-19+dy,11,12,'qUTD')
        M(0,-29+dy,'...qqqqqq/..qUUUUUU/.qUUDUUUU/qUDDDDDDD/qTDqkkDDD/qTDDDDDDD/.qUTTDDTD/..qUTTUDU/...TTUTDT/....TDUTU')
        for d in sides:
            L(3*d,-21+dy,5*d,-13+dy+bend,'qUT',2)
        y=-32+dy
        for n in range(-2,3):
            L(n*2,y,9*n,y-9+abs(n)*2,'ECIP',6)
            G(8*n,y-10+abs(n)*2,3,3,'ECP')
        G(0,y,7,7,'CPD')
        G(0,y,5,5,'EwM')
        G(0,y,2,2,'WSC')
    elif index==7:  # Mirror raven, scythe wings and a fractured halo
        y=-26+dy
        s.arc(0,y-6,13,'P');s.arc(0,y-6,14,'V')
        for d in sides:
            for n in range(4):
                x=(26-n*3)*d
                t=y+n*5+round(arm*.55)-6
                L(6*d,y+3,x,t,'ZPH',4)
                L(x,t,x+2*d,t-7,'VH',2)
                G(x,t-9,1,2,'VM',True)
            L(d*5,y,d*13,-11+dy,'nH',4)
            L(d*13,-11+dy,d*10,-3,'PH',3)
        M(0,y-10,'..nnnnnnn/.ssnnnnnn/nnsnnnnnn/ndndnnddd/.ndMMkHH/.ndnnnmm/..dnnmmm/..nHnsis/...Hnnss/...Hnns/..nnnndd/.PHPPPHHH/..HPZPHH/...nPPPH/...nnHPH/..nPHnnn/..nsnHnn/..nPnnnn/.HnPnnnn/.nHPHnHn/HnnHHHHHH/nnnHnHHH/.nnnHHH/..nHHH/..nnH/...HH/....H')
        G(0,y+3,3,4,'MVH',True)
        G(0,y+3,1,2,glint+'V',True)
        G(0,-4,2,3,'VPH',True)
    else:  # The mason of the sky: sextant, four hands, sun disk
        y=-26+dy
        s.arc(0,y-5,16,'a');s.arc(0,y-5,14,'y')
        for d in sides:
            for j in range(4):
                x=(17+j*3)*d
                b=y+6-j*2+round(.45*arm)
                L(6*d,y+6,x,b,'Ewi',4)
                L(x,b,x,b-5-j*2,'wa',3)
            for j in range(2):
                x=(13+j*8)*d
                b=-8-j*4+round(arm*.55)
                G(x,b,4,4,'Ewi')
                for i in range(3):L(x-3+i*3,b-1,x-3+i*3,b-5-i%2,'Fa',2)
                G(x,b,2,2,'Yal')
            L(d*4,y+2,d*7,-7,'woi',3)
        M(0,y-11,'..wwwwww/.wwFFwww/.wwaaaaa/..waNkNN/..iaNyyN/...aNDDN/...iaNNN/....iaNN/....waa/.aaaaaaw/waaaiaww/.iwwiaww/..iawaaa/...iwwaa/....iwaw/....iwaw/....iwaw/....iiia/....iiia/...iwwia/...iwwia/..iwwwia/.iiwwwia/iiwwwiaa/aaaaaaya')
        G(0,y+4,3,4,'aol',True)
        G(0,y+4,1,2,glint+'C',True)
        G(0,-5,2,3,'aFY',True)
        G(0,y-20,2,3,'Ya',True)
    return [''.join(row) for row in s.rows]


def main():
    tool=Path(sys.argv[1])/'skills/codeart2d/scripts/render_pixelspec.py'
    atlas=Image.new('RGBA',(8*64,9*60))
    with tempfile.TemporaryDirectory() as temp:
        for i,name in enumerate(NAMES):
            frames=[paint(i,n) for n in range(8)]
            images=render(tool,Path(temp),name,frames)
            for n,im in enumerate(images):
                x,y,r,b=im.getbbox()
                assert x>0 and y>0 and r<64 and b<60,(name,n,im.getbbox())
                assert set(im.getchannel('A').tobytes())=={0,255}
                atlas.paste(im,(64*n,60*i))
            print(name,len({im.tobytes() for im in images}),'poses')
    atlas.save(OUT/'lords.png',optimize=True)


if __name__=='__main__':
    main()
