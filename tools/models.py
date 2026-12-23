#!/usr/bin/env python3
"""Pack the chosen KayKit models (CC0) into src/world/models.json.

The packs colour their models from a small gradient atlas, so the colour of each
vertex is read from the atlas here and no texture has to be shipped.

  git clone --depth 1 https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0
  git clone --depth 1 https://github.com/KayKit-Game-Assets/KayKit-Halloween-Bits-1.0
  python3 tools/models.py <folder that holds both clones>
"""
import base64, glob, json, os, struct, sys
from PIL import Image

NAMES = """tree_single_A tree_single_B trees_A_small trees_A_medium trees_B_small trees_B_medium
tree_pine_orange_medium tree_pine_orange_small tree_pine_yellow_medium
tree_dead_large tree_dead_medium tree_dead_small
rock_single_A rock_single_C rock_single_E
hills_A hills_B_trees hills_C_trees mountain_A_grass_trees mountain_B_grass mountain_C
cloud_big cloud_small waterplant_A waterplant_C
fence_stone_straight fence_wood_straight lantern_standing pumpkin_orange pillar""".split()

TYPES = {5120: 'b', 5121: 'B', 5122: 'h', 5123: 'H', 5125: 'I', 5126: 'f'}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def accessor(doc, buffers, index):
    a = doc['accessors'][index]
    view = doc['bufferViews'][a['bufferView']]
    fmt, n = TYPES[a['componentType']], WIDTH[a['type']]
    size = struct.calcsize(fmt) * n
    stride = view.get('byteStride', size)
    start = view.get('byteOffset', 0) + a.get('byteOffset', 0)
    data = buffers[view['buffer']]
    return [struct.unpack_from('<' + fmt * n, data, start + i * stride) for i in range(a['count'])]


def rotate(q, v):
    x, y, z, w = q
    tx, ty, tz = 2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])
    return (v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx)


def load(path):
    folder = os.path.dirname(path)
    doc = json.load(open(path))
    buffers = [open(os.path.join(folder, b['uri']), 'rb').read() for b in doc['buffers']]
    atlas = Image.open(os.path.join(folder, doc['images'][0]['uri'])).convert('RGB')
    positions, normals, colors, indices = [], [], [], []

    def visit(i, chain):
        node = doc['nodes'][i]
        chain = [node] + chain
        if 'mesh' in node:
            for prim in doc['meshes'][node['mesh']]['primitives']:
                attr = prim['attributes']
                base = len(positions)
                for p in accessor(doc, buffers, attr['POSITION']):
                    for t in chain:
                        p = tuple(c * s for c, s in zip(p, t.get('scale', (1, 1, 1))))
                        p = rotate(t.get('rotation', (0, 0, 0, 1)), p)
                        p = tuple(c + d for c, d in zip(p, t.get('translation', (0, 0, 0))))
                    positions.append(p)
                for v in accessor(doc, buffers, attr['NORMAL']):
                    for t in chain:
                        v = rotate(t.get('rotation', (0, 0, 0, 1)), v)
                    normals.append(v)
                for u, v in accessor(doc, buffers, attr['TEXCOORD_0']):
                    x = min(atlas.width - 1, max(0, int((u % 1) * atlas.width)))
                    y = min(atlas.height - 1, max(0, int((v % 1) * atlas.height)))
                    colors.append(atlas.getpixel((x, y)))
                indices.extend(base + k[0] for k in accessor(doc, buffers, prim['indices']))
        for child in node.get('children', []):
            visit(child, chain)

    for root in doc['scenes'][doc.get('scene', 0)]['nodes']:
        visit(root, [])
    return positions, normals, colors, indices


def pack(positions, normals, colors, indices):
    lo = [min(p[k] for p in positions) for k in range(3)]
    hi = [max(p[k] for p in positions) for k in range(3)]
    # Centred on the ground; the largest side spans the whole 16-bit range.
    mid = ((lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2)
    unit = max(hi[k] - lo[k] for k in range(3)) / 32000
    pos = b''.join(struct.pack('<3h', *(round((p[k] - mid[k]) / unit) for k in range(3))) for p in positions)
    nor = b''.join(struct.pack('<3b', *(max(-127, min(127, round(n[k] * 127))) for k in range(3))) for n in normals)
    col = b''.join(struct.pack('<3B', *c) for c in colors)
    idx = struct.pack('<%dH' % len(indices), *indices)
    b64 = lambda d: base64.b64encode(d).decode()
    return {'unit': unit, 'size': [round(hi[k] - lo[k], 3) for k in range(3)], 'p': b64(pos), 'n': b64(nor), 'c': b64(col), 'i': b64(idx)}


def main(root):
    files = {os.path.basename(p)[:-5]: p for p in glob.glob(os.path.join(root, '**', '*.gltf'), recursive=True)}
    out = {name: pack(*load(files[name])) for name in NAMES}
    target = os.path.join(os.path.dirname(__file__), '..', 'src', 'world', 'models.json')
    json.dump(out, open(target, 'w'), separators=(',', ':'))
    print(len(out), 'models,', os.path.getsize(target) // 1024, 'KB')


if __name__ == '__main__':
    main(sys.argv[1])
