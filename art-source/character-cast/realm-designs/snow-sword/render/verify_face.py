"""Check that the final GLBs carry the same opaque face geometry, UVs and source colour atlas."""
import hashlib
import json
import struct
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent


class Model:
    def __init__(self, path, node_name):
        data = path.read_bytes()
        length = struct.unpack_from("<I", data, 12)[0]
        self.doc = json.loads(data[20:20+length])
        self.binary = data[28+length:]
        node = next(node for node in self.doc['nodes'] if node['name'] == node_name)
        self.primitive = self.doc['meshes'][node['mesh']]['primitives'][0]

    def attribute(self, name):
        attribute = self.doc['accessors'][self.primitive['attributes'][name]]
        view = self.doc['bufferViews'][attribute['bufferView']]
        dtype = {5121:'u1',5123:'<u2',5126:'<f4'}[attribute['componentType']]
        columns = {'VEC2':2,'VEC3':3,'VEC4':4}[attribute['type']]
        start = view.get('byteOffset',0) + attribute.get('byteOffset',0)
        return np.frombuffer(self.binary,dtype,columns*attribute['count'],start).reshape((-1,columns))

    def colour_hash(self):
        material = self.doc['materials'][self.primitive['material']]
        tex = material['pbrMetallicRoughness']['baseColorTexture']['index']
        image = self.doc['images'][self.doc['textures'][tex]['source']]
        view = self.doc['bufferViews'][image['bufferView']]
        start = view['byteOffset']
        return hashlib.sha256(self.binary[start:start+view['byteLength']]).hexdigest()

    def position_and_uv(self):
        return np.concatenate((self.attribute('POSITION'),self.attribute('TEXCOORD_0')),axis=1)


base = Model(ROOT/'base-shared.glb','Base.00')
snow = Model(ROOT/'snow-shared.glb','SharedFace.BaseGeometryAndUV')
assert base.colour_hash() == snow.colour_hash(), "Donor colour atlas does not match"
original = {tuple(row) for row in base.position_and_uv()}
col = snow.attribute('COLOR_0')[:,3]
assert col.min()==0 and col.max()==np.iinfo(col.dtype).max, "Mask was lost in GLB"
matched = [row for row,alpha in zip(snow.position_and_uv(),col) if alpha == col.max() and tuple(row) in original]
assert len(matched) > 100, "Missing coincident donor vertices and UVs"
print(json.dumps(dict(matching_opaque_position_and_uv=len(matched),face_vertices=len(col),
    exact_shared_texture_sha256=base.colour_hash(),shared_glb_sha256={
        k:hashlib.sha256((ROOT/f'{k}-shared.glb').read_bytes()).hexdigest() for k in ('base','snow')}),indent=2))
