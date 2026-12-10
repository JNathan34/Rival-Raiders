"""Author Oakhaven's wildlife meshes and export the poses used by the Canvas renderer.

Run with Blender in background mode and pass this file to --python.
"""

import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from export_coastal_models import Mesh, ROOT, export_model


def oval(mesh, center, radii, color, sides=9, levels=5):
    mesh.lobe(*center, *radii, color, sides=sides, levels=levels, uneven=.025)


def limb(mesh, start, end, radius, tip, color):
    start, end = Vector(start), Vector(end)
    axis = (end - start).normalized()
    cross = axis.cross(Vector((0, 0, 1)))
    if cross.length < .01:
        cross = axis.cross(Vector((1, 0, 0)))
    side = cross.normalized()
    up = axis.cross(side)
    sides = 5
    verts = []
    for point, size in ((start, radius), (end, tip)):
        for i in range(sides):
            angle = i * math.tau / sides
            verts.append(tuple(point + size * (math.cos(angle) * side + math.sin(angle) * up)))
    faces = [(i, (i + 1) % sides, (i + 1) % sides + sides, i + sides) for i in range(sides)]
    faces.extend([(4, 3, 2, 1, 0), (5, 6, 7, 8, 9)])
    mesh.surface(verts, faces, [color] * len(faces))


def fin(mesh, edge, ridge, color):
    verts = [*edge, ridge]
    faces = [(i, (i + 1) % len(edge), len(edge)) for i in range(len(edge))]
    mesh.surface(verts, faces + [tuple(reversed(range(len(edge))))], [color] * (len(edge) + 1))


def seal(mesh, lift):
    oval(mesh, (-.13, 0, .105), (.405, .184, .118), '6c8698', 11, 6)
    oval(mesh, (.105, 0, .115), (.256, .16, .125), '889faa')
    oval(mesh, (.13, 0, .068), (.22, .135, .057), 'c2c5b9')
    oval(mesh, (.268, 0, .138 + lift * .041), (.152, .12, .126), '8fa8b5')
    oval(mesh, (.384, 0, .118 + lift * .061), (.10, .09, .064), 'd3cfbb')
    oval(mesh, (.459, 0, .15 + lift * .06), (.042, .049, .027), '303543', 7, 4)
    for side in (-1, 1):
        oval(mesh, (.335, side * .092, .183 + lift * .041), (.024, .018, .021), '242d39', 7, 4)
        oval(mesh, (.342, side * .101, .192 + lift * .041), (.007, .006, .006), 'fff4cf', 5, 3)
        fin(mesh, [(.09, side * .10, .076), (.03, side * .28, .027 + lift * .041),
                   (-.16, side * .23, .024), (-.20, side * .115, .058)], (-.022, side * .176, .09), '748c9f')
        fin(mesh, [(-.44, side * .036, .075), (-.68, side * .128, .029),
                   (-.62, side * .025, .02), (-.51, 0, .062)], (-.54, side * .065, .074), '5b7189')
    for x, y in [(-.11, -.073), (-.20, .087), (-.28, -.04), (-.05, .13), (.04, -.10)]:
        oval(mesh, (x, y, .193 - abs(y) * .42), (.034, .028, .02), '5d798c')


def crab(mesh, step):
    oval(mesh, (0, 0, .087), (.114, .164, .074), 'e06838', 11, 5)
    oval(mesh, (.011, 0, .121), (.102, .134, .049), 'f38348')
    for side in (-1, 1):
        for i in range(4):
            x = .046 - i * .049
            reach = .013 * step * (-1 if i % 2 else 1) * side
            knee = (x - .026 + reach, side * (.18 + (3-i)*.003), .06)
            limb(mesh, (x, side * .11, .082), knee, .017, .012, 'dc5a31')
            limb(mesh, knee, (x - .053, side * .231, .015 + max(0,reach)), .013, .005, '9d3f2e')
        limb(mesh, (.058, side * .090, .087), (.175, side * .147, .084 + side * step * .016), .031, .029, 'ce4b33')
        oval(mesh, (.181, side * .148, .081 + side * step * .020), (.071, .047, .057), 'ed713c')
        for sign in (-1, 1):
            limb(mesh, (.198, side * .148 + sign * .022, .106), (.263, side * .148 + sign * .031, .107),
                 .030, .010, 'fa8e46')
        limb(mesh, (.074, side * .062, .111), (.096, side * .059, .185), .012, .012, 'ffad65')
        oval(mesh, (.101, side * .060, .183), (.024, .022, .024), '332a37', 7, 4)


def turtle(mesh, stroke):
    oval(mesh, (-.021, 0, .105), (.297, .209, .093), 'd5b669')
    oval(mesh, (-.034, 0, .134), (.292, .211, .131), '598056', 11, 6)
    oval(mesh, (-.025, 0, .183), (.247, .173, .088), '7d9a52', 11, 5)
    for x, y, z in [(-.15,0,.236),(-.015,0,.263),(.12,0,.234),(-.092,.101,.216),(-.092,-.101,.216),(.055,.102,.23),(.055,-.102,.23)]:
        pts=[(x+.053*math.cos(i*math.tau/6),y+.047*math.sin(i*math.tau/6),z-.01) for i in range(6)]
        fin(mesh,pts,(x,y,z+.023),'b4a660' if y else 'a2ac63')
    oval(mesh, (.288, 0, .111), (.115, .081, .077), '7ba975')
    oval(mesh, (.361, 0, .100), (.057, .059, .043), 'a1bf83', 8)
    for side in (-1, 1):
        oval(mesh, (.319, side * .061, .139), (.018, .017, .016), '183d39', 7, 4)
        fin(mesh, [(.12, side * .117, .107), (.25, side * .226, .05),
                   (.06-stroke*.045, side * (.366-stroke*.030), .018+stroke*.054),
                   (-.122, side * .202, .045)], (.052, side * .217, .09), '598e6d')
        fin(mesh, [(-.212, side * .11, .071), (-.263, side * .215, .018 + stroke * .017),
                   (-.364, side * .206, .021), (-.301, side * .065, .061)], (-.278,side*.126,.071), '61916b')


def fish(mesh, stroke):
    oval(mesh, (0, 0, .062), (.202, .076, .092), 'e5c078', 10)
    oval(mesh, (-.023, 0, .105), (.173, .066, .066), '369cab', 10)
    oval(mesh, (.117, 0, .067), (.091, .073, .068), 'a0d5bc')
    tail = -.038 + stroke*.076
    fin(mesh, [(-.143,0,.064),(-.303,tail,.172),(-.269,tail,.067),
               (-.303,tail,-.017)], (-.209,tail*.6+.024,.064), 'eabf66')
    fin(mesh, [(-.135,0,.148),(-.058,.003,.205),(.077,0,.131)], (-.036,.018,.161),'43a2ae')
    for side in (-1, 1):
        oval(mesh, (.141, side * .053, .088), (.019, .017, .019), '254e62', 7, 4)
        fin(mesh, [(.057,side*.062,.078),(-.067,side*.126,.021),(-.079,side*.057,.06)], (-.014,side*.087,.078), 'e0c37a')


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = 'Oakhaven coastal wildlife'
    models = {}
    for row, (kind, name, make) in enumerate([
        ('seal', 'Seal', seal), ('crab', 'Rock crab', crab),
        ('turtle', 'Sea turtle', turtle), ('fish', 'Reef fish', fish),
    ]):
        group = bpy.data.collections.new(name)
        scene.collection.children.link(group)
        poses = models[kind] = []
        for state in range(2):
            builder = Mesh(1)
            make(builder, state)
            obj = builder.object(f'{name} · pose {state + 1}')
            obj.location = (state * 1.5, row * -1.3, 0)
            group.objects.link(obj)
            obj.asset_mark()
            poses.append(export_model(obj, kind))
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                area.spaces.active.shading.color_type = 'MATERIAL'
                view = area.spaces.active.region_3d
                view.view_rotation = Euler((math.radians(53), 0, math.radians(37))).to_quaternion()
                view.view_location, view.view_distance = (.75, -1.95, .05), 9
                view.view_perspective = 'ORTHO'
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'art/oakhaven-wildlife.blend'), compress=True)
    (ROOT / 'src/wildlife-models.js').write_text(
        '// Blender wildlife poses. Generated by scripts/export_coastal_wildlife.py.\n'
        + 'const wildlifeModels='+json.dumps(models, separators=(',', ':'))+';\n', encoding='utf-8')


if __name__ == '__main__':
    main()
