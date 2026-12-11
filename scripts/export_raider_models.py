"""Build the editable crew library and pack its meshes for the game renderer."""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler

sys.path.insert(0, str(Path(__file__).resolve().parent))
from export_coastal_models import Mesh, export_model
from export_landing_harbour import beam


ROOT = Path(__file__).resolve().parents[1]
STEEL, EDGE, DARK = '718da2', 'a7c1cc', '26394b'
NAVY, BLUE, GOLD, ORANGE = '213659', '315fa7', 'd9a150', 'e97729'
CREAM, LEATHER, INK = 'f2dec4', '694939', '292a37'


class Figure(Mesh):
    def __init__(self):
        super().__init__(1)
        self.smooth = set()
        self.bones = {}

    def bone(self, name, head, tail, parent, start):
        self.bones[name]=(head,tail,parent,range(start,len(self.points)))

    def oval(self, center, radii, color, sides=12, rows=6):
        start = len(self.faces)
        self.lobe(*center, *radii, color, sides, rows, 0)
        self.smooth.update(range(start, len(self.faces)))

    def plate(self, center, size, color, bevel=.022):
        self.block(*(value-dimension/2 for value,dimension in zip(center,size)), *size, color, bevel)

    def profile(self, y, rings, color, sides=16):
        self.rings([(x,y,z,depth,width) for z,x,depth,width in rings], sides, (color,))

    def bar(self, start, end, radius, color, sides=9):
        beam(self, start, end, radius, color, sides)

    def band(self, points, radius, color):
        for a,b in zip(points, points[1:]):
            self.bar(a,b,radius,color,7)

    def badge(self, x, y, z, color=GOLD, size=.037):
        self.bar((x-.022,y,z),(x+.017,y,z),size,DARK,10)
        self.bar((x+.017,y,z),(x+.029,y,z),size*.77,color,10)


# Skin, hair, coat, trim, trousers, shoulder width and pose are independent of portrait selection.
CREW = {
    'rook': ('Rook','d8915a','48322c','335eaa','e57c28','344766',1.07, 'rifle'),
    'bram': ('Bram','db8b57','ac4923','2e467d','aa7949','506078',1.15, 'tools'),
    'knox': ('Knox','a8603d','422a25','2b5692','e9a33b','526069',1.28, 'rotary'),
    'nyx': ('Nyx','cd8e65','292939','263959','3c6fad','30334c',.86, 'longrifle'),
    'sage': ('Sage','bb7952','683c2c','437e6c','e4d7b4','435361',.91, 'medkit'),
    'valka': ('Valka','df9d71','d39b42','325b99','b6c4ca','445d77',1.07, 'shield'),
    'pip': ('Pip','e3a174','c04c30','32608d','e7ad46','5c6471',.87, 'tools'),
    'talon': ('Talon','a8704d','382f27','3d6659','de7930','3e554f',.90, 'scout'),
    'kestrel': ('Kestrel','b97349','573126','315c9e','e79739','3e4566',.94, 'spyglass'),
    'flint': ('Flint','bd805b','b9bbc0','284671','e4862d','38495f',1.06, 'command'),
    'mara': ('Mara','c78d68','b3b1bc','283c63','dc8639','364b6d',1.01, 'command'),
    'cove': ('Cove','bd805b','573925','30598f','c48746','435568',1.13, 'diver'),
}


def cap(f, crown, rim=STEEL, stripe=None, bill=False, tilt=0):
    f.profile(0, [(1.601,.012,.273,.251),(1.626,.013,.288,.269),
                  (1.668,-.014,.271,.255)], rim, 22)
    f.profile(0, [(1.645,-.024,.253,.238),(1.716,-.018,.246,.228),
                  (1.810,-.020,.210,.196),(1.861,-.045,.120,.127),(1.878,-.056,.028,.038)], crown, 22)
    if stripe:
        points=[(.227,tilt,1.67),(.205,tilt,1.75),(.145,tilt,1.82),(.048,tilt,1.867),
                (-.060,tilt,1.884),(-.156,tilt,1.862),(-.215,tilt,1.817),(-.257,tilt,1.733)]
        f.surface([(x,y+side*.037,z) for x,y,z in points for side in (-1,1)],
                  [(i,i+1,i+3,i+2) for i in range(0,len(points)*2-2,2)], [stripe]*(len(points)-1))
    if bill:
        f.oval((.177,0,1.610),(.184,.263,.035),rim,18,5)
    else:
        for a in (-1.2,-.66,0,.66,1.2,2.1,-2.1):
            f.oval((.014+.286*math.cos(a),.264*math.sin(a),1.637),(.016,.016,.016),EDGE,8,4)


def curls(f, centers, color, size=.063):
    for x,y,z in centers:
        f.oval((x,y,z),(size*1.18,size,size*.86),color,10,5)


def glasses(f, x, z, glass, frame=GOLD, tilt=0):
    for side in (-1,1):
        y=side*.098
        f.bar((x-.031,y,z),(x+.021,y,z+tilt*side),.084,frame,14)
        f.oval((x+.016,y,z+tilt*side),(.024,.067,.067),glass,14,6)
        f.bar((x+.024,y-.033,z+.032),(x+.027,y-.011,z+.043),.009,'b0d5da',6)
    f.bar((x,.015,z),(x,-.015,z),.016,frame,7)


def face(f, key, skin, hair):
    if key=='cove':
        f.oval((-.025,0,1.506),(.287,.279,.301),'95562e',22,12)
        f.bar((.163,0,1.524),(.258,0,1.524),.217,GOLD,22)
        f.bar((.258,0,1.524),(.285,0,1.524),.173,'312b38',22)
        f.oval((.286,0,1.524),(.054,.160,.162),'25425b',22,10)
        for side in (-1,1):
            f.bar((.335,side*.037,1.521),(.328,side*.102,1.546),.018,'ffd877',8)
            f.bar((-.072,side*.244,1.514),(-.072,side*.322,1.514),.102,GOLD,12)
            f.oval((-.072,side*.325,1.514),(.05,.028,.05),'735138',10,5)
        for i in range(10):
            a=i*math.tau/10
            f.oval((.273,.195*math.sin(a),1.524+.195*math.cos(a)),(.012,.015,.015),EDGE,7,4)
        f.plate((-.018,0,1.793),(.20,.075,.067),GOLD)
        return
    wide=1.13 if key in ('knox','bram','valka') else 1
    f.profile(0, [(1.263,.036,.103,.105),(1.305,.04,.179,.168*wide),
                  (1.368,.012,.216,.216*wide),(1.461,0,.237,.220*wide),
                  (1.545,-.026,.227,.214*wide),(1.626,-.045,.199,.194*wide),
                  (1.705,-.068,.142,.157*wide),(1.732,-.08,.062,.081)], skin, 24)
    f.oval((-.124,0,1.58),(.161,.221*wide,.168),hair,16,7)
    for side in (-1,1):
        y=side*.075*wide
        ear=side*.216*wide
        f.oval((-.005,ear,1.434),(.048,.043,.074),skin,10,5)
        f.oval((.015,ear+side*.027,1.434),(.024,.011,.039),'93543f',8,4)
        f.oval((.221,y,1.484),(.029,.059,.033),'fff2dd',12,5)
        f.oval((.245,y-.009,1.483),(.012,.024,.027),'593528',10,5)
        f.oval((.253,y-.01,1.485),(.009,.013,.017),'211f27',8,4)
        f.oval((.26,y-.016,1.495),(.004,.007,.006),'fff5dc',6,4)
        lift=.030 if key in ('nyx','valka','knox') else .018
        f.bar((.236,y-side*.043,1.520),(.203,y+side*.05,1.520+lift),.014,hair,7)
    f.oval((.231,0,1.436),(.059,.049,.052),skin,14,7)
    f.oval((.246,0,1.432),(.051,.047,.028),skin,12,5)
    if key!='talon':
        smile=.019 if key in ('rook','pip','bram','sage','kestrel') else .005
        f.band([(.190,-.071,1.370+smile),(.221,0,1.367),(.190,.071,1.370+smile)],.012,'6c3834')
        if smile>.01:
            f.bar((.220,-.043,1.373),(.224,.041,1.373),.008,'ffebcd',7)


def hairstyle(f,key,hair,trim):
    if key=='rook':
        cap(f,BLUE,STEEL,ORANGE,tilt=.047)
        for side in (-1,1):
            f.bar((-.112,side*.239,1.641),(-.101,side*.220,1.391),.045,BLUE,8)
            f.oval((-.102,side*.259,1.519),(.025,.013,.051),STEEL)
    elif key=='bram':
        cap(f,NAVY,'4a322b',bill=True)
        glasses(f,.227,1.711,'3c9fae',GOLD,.019)
    elif key=='knox':
        f.oval((-.077,0,1.704),(.218,.216,.119),hair,18,8)
        for n in range(7):
            f.oval((.073+n*-.039,-.030,1.791),(.041,.116,.048),ORANGE if n<3 else hair,10,5)
        for side in (-1,1):
            f.bar((-.022,side*.216,1.475),(-.022,side*.282,1.475),.093,BLUE,12)
            f.bar((-.022,side*.281,1.475),(-.022,side*.300,1.475),.059,trim,10)
    elif key=='sage':
        cap(f,CREAM,'488775',bill=True)
        f.badge(.225,0,1.723,'58a087',.040)
    elif key=='valka':
        f.oval((-.089,0,1.661),(.254,.231,.159),hair,18,8)
        for side in (-1,1):
            curls(f, [(.106-.030*i,side*(.213+.018*i),1.742-.087*i) for i in range(3)],hair,.068)
        f.bar((.238,-.071,1.531),(.220,-.071,1.423),.015,BLUE,8)
    elif key=='nyx':
        f.oval((-.094,0,1.669),(.218,.231,.159),hair,18,8)
        f.band([(-.196,.021,1.736),(-.272,.049,1.822),(-.378,.099,1.828),(-.450,.150,1.765)],.069,hair)
        f.oval((-.263,.041,1.802),(.045,.077,.078),ORANGE,12,6)
        f.band([(.111,.089,1.744),(.192,.025,1.681),(.220,-.073,1.622),(.177,-.168,1.568)],.065,hair)
        for i in range(2):
            f.bar((.190,.135,1.417+i*.025),(.162,.180,1.438+i*.025),.011,ORANGE,6)
        f.bar((-.015,-.212,1.479),(-.015,-.249,1.479),.062,STEEL,12)
        f.bar((-.015,-.245,1.464),(.104,-.252,1.418),.013,DARK,7)
    elif key=='pip':
        for i in range(5):
            f.oval((.101-i*.077,-.091+i*.045,1.706+i*.024),(.127,.104,.134),hair,12,7)
        for side in (-1,1):
            f.oval((-.112,side*.235,1.463),(.131,.088,.117),hair)
        glasses(f,.204,1.486,'91bbc4',BLUE)
    elif key=='talon':
        f.profile(0, [(1.360,-.14,.16,.21),(1.452,-.111,.22,.254),
                     (1.592,-.105,.246,.275),(1.709,-.083,.243,.251),
                     (1.818,-.128,.156,.173),(1.878,-.173,.043,.061)], '375748',20)
        for side in (-1,1):
            f.band([(.073,0,1.838),(.138,side*.131,1.782),(.180,side*.196,1.688),
                    (.118,side*.263,1.571),(.091,side*.240,1.397)],.021,trim)
        f.profile(0, [(1.331,.060,.171,.214),(1.389,.067,.221,.215),
                     (1.447,.152,.142,.195)],'b6592b',18)
        f.band([(.187,-.160,1.424),(.271,-.086,1.410),(.292,0,1.414),
                (.259,.099,1.406),(.186,.170,1.429)],.015,'e17934')
    elif key=='kestrel':
        curls(f,[(-.159,.197*math.sin(i*.58),1.627+.205*math.cos(i*.58)) for i in range(11)],hair,.089)
        f.profile(0, [(1.627,-.020,.252,.245),(1.686,-.033,.263,.243),(1.732,-.053,.246,.218)],BLUE)
        f.badge(.174,-.158,1.697,GOLD,.060)
        f.bar((.205,-.158,1.648),(.205,-.158,1.747),.009,CREAM)
        f.bar((.205,-.202,1.697),(.205,-.114,1.697),.009,CREAM)
    elif key=='flint':
        cap(f,NAVY,'334a7b',ORANGE,bill=True,tilt=-.032)
        f.badge(.250,-.120,1.681,GOLD,.028)
    elif key=='mara':
        for i in range(6):
            f.oval((-.150+i*.041,-.184+i*.071,1.714+.039*math.sin(i*.56)),(.134,.083,.111),hair,12,7)
        f.band([(.132,-.185,1.624),(.141,-.136,1.717),(.097,-.059,1.784),(-.055,.076,1.800)],.057,'d1cad4')
        f.oval((-.209,0,1.458),(.109,.192,.184),hair,14,7)
    if key in ('bram','flint'):
        f.oval((.132,0,1.309),(.155,.199,.126 if key=='bram' else .163),hair,18,8)
        for side in (-1,1):
            f.band([(.256,0,1.408),(.266,side*.078,1.404),(.206,side*.134,1.431)],.030,hair)
            for i in range(3):
                f.bar((.232-abs(i)*.014,side*(.039+i*.045),1.317),(.206,side*(.029+i*.046),1.245),.021,hair,8)
    if key in ('sage','valka'):
        for side in ([-1,1] if key=='valka' else [-1]):
            for i in range(8):
                f.oval((-.016+.029*i,side*(.224+.015*math.sin(i)),1.510-i*.068),
                       (.073,.066,.06),hair,10,5)
            f.bar((.177,side*.235,1.043),(.178,side*.235,1.071),.065,GOLD,9)


def outfit(f,key,skin,coat,trim,trousers,width,pose):
    for side in (-1,1):
        start=len(f.points)
        y=side*.136*width
        x=side*.033
        f.oval((x+.060,y,.129),(.199,.106,.102),LEATHER)
        f.plate((x+.057,y,.061),(.371,.215,.077),DARK)
        for i in range(3):
            f.bar((x+.091+i*.038,y-.064,.186-i*.010),(x+.091+i*.038,y+.064,.186-i*.010),.011,trim,6)
        f.profile(y,[(.125,x,.100,.106),(.269,x-.019,.108,.102),(.391,x+.009,.108,.109)],LEATHER,12)
        f.profile(y,[(.297,x,.108,.112),(.448,x-.012,.113,.104),(.609,x-.014,.134,.119),(.686,x-.018,.106,.113)],trousers,14)
        if key in ('rook','knox','valka','cove','flint','mara'):
            f.oval((x+.092,y,.371),(.057,.098,.100),STEEL,12,6)
            f.plate((x+.126,y,.362),(.034,.093,.069),coat)
        f.bone('leg'+('.L' if side<0 else '.R'),(x-.014,y,.606),(x,y,.17),'body',start)
    body_start=len(f.points)
    f.profile(0,[(.575,-.007,.184,.223*width),(.696,-.013,.196,.255*width),
                 (.796,.003,.198,.228*width),(.970,.011,.218,.278*width),
                 (1.122,-.018,.173,.255*width),(1.170,-.022,.127,.150)],coat,18)
    f.oval((-.019,0,1.215),(.139,.130,.112),skin,12,6)
    f.profile(0,[(.671,-.008,.201,.257*width),(.733,-.010,.202,.249*width)],LEATHER,18)
    f.plate((.192,0,.706),(.056,.122,.084),DARK)
    f.plate((.224,0,.706),(.017,.096,.061),GOLD)
    f.plate((.235,0,.706),(.015,.059,.035),LEATHER)
    for side in (-1,1):
        f.plate((.112,side*.224*width,.684),(.125,.089,.147),LEATHER)
        f.plate((.141,side*.226*width,.750),(.127,.091,.042),trim)
        f.badge(.192,side*.228*width,.724,GOLD,.015)
    if key in ('rook','knox','valka','cove'):
        f.oval((.117,0,.988),(.134,.241*width,.161),STEEL,20,8)
        f.oval((.185,0,.989),(.078,.208*width,.129),coat,18,7)
        f.badge(.254,0,.990,trim,.041)
        for side in (-1,1):
            f.bar((.216,side*.111,.912),(.228,side*.122,.990),.016,EDGE,7)
    else:
        for side in (-1,1):
            f.bar((.172,side*.185,1.133),(.209,side*.083,1.010),.026,trim)
            for z in (.81,.895,.98):
                f.badge(.198,side*.074,z,GOLD,.018)
    if key in ('nyx','talon','kestrel','mara','flint','cove'):
        f.profile(0,[(1.083,0,.180,.182),(1.145,-.018,.199,.195),(1.212,-.015,.170,.162)],trim if key in ('kestrel','mara','flint') else coat,18)
    if key in ('nyx','talon'):
        scarf=trim if key=='nyx' else coat
        f.band([(.079,-.165,1.175),(.165,-.061,1.158),(.159,.067,1.113),(.074,.180,1.127)],.060,scarf)
        f.surface([(-.057,.176,1.171),(-.162,.246,1.118),(-.313,.288,1.021),
                   (-.336,.195,1.052),(-.215,.139,1.107),(-.110,.146,1.152)],
                  [(0,1,2,3,4,5),(5,4,3,2,1,0)],[scarf,scarf])
        f.band([(-.138,.192,1.143),(-.238,.224,1.088),(-.326,.203,1.045)],.010,scarf)
    if key in ('kestrel','flint','mara'):
        back=[(-.175,-.195,1.099),(-.170,.195,1.099),(-.219,.250,.595),(-.245,.116,.452),
              (-.258,0,.498),(-.243,-.120,.445),(-.218,-.251,.580)]
        f.surface(back,[(0,1,2,3,4,5,6),(6,5,4,3,2,1,0)],[coat,NAVY])
        f.band(back[1:],.016,trim)
    if key in ('sage','pip','bram','talon','cove'):
        f.plate((-.221,0,.967),(.170,.358,.319),DARK)
        f.plate((-.308,0,.974),(.094,.327,.275),trim)
        for side in (-1,1):
            y=side*.143
            f.band([(-.264,y,1.109),(-.045,y,1.167),(.128,y,1.117),(.191,y,.795)],.031,LEATHER)
        if key=='cove':
            for y in [-.134,.134]:
                f.bar((-.347,y,.750),(-.347,y,1.221),.077,GOLD,12)
                f.band([(-.345,y,1.194),(-.363,y,1.328),(-.181,y*1.5,1.366),(-.082,y*1.8,1.496)],.031,DARK)
    arm_targets={
        'rifle':[(.420,-.120,1.005),(.260,.134,.941)],
        'longrifle':[(.507,-.141,1.009),(.260,.151,.947)],
        'rotary':[(.351,-.243,.879),(.245,.176,.790)],
        'shield':[(.282,-.305,.925),(.202,.268,.729)],
        'scout':[(.311,-.205,.978),(.213,.271,.793)],
        'command':[(.362,-.183,.943),(.195,.276,.750)],
        'tools':[(.299,-.237,.941),(.176,.306,.687)],
        'medkit':[(.225,-.285,.720),(.235,.281,.809)],
        'spyglass':[(.298,-.210,1.222),(.192,.275,.746)],
        'diver':[(.279,-.225,.960),(.218,.295,.793)],
    }
    hands=arm_targets[pose]
    f.bone('body',(0,0,.618),(0,0,1.174),None,body_start)
    for side,hand in zip((-1,1),hands):
        suffix='.L' if side<0 else '.R'
        upper_start=len(f.points)
        shoulder=(-.013,side*.263*width,1.075)
        elbow=(.015,side*.349*width,.881 if hand[2]>.86 else .801)
        f.oval(shoulder,(.119,.126,.127),coat,14,7)
        f.bar(shoulder,elbow,.101*width,coat,11)
        f.oval(elbow,(.095,.094,.088),coat)
        if key in ('rook','knox','valka','flint','mara','cove'):
            f.oval((-.005,side*.278*width,1.132),(.145,.135,.106),trim if key=='mara' else STEEL,15,7)
            f.oval((.008,side*.297*width,1.177),(.112,.113,.078),coat,15,7)
            if key=='mara':
                for i in range(5):
                    f.bar((-.078+i*.042,side*.383,1.133),(-.078+i*.042,side*.418,1.073),.014,GOLD,7)
        f.bone('upper_arm'+suffix,shoulder,elbow,'body',upper_start)
        forearm_start=len(f.points)
        forearm=tuple(a+(b-a)*.70 for a,b in zip(elbow,hand))
        f.bar(elbow,forearm,.073*width,skin,10)
        f.bar(forearm,hand,.072*width,LEATHER if key!='cove' else DARK,10)
        f.oval(hand,(.073,.052,.071),LEATHER if key!='cove' else trim,12,6)
        f.bar((hand[0]+.030,hand[1]-side*.025,hand[2]+.053),(hand[0]+.059,hand[1]-side*.038,hand[2]+.024),.023,LEATHER,8)
        f.bone('forearm'+suffix,elbow,hand,'upper_arm'+suffix,forearm_start)
    return hands


def rifle(f,y,z,long=False):
    length=.78 if long else .55
    f.plate((.276,y,z),(.375,.126,.111),NAVY,.030)
    f.plate((.151,y,z-.014),(.146,.122,.141),LEATHER)
    f.plate((.359,y,z-.088),(.077,.083,.117),DARK)
    f.bar((.389,y,z+.010),(length,y,z+.010),.041,STEEL,11)
    f.bar((length-.061,y,z+.010),(length+.014,y,z+.010),.052,DARK,12)
    f.bar((length+.014,y,z+.010),(length+.019,y,z+.010),.032,INK,10)
    f.plate((.278,y,z+.071),(.114,.072,.052),GOLD if long else EDGE)
    if long:
        f.bar((.222,y,z+.108),(.462,y,z+.108),.043,NAVY,12)
        for x in (.224,.460):
            f.bar((x-.024,y,z+.108),(x+.024,y,z+.108),.058,STEEL,14)
        f.bar((.483,y,z+.108),(.488,y,z+.108),.043,'64b7bf',12)


def equipment(f,key,pose,hands):
    hx,y,z=hands[0]
    if pose in ('rifle','longrifle','scout','command'):
        rifle(f,y,z+.038,pose=='longrifle')
    elif pose=='rotary':
        f.plate((.241,-.227,.854),(.282,.218,.216),DARK)
        f.bar((.280,-.237,.877),(.590,-.237,.877),.107,BLUE,14)
        for i in range(6):
            a=i*math.tau/6
            ty,tz=-.237+math.sin(a)*.084,.877+math.cos(a)*.084
            f.bar((.451,ty,tz),(.750,ty,tz),.027,STEEL)
        f.bar((.663,-.237,.877),(.709,-.237,.877),.125,GOLD,16)
        for i in range(9):
            f.plate((.100-i*.025,.107,.955-i*.036),(.096,.033,.058),GOLD)
    elif pose=='shield':
        points=[(.360,-.547,.793),(.366,-.536,1.172),(.375,-.407,1.305),(.396,-.215,1.315),
                (.447,-.086,1.166),(.439,-.106,.779),(.402,-.295,.540)]
        n=len(points)
        f.surface(points+[(x-.072,y,z) for x,y,z in points],[tuple(range(n)),tuple(reversed(range(n,n*2)))]+
                  [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)],[BLUE,LEATHER]+[DARK]*n)
        f.band(points+[points[0]],.028,EDGE)
        f.badge(.408,-.299,.943,GOLD,.112)
        emblem=[(.432,-.299,.849),(.435,-.262,.943),(.434,-.299,1.045),(.429,-.337,.943),(.432,-.299,.849)]
        f.band(emblem,.012,CREAM)
        for x,y,z in points:
            f.badge(x+.016,y,z,STEEL,.018)
    elif pose=='tools':
        if key=='bram':
            f.bar((hx,y,z-.113),(hx+.120,y,z+.227),.034,STEEL)
            f.band([(hx+.177,y,z+.221),(hx+.153,y,z+.287),(hx+.096,y,z+.301),(hx+.049,y,z+.257)],.026,EDGE)
        else:
            f.plate((hx+.121,y,z+.055),(.276,.171,.159),CREW[key][4])
            f.bar((hx+.220,y,z+.066),(hx+.368,y,z+.066),.045,STEEL)
            f.bar((hx+.351,y,z+.066),(hx+.426,y,z+.066),.026,DARK)
            f.plate((hx+.183,y,z+.137),(.095,.174,.037),DARK)
    elif pose=='medkit':
        f.plate((.287,.289,.685),(.236,.202,.243),CREAM,.035)
        f.plate((.409,.289,.686),(.013,.107,.041),'388f76')
        f.plate((.411,.289,.686),(.014,.042,.107),'388f76')
        f.bar((.284,.216,.821),(.284,.358,.821),.027,DARK)
    elif pose=='spyglass':
        f.bar((hx-.117,y,z+.071),(hx+.255,y,z+.102),.046,LEATHER)
        for x,r in [(hx-.110,.055),(hx+.096,.064),(hx+.238,.080)]:
            f.bar((x-.021,y,z+.096),(x+.030,y,z+.102),r,GOLD,12)
        f.bar((hx+.270,y,z+.102),(hx+.278,y,z+.103),.059,'476f89',11)
    elif pose=='diver':
        f.bar((hx-.064,y,z+.041),(hx+.123,y,z+.057),.079,GOLD,12)
        f.bar((hx+.123,y,z+.057),(hx+.176,y,z+.065),.105,'886141',14)
        f.bar((hx+.174,y,z+.065),(hx+.185,y,z+.065),.074,'ffda91',14)


def character(key):
    _,skin,hair,coat,trim,trousers,width,pose=CREW[key]
    f=Figure()
    hands=outfit(f,key,skin,coat,trim,trousers,width,pose)
    head_start=len(f.points)
    face(f,key,skin,hair)
    hairstyle(f,key,hair,trim)
    f.bone('head',(0,0,1.17),(0,0,1.70),'body',head_start)
    gear_start=len(f.points)
    equipment(f,key,pose,hands)
    grip=1 if pose=='medkit' else 0
    f.bone('equipment',hands[grip],(hands[grip][0]+.21,*hands[grip][1:]),'forearm'+('.R' if grip else '.L'),gear_start)
    return f


def animal_eyes(f,x,z,y,color=INK):
    for side in (-1,1):
        f.oval((x,side*y,z),(.046,.056,.058),CREAM,12,6)
        f.oval((x+.039,side*y-.008,z-.005),(.019,.034,.041),color,10,5)
        f.oval((x+.054,side*y-.016,z+.014),(.007,.009,.011),'fff1d8',8,4)


def skipper(f):
    fur, light = '975b37','daa876'
    f.oval((-.101,0,.369),(.342,.221,.293),fur,16,9)
    f.oval((.105,0,.387),(.158,.200,.244),light,14,8)
    f.band([(-.257,0,.239),(-.457,.019,.135),(-.616,.108,.083),(-.730,.216,.103)],.089,fur)
    for side in (-1,1):
        f.oval((.054,side*.157,.097),(.143,.108,.088),fur)
        f.band([(.01,side*.177,.462),(.115,side*.226,.356),(.253,side*.190,.318)],.087,fur)
        f.oval((-.005,side*.191,.724),(.056,.065,.073),fur)
    f.oval((.053,0,.650),(.225,.223,.201),fur,18,10)
    animal_eyes(f,.228,.705,.097)
    f.oval((.227,0,.590),(.127,.166,.083),light,16,8)
    f.oval((.339,0,.639),(.042,.065,.041),DARK,12,6)
    f.profile(0,[(.736,.026,.217,.226),(.786,.023,.227,.234),(.821,.013,.198,.208)],NAVY,18)
    f.oval((.005,0,.834),(.174,.173,.121),ORANGE,16,9)
    for i in range(10):
        a=i*math.tau/10
        f.bar((.015+.169*math.cos(a),.171*math.sin(a),.811),(.014+.130*math.cos(a),.134*math.sin(a),.895),.012,GOLD,7)
    f.profile(0,[(.358,-.023,.195,.192),(.506,-.027,.217,.227),(.554,-.026,.199,.198)],BLUE,16)
    f.badge(.184,0,.484,GOLD,.042)


def riff(f):
    red,amber='b74636','f09538'
    f.oval((-.103,0,.397),(.240,.202,.260),red,17,8)
    f.oval((.061,0,.406),(.122,.171,.217),amber,16,8)
    f.oval((.006,0,.651),(.191,.201,.183),red,17,9)
    animal_eyes(f,.144,.677,.103)
    f.oval((.204,0,.593),(.167,.117,.107),'e8ad67',16,8)
    f.oval((.313,0,.559),(.063,.072,.074),DARK,12,6)
    for side in (-1,1):
        f.oval((-.045,side*.105,.099),(.097,.058,.060),GOLD)
        f.bar((-.060,side*.097,.082),(.107,side*.122,.041),.028,GOLD)
        for i in range(6):
            f.oval((-.10-i*.045,side*(.194+i*.008),.477-i*.042),(.144,.054,.085),BLUE if i>2 else amber,12,6)
    for i in range(4):
        f.bar((-.274,(i-1.5)*.048,.274),(-.594,(i-1.5)*.067,.114-i*.018),.038,BLUE if i%2 else red)
    f.band([(.139,0,.753),(.043,0,.890),(-.083,.016,.943),(-.169,.031,.896)],.057,red)
    for side in (-1,1):
        f.bar((.077,side*.090,.788),(.132,side*.090,.812),.049,GOLD,12)
        f.bar((.132,side*.090,.812),(.141,side*.09,.817),.037,'3d9bab',12)


def ink(f):
    purple='8b56b6'
    f.oval((-.040,0,.415),(.275,.259,.265),purple,20,10)
    animal_eyes(f,.221,.441,.117,'68452b')
    f.band([(.193,-.080,.363),(.235,0,.337),(.193,.082,.363)],.019,'3b253f')
    for i in range(8):
        a=i*math.tau/8
        def point(r,z,drift=0):
            return (r*math.cos(a+drift),r*math.sin(a+drift),z)
        points=[point(.143,.290),point(.267,.144),point(.382,.089,.14),point(.479,.115,.27),point(.498,.206,.35)]
        f.band(points,.060,purple)
        for x,y,z in points[2:]:
            f.oval((x+.019,y,z-.037),(.039,.038,.029),'d28abf',10,5)
    f.profile(0,[(.527,-.048,.243,.237),(.565,-.046,.254,.247),(.596,-.051,.229,.219)],ORANGE,18)
    f.band([(-.208,-.139,.552),(-.254,-.222,.468),(-.292,-.185,.412)],.053,ORANGE)
    f.bar((.224,-.322,.258),(.281,-.322,.265),.111,GOLD,18)
    f.badge(.277,-.322,.265,'ffdb80',.067)


def clamp(f):
    red,orange='b94c2b','eb7836'
    f.oval((-.016,0,.226),(.229,.294,.158),red,18,9)
    f.oval((.137,0,.222),(.128,.207,.101),'e9aa62',14,7)
    f.band([(.221,-.074,.262),(.261,-.033,.230),(.266,.025,.226),(.222,.084,.269)],.017,'713a2a')
    for side in (-1,1):
        for i in range(3):
            x=.050-i*.106
            f.band([(x,side*.219,.215),(x-.057,side*.337,.140),(x-.084,side*(.448+i*.005),.053)],.052,red)
        s=lambda y: side*y
        f.band([(.070,s(.248),.226),(.192,s(.361),.180),(.320,s(.404),.235)],.073,red)
        f.oval((.361,s(.414),.240),(.138,.105,.108),orange,14,7)
        f.band([(.397,s(.475),.248),(.498,s(.476),.303),(.542,s(.421),.342)],.048,orange)
        f.band([(.391,s(.353),.227),(.471,s(.337),.234),(.519,s(.366),.287)],.047,red)
        f.bar((.119,s(.127),.287),(.167,s(.133),.422),.043,red)
    animal_eyes(f,.191,.413,.128)
    f.profile(0,[(.419,.026,.241,.246),(.464,.035,.265,.258),(.505,.022,.245,.231)],STEEL,18)
    f.oval((-.020,0,.507),(.225,.234,.149),BLUE,20,9)
    f.band([(.199,.05,.517),(.168,.05,.585),(.098,.05,.634),(.004,.05,.655),(-.120,.05,.638)],.032,ORANGE)


def pose_rig(figure,obj,group):
    armature=bpy.data.armatures.new(obj.name+' armature')
    rig=bpy.data.objects.new(obj.name+' rig',armature)
    group.objects.link(rig)
    rig.location=obj.location
    obj.parent=rig
    obj.location=(0,0,0)
    bpy.context.view_layer.objects.active=rig
    bpy.ops.object.mode_set(mode='EDIT')
    for name,(head,tail,_,_) in figure.bones.items():
        bone=armature.edit_bones.new(name)
        bone.head=tuple(axis*.50 for axis in head)
        bone.tail=tuple(axis*.50 for axis in tail)
    for name,(_,_,parent,_) in figure.bones.items():
        if parent:
            armature.edit_bones[name].parent=armature.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    for name,(_,_,_,indices) in figure.bones.items():
        weights=obj.vertex_groups.new(name=name)
        weights.add(list(indices),1,'REPLACE')
    modifier=obj.modifiers.new('Crew pose','ARMATURE')
    modifier.object=rig
    rig.hide_set(True)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    scene.name='Rival Raiders · Crew and companions'
    models={}
    names={**{key:data[0] for key,data in CREW.items()},'skipper':'Skipper','riff':'Riff','ink':'Ink','clamp':'Clamp'}
    companions={'skipper':skipper,'riff':riff,'ink':ink,'clamp':clamp}
    for i,(key,name) in enumerate(names.items()):
        if key in CREW:
            figure=character(key)
        else:
            figure=Figure()
            companions[key](figure)
        figure.points=[(x*.50,y*.50,z*.50) for x,y,z in figure.points]
        obj=figure.object(name)
        for index in figure.smooth:
            obj.data.polygons[index].use_smooth=True
        category='Crew' if key in CREW else 'Companions'
        group=bpy.data.collections.get(category)
        if group is None:
            group=bpy.data.collections.new(category)
            scene.collection.children.link(group)
        group.objects.link(obj)
        obj.location=(1.47*(2.95-i//4),1.06*(i%4-1.5),0)
        obj.asset_mark()
        models[key]=[export_model(obj,'raider')]
        if figure.bones:
            pose_rig(figure,obj,group)
        print(f'{name}: {len(obj.data.vertices)} vertices, {len(obj.data.loop_triangles)} triangles')
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.shading.color_type='MATERIAL'
                space.region_3d.view_rotation=Euler((math.radians(66),0,math.radians(58))).to_quaternion()
                space.region_3d.view_distance=9.4
                space.region_3d.view_location=(2.16,0,.44)
                space.region_3d.view_perspective='ORTHO'
    for color in (STEEL,EDGE,GOLD):
        material=bpy.data.materials.get(color)
        if material:
            material.metallic=.54
            material.roughness=.32
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'art'/'rival-raiders-crew.blend'),compress=True)
    packed=',\n'.join(f"  {key}:['{meshes[0]}']" for key,meshes in models.items())
    (ROOT/'src'/'raider-models.js').write_text('// Generated by scripts/export_raider_models.py.\nconst raiderModels={\n'+packed+'\n};\n',encoding='utf-8')


if __name__=='__main__':
    main()
