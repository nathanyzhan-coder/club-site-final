"""Build the wall TV in an empty, background Blender session."""
from pathlib import Path
import bpy
import bmesh

out = Path(__file__).with_name('ship-tv.blend')
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
frame, panel = [bpy.data.collections.new(n) for n in ('Lounge TV', 'Lounge screen')]
for collection in (frame, panel):
    scene.collection.children.link(collection)

def finish(name, color, metal=0, light=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = (*color, 1)
    shader = mat.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = mat.diffuse_color
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Emission Color'].default_value = mat.diffuse_color
    shader.inputs['Emission Strength'].default_value = light
    return mat

shell = finish('Anodized titanium', (.19,.29,.39), .75)
edge = finish('Satin aluminum', (.56,.70,.79), .62)
dark = finish('Graphite', (.016,.029,.052), .35)
black = finish('Acoustic mesh', (.003,.006,.014))
blue = finish('Ice blue light', (.01,.65,.88), .1, 2)
amber = finish('Amber tally', (1,.31,.035), 0, 2)
glass = finish('Display input', (.012,.04,.105), .15, .55)

def part(name, x, y, z, w, d, h, mat, bevel=0, collection=frame):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co.x *= w
        v.co.y *= d
        v.co.z *= h
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    obj.location = x,y,z
    mesh.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new('Machined radius','BEVEL')
        mod.width,mod.segments,mod.harden_normals = bevel,3,True
        obj.modifiers.new('Panel normals','WEIGHTED_NORMAL')

# Front faces -Y. Screen is projected at the ship camera's 1.4:1 pixel aspect.
part('Flush mounting pan',0,-.032,.60,2.44,.064,1.04,shell,.028)
part('Silver reveal',0,-.072,.60,1.81,.034,.994,edge,.016)
part('Inset bezel',0,-.092,.60,1.76,.032,.958,dark,.014)
part('Display',0,-.111,.60,1.60,.008,.90,glass,0,panel)
for side in (-1,1):
    part('Speaker baffle',side*1.053,-.070,.60,.244,.036,.894,dark,.017)
    for i in range(17):
        part('Speaker slot',side*1.053,-.090,.28+i*.04,.164,.006,.018,black)
    part('Light guide',side*.839,-.110,.60,.008,.006,.72,blue,.002)
    for z in (.208,.992):
        part('Speaker cap',side*1.053,-.091,z,.15,.009,.026,edge,.004)
    for z in (.135,1.065):
        part('Mounting tab',side*1.058,-.067,z,.13,.012,.033,dark,.005)
part('Power',-.754,-.110,.135,.038,.006,.009,amber,.002)
part('Receiver',0,-.111,.135,.134,.007,.008,blue,.002)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out))
bpy.ops.wm.open_mainfile(filepath=str(out))
deps=bpy.context.evaluated_depsgraph_get()
tris=0
for ob in bpy.context.scene.objects:
    mesh=ob.evaluated_get(deps).data
    bm=bmesh.new()
    bm.from_mesh(mesh)
    assert all(e.is_manifold for e in bm.edges) and bm.calc_volume(signed=True)>0, ob.name
    assert all(f.calc_area()>1e-10 for f in bm.faces), ob.name
    bm.free()
    tris+=len(mesh.loop_triangles)
print('Verified TV:',len(bpy.context.scene.objects),'parts,',tris,'triangles')
