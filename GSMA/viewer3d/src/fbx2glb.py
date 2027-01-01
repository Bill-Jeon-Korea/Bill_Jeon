import bpy,sys
src,dst=sys.argv[1:3]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src,use_anim=False,automatic_bone_orientation=False)
for o in bpy.data.objects:
    print(o.name,o.type,len(o.data.vertices) if o.type=='MESH' else '',[m.name for m in o.data.materials] if o.type=='MESH' else '',tuple(round(x,3) for x in o.scale))
bpy.ops.export_scene.gltf(filepath=dst,export_image_format='NONE',export_animations=False,export_skins=True,export_morph=False,export_tangents=False)
