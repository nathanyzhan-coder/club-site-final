"""Run inside Blender with ship-props.blend open to regenerate public/ship-props.mesh."""
import bpy
import json
import struct
from array import array
from pathlib import Path

root = Path(__file__).resolve().parents[1]
names = ("Command chair", "Bridge console", "Engineering reactor", "Medbay examination bed",
         "Lounge coffee table", "Bedroom cabinet and lamp", "Lounge sofa", "Refrigerator", "Zero gravity rail", "Open refrigerator")
wall_origins = {"Ship bulkhead": (0, 0), "Ship bulkhead with light": (1.21, 0), "Gravity bulkhead": (2.42, 0)}
floor_origins = {"Deck plate": (0, .565), "Deck grate": (1.21, .565),
                 "Gravity deck": (2.42, .565), "Gravity floor ring": (4.75, 1.6)}
bedroom_origins = {"Bedroom wall": (3.65, 0), "Bedroom wall with light": (4.86, 0), "Bedroom armchair": (6.1, 0),
                   "Bedroom bedpod wall": (9.4, 0), "Bedroom tube planter": (10.85, .05), "Bedroom planter glass": (10.85, .05)}
equipment_origins = {"Engineering coolant reservoirs": (12.35, 2.7), "Engineering breaker panel": (13.62, 2.7),
                     "Engineering service crate": (14.89, 2.7), "Medbay supply cabinet": (16.16, 2.7),
                     "Medbay rolling cart": (17.43, 2.7), "Zero gravity cargo dock": (18.70, 2.7),
                     "Zero gravity grip rack": (19.97, 2.7), "Deck transfer hatch": (21.24, 2.7)}
structure_origins = wall_origins | floor_origins | bedroom_origins | equipment_origins | {"Suit forearm": (8, 0)}
ceiling_origins = {"Ceiling panel": (0, .565, 1.15), "Ceiling light panel": (1.21, .565, 1.15),
                   "Gravity ceiling panel": (2.42, .565, 1.85)}
walls_path = root / "art" / "ship-walls.blend"
with bpy.data.libraries.load(str(walls_path), link=False) as (source, target):
    target.collections = [name for name in structure_origins.keys() | ceiling_origins.keys() if name in source.collections]
for collection in target.collections:
    bpy.context.scene.collection.children.link(collection)
bpy.context.view_layer.update()

model_origins = {name: (index * 6, 0, 0) for index, name in enumerate(names)}
model_origins.update({name: (x, y, 0) for name, (x, y) in structure_origins.items()})
model_origins.update(ceiling_origins)
# Both airlock ends use the same frame and two independently sliding leaves.
airlock_parts = ["Airlock frame", "Airlock left", "Airlock right"]
with bpy.data.libraries.load(str(root / "art" / "ship-airlock.blend"), link=False) as (_, target):
    target.collections = airlock_parts.copy()
for collection in target.collections:
    bpy.context.scene.collection.children.link(collection)
    model_origins[collection.name] = (0, 0, 0)
with bpy.data.libraries.load(str(root / "art" / "ship-reactor.blend"), link=False) as (_, target):
    target.collections = ["Plasma reactor", "Turret sight"]
for collection in target.collections:
    bpy.context.scene.collection.children.link(collection)
    model_origins[collection.name] = (4 if collection.name == "Turret sight" else 0, 0, 0)
deck_one_origins = {"Cargo rack": (0, 0, 0), "Radio desk": (3, 0, 0)}
with bpy.data.libraries.load(str(root / "art" / "ship-deck-one.blend"), link=False) as (_, target):
    target.collections = list(deck_one_origins)
for collection in target.collections:
    bpy.context.scene.collection.children.link(collection)
model_origins.update(deck_one_origins)
with bpy.data.libraries.load(str(root / "art" / "ship-tv.blend"), link=False) as (_, target):
    target.collections = ["Lounge TV", "Lounge screen"]
for collection in target.collections:
    bpy.context.scene.collection.children.link(collection)
    model_origins[collection.name] = (0, 0, 0)
bpy.context.scene.frame_set(1)
depsgraph = bpy.context.evaluated_depsgraph_get()
vertices = bytearray()
indices = array("I")
models = {}
pack_vertex = struct.Struct("<3h3b5B").pack

def unit_byte(value):
    return round(255 * max(0, min(1, value)))

def srgb(value):
    return 12.92 * value if value < .0031308 else 1.055 * value ** (1/2.4) - .055

for name, (origin_x, origin_y, origin_z) in model_origins.items():
    collection = bpy.data.collections[name]
    start = len(indices)
    bounds = [float("inf")]*3 + [float("-inf")]*3
    seen = {}
    for source in collection.objects:
        if source.type != "MESH":
            continue
        obj = source.evaluated_get(depsgraph)
        mesh = obj.to_mesh()
        mesh.calc_loop_triangles()
        normals = mesh.corner_normals
        normal_matrix = obj.matrix_world.to_3x3().inverted_safe().transposed()
        materials = []
        for material in mesh.materials:
            shader = material.node_tree.nodes.get("Principled BSDF")
            emission = shader.inputs["Emission Strength"].default_value
            metallic = shader.inputs["Metallic"].default_value
            materials.append((*[unit_byte(srgb(value)) for value in material.diffuse_color[:3]],
                              unit_byte(emission / 4), unit_byte(metallic)))
        for triangle in mesh.loop_triangles:
            material = materials[triangle.material_index]
            for loop_id, vertex_id in zip(triangle.loops, triangle.vertices):
                point = obj.matrix_world @ mesh.vertices[vertex_id].co
                point.x -= origin_x
                point.y -= origin_y
                point.z -= origin_z
                for axis, value in enumerate(point):
                    bounds[axis] = min(bounds[axis], value)
                    bounds[axis+3] = max(bounds[axis+3], value)
                normal = (normal_matrix @ normals[loop_id].vector).normalized()
                record = pack_vertex(*[round(value*8192) for value in point],
                                     *[round(value*127) for value in normal], *material)
                if record not in seen:
                    seen[record] = len(vertices)//14
                    vertices.extend(record)
                indices.append(seen[record])
        obj.to_mesh_clear()
    models[name] = {"start": start, "count": len(indices)-start,
                    "radius": round(max(abs(n) for n in bounds) + .02, 4)}

header = json.dumps({"vertexBytes":len(vertices), "models":models}, separators=(",",":")).encode("utf-8")
padding = b" " * (-len(header) % 4)
with (root/"public"/"ship-props.mesh").open("wb") as out:
    out.write(struct.pack("<I",len(header)+len(padding)))
    out.write(header+padding)
    out.write(vertices)
    out.write(indices.tobytes())
print(f"Exported {len(models)} models with {len(indices) // 3} triangles")
