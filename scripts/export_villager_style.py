"""Extract civilian character parts from the game's rigged Rifleman model."""

import json
import struct
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
MODEL = ROOT / 'art/troops/Rifleman.glb'
OUTPUT = ROOT / 'src/villager-troop-parts.js'


def read_model(path):
    data = path.read_bytes()
    length = struct.unpack_from('<I', data, 12)[0]
    document = json.loads(data[20:20 + length])
    binary = memoryview(data)[28 + length:]

    def accessor(index):
        item = document['accessors'][index]
        view = document['bufferViews'][item['bufferView']]
        base = view.get('byteOffset', 0) + item.get('byteOffset', 0)
        width = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[item['type']]
        kind = {5121: 'B', 5123: 'H', 5125: 'I', 5126: 'f'}[item['componentType']]
        row = struct.Struct('<' + kind * width)
        stride = view.get('byteStride', row.size)
        return [row.unpack_from(binary, base + i * stride) for i in range(item['count'])]

    mesh = document['meshes'][0]['primitives'][0]
    attributes = mesh['attributes']
    places, colors, joints, weights = [accessor(attributes[key]) for key in
                                       ('POSITION', 'COLOR_0', 'JOINTS_0', 'WEIGHTS_0')]
    names = [document['nodes'][node]['name'] for node in document['skins'][0]['joints']]
    bones = [names[group[max(range(4), key=influence.__getitem__)]]
             for group, influence in zip(joints, weights)]
    indices = [row[0] for row in accessor(mesh['indices'])]
    triangles = [indices[i:i + 3] for i in range(0, len(indices), 3)]
    return places, colors, bones, triangles


def components(triangles, places):
    # Weld by position for grouping only. The artwork has separate vertices at color seams.
    parents = {}

    def root(point):
        parents.setdefault(point, point)
        while point != parents[point]:
            parents[point] = parents[parents[point]]
            point = parents[point]
        return point

    points = [tuple(round(value, 4) for value in place) for place in places]
    for first, second, third in triangles:
        anchor = root(points[first])
        parents[root(points[second])] = anchor
        parents[root(points[third])] = anchor
    groups = {}
    for tri in triangles:
        groups.setdefault(root(points[tri[0]]), []).append(tri)
    return groups.values()


def srgb(value):
    return round(255 * (12.92 * value if value <= .0031308 else 1.055 * value ** (1 / 2.4) - .055))


def coded_color(rgb, part):
    red, green, blue = rgb
    if part == 'helmet' and blue > red * 1.2:
        ink = 'hat' if blue - red > 80 else 'trim'
    elif part == 'helmet' and red > blue * 1.8:
        ink = 'accent'
    elif part == 'head' and red > 132 and red > green * 1.14 and green > blue * 1.12:
        ink = 'skin'
    elif part == 'head' and 45 < red <= 132 and red > green * 1.28 and green > blue:
        ink = 'hair'
    elif part == 'uniform' and blue > red * 1.18 and blue > green * 1.03:
        ink = 'shirt'
    elif part == 'uniform' and red > 190 and blue < green * .72:
        ink = 'accent'
    else:
        return ''.join(f'{channel:02x}' for channel in rgb)
    brightness = round((max(rgb) + min(rgb)) / 2 / 16) * 16
    return [ink, brightness]


def pack(groups, places, colors, part):
    vertices, faces, palette = [], [], []
    vertex_ids, color_ids, unique = {}, {}, set()
    for group in groups:
        count = len(group)
        # Simplify broad surfaces while keeping the features around the eyes and mouth.
        cell = .108 if count > 150 else .048 if count > 70 else .031
        clusters = {}
        ids = {}
        for index in sorted({index for tri in group for index in tri}):
            grid = tuple(round(value / cell) for value in places[index])
            clusters.setdefault(grid, []).append(places[index])
            ids[index] = grid
        for tri in group:
            geometry = []
            for index in tri:
                cluster = clusters[ids[index]]
                xyz = tuple(round(1000 * sum(axis) / len(cluster)) for axis in zip(*cluster))
                if xyz not in vertex_ids:
                    vertex_ids[xyz] = len(vertices) // 3
                    vertices.extend(xyz)
                geometry.append(vertex_ids[xyz])
            key = tuple(sorted(geometry))
            if len(set(key)) != 3 or key in unique:
                continue
            unique.add(key)
            rgb = [srgb(sum(colors[index][axis] for index in tri) / 3) for axis in range(3)]
            tint = coded_color(rgb, part)
            color_key = tuple(tint) if isinstance(tint, list) else tint
            if color_key not in color_ids:
                color_ids[color_key] = len(palette)
                palette.append(tint)
            faces.extend((*geometry, color_ids[color_key]))
    return [vertices, faces, palette]


def main():
    places, colors, bones, triangles = read_model(MODEL)
    groups = {'head': [], 'helmet': [], 'uniform': []}
    for bone in ('head', 'spine', 'chest'):
        selection = [tri for tri in triangles if all(bones[index] == bone for index in tri)]
        for group in components(selection, places):
            indexes = {index for tri in group for index in tri}
            bounds = list(zip(*[places[index] for index in indexes]))
            low, high = [min(axis) for axis in bounds], [max(axis) for axis in bounds]
            if bone == 'head':
                # The crown, its fasteners and both cheek guards are separate pieces.
                high_on_head = low[1] > 1.73
                cheek_guard = max(abs(low[0]), abs(high[0])) > .55 and high[1] > 1.75
                groups['helmet' if high_on_head or cheek_guard else 'head'].append(group)
            elif bone == 'spine' or low[1] >= 1.075:
                # Above the chest cut sits the neckline and scarf. The rifle sits below it.
                groups['uniform'].append(group)

    assert all(groups.values())
    parts = {part: pack(groups[part], places, colors, part) for part in groups}
    header = '// Generated by scripts/export_villager_style.py from art/troops/Rifleman.glb.\n'
    OUTPUT.write_text(header + 'const villagerTroopParts=' + json.dumps(parts, separators=(',', ':')) + ';\n',
                      encoding='utf-8')


if __name__ == '__main__':
    main()
