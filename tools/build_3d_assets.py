import bpy, math, os, sys
from mathutils import Vector

args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
outdir=args[0] if args else os.path.join(os.path.dirname(__file__),'..','assets','models')
os.makedirs(outdir,exist_ok=True)

def clear():
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.meshes,bpy.data.curves,bpy.data.armatures,bpy.data.actions):
        for b in list(datablocks):
            if b.users==0: datablocks.remove(b)

def mat(name,color,rough=.76,metal=0):
    m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(*color,1);bs.inputs['Roughness'].default_value=rough;bs.inputs['Metallic'].default_value=metal
    return m

NAVY=mat('Navy cotton | school shirt',(0.035,.055,.10)); RED=mat('Red shirt accent',(.55,.025,.045)); PANTS=mat('Charcoal trousers',(.025,.035,.05)); SKIN=mat('Warm skin',(.56,.31,.20)); HAIR=mat('Dark short hair',(.035,.025,.023)); PACK=mat('Graphite backpack fabric',(.16,.18,.22)); PACKHI=mat('Backpack piping',(.30,.33,.37)); ZIP=mat('Zipper hardware',(.58,.62,.66),.34,.65); SHOE=mat('Blue trainers',(.07,.16,.31)); SOLE=mat('Rubber soles',(.12,.13,.15)); WHITE=mat('Eye whites',(.9,.84,.72)); IRIS=mat('Blue eyes',(.08,.30,.55)); DARK=mat('Deep details',(.018,.022,.03)); GOLD=mat('6B gold',(.98,.58,.025),.3,.25); LOCKER=mat('School locker red',(.42,.035,.055),.46,.12); LOCKER2=mat('Locker edge enamel',(.67,.08,.075),.38,.2); METAL=mat('Painted steel',(.25,.31,.39),.32,.6); WOOD=mat('Old classroom wood',(.38,.20,.075)); CONE=mat('Safety orange',(.95,.19,.025),.4); CREAM=mat('Reflective strip',(.94,.84,.55),.32,.1); GLASS=mat('Cool blue glass',(.18,.34,.47),.23,.08)

def mesh_obj(name,verts,faces,material,bone=None,smooth=True):
    me=bpy.data.meshes.new(name+' mesh');me.from_pydata(verts,[],faces);me.materials.append(material);me.update()
    ob=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(ob)
    if smooth:
        for p in me.polygons:p.use_smooth=True
    if bone: pending.append((ob,bone))
    return ob

pending=[]
def ellipsoid(name,center,scale,material,bone=None,seg=20,rings=14):
    cx,cy,cz=center;sx,sy,sz=scale;v=[];f=[]
    for j in range(rings+1):
        phi=math.pi*j/rings
        for i in range(seg):
            t=2*math.pi*i/seg;v.append((cx+sx*math.sin(phi)*math.cos(t),cy+sy*math.sin(phi)*math.sin(t),cz+sz*math.cos(phi)))
    for j in range(rings):
        for i in range(seg):
            a=j*seg+i;b=j*seg+(i+1)%seg;c=(j+1)*seg+(i+1)%seg;d=(j+1)*seg+i
            f.append((a,b,c,d))
    return mesh_obj(name,v,f,material,bone)

def profile(name,levels,material,bone,seg=20):
    # levels: (z, x radius, y radius, y offset)
    v=[];f=[]
    for z,rx,ry,yc in levels:
        for i in range(seg):
            t=2*math.pi*i/seg;v.append((rx*math.cos(t),yc+ry*math.sin(t),z))
    for j in range(len(levels)-1):
        for i in range(seg):
            a=j*seg+i;b=j*seg+(i+1)%seg;f.append((a,b,b+seg,a+seg))
    f.append(tuple(range(seg-1,-1,-1)));f.append(tuple(range((len(levels)-1)*seg,len(levels)*seg)))
    return mesh_obj(name,v,f,material,bone)

def segment(name,a,b,r1,r2,material,bone,seg=16):
    a=Vector(a);b=Vector(b);d=(b-a).normalized();ref=Vector((0,1,0)) if abs(d.y)<.88 else Vector((1,0,0));u=d.cross(ref).normalized();v=d.cross(u).normalized();verts=[];faces=[]
    for p,r in ((a,r1),(b,r2)):
        for i in range(seg):
            t=2*math.pi*i/seg;q=p+r*(u*math.cos(t)+v*math.sin(t));verts.append(tuple(q))
    for i in range(seg):
        j=(i+1)%seg;faces.append((i,j,j+seg,i+seg))
    faces.extend([tuple(range(seg-1,-1,-1)),tuple(range(seg,2*seg))])
    return mesh_obj(name,verts,faces,material,bone)

def bevel_box(name,loc,scale,material,bone=None,bevel=.06):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);ob=bpy.context.object;ob.name=name;ob.dimensions=scale;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    ob.data.materials.append(material);mod=ob.modifiers.new('Soft modeled edges','BEVEL');mod.width=bevel;mod.segments=3;bpy.context.view_layer.objects.active=ob;bpy.ops.object.modifier_apply(modifier=mod.name)
    for p in ob.data.polygons:p.use_smooth=True
    if bone:pending.append((ob,bone))
    return ob

def curve_tube(name,points,radius,material,bone=None):
    c=bpy.data.curves.new(name+' path','CURVE');c.dimensions='3D';c.resolution_u=2;c.bevel_depth=radius;c.bevel_resolution=3
    sp=c.splines.new('BEZIER');sp.bezier_points.add(len(points)-1)
    for p,co in zip(sp.bezier_points,points):p.co=co;p.handle_left_type='AUTO';p.handle_right_type='AUTO'
    ob=bpy.data.objects.new(name,c);bpy.context.collection.objects.link(ob);ob.data.materials.append(material)
    bpy.context.view_layer.objects.active=ob;ob.select_set(True);bpy.ops.object.convert(target='MESH');ob=bpy.context.object;ob.select_set(False)
    if bone:pending.append((ob,bone))
    return ob

def text_mesh(body,name,loc,size,material,bone=None):
    c=bpy.data.curves.new(name+' glyph','FONT');c.body=body;c.size=size;c.extrude=.008;c.bevel_depth=.002;c.bevel_resolution=2
    ob=bpy.data.objects.new(name,c);bpy.context.collection.objects.link(ob);ob.location=loc;ob.rotation_euler[0]=math.radians(90);ob.data.materials.append(material)
    bpy.context.view_layer.objects.active=ob;ob.select_set(True);bpy.ops.object.convert(target='MESH');ob=bpy.context.object;ob.select_set(False)
    if bone:pending.append((ob,bone))
    return ob

def make_rig():
    bpy.ops.object.armature_add(enter_editmode=True,location=(0,0,0));rig=bpy.context.object;rig.name='Runner_Rig';rig.data.name='Runner_Skeleton';rig.data.display_type='OCTAHEDRAL'
    eb=rig.data.edit_bones;root=eb[0];root.name='root';root.head=(0,0,.08);root.tail=(0,0,.88)
    specs={
      'spine':((0,0,.83),(0,0,1.38),'root'), 'neck':((0,0,1.34),(0,0,1.52),'spine'), 'head':((0,0,1.48),(0,0,1.79),'neck'),
      'thigh.L':((.115,0,.88),(.13,0,.51),'root'),'shin.L':((.13,0,.51),(.13,0,.17),'thigh.L'),
      'thigh.R':((-.115,0,.88),(-.13,0,.51),'root'),'shin.R':((-.13,0,.51),(-.13,0,.17),'thigh.R'),
      'arm.L':((.26,0,1.34),(.37,0,1.07),'spine'),'forearm.L':((.37,0,1.07),(.39,-.015,.86),'arm.L'),
      'arm.R':((-.26,0,1.34),(-.37,0,1.07),'spine'),'forearm.R':((-.37,0,1.07),(-.39,-.015,.86),'arm.R')}
    for n,(h,t,parent) in specs.items():
        b=eb.new(n);b.head=h;b.tail=t;b.parent=eb.get(parent);b.use_connect=False
    bpy.ops.object.mode_set(mode='OBJECT')
    rig.show_in_front=True
    return rig

def bind_rig(rig):
    for ob,bone in pending:
        vg=ob.vertex_groups.new(name=bone);vg.add(list(range(len(ob.data.vertices))),1.0,'REPLACE')
        mod=ob.modifiers.new('Deform with runner skeleton','ARMATURE');mod.object=rig;ob.parent=rig
    pending.clear()

def build_runner():
    clear();rig=make_rig()
    # Athletic schoolboy proportions with a fitted uniform, based on the game's runner artwork.
    profile('T-shirt torso',[(.86,.22,.14,0),(.98,.255,.155,0),(1.13,.25,.145,0),(1.28,.275,.15,0),(1.39,.30,.16,0),(1.45,.23,.13,0)],NAVY,'spine')
    profile('Trousers waist',[(.75,.22,.145,0),(.89,.23,.15,0),(.96,.235,.15,0)],PANTS,'root')
    # Red collar and small shirt panel above backpack harness.
    ellipsoid('Red collar', (0,-.006,1.431),(.12,.13,.055),RED,'spine')
    # Legs: articulated trousers over rounded knees and shins.
    for side,tag in ((1,'L'),(-1,'R')):
        x=.115*side
        segment('Upper trouser '+tag,(x,0,.88),(x*1.1,0,.52),.125,.095,PANTS,'thigh.'+tag)
        ellipsoid('Knee '+tag,(x*1.1,0,.51),(.096,.105,.105),PANTS,'thigh.'+tag)
        segment('Lower trouser '+tag,(x*1.1,0,.52),(x*1.1,0,.17),.092,.075,PANTS,'shin.'+tag)
        # Layered sneaker: shaped sole, upper shell, tongue, heel tab and laces.
        footx=x*1.1;bevel_box('Sneaker sole '+tag,(footx,-.055,.09),(.205,.37,.09),SOLE,'shin.'+tag,.04)
        ellipsoid('Trainer upper '+tag,(footx,-.09,.16),(.105,.19,.105),SHOE,'shin.'+tag)
        ellipsoid('Trainer toe '+tag,(footx,-.20,.145),(.104,.13,.07),SHOE,'shin.'+tag)
        bevel_box('Trainer tongue '+tag,(footx,-.10,.235),(.072,.13,.025),PACKHI,'shin.'+tag,.012)
        for j in range(3):curve_tube('Trainer lace '+tag+str(j),[(footx-.045,-.18+j*.045,.222),(footx+.045,-.18+j*.045,.222)],.006,WHITE,'shin.'+tag)
        segment('Sleeve '+tag,(side*.235,0,1.36),(side*.33,0,1.16),.105,.09,NAVY,'arm.'+tag)
        ellipsoid('Elbow '+tag,(side*.33,0,1.16),(.088,.088,.088),NAVY,'arm.'+tag)
        segment('Forearm '+tag,(side*.33,0,1.15),(side*.39,-.015,.88),.066,.052,SKIN,'forearm.'+tag)
        ellipsoid('Hand '+tag,(side*.39,-.02,.86),(.06,.045,.075),SKIN,'forearm.'+tag)
    # Neck and sculpted head.
    segment('Neck',(0,0,1.38),(0,0,1.55),.075,.075,SKIN,'neck')
    ellipsoid('Head',(0,-.005,1.64),(.205,.19,.245),SKIN,'head',24,18)
    for side in (-1,1):
        ellipsoid('Ear '+str(side),(side*.197,-.008,1.63),(.038,.045,.061),SKIN,'head',14,10)
    # Hair is a fitted skull cap with a shaped back and fringe, not a floating sphere.
    ellipsoid('Hair cap',(0,.004,1.804),(.208,.188,.112),HAIR,'head',24,12)
    profile('Hair nape',[(1.67,.184,.175,.01),(1.73,.195,.17,.018),(1.79,.16,.15,.02)],HAIR,'head',20)
    for i,x in enumerate([-.14,-.08,0,.08,.14]):ellipsoid('Hair fringe '+str(i),(x,-.166,1.765+(.014 if i%2 else 0)),(.043,.05,.07),HAIR,'head',12,8)
    # Face details point toward -Y; when running the detailed backpack faces the camera.
    for side in (-1,1):
        ellipsoid('Eye white '+str(side),(side*.072,-.177,1.669),(.032,.021,.027),WHITE,'head',14,10)
        ellipsoid('Iris '+str(side),(side*.072,-.196,1.669),(.014,.010,.018),IRIS,'head',12,8)
        ellipsoid('Pupil '+str(side),(side*.072,-.204,1.669),(.007,.006,.010),DARK,'head',10,8)
        segment('Brow '+str(side),(side*.035,-.185,1.714),(side*.105,-.18,1.71),.009,.009,HAIR,'head',8)
    ellipsoid('Nose',(0,-.202,1.635),(.026,.035,.036),SKIN,'head',14,10)
    curve_tube('Mouth',[( -.026,-.184,1.595),(0,-.19,1.59),(.026,-.184,1.595)],.004,DARK,'head')
    # Carefully modeled backpack on the back (+Y): shell, two pockets, straps, seams, zipper and badge.
    bevel_box('Backpack main shell',(0,.205,1.12),(.48,.25,.64),PACK,'spine',.075)
    bevel_box('Backpack front pocket',(0,.348,.99),(.365,.085,.245),PACKHI,'spine',.043)
    bevel_box('Backpack top flap',(0,.349,1.265),(.36,.075,.12),PACK,'spine',.035)
    for side in (-1,1):
        x=side*.212
        curve_tube('Shoulder strap '+str(side),[(side*.19,.02,1.405),(side*.235,.112,1.31),(side*.22,.285,1.22),(side*.18,.334,.94)],.035,PACKHI,'spine')
        curve_tube('Strap stitch '+str(side),[(side*.19,.038,1.39),(side*.215,.12,1.3),(side*.20,.29,1.20),(side*.17,.337,.96)],.006,ZIP,'spine')
        ellipsoid('Side bottle pouch '+str(side),(side*.245,.22,.99),(.065,.095,.145),PACK,'spine',14,10)
    curve_tube('Main zipper',[( -.17,.396,1.12),(.17,.396,1.12)],.008,ZIP,'spine')
    curve_tube('Pocket zipper',[( -.12,.395,.986),(.12,.395,.986)],.007,ZIP,'spine')
    bevel_box('Backpack badge',(0,.399,1.26),(.13,.018,.072),NAVY,'spine',.012)
    text_mesh('6/B','Backpack 6B emblem',(-.045,.413,1.246),.052,GOLD,'spine')
    # Tailored shirt hem, shoulder seams and wrist cuffs.
    for side in (-1,1):
        curve_tube('Shoulder seam '+str(side),[(side*.13,-.145,1.43),(side*.22,-.14,1.39),(side*.28,-.11,1.34)],.006,PACKHI,'spine')
    bind_rig(rig)
    # Cyclic 24-frame run cycle with opposing arms and legs and secondary bounce.
    scene=bpy.context.scene;scene.frame_start=1;scene.frame_end=25;rig.animation_data_create();act=bpy.data.actions.new('Runner | looped sprint');rig.animation_data.action=act
    for pb in rig.pose.bones:pb.rotation_mode='XYZ'
    keys=[(1,0),(7,1),(13,0),(19,-1),(25,0)]
    for frame,w in keys:
        for side,tag in ((1,'L'),(-1,'R')):
            thigh=rig.pose.bones['thigh.'+tag];thigh.rotation_euler.x=w*.48*side;thigh.keyframe_insert('rotation_euler',index=0,frame=frame,group='Legs')
            shin=rig.pose.bones['shin.'+tag];shin.rotation_euler.x=max(0,-w*side)*.58;shin.keyframe_insert('rotation_euler',index=0,frame=frame,group='Legs')
            arm=rig.pose.bones['arm.'+tag];arm.rotation_euler.x=-w*.43*side;arm.keyframe_insert('rotation_euler',index=0,frame=frame,group='Arms')
            fore=rig.pose.bones['forearm.'+tag];fore.rotation_euler.x=.12+max(0,w*side)*.24;fore.keyframe_insert('rotation_euler',index=0,frame=frame,group='Arms')
        rig.pose.bones['root'].location.z=.035*(1-abs(w));rig.pose.bones['root'].keyframe_insert('location',index=2,frame=frame,group='Body')
    # The browser animation mixer loops the clip; use Blender's native 5.x action layers.
    scene.frame_set(1)
    # Set explicit forward/back direction. Local front is Blender -Y; exported model keeps authored face orientation.
    bpy.ops.object.select_all(action='DESELECT');rig.select_set(True);bpy.context.view_layer.objects.active=rig
    bpy.ops.export_scene.gltf(filepath=os.path.join(outdir,'runner.glb'),export_format='GLB',use_selection=False,export_animations=True,export_skins=True,export_morph=False,export_apply=False,export_texcoords=True,export_normals=True,export_materials='EXPORT',export_yup=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(outdir,'runner_source.blend'))
    # Keep an optional authored-angle preview in the work folder while modeling.
    if '--skip-preview' not in args:
        bpy.ops.object.camera_add(location=(3.5,4.3,2.55));cam=bpy.context.object;cam.name='Preview camera';target=Vector((0,.1,.95));cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens=50;scene.camera=cam
        for loc,power,size in [((2.5,2.0,3.3),500,3.0),((-2,1,2.6),350,2.2),((0,-2,2.4),180,1.8)]:
            bpy.ops.object.light_add(type='AREA',location=loc);light=bpy.context.object;light.data.energy=power;light.data.shape='DISK';light.data.size=size;light.rotation_euler=(target-light.location).to_track_quat('-Z','Y').to_euler()
        scene.render.engine='BLENDER_EEVEE';scene.render.resolution_x=640;scene.render.resolution_y=800;scene.render.resolution_percentage=80
        scene.world.color=(.035,.045,.07);scene.render.image_settings.file_format='PNG';scene.render.filepath=os.path.join(os.path.dirname(outdir),'runner-preview.png');bpy.ops.render.render(write_still=True)
    return rig

def build_props():
    clear();
    # A self-contained set of authored classroom objects; named meshes are reusable in the runner.
    bevel_box('Locker_Body',(0,0,.95),(.84,.44,1.9),LOCKER,None,.065)
    bevel_box('Locker_Door',(0,-.232,.95),(.72,.035,1.72),LOCKER2,None,.03)
    for z in (.48,.56,1.28,1.36):bevel_box('Locker_Vent',(0,-.254,z),(.25,.012,.025),LOCKER,None,.006)
    bevel_box('Locker_Handle',(.25,-.27,.98),(.035,.025,.14),METAL,None,.012)
    bevel_box('Locker_Lock',(.25,-.284,.90),(.045,.025,.045),GOLD,None,.012)
    # Traffic cone with continuous lathed profile and two reflective bands.
    def lathe(name,profile_pts,material,segments=24):
        vs=[];fs=[]
        for radius,z in profile_pts:
            for i in range(segments):
                t=2*math.pi*i/segments;vs.append((radius*math.cos(t),radius*math.sin(t),z))
        for j in range(len(profile_pts)-1):
            for i in range(segments):a=j*segments+i;b=j*segments+(i+1)%segments;fs.append((a,b,b+segments,a+segments))
        return mesh_obj(name,vs,fs,material,None)
    lathe('Traffic_Cone',[(.28,.05),(.25,.11),(.20,.15),(.03,.84),(.0,.88)],CONE)
    lathe('Cone_Reflective_Band',[(.195,.30),(.17,.38)],CREAM)
    bevel_box('Cone_Base',(0,0,.06),(.56,.56,.10),CONE,None,.045)
    # Low bench obstacle with real legs and slatted top.
    for x in (-.37,.37):
        bevel_box('Bench_Leg',(x,0,.29),(.09,.10,.58),METAL,None,.025)
        bevel_box('Bench_Foot',(x,0,.06),(.20,.16,.06),METAL,None,.02)
    for i in range(3):bevel_box('Bench_Slat',(0,-.15+i*.15,.61),(.88,.12,.085),WOOD,None,.025)
    # Low school corridor bar: slide below the padded crosspiece.
    for x in (-.58,.58):bevel_box('Overhead_Post',(x,0,.78),(.085,.09,1.56),METAL,None,.025)
    bevel_box('Overhead_Crossbar',(0,0,1.52),(1.30,.18,.18),LOCKER2,None,.035)
    bevel_box('Overhead_Padding',(0,-.105,1.49),(1.18,.045,.11),GOLD,None,.025)
    # Coin: beveled cylinder coin plus raised 6/B glyph.
    bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=.36,depth=.10,location=(0,0,0));coin=bpy.context.object;coin.name='Coin_6B';coin.data.materials.append(GOLD);be=coin.modifiers.new('Coin edge bevel','BEVEL');be.width=.035;be.segments=3;bpy.ops.object.modifier_apply(modifier=be.name)
    text_mesh('6/B','Coin_6B_Emboss',(-.225,-.064,-.145),.37,CREAM)
    # Full school door module with frame, inset panels, hinges and handle.
    bevel_box('Door_Frame',(0,0,1.35),(1.42,.25,2.7),METAL,None,.04)
    bevel_box('Door_Panel',(0,-.15,1.32),(1.20,.10,2.55),WOOD,None,.025)
    bevel_box('Door_Window',(0,-.22,1.94),(.76,.025,.58),METAL,None,.02)
    bevel_box('Door_Glass',(0,-.24,1.94),(.65,.018,.47),GLASS,None,.01)
    bevel_box('Door_Kickplate',(0,-.216,.35),(.80,.02,.26),METAL,None,.01)
    for z in (.48,2.15):bevel_box('Door_Hinge',(.58,-.215,z),(.08,.06,.17),ZIP,None,.012)
    ellipsoid('Door_Knob',(.44,-.26,1.16),(.05,.04,.05),GOLD,None,16,12)
    bpy.ops.export_scene.gltf(filepath=os.path.join(outdir,'school_props.glb'),export_format='GLB',use_selection=False,export_animations=False,export_materials='EXPORT',export_yup=True)

def build_hall():
    clear()
    # A reusable, authored school corridor section. Blender Y is the corridor axis;
    # the glTF exporter converts it to the game's forward Z axis.
    bevel_box('Hall_Floor',(0,0,-.13),(8.4,24,.26),mat('Terrazzo floor',(.24,.28,.34),.8),None,.06)
    bevel_box('Hall_Ceiling',(0,0,4.55),(8.4,24,.20),mat('Ceiling ivory',(.62,.62,.56),.82),None,.04)
    for side in (-1,1):
        bevel_box('Hall_Wall',(side*4.15,0,2.15),(.24,24,4.4),mat('Hall paint',(.48,.51,.54),.84),None,.04)
        bevel_box('Hall_Baseboard',(side*3.98,0,.18),(.12,24,.32),METAL,None,.025)
        bevel_box('Hall_Rail',(side*3.98,0,1.02),(.10,24,.11),WOOD,None,.025)
    # Long colored lane guides embedded in the terrazzo floor.
    for x in (-1.15,1.15):bevel_box('Lane_Inlay',(x,0,.012),(.035,23.7,.018),GOLD,None,.006)
    # Repeating locker bank along the right wall, complete with inset doors/handles.
    for i in range(12):
        y=-11+i*2
        cx=3.72
        body=bevel_box('Hall_Locker_Body',(cx,y,1.38),(.70,1.72,2.48),LOCKER,None,.045);body.rotation_euler[2]=-math.pi/2
        door=bevel_box('Hall_Locker_Door',(cx-.39,y,1.38),(.035,1.55,2.28),LOCKER2,None,.022);door.rotation_euler[2]=-math.pi/2
        for z in (1.02,1.10,1.68,1.76):
            vent=bevel_box('Hall_Locker_Vent',(cx-.42,y,z),(.012,.27,.028),LOCKER,None,.004);vent.rotation_euler[2]=-math.pi/2
        handle=bevel_box('Hall_Locker_Handle',(cx-.45,y+.48,1.36),(.035,.05,.16),METAL,None,.01);handle.rotation_euler[2]=-math.pi/2
    # Classroom doors and glazed transoms on the left wall.
    for i,y in enumerate((-8,4)):
        door=bevel_box('Hall_Classroom_Door',(-3.88,y,1.43),(.13,1.34,2.62),WOOD,None,.035);door.rotation_euler[2]=math.pi/2
        window=bevel_box('Hall_Door_Window',(-3.79,y,1.98),(.025,.72,.55),GLASS,None,.018);window.rotation_euler[2]=math.pi/2
        for side in (-1,1):
            frame=bevel_box('Hall_Window_Frame',(-3.77,y+side*.40,1.98),(.045,.045,.66),METAL,None,.008);frame.rotation_euler[2]=math.pi/2
        knob=ellipsoid('Hall_Door_Knob',(-3.74,y-.40,1.30),(.045,.045,.045),GOLD,None,12,8)
    # Glazed high windows on the left wall; frames have real depth and mullions.
    for y in range(-10,12,4):
        pane=bevel_box('Hall_Window_Glass',(-3.99,y,3.15),(.025,1.65,.85),GLASS,None,.012)
        for yy in (y-.86,y+.86):bevel_box('Hall_Window_Frame',(-3.94,yy,3.15),(.075,.055,.94),METAL,None,.012)
        bevel_box('Hall_Window_Sill',(-3.91,y,2.69),(.11,1.82,.07),METAL,None,.014)
    # Ceiling light panels, spaced so the repeated module never looks empty.
    for y in (-9,-3,3,9):
        bevel_box('Hall_Light_Housing',(0,y,4.405),(1.20,2.5,.10),METAL,None,.04)
        bevel_box('Hall_Light_Diffuser',(0,y,4.345),(.98,2.25,.028),CREAM,None,.025)
    bpy.ops.object.select_all(action='DESELECT')
    mesh_objects=[o for o in bpy.context.scene.objects if o.type=='MESH']
    for o in mesh_objects:o.select_set(True)
    bpy.context.view_layer.objects.active=mesh_objects[0]
    bpy.ops.object.join();bpy.context.object.name='School_Hall_Section'
    bpy.ops.export_scene.gltf(filepath=os.path.join(outdir,'school_hall.glb'),export_format='GLB',use_selection=False,export_animations=False,export_materials='EXPORT',export_yup=True)

build_runner();build_props();build_hall()
print('Built real skinned runner model and classroom prop meshes at',outdir)
