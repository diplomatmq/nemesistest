"""Hand-pixelled equipment. Index 0/1 follows world_paths.PATHS order.
Each armor adds front, rear and head layers. Each grip uses its own pivot.
"""
def suit(sleeve, boot, front, rear, crest, **extra):
    return dict(sleeve=sleeve,boot=boot,front=front,rear=rear,crest=crest,**extra)


SUITS = {
    'paladin':[
        suit('iww','Diw',(-6,-14,'wWWWWWWWWWWw wwiwwaawwiww iaayyaaayyai .iiwyaaywii .iwDwaawDwi .DiwwwwwwiD .DaaaaaaaD .iDDBayBDDi iwwDBaaBDiwi .wwDBaaBDww .iiDBaaBDii'),
             (-6,-15,'iiwwWWWWwwii iiwiiwwiiwii iiDiiyyiiDii .DBBDyyDBBD .DBDyyyyDBD .DBBDyyDBBD .DBBDyyDBBD .DBBDyyDBBD .DBBDDDDBBD .yyyyyyyyyy'),
             (-7,-29,'.w.....y.....w .ww...aya...ww .iwi..aya..iwi ..iiwaaaaawii ...ayyyyyyya'),
             shield=(-4,-7,'.wwwwwwww. wWWWWWWWWw wiDDyyDDiw wiyyyyyyiw wiDDyyDDiw wiDDyyDDiw wiDDyyDDiw .wiDyyDiw .wiDDDDiw ..wiwwiw ...wiwi ....ww')),
        suit('btt','dha',(-7,-15,'.aaa.......aaa yorrraaaaarrroy arrrawwwwarrra .hrrawwwwarrh ..aarrwarraa ..hrrahahrrh ..hhraaarrhh ..hhhbbbhhh ..aaihihiaa ..rirahairi ..hiraharih ...hrrahhr'),
             (-7,-15,'aayaaaaaaaaayaa aahhrrrrrrhhhaa .hhrrraarrrrhh .hrrraaaaarrrh .hrraahhaarrhh .hraaahhaaarrh .hraahhhhaarrh .hrahhhhhaarrh .hhaaahhaaahhh .ahrraaaarrha .aahhrrahhraa ..aa..aa..aa'),
             (-6,-29,'a....rr....a aa..rrhr..aa .atrrrhhhta .aaooooooaa ..yaaaaaay'),
             shield=(-4,-7,'...aa .aaaaaa ayaaaaaay arrriarha arrwiawra arwwawwra arrwiawra .ariwihra .ahrirah ..arira ...aha ....a'))],
    'vampire':[
        suit('dPP','dnV',(-5,-15,'VPP.....PPV nPPpppppPPn .ndPPVPPdn .PdndVdndP ..nndddnn ..ndPVVdn ..ddddddd .PnnndnnnP .PPnn.nnnP .Pn.....nP'),
             (-8,-14,'..VVPPPPPPPPVV ..PPnddddddnnP .nnnPPddddPPnnn .nnnnPPddPPnnnn .nddnndPPdnnddn .ndddnnddnndddn .nddddnVVnddddn nddndnVddVndnddn ndnnnVddddVnnndn nPnnV......VnnPn V.PV........VP.V'),
             (-6,-27,'V..........V PV..nnnn..VP .PPnnddnnPP .nPVnnnnVPn')),
        suit('brh','dhb',(-5,-15,'yrr.....rry rehpppppher .rhapppahr .rhharahhr .rraahaarh ..rahhhar ..aarhraa .hhaaaaahh .hrra.aarh .hr.....rh'),
             (-7,-15,'.ayyyyaayyyya .arrrryyrrrra .arrraaaarrra .arrahhhharra .arahhyyhharra arahhyrryhhara araahhyyhhaara arrrahhhharhha arrrraaaarrhra aaarrrharhraaa ...yyyaayyy'),
             (-5,-28,'a...aa...a ay..rr..ya .aaahhaaa .yaaaaaya'))],
    'orc':[
        suit('zgg','bto',(-8,-14,'efefefeffefefefe uefueffeffeufeuf .uufwttttwufufu .zggwtootwgggz .zggttoottgggz ..zggooooggzz ..bbaawwaabb ..ttbbwwbbtt .ttbbbttbbbtt .bttb.tt.bttb'),
             (-8,-15,'efeeffeeffeeffee ufuefuffffeffeuf .uffeffffeffffu .btbttwttwttbtb .bttttwttwttttb ..bttoowwoottb ..btwwwoowwwtb ..bbtttwwtttbb ...bbbbbbbbbb'),
             (-6,-29,'...L.L.L.L ...zLzLzLz ...zzzazz ..tttaaattt .ttLaaaaLtt')),
        suit('nsi','dni',(-10,-15,'.w.w..........w.w wwwww.........wwwww ismmsnnnnnnnnsmmsi ssnnsssiiissssnnss .nzznniiissnnzzn ..znniiiissnnzz ..znissiiisnnzz ...nnnnnnnnnn ...biiibbiibbb ..sssnnnnnnsss ..nnnn.nnn.nnn'),
             (-8,-15,'iiisnnnnnnnnsiii innnssississnnni .nssnniiiinnssn .nsssnnssnnsssn .nsisnssssnsisn ..nnsnssssnsnn ..nnnnssssnnnn ...ssnnnnnnss'),
             (-6,-26,'...iiisii ...isssss ..issnssnn .iisnnnsnnn .nsiissiisn'))],
    'duelist':[
        suit('iww','DBi',(-5,-14,'wWWwi..wwWw wwDDwiwiDDw .DBDwwwDBD .DBDiwiDBD ..DBDiDBD ..DyaaayD .DBiwBwiBD .BiwwDwwiB .iwD..Dwi'),
             (-5,-14,'wwwwwwwwwww .DBBiiBBBD .DBiiwiiBD .DiwwwwwiD .DDiiwiiDD ..DDiiiDD .DBBidiBBD .DBBi.iBBD'),
             (-10,-28,'...WWWW ..WWwwWW .Wwi..wWw .wi....wWw .......iww..yy ..DDDDDyyyyya')),
        suit('hrr','btr',(-6,-14,'.aaaa...aaaa .rraaeeeaarr .hharaearahh ..hraeeearh ..hrraaarrh ..rbttattbr .rraarhraarr .raa...haar .ar.....hra'),
             (-6,-14,'.aahrrrrhhaa .ahrraaarhra .arraraarhra ..hrraaarhh ..hhharhhhh ..aarrrraa .rrra..arrh .rra....arh'),
             (-8,-27,'....rrrra ...rrrraa ..hrrahhrrr ..aaaayyyyyy yyrrrrrraaa'))],
    'berserker':[
        suit('btu','dbt',(-7,-14,'nifffffffffffin nfutfffffffftnn .uttffffffttfu .uffttffttfffu .utttttttttttu ..bbbbiibbbbb ..btttttttttb .bbttrrttrrtbb .bttttrrtrrttb .bbbrtttttbrbb'),
             (-7,-14,'siffffffffffiss .ttffffffffttt .ffttffffttffu .fffttttttfffu .fffffttfffffu .fffttffttfffu .ffttffffttffu .bbbbbbbbbbbbb'),
             (-6,-24,'tt..........t .bb........b ..bbbbbbbbb')),
        suit('uff','dni',(-9,-14,'wwiw..ff..ff.wiiww iiwiwfffffffwiiiii .iwwiifffffiiwiii .ffiwwwwwwwwwuffu ...fiiffiiffu ...ufuffiuffu ...biibbbbiib ...bbiiiiibbb ..iitibbbitiib ..ibbb.t.bbbib'),
             (-7,-15,'wiiwffffffwiiw wwiwwffffwwiiw .iiwiwwwwiwii .fffiiffiiffu .ffffiffifffu .fffffiiffffu .uffffiiffffu .bbbbbbbbbbbb'),
             (-6,-25,'w...........w iw.........wi .iw.......wi ..ittttttti'))],
    'ranger':[
        suit('DiB','DBw',(-6,-14,'iwiwwwwwwwii .iDBBDDBBDi .DDiBBBBiDD .DBDiBBiDBD ..DDiwwiDD ..bbbaaabb .DiBBDDDBiD .iBBBD.DBBi'),
             (-6,-14,'wwwwwwwwwww .iBBBBBBBBi .iBDwwwwDBi .iBDwiiwDBi .iBDDiwDDBi .iBDDwDDDBi ..iDDBDDDi ..DiBBBBiD'),
             (-6,-26,'.....C.....C ....Cww..Cw ....Cwwwii. ..DDDBBBDD')),
        suit('btf','bto',(-7,-14,'.ifefeeefeffei .ufeffufffuefu ..tufttttfutt ..tbtLTTTbtbt ...ttLLLtttt ...bttLtttbb ..TTbaaabTTT ..TtTbbbtTTT ..tbT...Tbt'),
             (-6,-14,'feefeffefeee uffufeefuefu .ufffffufuf .tbbbbbbtbt .tbbiwwibbt .btbtwwtbtb ..bttttttb ..bbttttbb'),
             (-6,-27,'ee.........e efe......efe .ufee..eeff ..bbbaabbb'))],
    'assassin':[
        suit('dPP','ndV',(-6,-13,'PPVnnnnnnVPP .PPddndddPP .VnddPPddnV ..ndnVVndn ..dndPPdnd ..dPPddPPd .PPVn..nVPP .PVn....nVP'),
             (-6,-13,'VPPnnnnnnPPV .VPndVVdnPV .nPndPPdnPn ..dPnddnPd ..dnPPPPnd .VPPnnnnPPV .VPn....nPV'),
             (-6,-23,'..VV.....VV ...PP...PP. ....nPPPnn ......V')),
        suit('imw','nsw',(-6,-13,'wiimmnniimiw .swwnnnnwws .mswiwwiwsm ..miwiwimn ..nmiwwimn ..ssmBBmss .mwwm..mwwm .iw......wi'),
             (-6,-13,'wiiimnnmiiiw .wwiinniiww .mmiwwwwimm ..nmiwwimn ..nmmiiimn .miwwnnwwim .ww......ww'),
             (-6,-24,'..w...ww ...iw.wwi. ..mmwiwimmm ..mmmmmmmm'))],
    'monk':[
        suit('tou','bta',(-7,-15,'..tt.......tt .ttooofffooot .tfotaaaaooft .tfoaotoaaoft ..fotaoaaofu ..fooaatoufu ..ttboobttoo .ttootbbtoott .ttot.bb.tott'),
             (-6,-14,'ooffffffffoo .toooffooot .ttaooooatt .tttaaaattt ..tttoottt .bbboooobbb .ttttbbtttt'),
             (-6,-24,'rrroooooorrr hhrraaaarrhh ..........rh ...........r')),
        suit('TLf','DTL',(-7,-15,'wwww......LLLL wwLLLwwwwLLLTT .iwLLwwLLLTTT .iwiLLLLTTTTT ..iiLLLTTTTT ..wLLLTTTTTD ..TDyyyyyDDT .wLTTDDDDTTLw .wTTT.DD.TTTw'),
             (-6,-15,'wiwwwwwwwwwi iwwLLwwLLwwi .iLTTLLTTLi .iwLLTTLLwi ..iwwLLwwi ..TiiiiiiT .LTDDDDDDTL'),
             (-5,-24,'..T......T .TLT....TLT ..TTTTTTTT'))],
    'gunner':[
        suit('DBi','nBi',(-8,-13,'iiiii......iiiii iBBBDiiiiiiDBBBi .iDDDDiDiDDDDBi .iDBBBiDiBBBBDi ..DDBBiDiBBDDD ..nniiaaiinnnn ..DDiBiiiBBDDD ..www..i..www'),
             (-7,-13,'iiiiiiiiiiiiii iDDBBBBBBBBDDi .BDDBBBBBBDDB .BBBBBBDBBBBB .BBBBBBDDBBBB .nnnniiiinnnn'),
             (-6,-26,'..DDDDDDDD .DBBBBBBBBD .DiiiiiiiiD BBBBBBBBBBBB')),
        suit('btt','bto',(-8,-13,'ooto........otoo tttooffffffoottt .uttbbbbbbttff .ubbtotototbbu ..ubtttoottbb ..ttbtbbbttbt .otbbbooaabbbt .obttbbbbbttbb'),
             (-7,-13,'tttffffffffttt .ftttfffftttf .fffttttttfff .fffttttttfff .tttffttffttt .bbbbbbbbbbbb'),
             (-7,-26,'...ooootttt ..ottttttbbt .otbbbbbbbttt ttttooooooottt'))]
}



def grip(x,y,rows,**extra):
    return dict(weapon=(x,y,rows),**extra)


WEAPONS = {
    'paladin':[
        grip(4,13,'....a ...aya .wwwywww .wiiyiiw .wyyyyyw .wiiyiiw .iiiaiii ....t ....a ....t ....t ....a ....t ....t ....t ....y'),
        grip(4,13,'.a.....a .aitatia .issassi .ssrrrss .nsaasnn .aaaraaa .a..b..a ....t ....t ....b ....t ....b ....t ....b ....t ....a')],
    'vampire':[
        grip(3,14,'...V ...w ...V ...V ...V ...V ...P ...V ...VP ...VP V..VP.V .PPVPP ..dVd ...d ...d ...P ...V'),
        grip(3,14,'...r ...r ...ur ...ur ...ur ...ur ...yr ...ur ...ur ...rh ...rh .a.rhra ..aya ...b ...b ...b ...a')],
    'orc':[
        grip(1,14,'.a .o..e ssmief ismmif .t.si .t.w .t..L .b..L .t .b .t .t .b .o .b .o .t .e'),
        grip(1,14,'..i .ni.w .mmwiw iimnmw ssmnmw .b.siw .b.siw .t..iw .t..w .b .o .o .b .o .o .b .o .m')],
    'duelist':[
        grip(3,14,'...W ...w ...w ...wi ...wi ...wi ...wi ...wi ...wi ...wi ...wi .i.i.i ..iCi ..i.i ..t.i ..iii'),
        grip(3,14,'...y ...i ...i ...i ...i ...i ...w ...w ...w ...w ...w .a.w.a .aaara ...t.a ...t.a ...aa')],
    'berserker':[
        grip(4,13,'..i...i .wisosi .imsmsi .mssssm .isnons .w..o.i .w..t.i ....b ....o ....t ....b ....o ....o ....t ....o ....b ....m'),
        grip(4,13,'..w...w .wi.o.iw .wiioiiw .wimimmi .smoboms ..i.t.i ....o ....t ....o ....b ....o ....o ....b ....o ....b ....o ....w')],
    'ranger':[
        grip(0,11,'.w wC i.w i..C i..w i..w i..w i.w iB iw it it it iw iB i.w i..w i..w i.C iw wC'),
        grip(0,11,'t iL i.t i..t i..ot i...L i...o i..t i..t i.a it it it i.a i.t i..t i..ot i...L i..t i.t it')],
    'assassin':[
        grip(2,7,'..V ..V ..i ..VP ..VP .PPP ..V ..d ..d ..P',offhand=(-6,1,'....PPV ...sV ..PV .PV .V V')),
        grip(2,7,'....W ...wi ..wi ..is ..im ..ii .sBs ..b ..b ..i',offhand=(-6,1,'....bi ...iB ..is ..wi .iw wii'))],
    'monk':[
        dict(hand='toa',fist=(-2,-2,'tooto aoooo btttt ooooo aaaaa'),offhand=(-2,-2,'tooto aoooo btttt ooooo aaaaa')),
        dict(hand='TLL',fist=(-2,-2,'effe efff TLTLT LTLTL ..T ..L'),offhand=(-2,-2,'effe efff TLTLT LTLTL ..T ..L'))],
    'gunner':[
        grip(2,12,'..vi ..ww ..iB ..iB ..iB ..iB ..iB ..iB .iiC .ibi .tbb btoa .btb .btb .btb .bb'),
        grip(2,10,'aaaaya oootoa .btot .bbbbo .iiii .smms .sms .otoo .bbb .btb .btb .btb .btb .ttt')]
}


def dress(name,base,index):
    mask=1+(index-1)%3
    kind=(index-1)//3
    parts=base.copy()
    if mask&1:
        parts.update(WEAPONS[name][kind])
    if mask&2:
        parts.update(SUITS[name][kind])
        tones = {
            'vampire': [('rh','Pn'),('rh','rh')],
            'duelist': [('rh','BD'),('rh','rh')],
            'paladin': [('BD','BD'),('BD','rh')],
            'ranger': [('TL','DB'),('TL','bt')],
            'monk': [('ao','ot'),('ao','LT')],
            'gunner': [('BD','BD'),('BD','tb')]
        }
        if name in tones:
            lut=str.maketrans(*tones[name][kind])
            for layer in ('body','cloak'):
                if layer in parts:
                    x,y,rows=parts[layer]
                    parts[layer]=(x,y,rows.translate(lut))
    return parts
