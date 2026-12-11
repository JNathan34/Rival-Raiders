"""Author the landing-craft harbour in Blender and export the in-game meshes."""
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Vector


sys.path.insert(0, str(Path(__file__).resolve().parent))
from export_coastal_models import Mesh, export_model


ROOT = Path(__file__).resolve().parents[1]
DEEP_TEAL = '235669'
TEAL = '408f99'
CREAM = 'e9d8ab'
BRASS = 'dca967'
ORANGE = 'd07e41'
DARK = '293f43'
HULL_STEEL = ('263743', '3b4d5a', '566978', '758992', '98a5a9')
DECK_STEEL = ('939d9a', 'a8afab', '8f9d9d', '9ba6a5')
PAINTED_BLUE = '536c82'
EDGE_STEEL = 'b8c1be'
TYRE = '323d42'
SAFETY_YELLOW = 'd4a153'
TIMBER = ('9a6036', 'a67144', 'b67d4a', 'ad7443', 'c18b54')
TREATED_TIMBER = ('9a6b43', 'ad7d52', 'b58c62', 'a47850')
LANDING_SCALES = ((.76, .84, .89), (.90, .94, .96), (1, 1, 1))
BOAT_LENGTHS = (3.2, 3.92, 4.82)
BOAT_BEAMS = (1.35, 1.59, 1.82)
DETAILED_CRAFT = ROOT / 'art' / 'landing-craft'


def beam(mesh, start, end, radius, color, sides=7):
    a, b = Vector(start), Vector(end)
    direction = (b - a).normalized()
    u = direction.cross(Vector((0, 0, 1)))
    if u.length < .0001:
        u = direction.cross(Vector((0, 1, 0)))
    u.normalize()
    v = direction.cross(u)
    offsets = [radius * (math.cos(i * math.tau / sides) * u + math.sin(i * math.tau / sides) * v)
               for i in range(sides)]
    points = [tuple(p + d) for p in (a, b) for d in offsets]
    faces = [tuple(range(sides - 1, -1, -1)), tuple(range(sides, sides * 2))]
    for i in range(sides):
        j = (i + 1) % sides
        faces.append((i, j, sides + j, sides + i))
    mesh.surface(points, faces, [color] * len(faces))


def bollard(mesh, x, y):
    mesh.rings([(x, y, .43, .089, .089), (x, y, .49, .082, .082), (x, y, .63, .050, .050),
                (x, y, .66, .082, .082), (x, y, .69, .078, .078)], 8,
               ('56605a', DARK, '827565', BRASS))


def approach(mesh):
    for x in (.12, 1.29, 2.46, 3.63, 4.80, 5.97, 7.14):
        mesh.block(x, -.67, .15, 1.16, 1.46, .25, '8b9b8d', .05)
        mesh.block(x+.018, -.647, .38, 1.122, 1.41, .061, 'c3c2ac', .025)
        mesh.block(x+.019, .586, .430, 1.115, .106, .034, '7b928a', .014)
        if x>1:
            for y in (-.53, .58):
                mesh.block(x+.52, y-.12, -.35, .245, .245, .75, '718579', .035)
    for x in (2.36, 4.04, 6.64, 8.13):
        bollard(mesh, x, .54)
        for line in range(3):
            mesh.block(x-.28+line*.107, .67, .456, .061, .085, .014, SAFETY_YELLOW, .008)
    mesh.block(-.26, -.53, .18, .45, 1.06, .15, 'bda782', .06)
    mesh.block(.42, -.60, .43, .10, .10, 1.01, '576659', .022)
    mesh.block(.42, -.57, 1.19, .12, .56, .24, DEEP_TEAL, .03)
    for i, height in enumerate((.07, .12, .07)):
        mesh.block(.54, -.456+i*.115, 1.25, .021, .063, height, CREAM, .009)
    mesh.block(.39, -.63, 1.43, .20, .18, .20, BRASS, .028)
    mesh.block(.364, -.65, 1.60, .25, .22, .055, DARK, .017)


def pier_section(mesh):
    mesh.block(0, -.855, .08, 1.38, 1.71, .33, '819388', .038)
    for y in (-.849, .006):
        mesh.block(.023, y, .395, 1.333, .836, .049, 'bfc3af', .019)
    mesh.block(1.218, -.841, .411, .139, 1.69, .056, '8ba7a0', .018)
    for x, y in ((.23,-.57),(1.07,.41)):
        mesh.block(x-.14, y-.14, -.46, .28, .28, .59, '697c73', .041)
    for y in (-.56,.39):
        mesh.block(1.32, y-.122, .174, .119, .247, .135, TYRE, .018)
        mesh.block(1.255, y-.059, .463, .057, .118, .012, SAFETY_YELLOW, .007)
    bollard(mesh, 1.08, .50)
    for index in range(5):
        mesh.block(.063, -.51+index*.21, .446, .19, .092, .009, 'a8bbb0', .006)


def dock_planks(mesh, x, y, width, depth, count, across, reinforced):
    palette = TREATED_TIMBER if reinforced else TIMBER
    pitch = (width if across else depth) / count
    for index in range(count):
        a = x + index * pitch if across else x
        b = y if across else y + index * pitch
        w, d = (pitch - .014, depth) if across else (width, pitch - .014)
        z = .384 + mesh.rng.uniform(-.007, .007)
        mesh.block(a, b, z, w, d, .067, palette[mesh.rng.randrange(len(palette))], .016)
        for u, v in ((.23, .13), (.73, .72)):
            if across:
                mesh.box(a+w*u, b+d*v, z+.067, .018, min(.40, d*(.86-v)), .003, '744b30')
            else:
                mesh.box(a+w*v, b+d*u, z+.067, min(.40, w*(.86-v)), .018, .003, '744b30')
        if index % 3 == 0:
            for px, py in ((a+w*.16,b+d*.15),(a+w*.84,b+d*.85)):
                mesh.box(px, py, z+.067, .025, .025, .005, '424e4e' if reinforced else '69452b')


def dock_post(mesh, x, y, reinforced):
    mesh.block(x-.11, y-.11, -.59, .22, .22, .98, '7a5033', .025)
    if reinforced:
        mesh.block(x-.129,y-.129,.18,.258,.258,.105,'526b70',.016)


def wooden_approach(mesh, reinforced=False):
    for y in (-.53, .55):
        mesh.block(.03,y-.095,.18,8.22,.19,.23,'795335',.025)
        for x in (1.26,2.98,4.69,6.40,8.09):
            dock_post(mesh,x,y,reinforced)
            if reinforced and x < 8:
                beam(mesh,(x+.08,y,.27),(x+1.16,y,-.36),.046,'577074',4)
    dock_planks(mesh,.04,-.665,8.27,1.44,36,True,reinforced)
    mesh.block(-.24,-.51,.11,.37,1.01,.23,'a8784d',.04)
    for x in (2.4,4.18,6.55,8.12):
        if reinforced:
            bollard(mesh,x,.58)
        else:
            mesh.block(x-.072,.51,.42,.144,.15,.25,'855836',.016)
            mesh.block(x-.085,.494,.652,.17,.18,.045,'c2935b',.014)


def wooden_pier(mesh, reinforced=False):
    for x in (.18, 1.14):
        mesh.block(x-.085,-.86,.19,.17,1.72,.23,'845831',.025)
    for x, y in ((.29,-.58),(1.02,.53)):
        dock_post(mesh,x,y,reinforced)
    dock_planks(mesh,.025,-.852,1.34,1.704,8,False,reinforced)
    for y in (-.55,.40):
        mesh.block(1.33,y-.09,.20,.11,.19,.15,'384c4d' if reinforced else '583628',.022)
    if reinforced:
        mesh.block(1.261,-.849,.409,.122,1.69,.065,'587378',.019)
        bollard(mesh,1.07,.50)
    else:
        mesh.block(1.065,.43,.42,.135,.137,.245,'936238',.018)


def hull(mesh, plating=HULL_STEEL):
    # Deep chines and a flared bow give the workboat a readable waterline.
    outlines = [(-.205, .87, .68), (-.084, .95, .87), (.026, .981, .957),
                (.165, 1.0, 1.0), (.340, 1.015, .991), (.438, 1.006, .958)]
    half = [(0, -.411), (.27, -.610), (.70, -.699), (2.68, -.698),
            (3.07, -.617), (3.35, -.465), (3.46, -.290)]
    shape = half + [(x, -y) for x, y in reversed(half)]
    points = [(1.70 + (x - 1.70) * sx, y * sy,
               z + .039 * ((x - 1.55) / 1.9)**2 * max(0, z / .43))
              for z, sx, sy in outlines for x, y in shape]
    size = len(shape)
    faces = [tuple(range(size - 1, -1, -1))]
    colors = [DARK]
    for row, color in enumerate(plating):
        for i in range(size):
            j = (i + 1) % size
            faces.append((row * size + i, row * size + j, (row + 1) * size + j, (row + 1) * size + i))
            colors.append(color)
    faces.append(tuple(range(len(points) - size, len(points))))
    colors.append('6b7e80')
    mesh.surface(points, faces, colors)


def cargo_deck(mesh):
    # Flat steel tread plates leave the centre of the well open for passengers.
    for row in range(7):
        x = .274 + row * .335
        for side, y in enumerate((-.486, .011)):
            mesh.block(x, y, .435, .326, .474, .045, DECK_STEEL[(row+side*2) % 4], .009)
        for y in (-.302, .214):
            mesh.block(x+.104, y, .480, .128, .089, .020, 'b2bdb9', .006)
            mesh.box(x+.125, y+.021, .499, .088, .042, .004, '737f80')
    for x in (.335, .977, 1.650, 2.306):
        for side in (-1, 1):
            y = side * .439
            mesh.block(x, y-.046, .473, .129, .087, .025, '57676b', .011)
            beam(mesh, (x+.025, y, .493), (x+.102, y, .493), .018, EDGE_STEEL, 5)
    for x in (.49, 2.42):
        for y in (-.532, .532):
            mesh.block(x, y-.033, .497, .108, .066, .041, '606e75', .012)
            for at in (x+.025, x+.079):
                beam(mesh, (at, y, .53), (at, y, .578), .021, EDGE_STEEL)
            beam(mesh, (x-.006, y, .566), (x+.113, y, .566), .019, '859493', 6)


def bulwarks(mesh):
    profile = [(.116, .448, .770), (.41, .601, .720), (.81, .642, .678),
               (1.44, .643, .678), (2.10, .643, .678), (2.66, .628, .721), (3.09, .558, .690)]
    for side in (-1, 1):
        for index, (a, b) in enumerate(zip(profile, profile[1:])):
            x, y, top = a
            end, edge, crest = b
            verts = [(x, side*(y+.015), .398), (end, side*(edge+.015), .398),
                     (end, side*edge, crest), (x, side*y, top),
                     (x, side*(y-.081), .435), (end, side*(edge-.081), .435),
                     (end, side*(edge-.093), crest), (x, side*(y-.093), top)]
            panels = [(0,1,2,3),(3,2,6,7),(4,7,6,5),(0,4,5,1),(0,3,7,4),(1,5,6,2)]
            if side>0:
                panels = [tuple(reversed(panel)) for panel in panels]
            mesh.surface(verts, panels, ['617688' if index % 2 else PAINTED_BLUE, '9daeb6',
                                         '74858a', '405259', '4b606d', '536573'])
            beam(mesh, (x, side*(y-.016), top+.008), (end, side*(edge-.016), crest+.008),
                 .021, 'aeb9b8', 5)
        for x in (.58, 1.36, 2.16, 2.68):
            near = side * (.611 if x in (.58, 2.68) else .646)
            mesh.block(x-.032, near-.043, .356, .075, .087, .318, '758997', .019)
            for z in (.435, .608):
                beam(mesh, (x+.007, near, z), (x+.007, near+.056*side, z), .026, EDGE_STEEL, 7)
        for x in (.66, 1.48, 2.39):
            mesh.block(x, side*.699-.067, .155, .388, .124, .100, TYRE, .025)
            mesh.block(x+.029, side*.739-.021, .221, .330, .043, .028, '535d60', .010)
        for x in (.79, 1.67, 2.56):
            beam(mesh, (x, side*.668, .326), (x, side*.704, .326), .024, 'a6acaa', 6)
        # A small enamel nameplate and service hatches break up the outer plating.
        mesh.block(1.53, side*.653-.017, .465, .381, .032, .122, '3e5363', .016)
        for x, length in ((1.608,.103),(1.745,.084)):
            mesh.block(x, side*.675-.009, .515, length, .019, .022, 'bec8bd', .006)
        mesh.block(2.82, side*.610-.034, .558, .147, .079, .089, '738489', .013)


def loading_ramp(mesh):
    def point(y, t, inset=0):
        return (.233-.321*t+inset, y, .467+.349*t+inset*.69)

    corners = [(-.397,0),(.397,0),(.431,.87),(.350,1),(-.350,1),(-.431,.87)]
    front = [point(y,t) for y,t in corners]
    back = [point(y,t,-.056) for y,t in corners]
    shell = [((i+1)%6,i,i+6,(i+1)%6+6) for i in range(6)]
    mesh.surface(front+back, [tuple(range(6)),tuple(range(11,5,-1)),*shell],
                 ['687a80','4b606b','5b7078','84969d','a6abaa','a9b8ba','a6abaa','6c8088'])
    panel = [(-.325,.058),(.325,.058),(.361,.862),(.306,.936),(-.306,.936),(-.361,.862)]
    mesh.surface([point(y,t,.009) for y,t in panel], [tuple(range(6))], ['a6b1ac'])
    for side in (-1, 1):
        for t in (.192,.324,.456,.588,.720):
            beam(mesh, point(.076*side,t,.019), point(.302*side,t,.019), .014, 'c1c7bb', 5)
        for t in (.128,.860):
            here = point(side*.371,t,.020)
            beam(mesh, here, (here[0]+.025,here[1],here[2]+.016), .025, EDGE_STEEL)
        y = side * .474
        mesh.block(.137,y-.051,.421,.220,.102,.161,TYRE,.024)
        beam(mesh, (.240,y-.071,.521), (.240,y+.071,.521), .060, '87969a')
        anchor = (.522, side*.551, .479)
        bend = (.277, side*.507, .610)
        beam(mesh, anchor, bend, .041, '52626a')
        beam(mesh, bend, (.112, side*.476, .703), .021, EDGE_STEEL)
    for i in range(4):
        a = -.295 + .149*i
        mesh.surface([point(a,.878,.018),point(a+.076,.878,.018),point(a+.112,.925,.018),point(a+.036,.925,.018)],
                     [(0,1,2,3)], [SAFETY_YELLOW])


def wheelhouse(mesh):
    mesh.block(2.615, -.557, .425, .583, 1.101, .122, '596a73', .056)
    # The starboard cabin has a sloped windscreen and a low engine cover beside it.
    hull_bottom = [(2.65,.006,.545),(3.30,.006,.545),(3.29,.507,.552),(2.65,.507,.552)]
    hull_top = [(2.771,.019,1.014),(3.239,.019,1.014),(3.230,.466,1.014),(2.771,.466,1.014)]
    mesh.surface(hull_bottom+hull_top, [(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)],
                 ['a4afb0','9ca9a9','aeb9b8','9ba9ae','87959a'])
    mesh.block(2.728,-.003,.982,.563,.505,.092,PAINTED_BLUE,.044)
    mesh.block(2.827,.068,1.072,.327,.350,.032,'8e9fa7',.016)
    for end in (-1,1):
        def window(y, z, offset):
            lift = (z-.545)/.469
            x = 3.30-.061*lift-.018*y+offset if end>0 else 2.65+.121*lift-offset
            return (x,y,z)
        def glazing(y1, y2, z1, z2, depth, color):
            points = [window(y1,z1,depth),window(y2,z1,depth),window(y2,z2,depth),window(y1,z2,depth)]
            mesh.surface(points, [(0,1,2,3) if end>0 else (3,2,1,0)], [color])
        glazing(.036,.442,.751,.949,.012,'536674')
        for left, right in ((.056,.220),(.244,.419)):
            glazing(left,right,.776,.926,.017,'334e5a')
            glazing(left+.014,right-.016,.894,.917,.020,'7b9fa6')
    side = [(2.736,.497,.779),(3.218,.497,.779),(3.195,.477,.935),(2.777,.477,.935)]
    mesh.surface(side, [(0,1,2,3)], ['4d5e68'])
    for x in (2.811,3.021):
        mesh.surface([(x,.500,.800),(x+.155,.500,.800),(x+.13,.481,.916),(x+.021,.481,.916)],
                     [(0,1,2,3)], ['3f6473'])
        mesh.surface([(x+.026,.482,.887),(x+.13,.482,.887),(x+.126,.480,.907),(x+.029,.480,.907)],
                     [(0,1,2,3)], ['88a9ad'])
    mesh.block(2.751,-.511,.533,.533,.451,.219,'6d7e89',.061)
    mesh.block(2.803,-.488,.743,.435,.407,.069,'a6b1ad',.022)
    mesh.block(2.873,-.446,.806,.295,.319,.030,'53666b',.012)
    for i in range(5):
        mesh.block(2.900+i*.051,-.416,.828,.021,.260,.017,'a3aeaa',.006)
    for y in (-.454, -.202):
        beam(mesh, (3.239,y,.585), (3.395,y,.585), .062, TYRE, 9)
        beam(mesh, (3.365,y,.585), (3.435,y,.591), .074, '879491', 9)
        beam(mesh, (3.435,y,.591), (3.440,y,.591), .048, '354751', 9)
    beam(mesh, (3.025,.199,1.088), (3.071,.188,1.288), .016, TYRE)
    mesh.lobe(3.107,.305,1.125,.042,.042,.047,'e5c583',8,4,0)
    for y,color in ((-.444,'ad7d61'),(.479,'82a79b')):
        mesh.block(3.291,y-.038,.598,.076,.082,.048,TYRE,.012)
        mesh.block(3.351,y-.027,.608,.029,.055,.032,color,.009)


def landing_craft(mesh):
    hull(mesh)
    cargo_deck(mesh)
    bulwarks(mesh)
    loading_ramp(mesh)
    wheelhouse(mesh)


def reinforced_landing_craft(mesh):
    colors = ('293f45','3e5b60','527779','648c8a','9bb2a8')
    hull(mesh, colors)
    cargo_deck(mesh)
    bulwarks(mesh)
    loading_ramp(mesh)
    mesh.block(2.63,-.49,.47,.56,.58,.19,colors[3],.036)
    mesh.block(2.76,-.41,.643,.34,.40,.059,'334e5a',.022)
    for i in range(4):
        mesh.block(2.81+i*.064,-.36,.696,.023,.285,.014,EDGE_STEEL,.008)
    mesh.block(2.78,.23,.46,.27,.28,.275,colors[2],.041)
    mesh.block(2.71,.209,.704,.38,.33,.10,'718e98',.037)
    mesh.block(2.742,.264,.768,.058,.181,.033,'273e46',.009)
    beam(mesh,(2.96,.403,.79),(3.075,.398,.931),.021,'354e58')
    mesh.lobe(3.14,.42,.61,.045,.043,.045,BRASS,8,4,0)


def utility_ramp_actuators(mesh):
    for side in (-1, 1):
        y = side * .372
        base = Vector((.377, y, .457))
        joint = Vector((.126, y, .517))
        sleeve = base.lerp(joint, .62)
        beam(mesh, base, sleeve, .034, '425665', 9)
        beam(mesh, base.lerp(joint, .56), sleeve, .038, '607787', 9)
        beam(mesh, sleeve, joint, .017, 'b2c4cb', 9)
        for pin in (base, joint):
            beam(mesh, (pin.x, y-.033, pin.z), (pin.x, y+.033, pin.z), .024, '728997', 9)


def utility_outboard(mesh):
    # The leg, gearcase and propeller share the centreline of the motor mount.
    mesh.rings([
        (2.493, 0, -.058, .047, .034), (2.493, 0, -.012, .061, .053),
        (2.481, 0, .092, .048, .044), (2.481, 0, .274, .049, .046),
        (2.481, 0, .345, .073, .064),
    ], 12, ('314654', '496275', '607d8d'))
    prop_z = -.023
    # Tapered gearcase and a separate exposed hub on the longitudinal shaft.
    beam(mesh, (2.473, 0, prop_z), (2.554, 0, prop_z), .052, '506a7b', 12)
    beam(mesh, (2.539, 0, prop_z), (2.574, 0, prop_z), .040, '647d89', 12)
    blade = ((.024, -.013), (.053, -.020), (.105, -.040), (.139, -.024),
             (.136, .008), (.111, .030), (.054, .020), (.024, .014))
    for index in range(3):
        angle = math.radians(76) + index * math.tau / 3
        co, si = math.cos(angle), math.sin(angle)
        points = [(2.603 + offset + sweep*.30, radius*co - sweep*si, prop_z + radius*si + sweep*co)
                  for offset in (-.010, .010) for radius, sweep in blade]
        n = len(blade)
        edges = [(i, (i+1) % n, (i+1) % n + n, i+n) for i in range(n)]
        mesh.surface(points, [tuple(reversed(range(n))), tuple(range(n, n*2)), *edges],
                     ['956838', 'dfac64', *['b78046']*n])
    beam(mesh, (2.564, 0, prop_z), (2.626, 0, prop_z), .037, 'b77f43', 12)
    beam(mesh, (2.626, 0, prop_z), (2.643, 0, prop_z), .022, 'e2b26a', 10)
    skeg = [(2.46, -.051), (2.542, -.052), (2.526, -.119), (2.485, -.143), (2.461, -.130)]
    mesh.surface([(x, y, z) for y in (-.014, .014) for x, z in skeg],
                 [(4,3,2,1,0), (5,6,7,8,9), (0,1,6,5), (1,2,7,6), (2,3,8,7), (3,4,9,8), (4,0,5,9)],
                 ['3b5363', '536d7c', '4b6678', '3a5263', '496575', '6b8492', '405868'])
    for side in (-1, 1):
        y = side * .138
        mesh.block(2.409, y-.012, .523, .102, .024, .058, '627b8c', .007)
        for index in range(3):
            mesh.box(2.421, y+side*.013-.002, .531+index*.014, .072, .004, .005, '2e4555')
        for x in (2.408, 2.493):
            mesh.lobe(x, side*.118, .652, .012, .012, .008, 'a7bcc4', 8, 3, 0)
        # Angled collar fasteners and a light edge on the lower service plate.
        beam(mesh, (2.499, side*.035, .162), (2.499, side*.051, .162), .012, 'b6c9ce', 8)
        beam(mesh, (2.499, side*.035, .242), (2.499, side*.051, .242), .012, '9cb5bf', 8)


def detailed_landing_craft(mesh, ramp):
    source = DETAILED_CRAFT / f'Landing-Craft-L1-Detailed-Ramp-{ramp}.glb'
    original = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(source.resolve(strict=True)), import_select_created_objects=False)
    imported = sorted((obj for obj in bpy.context.scene.objects if obj not in original), key=lambda obj: obj.name)
    sources = {obj.data for obj in imported if obj.type == 'MESH'}
    mesh.hinged_faces = set()
    try:
        for obj in imported:
            if obj.type != 'MESH':
                continue
            if obj.name.startswith(('outboard_lower_shaft', 'outboard_prop')):
                continue
            if ramp == 'Up' and 'raised_ramp_actuator' in obj.name:
                continue
            data = obj.data
            data.calc_loop_triangles()
            # This source stores its vertical coordinates on glTF Z. After Blender's
            # axis conversion, its bow points toward negative Z and its deck toward negative Y.
            points = [((z+3.15)*.40, -x*.40, .16-y*.40)
                      for x, y, z in (obj.matrix_world @ vertex.co for vertex in data.vertices)]
            if ramp == 'Up' and obj.name.startswith('RAMP_') and 'lower_hinge' not in obj.name:
                # Shorten the moving panel about its bow hinge, keeping its width.
                hinge_x, hinge_z = .164, .364
                points = [(hinge_x+(x-hinge_x)*.52, y, hinge_z+(z-hinge_z)*.52) for x, y, z in points]
            colours = data.color_attributes[0]
            faces, palette = [], []
            for triangle in data.loop_triangles:
                indices = triangle.vertices if colours.domain == 'POINT' else triangle.loops
                rgb = [sum(colours.data[i].color[channel] for i in indices)/3 for channel in range(3)]
                palette.append(''.join(f'{round(value*255):02x}' for value in rgb))
                faces.append(tuple(triangle.vertices))
            if ramp == 'Down' and obj.name.startswith('RAMP_') and 'lower_hinge' not in obj.name:
                mesh.hinged_faces.update(range(len(mesh.faces), len(mesh.faces)+len(faces)))
            mesh.surface(points, faces, palette)
        utility_outboard(mesh)
        if ramp == 'Up':
            utility_ramp_actuators(mesh)
    finally:
        for obj in imported:
            bpy.data.objects.remove(obj, do_unlink=True)
        for data in sources:
            if not data.users:
                bpy.data.meshes.remove(data)


def harbour_boat(mesh, tier):
    navy, blue, cap = '273e58', '476984', '6e91aa'
    steel, warm, glass = '46616e', 'e4dcc1', '28566b'
    outline = [(0, 0), (.26, -.24), (.66, -.45), (1.19, -.58),
               (1.91, -.63), (3.75, -.63), (4.52, -.51), (4.82, -.32)]
    outline += [(x, -y) for x, y in reversed(outline[1:])]
    sections = [(-.18, .87, .68), (-.055, .94, .83), (.09, .99, .94),
                (.22, 1, 1), (.30, 1, 1), (.48, 1, .97)]
    hull_colors = [navy, '263748', '344b64', navy, warm, blue]
    count = len(outline)
    rings = [(2.4+(x-2.4)*length, y*beam_width, z+max(0, .17-x*.14)*max(0,z)/.48)
             for z, length, beam_width in sections for x, y in outline]
    faces = [tuple(reversed(range(count)))]
    colors = [hull_colors[0]]
    for row, color in enumerate(hull_colors[1:]):
        for i in range(count):
            j = (i+1) % count
            faces.append((row*count+i, row*count+j, (row+1)*count+j, (row+1)*count+i))
            colors.append(color)
    faces.append(tuple(range((len(sections)-1)*count, len(sections)*count)))
    colors.append('697b80')
    mesh.surface(rings, faces, colors)

    # Raised bow, working deck and a continuous gunwale.
    for i, (x, y) in enumerate(outline):
        end_x, end_y = outline[(i+1) % count]
        top = .50+max(0, .17-x*.14)
        end_top = .50+max(0, .17-end_x*.14)
        beam(mesh, (x, y*.965, top), (end_x, end_y*.965, end_top), .029, cap, 6)
    for side in (-1, 1):
        for x in (1.52, 2.98, 3.78):
            mesh.block(x, side*.602-.04, .19, .19, .08, .18, TYRE, .028)
        for x in (3.26, 3.83, 4.43):
            y = side*(.53 if x<4 else .44)
            beam(mesh, (x,y,.49), (x,y,.69), .02, EDGE_STEEL, 5)
        beam(mesh, (3.26,side*.53,.69), (4.43,side*.44,.69), .02, steel, 6)
    for x in (.55, 4.45):
        mesh.block(x,-.17,.55 if x<1 else .48,.22,.34,.067,steel,.017)
        for y in (-.10,.10):
            mesh.lobe(x+.10,y,.626 if x<1 else .568,.056,.052,.053,BRASS,8,4,0)

    # The short deck turret is a visual part of the model.
    swivel = 1.22
    mesh.rings([(swivel,0,.49,.32,.29), (swivel,0,.60,.31,.28),
                (swivel,0,.65,.25,.23)],10,[navy,steel,'293c49'])
    shield = [(.90,-.25,.63),(.90,.25,.63),(1.53,.26,.63),(1.53,-.26,.63),
              (1.04,-.22,.98),(1.04,.22,.98),(1.43,.19,.98),(1.43,-.19,.98)]
    mesh.surface(shield,[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)],
                 [blue,navy,blue,blue,cap])
    beam(mesh, (.99,0,.82), (.54,0,.91), .084, steel,8)
    beam(mesh, (.60,0,.90), (.45,0,.93), .101, navy,8)
    beam(mesh, (.459,0,.928), (.445,0,.931), .061, '1a2631',8)
    mesh.block(1.32,-.095,.979,.17,.19,.046,BRASS,.012)

    # Low sloping bridge with framed windows on all visible faces.
    bridge_back=3.12 if tier<2 else 3.25
    bridge_top=1.32+.08*tier
    lower=[(1.83,-.42,.61),(1.83,.42,.61),(bridge_back,.42,.61),(bridge_back,-.42,.61)]
    upper=[(2.11,-.34,bridge_top),(2.11,.34,bridge_top),
           (bridge_back-.105,.34,bridge_top),(bridge_back-.105,-.34,bridge_top)]
    mesh.block(1.75,-.46,.47,bridge_back-1.67,.92,.20,navy,.064)
    mesh.surface(lower+upper,[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)],
                 [warm,warm,blue,warm,cap])
    for index, (a,b,c,d) in enumerate(((lower[1],lower[2],upper[2],upper[1]),
                                       (lower[2],lower[3],upper[3],upper[2]),
                                       (lower[3],lower[0],upper[0],upper[3]),
                                       (lower[0],lower[1],upper[1],upper[0]))):
        offset=((0,.008,0),(.008,0,0),(0,-.008,0),(-.008,0,0))[index]
        def pane(u,v):
            return tuple((a[i]*(1-u)+b[i]*u)*(1-v)+(d[i]*(1-u)+c[i]*u)*v+offset[i] for i in range(3))
        mesh.surface([pane(.12,.38),pane(.88,.38),pane(.88,.85),pane(.12,.85)],[(0,1,2,3)],[navy])
        for left,right in ((.16,.47),(.53,.84)):
            mesh.surface([pane(left,.43),pane(right,.43),pane(right,.80),pane(left,.80)],[(0,1,2,3)],
                         [glass if left<.5 else '36728b'])
    mesh.block(2.04,-.415,bridge_top-.025,bridge_back-1.98,.83,.121,blue,.055)
    mesh.block(2.20,-.258,bridge_top+.093,.66,.516,.051,cap,.020)

    for x in (3.50, 3.66, 3.82, 3.98, 4.14):
        mesh.block(x,-.34,.478,.142,.68,.043,'94724f' if tier==0 else steel,.016)
    mesh.block(3.71,-.21,.52,.50,.42,.19,steel,.045)
    for y in (-.14,-.047,.047,.14):
        mesh.block(3.78,y-.014,.708,.36,.028,.019,cap,.006)
    mast_x=2.79
    mast_base=bridge_top+.14
    mast_top=mast_base+.40+.11*tier
    beam(mesh,(mast_x,0,mast_base),(mast_x+.13,0,mast_top),.034,navy,7)
    mesh.lobe(mast_x+.13,0,mast_top+.02,.05,.05,.05,BRASS,8,4,0)
    if tier:
        for side in (-1,1):
            mesh.block(1.75,side*.567-.033,.28,1.47,.066,.10,blue,.020)
            beam(mesh,(3.55,side*.40,.49),(3.72,side*.40,.92),.047,navy,7)
        beam(mesh,(mast_x+.10,-.25,mast_top-.13),(mast_x+.10,.25,mast_top-.13),.025,cap,6)
        mesh.block(3.48,-.29,.52,.61,.58,.28,blue,.047)
        mesh.block(3.54,-.27,.80,.49,.54,.046,warm,.015)
    if tier==2:
        mesh.block(2.73,-.30,mast_top-.14,.34,.60,.13,cap,.042)
        mesh.block(2.76,-.23,mast_top-.011,.27,.46,.055,'3a737f',.017)
        for side in (-1,1):
            for x in (1.62,2.18,2.74,3.30):
                mesh.block(x,side*.612-.022,.34,.31,.044,.095,cap,.014)
            mesh.lobe(3.33,side*.46,.79,.15,.038,.15,'d07745',10,4,0)
    length=BOAT_LENGTHS[tier]/4.82
    width=BOAT_BEAMS[tier]/1.26
    height=(.78,.91,1)[tier]
    mesh.points=[(x*length,y*width,z*height) for x,y,z in mesh.points]


def buoy(mesh):
    mesh.rings([(0, 0, -.07, .15, .15), (0, 0, .015, .18, .18), (0, 0, .15, .125, .125),
                (0, 0, .42, .068, .068), (0, 0, .51, .065, .065)], 10,
               (DARK, ORANGE, 'e6a75b', CREAM, BRASS))
    mesh.rings([(0, 0, .23, .106, .106), (0, 0, .29, .108, .108)], 10, (CREAM,))
    mesh.lobe(0, 0, .53, .064, .063, .045, 'ffe29b', 8, 3, 0)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = 'Oakhaven landing harbour'
    models = {}
    ramp_face_ranges = []
    def add_asset(group, kind, name, build, location, scale=(1,1,1)):
        mesh = Mesh(1)
        build(mesh)
        sx,sy,sz=scale
        mesh.points=[(x*sx,y*sy,z*sz) for x,y,z in mesh.points]
        obj = mesh.object(name)
        group.objects.link(obj)
        obj.location = location
        obj.asset_mark()
        models.setdefault(kind, []).append(export_model(obj, kind))
        if kind == 'landingCraftRampDown':
            # Match the triangle order and area filter of the packed game mesh.
            triangles = (tri for tri in obj.data.loop_triangles if tri.area >= .000001)
            for index, tri in enumerate(triangles):
                if tri.polygon_index not in mesh.hinged_faces:
                    continue
                if ramp_face_ranges and ramp_face_ranges[-1][1] == index:
                    ramp_face_ranges[-1][1] += 1
                else:
                    ramp_face_ranges.append([index, index+1])
        return obj

    labels = ('Timber harbour', 'Reinforced harbour', 'Concrete harbour')
    for tier, label in enumerate(labels):
        group = bpy.data.collections.new(label)
        scene.collection.children.link(group)
        apron = approach if tier==2 else lambda mesh: wooden_approach(mesh,tier==1)
        pier = pier_section if tier==2 else lambda mesh: wooden_pier(mesh,tier==1)
        landing = (lambda mesh: detailed_landing_craft(mesh, 'Up')) if tier==0 else (
            reinforced_landing_craft if tier==1 else landing_craft)
        add_asset(group,'harbourApproach',label+' approach',apron,(0,0,0))
        first_quay=(2.42,-3.34,0)
        obj=add_asset(group,'harbourPier',label+' dock section',pier,first_quay)
        quays=[(2.42,y) for y in (-1.62,.10,1.82,3.54,5.26)] + [(7.44,y) for y in (-3.34,-1.62,.10)]
        for x,y in quays:
            linked=obj.copy()
            linked.location=(x,y,0)
            linked.asset_clear()
            group.objects.link(linked)
        add_asset(group,'landingCraft',('Utility','Reinforced','Heavy')[tier]+' landing craft',
                  landing,(3.87,-3.34,0),LANDING_SCALES[tier] if tier else (1,1,1))
        add_asset(group,'harbourBoat',('Harbour gunboat','Coastal gunboat','Command gunboat')[tier],
                  lambda mesh: harbour_boat(mesh,tier),(4.37,3.54,0))
        group.hide_viewport=group.hide_render=tier!=0

    markers=bpy.data.collections.new('Harbour markers')
    scene.collection.children.link(markers)
    add_asset(markers,'harbourBuoy','Mooring buoy',buoy,(8.20,5.82,0))

    poses=bpy.data.collections.new('Landing craft poses')
    scene.collection.children.link(poses)
    add_asset(poses,'landingCraftRampDown','Utility landing craft · ramp down',
              lambda mesh: detailed_landing_craft(mesh, 'Down'),(3.87,-3.34,0))
    poses.hide_viewport=poses.hide_render=True

    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                area.spaces.active.shading.color_type = 'MATERIAL'
                view = area.spaces.active.region_3d
                view.view_rotation = Euler((math.radians(57), 0, math.radians(45))).to_quaternion()
                view.view_distance = 17
                view.view_location = (5.55, .15, .35)
                view.view_perspective = 'ORTHO'

    for color in (*HULL_STEEL, *DECK_STEEL, EDGE_STEEL, PAINTED_BLUE):
        surface = bpy.data.materials.get(color)
        if surface:
            surface.metallic = .56 if color != PAINTED_BLUE else .23
            surface.roughness = .39 if color == EDGE_STEEL else .49

    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'art' / 'oakhaven-landing-harbour.blend'), compress=True)
    packed = ',\n'.join(f'  {key}:{json.dumps(data, separators=(",", ":"))}' for key, data in models.items())
    (ROOT / 'src' / 'harbour-models.js').write_text(
        '// Generated by scripts/export_landing_harbour.py from Blender geometry.\n'
        f'const landingCraftModelScales = {json.dumps(LANDING_SCALES)};\n'
        f'const utilityRampFaceRanges = {json.dumps(ramp_face_ranges)};\n'
        f'const harbourBoatDimensions = {json.dumps(list(zip(BOAT_LENGTHS, BOAT_BEAMS)))};\n'
        'const harbourModels = {\n' + packed + '\n};\n', encoding='utf-8', newline='\n')


if __name__ == '__main__':
    main()
