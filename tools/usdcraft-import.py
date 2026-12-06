#!/usr/bin/env python3
"""Extract a USDCraft OpenUSD asset (.usdc/.usda/.usdz) into a Y-up, metric .glb
with embedded extras.usdcraft physics and surface metadata for tools/prop-import.mjs.

Usage:
  JF_PYTHON=/path/to/python python3 tools/usdcraft-import.py <in.usdc> <out.glb> [--surface=<kind>]

Requires usd-core (pxr), numpy, and pillow (optional, for textured materials).
"""
import argparse, json, math, os, struct, sys
import numpy as np
from pxr import Gf, Usd, UsdGeom, UsdPhysics, UsdShade

SURFACE_KEYWORDS = (
    ('fabric', ('felt', 'wool', 'knit', 'cotton', 'jersey', 'fur', 'plush', 'cloth', 'linen', 'terry', 'velvet', 'fleece', 'fabric', 'silk', 'canvas', 'corduroy', 'applique')),
    ('wood', ('wood', 'bamboo', 'walnut', 'oak', 'maple', 'pine', 'cedar', 'birch', 'plywood', 'cork', 'wicker', 'rattan')),
    ('glass', ('glass', 'crystal', 'acrylic', 'mirror')),
    ('metal', ('metal', 'steel', 'brass', 'copper', 'iron', 'chrome', 'alum', 'gold', 'silver', 'bronze', 'nickel')),
    ('tile', ('ceramic', 'porcelain', 'stone', 'marble', 'granite', 'clay', 'terracotta', 'concrete', 'tile')),
    ('plant', ('leaf', 'leaves', 'plant', 'foliage', 'moss')),
    ('plastic', ('plastic', 'rubber', 'silicone', 'pvc', 'vinyl', 'resin', 'abs', 'nylon', 'foam', 'button', 'bead')),
)


def z_to_y(v):
    return np.array([v[0], v[2], -v[1]], dtype=np.float64)


def z_to_y_arr(a):
    out = np.empty_like(a, dtype=np.float64)
    out[:, 0] = a[:, 0]
    out[:, 1] = a[:, 2]
    out[:, 2] = -a[:, 1]
    return out


def infer_surface(mat_names, part_kinds):
    joined = ' '.join(mat_names).lower()
    for kind, words in SURFACE_KEYWORDS:
        if any(w in joined for w in words):
            return kind
    if any(k in ('soft', 'cloth') for k in part_kinds):
        return 'fabric'
    return 'wood'


def read_material(prim, stage_dir):
    mat = UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()[0]
    color = [0.75, 0.75, 0.75]
    roughness = 0.65
    metalness = 0.0
    tex_path = None
    mat_name = mat.GetPrim().GetName() if mat else ''
    if not mat:
        return mat_name, color, roughness, metalness, tex_path
    surf = mat.ComputeSurfaceSource()[0]
    if not surf:
        return mat_name, color, roughness, metalness, tex_path
    dc = surf.GetInput('diffuseColor')
    if dc:
        if dc.HasConnectedSource():
            src = dc.GetConnectedSource()[0]
            file_in = src.GetInput('file') if src else None
            if file_in and file_in.Get():
                asset = file_in.Get()
                p = asset.resolvedPath or os.path.join(stage_dir, asset.path)
                if os.path.isfile(p):
                    tex_path = p
        val = dc.Get()
        if val is not None:
            color = [float(val[0]), float(val[1]), float(val[2])]
    r_in = surf.GetInput('roughness')
    if r_in and r_in.Get() is not None:
        roughness = float(r_in.Get())
    m_in = surf.GetInput('metallic')
    if m_in and m_in.Get() is not None:
        metalness = float(m_in.Get())
    return mat_name, color, roughness, metalness, tex_path


def link_of(path_str):
    parts = path_str.strip('/').split('/')
    if len(parts) >= 3 and parts[1] == 'Links':
        return '/' + '/'.join(parts[:3])
    return '/' + '/'.join(parts[:2])


def extract_stage(usd_path, surface_override=None):
    stage = Usd.Stage.Open(usd_path)
    if not stage:
        raise RuntimeError(f'Could not open USD stage: {usd_path}')
    stage_dir = os.path.dirname(os.path.abspath(usd_path))
    up_is_z = UsdGeom.GetStageUpAxis(stage) == UsdGeom.Tokens.z
    mpu = float(UsdGeom.GetStageMetersPerUnit(stage) or 1.0)
    xform_cache = UsdGeom.XformCache(Usd.TimeCode.Default())

    # 1. Read USDCraft flexibles metadata
    root = stage.GetDefaultPrim()
    cd = root.GetCustomData() if root else {}
    uc = cd.get('usdcraft', {}) if isinstance(cd, dict) else {}
    flex_raw = uc.get('flexibles', '[]') if isinstance(uc, dict) else '[]'
    flexibles = json.loads(flex_raw) if isinstance(flex_raw, str) else (flex_raw or [])
    link_kind = {}
    for item in flexibles:
        p = item.get('prim') or item.get('render_prim') or ''
        lk = link_of(p)
        t = (item.get('type') or '').lower()
        if t == 'volume':
            link_kind[lk] = 'soft'
        elif t == 'surface':
            link_kind[lk] = 'cloth'
        elif t == 'rod':
            link_kind[lk] = 'sway'

    # 2. Read PhysicsRevoluteJoints (articulated hinges) and rod chains
    hinge_by_link = {}
    rod_links = set()
    for p in stage.Traverse():
        if not p.IsA(UsdPhysics.Joint):
            continue
        j = UsdPhysics.Joint(p)
        b0 = [str(t) for t in j.GetBody0Rel().GetTargets()]
        b1 = [str(t) for t in j.GetBody1Rel().GetTargets()]
        if not b1:
            continue
        child_link = link_of(b1[0])
        if p.IsA(UsdPhysics.RevoluteJoint):
            rj = UsdPhysics.RevoluteJoint(p)
            axis_tok = rj.GetAxisAttr().Get() or 'X'
            local_axis = Gf.Vec3d(1, 0, 0) if axis_tok == 'X' else (Gf.Vec3d(0, 1, 0) if axis_tok == 'Y' else Gf.Vec3d(0, 0, 1))
            rot0 = j.GetLocalRot0Attr().Get()
            if rot0 is not None:
                local_axis = Gf.Rotation(Gf.Quatd(rot0.GetReal(), Gf.Vec3d(rot0.GetImaginary()))).TransformDir(local_axis)
            pos0 = j.GetLocalPos0Attr().Get() or Gf.Vec3f(0, 0, 0)
            p0_prim = stage.GetPrimAtPath(b0[0]) if b0 else root
            xf0 = xform_cache.GetLocalToWorldTransform(p0_prim) if p0_prim else Gf.Matrix4d(1.0)
            world_pivot = xf0.Transform(Gf.Vec3d(float(pos0[0]), float(pos0[1]), float(pos0[2])))
            world_axis = xf0.TransformDir(local_axis).GetNormalized()
            piv = (z_to_y(world_pivot) if up_is_z else np.array(world_pivot, dtype=np.float64)) * mpu
            ax = z_to_y(world_axis) if up_is_z else np.array(world_axis, dtype=np.float64)
            n = np.linalg.norm(ax)
            if n > 1e-6:
                ax = ax / n
            lo = rj.GetLowerLimitAttr().Get()
            hi = rj.GetUpperLimitAttr().Get()
            hinge_by_link[child_link] = {
                'name': p.GetName(),
                'pivot': piv,
                'axis': ax,
                'limits': [math.radians(float(lo)) if lo is not None else -0.5, math.radians(float(hi)) if hi is not None else 0.5],
            }
            link_kind[child_link] = 'hinge'
        elif 'cord' in child_link.lower() or 'rope' in child_link.lower() or 'cable' in child_link.lower():
            rod_links.add(child_link)
            link_kind.setdefault(child_link, 'sway')

    # 3. Extract visual meshes grouped by part role
    parts = {}  # role -> { pos: [], col: [], uv: [], idx: [], tex: None, meta: {} }
    mat_names = []
    all_pts = []

    for p in stage.Traverse():
        if not p.IsA(UsdGeom.Mesh):
            continue
        m = UsdGeom.Mesh(p)
        if UsdGeom.Imageable(p).ComputeVisibility() == UsdGeom.Tokens.invisible:
            continue
        purp = m.GetPurposeAttr().Get()
        if purp in (UsdGeom.Tokens.guide, UsdGeom.Tokens.proxy):
            continue
        pts_attr = m.GetPointsAttr().Get()
        fvc_attr = m.GetFaceVertexCountsAttr().Get()
        fvi_attr = m.GetFaceVertexIndicesAttr().Get()
        if not pts_attr or not fvc_attr or not fvi_attr:
            continue

        xf = xform_cache.GetLocalToWorldTransform(p)
        pts_raw = np.array([[pt[0], pt[1], pt[2]] for pt in pts_attr], dtype=np.float64)
        mat4 = np.array(xf, dtype=np.float64)  # row-vector convention in Gf.Matrix4d
        ones = np.ones((len(pts_raw), 1), dtype=np.float64)
        pts_w = (np.hstack([pts_raw, ones]) @ mat4)[:, :3]
        if up_is_z:
            pts_w = z_to_y_arr(pts_w)
        pts_w *= mpu
        all_pts.append(pts_w)

        mat_name, color, roughness, metalness, tex_path = read_material(p, stage_dir)
        if mat_name:
            mat_names.append(mat_name)

        # Read UVs if present
        pv_api = UsdGeom.PrimvarsAPI(p)
        st_pv = pv_api.GetPrimvar('st') or pv_api.GetPrimvar('st0') or pv_api.GetPrimvar('UVMap')
        uv_vals = st_pv.ComputeFlattened() if st_pv and st_pv.HasValue() else None
        uv_interp = st_pv.GetInterpolation() if st_pv else None

        # Triangulate faces
        fvc = np.array(fvc_attr, dtype=np.int32)
        fvi = np.array(fvi_attr, dtype=np.int32)
        tri_pos, tri_uv = [], []
        offset = 0
        for c in fvc:
            for k in range(1, c - 1):
                for corner in (0, k, k + 1):
                    vi = fvi[offset + corner]
                    tri_pos.append(pts_w[vi])
                    if uv_vals is not None:
                        ui = int((offset + corner) if uv_interp == UsdGeom.Tokens.faceVarying else vi)
                        if ui < len(uv_vals):
                            uv = uv_vals[ui]
                            tri_uv.append([float(uv[0]), 1.0 - float(uv[1])])
                        else:
                            tri_uv.append([0.0, 0.0])
            offset += c

        if not tri_pos:
            continue
        tri_pos = np.asarray(tri_pos, dtype=np.float64)
        n_verts = len(tri_pos)

        # Sample texture into vertex colors if present, else use diffuseColor
        if tex_path and len(tri_uv) == n_verts:
            from PIL import Image
            img = np.asarray(Image.open(tex_path).convert('RGB'), dtype=np.float32) / 255.0
            h, w, _ = img.shape
            uvs = np.asarray(tri_uv, dtype=np.float64)
            us = np.clip((np.mod(uvs[:, 0], 1.0) * w).astype(np.int32), 0, w - 1)
            vs = np.clip((np.mod(uvs[:, 1], 1.0) * h).astype(np.int32), 0, h - 1)
            rgb = img[vs, us]
            # sRGB to linear
            tri_col = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4).astype(np.float32)
        else:
            tri_col = np.tile(np.array(color, dtype=np.float32), (n_verts, 1))

        lk = link_of(str(p.GetPath()))
        role = link_kind.get(lk, 'solid')
        entry = parts.setdefault(role, {'pos': [], 'col': [], 'uv': [], 'tex': None, 'meta': {'kind': role}})
        entry['pos'].append(tri_pos)
        entry['col'].append(tri_col)
        if len(tri_uv) == n_verts:
            entry['uv'].append(np.asarray(tri_uv, dtype=np.float32))
            if tex_path and not entry['tex']:
                entry['tex'] = tex_path
        if role == 'hinge' and lk in hinge_by_link and 'pivot' not in entry['meta']:
            entry['meta'].update(hinge_by_link[lk])

    if not all_pts:
        raise RuntimeError(f'No visual meshes found in {usd_path}')

    # 4. Stand on y=0, centered on x=0, z=0
    stacked = np.vstack(all_pts)
    lo = stacked.min(axis=0)
    hi = stacked.max(axis=0)
    shift = np.array([(lo[0] + hi[0]) * 0.5, lo[1], (lo[2] + hi[2]) * 0.5], dtype=np.float64)

    surface = surface_override or infer_surface(mat_names, list(parts.keys()))
    for role, entry in parts.items():
        pos = (np.vstack(entry['pos']) - shift).astype(np.float32)
        col = np.vstack(entry['col']).astype(np.float32)
        entry['pos'] = pos
        entry['col'] = col
        entry['uv'] = np.vstack(entry['uv']).astype(np.float32) if entry['uv'] and sum(len(u) for u in entry['uv']) == len(pos) else None
        entry['meta']['surface'] = surface
        if 'pivot' in entry['meta']:
            entry['meta']['pivot'] = [round(float(x), 5) for x in (entry['meta']['pivot'] - shift)]
            entry['meta']['axis'] = [round(float(x), 5) for x in entry['meta']['axis']]
            entry['meta']['limits'] = [round(float(x), 4) for x in entry['meta']['limits']]

    root_meta = {
        'source': os.path.basename(usd_path),
        'surface': surface,
        'parts': {role: entry['meta'] for role, entry in parts.items()},
    }
    return parts, root_meta, (hi - lo)


def write_glb(out_path, parts, root_meta):
    bin_chunks = []
    buffer_views = []
    accessors = []
    meshes = []
    nodes = []
    materials = []

    def push_buf(raw, target=None):
        while len(raw) % 4:
            raw += b'\x00'
        offset = sum(len(c) for c in bin_chunks)
        bin_chunks.append(raw)
        bv = {'buffer': 0, 'byteOffset': offset, 'byteLength': len(raw)}
        if target is not None:
            bv['target'] = target
        idx = len(buffer_views)
        buffer_views.append(bv)
        return idx

    child_indices = []
    for role, entry in parts.items():
        pos = np.ascontiguousarray(entry['pos'], dtype=np.float32)
        col = np.ascontiguousarray(entry['col'], dtype=np.float32)
        n = len(pos)
        bv_pos = push_buf(pos.tobytes(), 34962)
        bv_col = push_buf(col.tobytes(), 34962)
        acc_pos = len(accessors)
        accessors.append({
            'bufferView': bv_pos, 'componentType': 5126, 'count': n, 'type': 'VEC3',
            'min': [float(x) for x in pos.min(axis=0)], 'max': [float(x) for x in pos.max(axis=0)],
        })
        acc_col = len(accessors)
        accessors.append({'bufferView': bv_col, 'componentType': 5126, 'count': n, 'type': 'VEC3'})
        attrs = {'POSITION': acc_pos, 'COLOR_0': acc_col}
        if entry['uv'] is not None:
            uv = np.ascontiguousarray(entry['uv'], dtype=np.float32)
            bv_uv = push_buf(uv.tobytes(), 34962)
            acc_uv = len(accessors)
            accessors.append({'bufferView': bv_uv, 'componentType': 5126, 'count': n, 'type': 'VEC2'})
            attrs['TEXCOORD_0'] = acc_uv

        mat_idx = len(materials)
        rough = 0.88 if role in ('soft', 'cloth') else 0.62
        materials.append({
            'name': f'usdcraft-{role}',
            'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'roughnessFactor': rough, 'metallicFactor': 0.0},
            'doubleSided': role == 'cloth',
        })
        mesh_idx = len(meshes)
        meshes.append({'name': role, 'primitives': [{'attributes': attrs, 'material': mat_idx}]})
        node_idx = len(nodes) + 1  # +1 because node 0 is root
        nodes.append({'name': role, 'mesh': mesh_idx, 'extras': {'usdcraft': entry['meta']}})
        child_indices.append(node_idx)

    root_node = {'name': 'usdcraft', 'children': child_indices, 'extras': {'usdcraft': root_meta}}
    all_nodes = [root_node] + nodes
    bin_data = b''.join(bin_chunks)
    gltf = {
        'asset': {'version': '2.0', 'generator': 'jellyfight/tools/usdcraft-import.py'},
        'scene': 0,
        'scenes': [{'nodes': [0]}],
        'nodes': all_nodes,
        'meshes': meshes,
        'materials': materials,
        'accessors': accessors,
        'bufferViews': buffer_views,
        'buffers': [{'byteLength': len(bin_data)}],
    }
    json_bytes = json.dumps(gltf, separators=(',', ':')).encode('utf-8')
    while len(json_bytes) % 4:
        json_bytes += b' '
    total = 12 + 8 + len(json_bytes) + 8 + len(bin_data)
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(json_bytes), 0x4E4F534A))
        f.write(json_bytes)
        f.write(struct.pack('<II', len(bin_data), 0x004E4942))
        f.write(bin_data)


def main():
    ap = argparse.ArgumentParser(description='Convert a USDCraft .usdc/.usda asset into a Y-up .glb with physics metadata.')
    ap.add_argument('input', help='Path to input .usdc/.usda/.usdz file')
    ap.add_argument('output', help='Path to output .glb file')
    ap.add_argument('--surface', help='Override surface sound kind (wood, fabric, metal, glass, plastic, tile, plant)')
    args = ap.parse_args()
    parts, root_meta, size = extract_stage(args.input, args.surface)
    write_glb(args.output, parts, root_meta)
    summary = ', '.join(f'{r}:{len(e["pos"]) // 3} tris' for r, e in parts.items())
    print(f'wrote {args.output}: {summary} | size=({size[0]:.2f}x{size[1]:.2f}x{size[2]:.2f} m) | surface={root_meta["surface"]}')


if __name__ == '__main__':
    main()
