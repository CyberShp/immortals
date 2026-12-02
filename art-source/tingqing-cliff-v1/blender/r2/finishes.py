"""Metric-scale textures for the timber, stone and glazed ceramic of the south facade."""
import bpy

# Linear colour values are based on the R1 hall palette. Twin shades keep
# adjacent cut timbers and fired tiles slightly different in a grazing light.
PALETTE = {
    'timber': ('栗木梁枋', (.156,.067,.034), .68, 0.0),
    'column': ('栗漆檐柱', (.235,.082,.043), .60, 0.0),
    'carved': ('茶褐木雕', (.223,.097,.042), .64, 0.0),
    'bracket': ('褪青木栱', (.107,.189,.166), .70, 0.0),
    'door': ('熟朱抱框', (.34,.095,.050), .62, 0.0),
    'infill': ('檐下烟赭护壁', (.29,.192,.110), .83, 0.0),
    'stone': ('青灰石础', (.34,.357,.322), .83, 0.0),
    'tile': ('孔雀青仰瓦', (.129,.296,.219), .42, .035),
    'tile_edge': ('青釉明垄', (.192,.367,.272), .38, .05),
    'metal': ('旧铜', (.448,.263,.087), .50, .43),
}

def build_finish(kind, axis='X'):
    title, rgb, roughness, metal = PALETTE[kind]
    name = '南檐 R2 · ' + title + (' · '+axis if kind in WOOD else '')
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bs = nodes.get('Principled BSDF')
    bs.inputs['Metallic'].default_value = metal
    glazed = kind in ('tile', 'tile_edge')
    if glazed:
        bs.inputs['Coat Weight'].default_value = .17
        bs.inputs['Coat Roughness'].default_value = .29
    tc = nodes.new('ShaderNodeTexCoord')
    scale = nodes.new('ShaderNodeVectorMath')
    scale.operation = 'MULTIPLY'
    factor = [13.,13.,13.] if kind in WOOD else [2.5]*3
    if kind in WOOD:
        factor['XYZ'.index(axis)] = .78
    scale.inputs[1].default_value = factor
    links.new(tc.outputs['Object'], scale.inputs[0])
    noise = nodes.new('ShaderNodeTexNoise')
    links.new(scale.outputs[0], noise.inputs['Vector'])
    noise.inputs['Scale'].default_value = 3.8 if kind in WOOD else 6.4
    noise.inputs['Detail'].default_value = 3
    noise.inputs['Roughness'].default_value = .68
    ramp = nodes.new('ShaderNodeValToRGB')
    dark, light = (.75, 1.18) if kind in WOOD else (.87, 1.10)
    for elem, pos, k in zip(ramp.color_ramp.elements, (.16, .84), (dark,light)):
        elem.position = pos
        elem.color = (*[min(1, v*k) for v in rgb], 1.)
    links.new(noise.outputs['Fac'], ramp.inputs[0])
    info = nodes.new('ShaderNodeObjectInfo')
    obj_range = nodes.new('ShaderNodeMapRange')
    obj_range.inputs['To Min'].default_value = .89 if glazed else .95
    obj_range.inputs['To Max'].default_value = 1.08 if glazed else 1.05
    links.new(info.outputs['Random'], obj_range.inputs['Value'])
    tint = nodes.new('ShaderNodeVectorMath')
    tint.operation = 'SCALE'
    links.new(ramp.outputs[0], tint.inputs[0])
    links.new(obj_range.outputs[0], tint.inputs['Scale'])
    links.new(tint.outputs[0], bs.inputs['Base Color'])
    fine = nodes.new('ShaderNodeTexNoise')
    links.new(tc.outputs['Object'], fine.inputs['Vector'])
    fine.inputs['Scale'].default_value = 320. if glazed else 175.
    fine.inputs['Detail'].default_value = 2.
    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Distance'].default_value = .0006 if glazed else .0013
    bump.inputs['Strength'].default_value = .19 if glazed else .26
    links.new(fine.outputs['Fac'], bump.inputs['Height'])
    links.new(bump.outputs[0], bs.inputs['Normal'])
    rough = nodes.new('ShaderNodeMapRange')
    rough.inputs['To Min'].default_value = roughness-.065
    rough.inputs['To Max'].default_value = roughness+.065
    links.new(noise.outputs['Fac'], rough.inputs['Value'])
    links.new(rough.outputs[0], bs.inputs['Roughness'])
    return mat

WOOD = {'timber','column','carved','bracket','door'}
