"""Mineral seams on the twin jade gate stones and a mottled moss cover on the hillside."""
def finish_surfaces():
    import bpy
    for m in bpy.data.materials:
        gate=m.name.startswith("玉磬阙石 ·")
        terrain=m.name.startswith("山麓 ·") or (m.use_nodes and any(n.type=='VERTEX_COLOR' and n.layer_name=='坡向与苔色' for n in m.node_tree.nodes))
        if not (gate or terrain):continue
        nt=m.node_tree;nodes=nt.nodes;links=nt.links
        bs=nodes.get("Principled BSDF")
        p=nodes.new("ShaderNodeNewGeometry").outputs['Position']
        noise=nodes.new("ShaderNodeTexNoise");noise.inputs['Scale'].default_value=.9 if gate else .42
        noise.inputs['Detail'].default_value=4.3;noise.inputs['Roughness'].default_value=.73
        links.new(p,noise.inputs['Vector'])
        grain=nodes.new('ShaderNodeValToRGB')
        for el,loc,col in ((grain.color_ramp.elements[0],.21,(.42,.51,.53,1)),(grain.color_ramp.elements[1],.78,(1,.97,.84,1))):
            el.position=loc;el.color=col
        links.new(noise.outputs['Fac'],grain.inputs[0])
        previous=bs.inputs['Base Color'].links[0].from_socket if bs.inputs['Base Color'].is_linked else None
        tint=nodes.new("ShaderNodeMixRGB");tint.blend_type='MULTIPLY';tint.inputs[0].default_value=.76
        if previous:links.new(previous,tint.inputs[1])
        else:tint.inputs[1].default_value=bs.inputs['Base Color'].default_value
        links.new(grain.outputs[0],tint.inputs[2]);links.new(tint.outputs[0],bs.inputs['Base Color'])
        if not gate:continue
        # Weathered quartz ribbons run at the dip of the gate's jade beds.
        warp=nodes.new("ShaderNodeVectorMath");warp.operation='SCALE';warp.inputs['Scale'].default_value=.24
        links.new(noise.outputs['Color'],warp.inputs[0])
        add=nodes.new("ShaderNodeVectorMath");add.operation='ADD';links.new(p,add.inputs[0]);links.new(warp.outputs['Vector'],add.inputs[1])
        stretch=nodes.new("ShaderNodeVectorMath");stretch.operation='MULTIPLY';stretch.inputs[1].default_value=(1.04,1.09,.31)
        links.new(add.outputs['Vector'],stretch.inputs[0])
        seam=nodes.new("ShaderNodeTexVoronoi");seam.feature='DISTANCE_TO_EDGE';seam.inputs['Scale'].default_value=.91;links.new(stretch.outputs[0],seam.inputs['Vector'])
        ribbon=nodes.new("ShaderNodeValToRGB")
        for el,lo,c in ((ribbon.color_ramp.elements[0],.002,(.47,.47,.47,1)),(ribbon.color_ramp.elements[1],.019,(0,0,0,1))):
            el.position=lo;el.color=c
        links.new(seam.outputs['Distance'],ribbon.inputs[0])
        compound=nodes.new("ShaderNodeMixRGB");links.new(tint.outputs[0],compound.inputs[1]);compound.inputs[2].default_value=(.35,.65,.51,1)
        links.new(ribbon.outputs[0],compound.inputs[0]);links.new(compound.outputs[0],bs.inputs['Base Color'])
finish_surfaces()
