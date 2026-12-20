"""Rebuild the standalone ship collection with Blender in background mode."""
from pathlib import Path
from collections import Counter
import math
import shutil
import bpy
from mathutils import Vector, Quaternion

if not bpy.app.background:
    raise RuntimeError("Run this builder in a separate background Blender process.")

folder = Path(__file__).resolve().parent
master = folder / "ship-master.blend"
staging = folder / ".ship-master-building.blend"
sources = sorted(p for p in folder.rglob("*.blend")
                 if p not in (master, staging) and not p.name.startswith("."))
if not sources:
    raise RuntimeError("No source files found")

bpy.ops.wm.read_factory_settings(use_empty=True)
overview = bpy.context.scene
overview.name = "00 - Ship collection"
bpy.context.preferences.filepaths.save_version = 0
bpy.context.preferences.filepaths.file_preview_type = 'NONE'
catalog = []
counts = {}
total = 0
for number, path in enumerate(sources, 1):
    title = path.stem.removeprefix("ship-").replace("-", " ").title().replace("Tv", "TV")
    group = bpy.data.collections.new(f"{number:02} - {title}")
    overview.collection.children.link(group)
    with bpy.data.libraries.load(str(path), link=False) as (src, dst):
        dst.scenes = list(src.scenes)
        dst.objects = list(src.objects)
        dst.collections = list(src.collections)
        dst.materials = list(src.materials)
        dst.actions = list(src.actions)
        dst.texts = list(src.texts)
    if not dst.scenes:
        raise RuntimeError(f"Missing scene in {path}")
    for block in [*dst.materials, *dst.actions, *dst.texts, *dst.collections]:
        if block is not None:
            block.use_fake_user = True
    total += len(dst.objects)
    for scene in dst.scenes:
        origin = scene.name
        scene.name = group.name if len(dst.scenes)==1 else f"{group.name} - {origin}"
        scene["source_file"] = str(path.relative_to(folder))
        scene.use_fake_user = True
        scene.view_layers[0].update()
        counts[scene.name] = len(scene.objects)
        # Display complete assemblies together, and separate the individual props
        # in libraries that store multiple unrelated models at adjacent origins.
        root = scene.collection
        assemblies = []
        if path.stem in {"ship-airlock", "ship-tv"} or root.objects:
            assembly = bpy.data.collections.new(title+" assembly")
            for child in root.children:
                assembly.children.link(child)
            for obj in root.objects:
                if obj.type not in {'LIGHT', 'CAMERA'}:
                    assembly.objects.link(obj)
            if path.stem in {"ship-airlock","ship-tv"}:
                assemblies.append(assembly)
            else:
                for child in list(assembly.children):
                    assembly.children.unlink(child)
                if assembly.objects:
                    assemblies.append(assembly)
        if path.stem not in {"ship-airlock","ship-tv"}:
            assemblies.extend(root.children)
        for assembly in assemblies:
            corners = [ob.matrix_world @ Vector(v) for ob in assembly.all_objects
                       if ob.type in {'MESH','CURVE','FONT','SURFACE'} for v in ob.bound_box]
            if not corners:
                continue
            low, high = (Vector([fn(v[k] for v in corners) for k in range(3)]) for fn in (min,max))
            catalog.append((group,assembly,low,high))
    for obj in dst.objects:
        if obj is not None and not obj.users_scene:
            dst.scenes[0].collection.objects.link(obj)
            counts[dst.scenes[0].name] += 1

if len(bpy.data.objects) != total:
    raise RuntimeError(f"Expected {total} objects before instancing, got {len(bpy.data.objects)}")
columns = math.ceil(math.sqrt(len(catalog)*1.6))
rows = math.ceil(len(catalog)/columns)
for index,(group,assembly,low,high) in enumerate(catalog):
    instance = bpy.data.objects.new(assembly.name+" display",None)
    group.objects.link(instance)
    instance.instance_type = 'COLLECTION'
    instance.instance_collection = assembly
    instance.empty_display_size = .025
    instance["collection_scene"] = group.name
    size = max(high-low)
    scale = 2.4/max(size,.001)
    instance.scale = (scale,)*3
    center = (low+high)*.5
    slot = Vector(((index%columns-(columns-1)/2)*3.4, ((rows-1)/2-index//columns)*4.4,0))
    instance.location = slot - (center-assembly.instance_offset)*scale

overview["source_files"] = len(sources)
overview["source_objects"] = total
overview["instructions"] = "Choose a numbered scene to edit at original scale. Overview instances are scaled to fit."
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.shading.type = 'SOLID'
            space.shading.color_type = 'MATERIAL'
            space.shading.show_cavity = True
            space.overlay.show_floor = False
            space.overlay.show_axis_x = space.overlay.show_axis_y = False
            space.overlay.show_cursor = False
            space.overlay.show_extras = False
            region = space.region_3d
            region.view_rotation = Quaternion((1,0,0), math.radians(44))
            region.view_perspective = 'ORTHO'
            region.view_location = Vector((0,0,0))
            region.view_distance = max(columns*2.15, rows*3.7)

bpy.ops.file.pack_all()
for library in list(bpy.data.libraries):
    if library.users == 0:
        bpy.data.libraries.remove(library)
if any(o.library for o in bpy.data.objects):
    raise RuntimeError("External objects must be made local before delivery")
actions = len(bpy.data.actions)
bpy.ops.wm.save_as_mainfile(filepath=str(staging),compress=True)
bpy.ops.wm.open_mainfile(filepath=str(staging))
assert not bpy.data.libraries, list(bpy.data.libraries)
assert len(bpy.data.actions)==actions
assert len(bpy.data.objects)==total+len(catalog)
assert len(bpy.context.scene.objects)==len(catalog)
for name,count in counts.items():
    assert len(bpy.data.scenes[name].objects)==count, name
# Blender includes append provenance in blend_paths. Only discount paths with
# a matching weak reference, never a real linked library or external texture.
paths = Counter(Path(p) for p in bpy.utils.blend_paths(absolute=True, packed=False))
history = Counter(Path(bpy.path.abspath(d.library_weak_reference.filepath))
                  for d in bpy.data.user_map() if d.library_weak_reference)
assert not paths - history, f"Unpacked dependencies: {paths - history}"
if master.exists():
    shutil.copy2(master,master.with_suffix(".blend1"))
staging.replace(master)
print("Saved",master,"from",len(sources),"files:",total,"original objects,",actions,"actions,",len(catalog),"displays")
