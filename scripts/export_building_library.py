"""Export the game's colored isometric meshes with Blender's background CLI."""
from pathlib import Path
import json
import subprocess

import bpy
from mathutils import Quaternion


ROOT = Path(__file__).resolve().parents[1]
SOURCE = r"""
const fs = require('node:fs');
const core = fs.readFileSync('src/game-core.js','utf8');
const start = core.indexOf('const types=');
const definitions = core.slice(start,core.indexOf('/*__DAILY_QUESTS__*/',start));
const max = Number(core.match(/\bMAX_BUILDING_LEVEL=(\d+)/)[1]);
const sources = ['src/coastal-models.js','src/building-models.js'].map(file=>fs.readFileSync(file,'utf8'));
const {types,buildingLevelCap,buildingMesh,buildingPlotKind,buildingPlateFaces} =
  new Function('MAX_BUILDING_LEVEL',definitions+'\n'+sources.join('\n')+
    ';return {types,buildingLevelCap,buildingMesh,buildingPlotKind,buildingPlateFaces};')(max);
for (const [type, spec] of Object.entries(types)) {
  if (spec.retired || spec.replacedBy) continue;
  const cap = buildingLevelCap(type);
  const levels = new Set();
  for (let level=1; level<=cap; level++) {
    const structure = buildingMesh(type,level);
    const faces = buildingPlotKind(type,level)==='plate'
      ? structure.concat(buildingPlateFaces(spec.size))
      : structure;
    const geometry = JSON.stringify(faces.map(f=>f.p));
    if (levels.has(geometry)) throw Error('Duplicate geometry for '+type+' '+level);
    levels.add(geometry);
    process.stdout.write(JSON.stringify({type,name:spec.name,level,cap,faces})+'\n');
  }
}
"""


def srgb_to_linear(channel):
    channel /= 255
    return channel / 12.92 if channel <= 0.04045 else ((channel + 0.055) / 1.055) ** 2.4


def make_mesh(name, faces, material):
    vertex_ids, vertices, rings, colors = {}, [], [], []
    for face in faces:
        ring = []
        for point in face['p']:
            key = tuple(round(v, 6) for v in point)
            if key not in vertex_ids:
                vertex_ids[key] = len(vertices)
                vertices.append(key)
            ring.append(vertex_ids[key])
        if len(set(ring)) != len(ring):
            continue
        rings.append(ring)
        color = face['color'].removeprefix('#')
        colors.append([srgb_to_linear(int(color[i:i+2], 16)) for i in (0, 2, 4)] + [1.0])
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], rings)
    mesh.update()
    mesh.materials.append(material)
    tint = mesh.color_attributes.new(name='Island palette', type='BYTE_COLOR', domain='CORNER')
    for polygon, color in zip(mesh.polygons, colors, strict=True):
        for index in polygon.loop_indices:
            tint.data[index].color = color
    # The game's rasterizer tolerates coincident faces. Clean them for editing.
    mesh.validate(clean_customdata=False)
    return mesh


bpy.ops.wm.read_factory_settings(use_empty=True)
library = bpy.context.scene
library.name = 'Building Library'
showcase = bpy.data.scenes.new('Progression Preview')
material = bpy.data.materials.new('Frontier Islands surface')
material.use_nodes = True
shader = material.node_tree.nodes.get('Principled BSDF')
vertex_color = material.node_tree.nodes.new('ShaderNodeVertexColor')
vertex_color.layer_name = 'Island palette'
material.node_tree.links.new(vertex_color.outputs['Color'], shader.inputs['Base Color'])
shader.inputs['Roughness'].default_value = 0.74

examples = ['hq', 'wall', 'cottage', 'quarry', 'ironmine', 'farm', 'lumber', 'barracks']
sample_levels = [1, 5, 8, 14, 20, 21, 25]
collections = {}
limits = {}
count = 0
with subprocess.Popen(['node', '-e', SOURCE], cwd=ROOT, stdout=subprocess.PIPE, text=True, encoding='utf-8') as process:
    for line in process.stdout:
        item = json.loads(line)
        key, label, level = item['type'], item['name'], item['level']
        if key not in collections:
            collection = bpy.data.collections.new(label)
            library.collection.children.link(collection)
            collections[key] = (len(collections), collection)
            limits[key] = item['cap']
        index, collection = collections[key]
        name = f'{label} · Level {level:02}'
        mesh = make_mesh(name, item['faces'], material)
        obj = bpy.data.objects.new(name, mesh)
        obj['Building type'], obj['Level'] = key, level
        obj.location = (24 * (index % 5) + 4 * ((level - 1) % 5), -24 * (index // 5) - 4 * ((level - 1) // 5), 0)
        collection.objects.link(obj)
        preview_levels = range(1, item['cap'] + 1) if key == 'wall' else [
            *(sample for sample in sample_levels if sample < item['cap']), item['cap']]
        if key in examples and level in preview_levels:
            example = obj.copy()
            example.location = (4.4 * preview_levels.index(level), -4.4 * examples.index(key), 0)
            showcase.collection.objects.link(example)
        count += 1
    if process.wait() != 0 or count != sum(limits.values()):
        raise RuntimeError('The game did not export all building variants')

# Open the file on the sample grid. The Building Library scene contains the
# complete set in separate named collections.
bpy.context.window.scene = showcase
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        view = area.spaces.active
        view.shading.color_type = 'VERTEX'
        view.region_3d.view_location = (14, -14.4, 0)
        view.region_3d.view_distance = 49
        view.region_3d.view_rotation = Quaternion((.820, .424, .184, .351)).normalized()
        view.region_3d.view_perspective = 'ORTHO'
        view.overlay.show_floor = False

output = ROOT / 'art' / 'frontier-building-library.blend'
output.parent.mkdir(exist_ok=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(output), compress=True)
print(json.dumps({'buildingTypes': len(collections), 'levelCaps': limits, 'meshes': count, 'file': str(output)}))
