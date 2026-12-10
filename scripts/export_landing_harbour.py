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


def hull(mesh):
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
    for row, color in enumerate(HULL_STEEL):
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
    assets = [
        ('harbourApproach', 'Shore approach', approach, (0, 0, 0)),
        ('harbourPier', 'Precast quay', pier_section, (7.44, -1.62, 0)),
        ('landingCraft', 'Oakhaven landing craft', landing_craft, (8.89, -1.62, 0)),
        ('harbourBuoy', 'Mooring buoy', buoy, (8.20, 5.82, 0))
    ]
    for kind, name, build, location in assets:
        group = bpy.data.collections.new(name)
        scene.collection.children.link(group)
        mesh = Mesh(1)
        build(mesh)
        obj = mesh.object(name)
        group.objects.link(obj)
        obj.location = location
        obj.asset_mark()
        models[kind] = [export_model(obj, kind)]
        if kind == 'harbourPier':
            quays=[(7.44,-3.34),(7.44,.10),*((2.42,y) for y in (-3.34,-1.62,.10,1.82,3.54,5.26))]
            for x,y in quays:
                linked = obj.copy()
                linked.location.x = x
                linked.location.y = y
                linked.asset_clear()
                group.objects.link(linked)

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
        'const harbourModels = {\n' + packed + '\n};\n', encoding='utf-8', newline='\n')


if __name__ == '__main__':
    main()
