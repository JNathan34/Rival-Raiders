"""Build Oakhaven's Blender scenery and export its meshes for the Canvas renderer.

Run with blender --background --factory-startup --python scripts/export_coastal_models.py.
"""
import base64
import json
import math
import random
import struct
from pathlib import Path

import bpy
from mathutils import Euler, Vector


ROOT = Path(__file__).resolve().parents[1]
SUN = Vector((-0.6, 0.25, 1)).normalized()
MATERIALS = {}


def material(color):
    if color not in MATERIALS:
        channels = [int(color[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        mat = bpy.data.materials.new(color)
        mat.diffuse_color = (*[v / 12.92 if v < .04045 else ((v + .055) / 1.055) ** 2.4 for v in channels], 1)
        MATERIALS[color] = mat
    return MATERIALS[color]


class Mesh:
    def __init__(self, variant):
        self.variant = variant
        self.rng = random.Random(8719 + variant * 703)
        self.points = []
        self.faces = []
        self.colors = []

    def surface(self, points, faces, colors):
        start = len(self.points)
        self.points.extend(points)
        self.faces.extend(tuple(start + i for i in face) for face in faces)
        self.colors.extend(colors)

    def rings(self, rings, sides, colors, irregularity=0):
        # Each profile point defines the centre, height and radii of one ring.
        offsets = [self.rng.uniform(1 - irregularity, 1 + irregularity) for _ in range(sides)]
        angles = [math.tau * (i + .14) / sides for i in range(sides)]
        points = [(x + math.cos(a) * rx * q, y + math.sin(a) * ry * q, z)
                  for x, y, z, rx, ry in rings for a, q in zip(angles, offsets)]
        faces = [tuple(range(sides - 1, -1, -1))]
        shades = [colors[0]]
        for row in range(len(rings) - 1):
            for i in range(sides):
                j = (i + 1) % sides
                faces.append((row * sides + i, row * sides + j, (row + 1) * sides + j, (row + 1) * sides + i))
                shades.append(colors[(row + i // 3) % len(colors)])
        faces.append(tuple(range(len(points) - sides, len(points))))
        shades.append(colors[-1])
        self.surface(points, faces, shades)

    def blade(self, angle, root, length, fall, width, colors, slit=False):
        dx, dy = math.cos(angle), math.sin(angle)
        x, y, z = root
        distances = (0, .2, .41, .64, .83, 1)
        points = []
        for i, t in enumerate(distances):
            lift = math.sin(math.pi * t) * (.22 * length) - fall * t * t
            w = width * math.sin(math.pi * t) ** .72
            bx, by, bz = x + t * length * dx, y + t * length * dy, z + lift
            points.append((bx, by, bz))
            for direction in (-1, 1):
                slash = .55 if slit and i in (2, 4) else 1
                swept = w * .33
                points.append((bx - dy * w * direction * slash + dx * swept,
                               by + dx * w * direction * slash + dy * swept, bz - w * .33))
        faces = []
        for i in range(len(distances) - 1):
            a, b = i * 3, (i + 1) * 3
            faces.extend(((a, b, b + 2, a + 2), (a + 1, b + 1, b, a)))
        self.surface(points, faces, list(colors) * (len(distances) - 1))

    def box(self, x, y, z, dx, dy, dz, color):
        self.surface([(x + i * dx, y + j * dy, z + k * dz) for k in (0, 1) for j in (0, 1) for i in (0, 1)],
                     [(0, 2, 3, 1), (0, 1, 5, 4), (1, 3, 7, 5), (3, 2, 6, 7), (2, 0, 4, 6), (4, 5, 7, 6)], [color] * 6)

    def block(self, x, y, z, w, d, h, color, edge=.045):
        """A chamfered rectangular block with real silhouette bevels."""
        r = min(edge, w * .2, d * .2, h * .23)
        rings = [(z, r), (z+r, 0), (z+h-r, 0), (z+h, r)]
        points = []
        for height, inset in rings:
            a, b, c, e = x+inset, y+inset, x+w-inset, y+d-inset
            f = r-inset*.45
            points.extend((xx, yy, height) for xx, yy in ((a+f,b),(c-f,b),(c,b+f),(c,e-f),
                                                           (c-f,e),(a+f,e),(a,e-f),(a,b+f)))
        faces = [tuple(range(7,-1,-1))]
        for row in range(3):
            start = row*8
            for i in range(8):
                j = (i+1)%8
                faces.append((start+i,start+j,start+8+j,start+8+i))
        faces.append(tuple(range(24,32)))
        self.surface(points, faces, [color]*len(faces))

    def lobe(self, x, y, z, sx, sy, sz, color, sides=10, levels=6, uneven=.10):
        points = [(x,y,z-sz)]
        for j in range(1, levels):
            phi = math.pi*j/levels
            for i in range(sides):
                theta = math.tau*(i + .17*(j%2))/sides
                q = 1+self.rng.uniform(-uneven, uneven)*math.sin(phi)
                points.append((x+sx*math.cos(theta)*math.sin(phi)*q,
                               y+sy*math.sin(theta)*math.sin(phi)*q, z-sz*math.cos(phi)))
        points.append((x,y,z+sz))
        faces = [(0,1+(i+1)%sides,1+i) for i in range(sides)]
        for row in range(levels-2):
            start = 1+row*sides
            for i in range(sides):
                j=(i+1)%sides
                faces.append((start+i,start+j,start+sides+j,start+sides+i))
        top = len(points)-1-sides
        faces.extend((top+i,top+(i+1)%sides,len(points)-1) for i in range(sides))
        self.surface(points, faces, [color]*len(faces))

    def object(self, name):
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.points, [], self.faces)
        data.update()
        obj = bpy.data.objects.new(name, data)
        slots = list(dict.fromkeys(self.colors))
        for color in slots:
            data.materials.append(material(color))
        for poly, color in zip(data.polygons, self.colors):
            poly.material_index = slots.index(color)
        return obj


def palm(mesh):
    rng = mesh.rng
    lean = rng.uniform(-.43, .45)
    height = rng.uniform(2.25, 2.9)
    top = (.5 + lean, .64, height)
    rings = []
    for i in range(13):
        t = i / 12
        radius = .075 + .08 * (1 - t) ** 3 + (.016 if i % 2 else 0)
        rings.append((.5 + lean * t * t, .5 + .14 * t, t * height, radius, radius))
    mesh.rings(rings, 8, ('8b6546', 'b3895a', '96724d', 'c39b6c'), .09)
    phase = rng.uniform(0, 1)
    for count, length, fall, width, colors in [
        (8, .95, .51, .145, ('4e8d44', '357648')),
        (7, 1.04, .18, .133, ('81ab45', '579338')),
        (5, .66, -.19, .115, ('a9be58', '73a749')),
    ]:
        for i in range(count):
            angle = phase + math.tau * (i + rng.uniform(-.13, .13)) / count
            mesh.blade(angle, top, length * rng.uniform(.83, 1.15), fall * rng.uniform(.8, 1.2), width, colors, slit=True)
        phase += .37
    for i in range(5):
        angle = i * 2.4
        x, y, z = top[0] + math.cos(angle) * .11, top[1] + math.sin(angle) * .11, height - .08 - i * .042
        mesh.rings([(x, y, z - .075, .036, .036), (x, y, z, .079, .07), (x, y, z + .07, .039, .039)], 6,
                   ('604e32', '74613a', '91a04f'))


def dune_grass(mesh):
    rng = mesh.rng
    for i in range(7):
        root = (rng.uniform(.35, .65), rng.uniform(.35, .65), .012)
        mesh.blade(i * 2.4, root, rng.uniform(.16, .37), -rng.uniform(.13, .30), rng.uniform(.035, .068),
                   [('b4c878', '89a651'), ('bfc97d', '97af59'), ('a5ba6a', '799747')][i % 3])


def meadow_grass(mesh):
    rng = mesh.rng
    for i in range(7):
        angle = i * 2.4 + .3 * mesh.variant
        root = (.49 + rng.uniform(-.09, .09), .50 + rng.uniform(-.09, .09), .012)
        mesh.blade(angle, root, rng.uniform(.16, .33), -rng.uniform(.12, .28), rng.uniform(.034, .069),
                   [('84b54e', '659941'), ('9bc55c', '74a44b'), ('80b052', '5c964d')][i % 3])


def meadow_flowers(mesh):
    petal, centre = [('fff0ca', 'dfab4e'), ('eab1a4', 'f8d477'), ('ffe19a', 'd08948')][mesh.variant - 1]
    for i in range(5):
        a = i * 2.4
        r = .11 + .026 * i
        x, y = .5 + math.cos(a) * r, .5 + math.sin(a) * r
        height = .22 + .065 * mesh.rng.random()
        mesh.rings([(x, y, .005, .021, .021), (x, y, height, .014, .014)], 5, ('678f49',))
        mesh.blade(a, (x, y, .055), .19, -.05, .052, ('95ba57', '6fa653'))
        for n in range(4):
            angle = n * math.tau / 4 + a
            mesh.lobe(x + math.cos(angle) * .050, y + math.sin(angle) * .050, height, .057, .051, .024, petal, 6, 3)
        mesh.lobe(x, y, height + .02, .045, .043, .022, centre, 7, 3)


def wheat_clump(mesh):
    rng = mesh.rng
    for i in range(3):
        angle = i * math.tau / 3 + mesh.variant * .4
        x, y = .50 + math.cos(angle) * .061, .50 + math.sin(angle) * .053
        lean = math.cos(angle) * .045
        height = .34 + rng.random() * .09
        mesh.rings([(x, y, 0, .015, .016), (x + lean, y, height, .012, .012)], 5, ('a7a451', '87994f'))
        mesh.blade(angle, (x, y, .090), .114, -.12, .033, ('b6b96a', '929c55'))
        mesh.blade(angle + 2.3, (x + lean * .7, y, .18), .091, -.085, .029, ('bdc074', '9fa258'))
        for row in range(3):
            for direction in (-1, 1):
                mesh.lobe(x + lean + direction * .023, y, height + row * .039, .036 - row * .005,
                          .030, .038, ('e1ae53', 'f1c973', 'f7d883')[row], 6, 4, .06)
        mesh.lobe(x + lean, y, height + .13, .022, .022, .035, 'edc671', 6, 3)


def offshore_islet(mesh):
    variant = mesh.variant
    rx, ry, lift = [(1.97, 1.20, .27), (1.66, 1.49, .52), (2.08, 1.48, .48)][variant - 1]
    mesh.rings([(.50, .50, -.07, rx * .78, ry * .79), (.52, .48, .01, rx, ry),
                (.42, .52, .12, rx * .94, ry * .91), (.37, .44, lift, rx * .72, ry * .69)],
               18, ('d4b67f', 'e5ca90', 'f0d99c', 'e8cc91'), .16)
    mesh.rings([(.39, .44, lift - .065, rx * .74, ry * .71), (.35, .44, lift + .06, rx * .69, ry * .65),
                (.29, .41, lift + .11, rx * .58, ry * .55)], 17, ('6f9d4c', '84b659', '95bd5f'), .16)
    rocks = [
        [(-.74, .28, .52, .43), (.32, -.17, .38, .29), (1.25, .65, .22, .14)],
        [(-.39, .11, .70, .88), (.12, -.35, .48, .65), (.62, .88, .34, .35)],
        [(-.94, .24, .51, .53), (-.32, -.39, .62, .84), (.71, .87, .34, .31)],
    ][variant - 1]
    for x, y, radius, height in rocks:
        base = lift * .6
        mesh.rings([(x, y, base, radius, radius * .89), (x + .11, y, base + height * .62, radius * .86, radius * .72),
                    (x + .18, y - .07, base + height, radius * .42, radius * .39)],
                   7, ('9b967f', 'b4a98a', 'd2bd99'), .18)
        if height > .40:
            mesh.lobe(x + .17, y - .06, base + height - .015, radius * .52, radius * .46, .085, '7fae5b', 8, 4)
    for x, y, radius in [(-.22, .78, .25), (.63, .31, .29), (.56, -.19, .19), (.89, .39, .19)]:
        mesh.lobe(x, y, lift + .18, radius, radius * .85, radius * .65, '72a854', 8, 4)


def sea_ruin(mesh):
    stone = ('a99d85', 'c4b397', 'b3a48c', 'd0bea0', '9f9a88')
    for x, y, w, d, height in [(.12, .13, 4.75, 3.72, .13), (.30, .26, 4.37, 3.24, .17), (.52, .50, 3.98, 2.78, .19)]:
        mesh.block(x, y, 0, w, d, height, '9c9a82', .10)
    for row in range(5):
        for col in range(7):
            x, y = .57 + col * .543, .51 + row * .534
            mesh.block(x, y, .185, .51, .50, .075, stone[(row * 3 + col) % len(stone)], .047)
    for i in range(3):
        mesh.block(1.36 - i * .09, 2.97 + i * .22, .04, 2.26 + i * .18, .40, .23 - i * .057, stone[i], .065)
    for pier, x in enumerate((.84, 3.35)):
        mesh.block(x - .14, 1.20, .25, 1.12, 1.13, .28, stone[0], .09)
        for row in range(5):
            offset = .038 * (row % 2)
            mesh.block(x + offset, 1.35, .50 + row * .285, .81 - row * .025, .84, .277, stone[(row + pier) % len(stone)], .058)
        mesh.block(x - .10, 1.25, 1.924, .99, 1.03, .21, stone[1], .065)
        for dx in (.03, .31, .56):
            mesh.block(x+dx, 2.19, 1.13, .079, .035, .49, '849787', .023)
    # Individual wedges make the broken edges of the arched opening legible.
    for i in range(9):
        if i == 6:
            continue
        a, b = (i + .045) * math.pi / 9, (i + .945) * math.pi / 9
        profile = [(2.50 + math.cos(t) * r, 1.98 + math.sin(t) * r)
                   for t, r in ((a, .91), (a, 1.37), (b, 1.37), (b, .91))]
        points = [(x, y, z) for y in (1.36, 2.12) for x, z in profile]
        mesh.surface(points, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5),
                              (2, 3, 7, 6), (3, 0, 4, 7)], [stone[i % len(stone)]] * 6)
    for x, y, columns in ((.52, .69, 3), (4.15, .48, 5), (4.02, 2.62, 2)):
        for i in range(columns):
            mesh.block(x, y, .25 + i * .33, .48 - i * .022, .54, .31, stone[i], .054)
    for x, y, radius in [(.67, 2.53, .23), (4.19, 2.72, .24), (3.94, 3.20, .20), (1.04, .65, .19), (4.18, .69, .23)]:
        mesh.lobe(x, y, .29, radius, radius * .8, radius * .6, '769451', 8, 4)
    for x, y, w, h in ((.57, 2.76, .41, .19), (3.92, 2.97, .35, .29), (3.44, 2.79, .27, .18), (1.13, .64, .33, .23)):
        mesh.block(x, y, .258, w, w * .73, h, stone[2], .063)


def live_oak(mesh):
    rng=mesh.rng
    bark=('805638','a47743','926538','c59158')
    height=rng.uniform(1.82,2.11)
    mesh.rings([(.50,.49,0,.184,.18),(.49,.50,.34,.118,.112),(.50,.50,1.10,.105,.09),
                (.57,.47,height,.07,.065)],8,bark,.13)
    shades=('388643','4e9f45','5daf43','6db946','78c350')
    for i in range(7):
        a=i*math.tau/7+.18*mesh.variant
        q=.48+rng.uniform(-.10,.08)
        x=.51+math.cos(a)*q;y=.49+math.sin(a)*q
        z=height+rng.uniform(-.36,.24)
        mesh.rings([(.53,.49,1.04,.085,.084),(x,y,z,.042,.048)],6,bark,.08)
        mesh.lobe(x,y,z,.57,.52,.50,shades[i%4])
        mesh.lobe(x*.94+.031,y*.91+.046,z+.34,.36,.35,.33,shades[2+i%3],uneven=.15)
    mesh.lobe(.48,.51,height+.49,.63,.60,.49,'75bc46')
    mesh.lobe(.36,.42,height+.70,.36,.38,.30,'8bc955')


def coastal_cedar(mesh):
    rng=mesh.rng
    h=rng.uniform(2.47,2.81)
    mesh.rings([(.49,.49,0,.14,.13),(.50,.50,.34,.094,.09),(.54,.50,h,.04,.036)],8,
               ('80583e','9e6d44','8a5e3e','b48556'),.12)
    for i in range(5):
        z=.67+i*(h-.73)/5
        r=.77*(1-i*.148)
        color=('2e8157','307e54','439955','4fa959','68b461')[i]
        mesh.rings([(.5,.53,z,r*.63,r*.60),(.50,.52,z+.13,r,r*.92),
                    (.48,.50,z+.26,r*.84,r*.76),(.51,.49,z+.51,r*.34,r*.33),
                    (.55,.50,z+.79,r*.07,r*.065)],10,(color,),.18)
        for j in range(3):
            a=i*.47+j*math.tau/3
            x=.50+math.cos(a)*r*.56;y=.53+math.sin(a)*r*.58
            mesh.lobe(x,y,z+.18,r*.43,r*.36,r*.25,color,8,4,.13)


def myrtle(mesh):
    for i in range(7):
        a=i*2.40
        r=.11+i*.024
        x=.51+math.cos(a)*r;y=.48+math.sin(a)*r
        mesh.lobe(x,y,.20+mesh.rng.uniform(0,.16),.24,.21,.22,
                  ('4b9d48','74b745','8fc54c','3a8e51')[i%4],8,5)
        if mesh.variant==2 and i%2==0:
            mesh.lobe(x,y,.48,.045,.055,.051,'ea8c9e',6,3)


def headland(mesh):
    rng = mesh.rng
    for x, y, sx, sy, h in [(.31, .59, .54, .63, 1.17), (.86, .22, .42, .49, .88),
                            (-.10, .44, .34, .42, .62), (.71, .94, .36, .32, .52),
                            (.90, -.17, .29, .29, .37)]:
        h *= rng.uniform(.82, 1.22)
        rim = rng.uniform(-.16, .13)
        mesh.rings([(x, y, 0, sx * .96, sy * .94),
                    (x + rim * .18, y, h * .22, sx, sy),
                    (x + rim * .66, y - rim * .25, h * .63, sx * .93, sy * .81),
                    (x + rim, y - rim * .4, h * .89, sx * .75, sy * .69),
                    (x + rim * 1.2, y - rim * .4, h, sx * .48, sy * .46)],
                   7, ('7c897e', 'a59b7e', 'b8a786', 'c3b28a', 'dec59b'), .19)
        if h>.82:
            mesh.lobe(x+rim,y-rim*.4,h-.035,sx*.59,sy*.55,.16,'75b04b',9,5)


def jetty(mesh):
    rng = mesh.rng
    for i in range(18):
        x = i * .21 - .35
        mesh.box(x, -.17, .28 + rng.uniform(-.008, .008), .195, 1.12, .092,
                 rng.choice(('966641', 'ab7850', 'b88958', 'be905f', 'a47452')))
    for y in (-.06, .72):
        mesh.box(-.39, y, .17, 3.84, .14, .13, '654d38')
    for x in (-.23, .87, 2.05, 3.26):
        for y in (-.145, .94):
            mesh.rings([(x, y, 0, .095, .095), (x, y, .58, .089, .089)], 7,
                       ('745c41', '95764c', 'b69562'))
            for z in (.455, .493):
                mesh.rings([(x, y, z, .100, .10), (x, y, z + .022, .100, .10)], 7, ('c6b285',))
    mesh.box(3.2, .81, .57, .12, .11, .61, '634a34')
    mesh.box(3.15, .76, 1.11, .22, .21, .14, 'e6bd65')
    mesh.box(3.135, .745, 1.25, .25, .24, .06, '414c42')


def gabled_roof(mesh, x, y, z, width, depth, rise, color, accent):
    # Each side has a heavy eave, curved rows of tiles, and a capped ridge.
    w, d = width*.5, depth*.5
    mesh.block(x-w, y-d, z-.104, width, depth, .14, '845738', .042)
    mesh.surface([(x-w,y+d,z),(x+w,y+d,z),(x,y+d,z+rise)], [(0,1,2)], ['e2c18b'])
    for sign in (-1,1):
        points=[(x,y-d,z+rise),(x+sign*w,y-d,z),(x+sign*w,y+d,z),(x,y+d,z+rise)]
        mesh.surface(points,[(0,3,2,1) if sign>0 else (0,1,2,3)],[color])
        rows=max(3,math.ceil(w/.23));cols=max(4,math.ceil(depth/.29))
        for row in range(rows):
            p=row/rows;q=(row+1.04)/rows
            for i in range(cols):
                a=y-d+(i+.025)*depth/cols;b=y-d+(i+.97)*depth/cols
                shade=accent if (i+row*3)%8==0 else color
                x0=x+sign*w*p;x1=x+sign*w*q;h0=z+rise*(1-p);h1=z+rise*(1-q)
                vertices=[(x0,a,h0+.032),(x1,a,h1+.035),(x1,(a+b)*.5,h1+.065),
                          (x0,(a+b)*.5,h0+.053),(x1,b,h1+.027),(x0,b,h0+.031),
                          (x1,a,h1),(x1,b,h1)]
                faces=[(0,3,2,1),(3,5,4,2),(1,2,4,7,6)]
                if sign<0:faces=[tuple(reversed(f)) for f in faces]
                mesh.surface(vertices,faces,[shade,shade,accent])
    mesh.block(x-.056,y-d-.024,z+rise-.002,.112,depth+.048,.092,accent,.036)


def front_opening(mesh,x,y,z,w,h,stone='d0a573',inner='453934',lit=False):
    radius=w*.50
    arc=[(x+math.cos(math.pi*i/8)*radius,y,z+h-radius+math.sin(math.pi*i/8)*radius) for i in range(9)]
    shape=[(x+radius,y,z),*arc,(x-radius,y,z)]
    mesh.surface(shape,[tuple(range(len(shape)-1,-1,-1))],[inner])
    mesh.block(x-radius-.07,y-.025,z,.066,.086,h-radius+.04,stone,.017)
    mesh.block(x+radius+.005,y-.025,z,.066,.086,h-radius+.04,stone,.017)
    for i in range(8):
        a,b=math.pi*(i+.055)/8,math.pi*(i+.945)/8
        points=[]
        for k,r in ((a,radius),(b,radius),(b,radius+.078),(a,radius+.078)):
            points.append((x+math.cos(k)*r,y+.046,z+h-radius+math.sin(k)*r))
        mesh.surface(points,[(0,1,2,3)], [stone if i%2 else 'edd39f'])
    if lit:
        mesh.block(x-.018,y+.010,z+.04,.036,.039,h-.115,'684b39',.006)
        mesh.block(x-radius+.023,y+.022,z+h*.43,w-.046,.033,.025,'9d643d',.006)
    mesh.block(x-radius-.09,y-.036,z-.061,w+.18,.17,.065,'cab99a',.018)


def harbour_hall(mesh):
    level=mesh.variant
    mesh.block(.06,.09,0,2.88,2.82,.20,'9a987a',.10)
    mesh.block(.17,.17,.16,2.64,2.66,.15,'e1c393',.055)
    mesh.block(.35,.27,.28,2.30,2.08,1.03,'e3cda0',.10)
    mesh.block(.33,.25,1.22,2.34,2.12,.145,'a97245',.048)
    for x in (.34,2.5):
        for y in (.26,2.18):
            mesh.block(x,y,.29,.18,.21,1.02,'d29b61',.04)
            mesh.block(x-.025,y-.021,.32,.23,.26,.18,'c3b293',.022)
    gabled_roof(mesh,1.5,1.30,1.39,2.70,2.43,.70,'218c80','46b199')
    # The lantern belvedere gives the hall a silhouette visible over the canopy.
    bell_height=.72+level*.105
    mesh.block(1.04,.82,1.79,.92,.83,bell_height,'eed9a8',.076)
    mesh.block(1.005,.78,1.80+bell_height,.99,.91,.12,'c69860',.04)
    gabled_roof(mesh,1.5,1.23,1.94+bell_height,1.14,1.01,.39,'267b73','61bba1')
    front_opening(mesh,1.5,1.66,2.04,.40,.45,'d3a968','374b44')
    mesh.lobe(1.50,1.70,2.21,.098,.04,.11,'dcb34b',9,5)
    front_opening(mesh,1.52,2.36,.37,.56,.73,'d0a574','735338')
    for x in (.73,2.27):
        front_opening(mesh,x,2.368,.68,.29,.43,'b59365','f6c374',True)
        mesh.block(x-.22,2.38,.49,.44,.16,.125,'aa723f',.020)
        for j in range(3):
            mesh.lobe(x-.13+j*.13,2.45,.64,.092,.081,.10,'68a749',8,4)
            mesh.lobe(x-.13+j*.13,2.50,.72,.036,.034,.033,'f0a1a5',6,3)
    for y in (.70,1.49):
        mesh.block(2.644,y,.70,.028,.35,.44,'997048',.01)
        mesh.block(2.671,y+.036,.724,.012,.274,.363,'e6a75a',.004)
        mesh.block(2.680,y+.163,.742,.014,.028,.325,'6c503d',.005)
    for i in range(3):
        mesh.block(1.13,2.46+i*.125,.015,.78,.155,.29-i*.082,'e4c49b',.03)
    if level>=2:
        for x in (.27+level*.016,2.57-level*.016):
            mesh.block(x,2.37,.41,.072,.079,.61,'8a5637',.015)
            mesh.block(x-.044,2.34,1.03,.165,.145,.24,'f0bd63',.028)
            mesh.block(x-.060,2.325,1.25,.192,.169,.07,'355e5a',.021)
    if level>=4:
        mesh.rings([(1.5,1.22,2.78+level*.105,.029,.029),(1.5,1.22,3.35+level*.105,.018,.018)],8,('e1b152',))
        mesh.surface([(1.5,1.23,3.3+level*.105),(2.12,1.26,3.21+level*.105),
                      (1.87,1.24,2.98+level*.105),(1.5,1.23,3.03+level*.105)],[(0,1,2,3)],['6bbbd0'])


def island_cottage(mesh):
    level=mesh.variant
    mesh.block(.12,.15,0,1.76,1.69,.18,'c9ad83',.07)
    mesh.block(.28,.26,.15,1.31,1.14,.72+level*.025,'edcf9b',.076)
    gabled_roof(mesh,.94,.82,.89+level*.025,1.63,1.48,.52,'bd6043' if level<4 else '4a95a8','e48c56' if level<4 else '75c2c2')
    mesh.block(.38,.51,1.01,.23,.24,.55,'c6a07c',.034)
    mesh.block(.346,.477,1.545,.30,.30,.081,'6b5446',.029)
    front_opening(mesh,1.12,1.41,.23,.35,.57,'bc945c','805333')
    front_opening(mesh,.58,1.421,.49,.24,.37,'c39b65','f6b865',True)
    mesh.block(1.59,.65,.48,.045,.34,.32,'4d9185',.017)
    mesh.block(1.635,.72,.52,.015,.21,.23,'efb65e',.005)
    mesh.block(.38,1.48,.31,.43,.27,.14,'a1633d',.025)
    for i,col in enumerate(('e08d75','f6b0ba','fff2b4')):
        mesh.lobe(.45+i*.135,1.56,.45,.108,.10,.12,'569846',8,4)
        mesh.lobe(.45+i*.135,1.59,.55,.042,.042,.037,col,6,3)
    mesh.block(.91,1.45,.022,.46,.22,.136,'e6c392',.028)
    if level>=3:
        mesh.block(1.35,1.46,.10,.32,.38,.30,'9e693e',.035)
        mesh.block(1.335,1.444,.32,.35,.41,.10,'d0a26a',.027)


def gold_adit(mesh):
    level=mesh.variant
    mesh.block(.07,.12,.005,1.86,1.74,.15,'c7a878',.077)
    for x,y,z,rx,ry,rz,col in [(.46,.52,.59,.46,.49,.53,'a3a392'),(1.36,.64,.54,.44,.46,.49,'b7af92'),
                             (.86,.48,.90,.50,.41,.44,'c0b898'),(1.32,.47,.95,.31,.33,.33,'9fa491'),
                             (.38,.84,.36,.29,.39,.32,'999a85')]:
        mesh.lobe(x,y,z,rx,ry,rz,col,7,4,.17)
    mesh.block(.43,.96,.13,.96,.37,.91,'876245',.046)
    front_opening(mesh,.91,1.337,.15,.66,.74,'aa8350','302d27')
    mesh.block(.36,1.335,.83,1.09,.13,.16,'c28b51',.035)
    mesh.block(.387,1.389,.20,.124,.115,.66,'b7824e',.027)
    mesh.block(1.34,1.389,.20,.11,.115,.66,'9e663d',.023)
    for i in range(6):
        mesh.block(.55,1.35+i*.092,.14,.63,.055,.042,'945e3e',.010)
    for x in (.68,1.06):
        mesh.block(x,1.33,.182,.047,.57,.039,'6e8177',.011)
    mesh.block(.61,1.51,.25,.52,.38,.27,'406d6b',.045)
    for x in (.64,1.10):
        for y in (1.56,1.83):
            mesh.lobe(x,y,.26,.082,.081,.08,'3d4c43',8,4)
    for i in range(9+level):
        x=.67+mesh.rng.uniform(0,.4);y=1.57+mesh.rng.uniform(0,.23);z=.51+mesh.rng.uniform(0,.075)
        mesh.lobe(x,y,z,.06,.058,.06,('f5c64e','e6a538','ffe479')[i%3],6,4)
    gabled_roof(mesh,.94,1.03,.99,1.28,.67,.205,'248677','6abb97')
    if level>=3:
        mesh.block(1.53,1.33,.12,.26,.39,.38,'527d75',.058)
        mesh.block(1.52,1.32,.45,.28,.42,.09,'cda761',.023)


def export_model(obj, kind):
    data = obj.data
    data.calc_loop_triangles()
    points = []
    indices = {}
    remap = []
    for vertex in data.vertices:
        point = tuple(round(n, 3) for n in vertex.co)
        if point not in indices:
            indices[point] = len(points)
            points.append(point)
        remap.append(indices[point])
    faces = []
    for tri in data.loop_triangles:
        if tri.area < .000001:
            continue
        rgb = obj.data.materials[tri.material_index].name
        diffuse = tri.normal.dot(SUN)
        two_sided = kind in ('palm', 'duneGrass', 'grass', 'flowers', 'wheatClump')
        shade = .66 + .34 * (abs(diffuse) if two_sided else max(0, diffuse)) + .09 * max(0, tri.normal.z)
        color = '#' + ''.join(f'{min(255, round(int(rgb[i:i + 2], 16) * shade)):02x}' for i in (0, 2, 4))
        faces.append([color, *(remap[i] for i in tri.vertices)])
    # Compact signed millimetres and indexed RGB triangles keep the standalone
    # HTML small while preserving Blender's geometry at game scale.
    packed = bytearray(struct.pack('<HH',len(points),len(faces)))
    for point in points:
        packed.extend(struct.pack('<hhh',*(round(n*1000) for n in point)))
    for color,a,b,c in faces:
        packed.extend(bytes.fromhex(color[1:]))
        packed.extend(struct.pack('<HHH',a,b,c))
    return base64.b64encode(packed).decode('ascii')


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = 'Oakhaven harbour asset collection'
    models = {}
    kinds = [('seaRuin', 'The standing stones', sea_ruin, 1), ('offshoreIslet', 'Offshore islet', offshore_islet, 3),
             ('grass', 'Meadow grass', meadow_grass, 3), ('flowers', 'Coastal wildflowers', meadow_flowers, 3),
             ('wheatClump', 'Wheat clump', wheat_clump, 3),
             ('hq', 'Harbour hall', harbour_hall, 5), ('cottage', 'Island cottage', island_cottage, 5),
             ('mine', 'Gold adit', gold_adit, 5), ('tree', 'Evergreen oak', live_oak, 3),
             ('pine', 'Coastal cedar', coastal_cedar, 3), ('shrub', 'Myrtle', myrtle, 3),
             ('palm', 'Shore fan palm', palm, 3), ('duneGrass', 'Dune grass', dune_grass, 3),
             ('headland', 'Limestone headland', headland, 3), ('jetty', 'Harbour jetty', jetty, 1)]
    for lane, (kind, title, make, count) in enumerate(kinds):
        group = bpy.data.collections.new(title)
        scene.collection.children.link(group)
        models[kind] = []
        for variant in range(1, count + 1):
            mesh = Mesh(variant)
            make(mesh)
            obj = mesh.object(f'{title} {variant:02d}')
            group.objects.link(obj)
            obj.location = ((variant - 1) * 5.2, lane * 4.4, 0)
            obj.asset_mark()
            models[kind].append(export_model(obj, kind))

    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                area.spaces.active.shading.color_type = 'MATERIAL'
                view = area.spaces.active.region_3d
                view.view_rotation = Euler((math.radians(56), 0, math.radians(31))).to_quaternion()
                view.view_distance = 39
                view.view_location = (5, 8, .8)
                view.view_perspective = 'ORTHO'

    art = ROOT / 'art'
    art.mkdir(exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(art / 'oakhaven-coast.blend'), compress=True)
    packed = ',\n'.join(f'  {name}:{json.dumps(data, separators=(",", ":"))}' for name, data in models.items())
    target = ROOT / 'src' / 'coastal-models.js'
    target.write_text('// Generated by scripts/export_coastal_models.py from Blender geometry.\n'
                      'const coastalModels = {\n' + packed + '\n};\n', encoding='utf-8', newline='\n')


if __name__ == '__main__':
    main()
