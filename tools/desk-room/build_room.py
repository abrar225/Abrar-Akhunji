"""Run with Blender 4.5 bpy: python build_room.py preview | final | path | unlit."""
import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector
from math import pi, sin, cos
from pathlib import Path
import random, json, sys, math

random.seed(27)
mode = sys.argv[-1]
only_unlit = mode == 'unlit'
if only_unlit: mode='final'
out = Path(__file__).resolve().parent / 'out'
(out/'frames').mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.engine='CYCLES'
s.cycles.samples={'preview':5,'final':22,'path':5}[mode]
s.cycles.use_denoising=True
s.cycles.max_bounces=4
s.render.use_persistent_data=True
s.render.resolution_x={'preview':1060,'final':1920,'path':1152}[mode]
s.render.resolution_y=s.render.resolution_x
s.render.resolution_percentage=100
s.world=bpy.data.worlds.new('Twilight')
s.world.color=(.014,.019,.035)
s.view_settings.look='AgX - Medium High Contrast'

def mat(name,c,metal=0,glow=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    p=m.node_tree.nodes['Principled BSDF'].inputs
    p['Base Color'].default_value=(*c,1)
    p['Metallic'].default_value=metal
    p['Emission Color'].default_value=(*c,1)
    p['Emission Strength'].default_value=glow
    return m

ink=mat('Graphite',(.013,.018,.024))
rubber=mat('Felt',(.025,.045,.05))
teal=mat('Petrol',(.035,.117,.14))
wall=mat('Plaster',(.055,.077,.085))
paper=mat('Paper',(.66,.54,.36))
silver=mat('Aluminium',(.65,.7,.72),.68)
chalk=mat('Ivory',(.66,.63,.55))
orange=mat('Vermilion',(.56,.069,.022))
leaf=mat('Jade',(.018,.102,.045))
brass=mat('Brass',(.41,.21,.078),.77)
bulb=mat('Apricot',(1,.36,.09),glow=5)
blue=mat('Glass',(.04,.16,.23),glow=.4)
wood=mat('Walnut',(.24,.08,.03))
nodes=wood.node_tree.nodes
link=wood.node_tree.links.new
mapping=nodes.new('ShaderNodeMapping')
mapping.inputs['Scale'].default_value=(2,60,50)
noise=nodes.new('ShaderNodeTexNoise')
ramp=nodes.new('ShaderNodeValToRGB')
ramp.color_ramp.elements[0].color=(.025,.008,.002,1)
ramp.color_ramp.elements[1].color=(.26,.104,.04,1)
link(nodes.new('ShaderNodeTexCoord').outputs['Object'],mapping.inputs[0])
link(mapping.outputs[0],noise.inputs[0])
link(noise.outputs[0],ramp.inputs[0])
link(ramp.outputs[0],nodes['Principled BSDF'].inputs[0])

def shape(kind,pos,size,m,b=.003,rot=(0,0,0)):
    if kind=='box': bpy.ops.mesh.primitive_cube_add(size=1,location=pos)
    elif kind=='oval': bpy.ops.mesh.primitive_uv_sphere_add(segments=36,ring_count=24,radius=.5,location=pos)
    else: bpy.ops.mesh.primitive_cylinder_add(vertices=40,radius=.5,depth=1,location=pos)
    o=bpy.context.object
    for v in o.data.vertices:
        for i in range(3): v.co[i]*=size[i]
    o.rotation_euler=rot
    if b and kind!='oval':
        mod=o.modifiers.new('Edge','BEVEL')
        mod.width=b
        mod.segments=4
        mod.harden_normals=True
    if kind=='oval':
        for face in o.data.polygons: face.use_smooth=True
    o.data.materials.append(m)
    return o

def box(pos,size,m,b=.003): return shape('box',pos,size,m,b)
def disk(pos,r,h,m,front=False):
    return shape('disk',pos,(2*r,2*r,h),m,min(h*.22,.003),(pi/2 if front else 0,0,0))
def text(label,pos,size,m):
    bpy.ops.object.text_add(location=pos,rotation=(pi/2,0,0))
    t=bpy.context.object.data
    t.body=label
    t.align_x='CENTER'
    t.size=size
    t.materials.append(m)
def light(pos,power,c,size,target):
    bpy.ops.object.light_add(type='AREA',location=pos)
    l=bpy.context.object
    l.rotation_euler=(Vector(target)-l.location).to_track_quat('-Z','Y').to_euler()
    l.data.energy=power
    l.data.color=c
    l.data.shape='DISK'
    l.data.size=size

def grain(m,scale,strength,distance):
    n=m.node_tree.nodes
    wire=m.node_tree.links.new
    tex=n.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value=scale
    bump=n.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value=strength
    bump.inputs['Distance'].default_value=distance
    wire(n.new('ShaderNodeTexCoord').outputs['Object'],tex.inputs[0])
    wire(tex.outputs['Fac'],bump.inputs['Height'])
    wire(bump.outputs[0],n['Principled BSDF'].inputs['Normal'])
for m in [ink,silver,teal,chalk,rubber,paper,leaf,wall,wood]:
    grain(m,260 if m==wall else 850,.49 if m in [wall,rubber] else .18,.001)
def cable(points,radius,m):
    curve=bpy.data.curves.new('Cord','CURVE')
    curve.dimensions='3D'
    curve.bevel_depth=radius
    curve.bevel_resolution=2
    spline=curve.splines.new('BEZIER')
    spline.bezier_points.add(len(points)-1)
    for pt,co in zip(spline.bezier_points,points):
        pt.co=co
        pt.handle_left_type=pt.handle_right_type='AUTO'
    obj=bpy.data.objects.new('Cord',curve)
    s.collection.objects.link(obj)
    obj.data.materials.append(m)
def imprint(label,x,y,z,size,m,angle=0):
    text(label,(x,y,z),size,m)
    bpy.context.object.rotation_euler=(0,0,angle)
def rounded(pos,w,d,h,r,m):
    # Extrude a rounded footprint without rounding away the vertical side.
    x,y,z=pos
    path=[]
    for j,(sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
        for i in range(9):
            a=(j+i/8)*pi/2
            path.append((x+sx*(w/2-r)+r*cos(a),y+sy*(d/2-r)+r*sin(a)))
    n=len(path)
    mesh=bpy.data.meshes.new('Body')
    mesh.from_pydata([(a,b,z+dz) for dz in (-h/2,h/2) for a,b in path],[],
        [list(reversed(range(n))),list(range(n,2*n))]+[(j,(j+1)%n,n+(j+1)%n,n+j) for j in range(n)])
    obj=bpy.data.objects.new('Body',mesh)
    s.collection.objects.link(obj)
    obj.data.materials.append(m)
    mod=obj.modifiers.new('Edge','BEVEL')
    mod.width=.0018
    mod.segments=3
    mod.harden_normals=True

# All dimensions in metres. Front faces point towards negative Y.
# A corner of the studio at blue hour. The opening extends through the wall.
plaster=mat('Clay plaster',(.196,.131,.084))
linen=mat('Linen',(.29,.135,.065))
oak=mat('Window',(.34,.215,.113))
night=mat('Charcoal',(.032,.026,.031))
vinyl=mat('Vinyl',(.009,.008,.012),.34)
gold=mat('Edison', (1,.49,.15),glow=34)
saffron=mat('Marigold',(.8,.3,.018))
for m in [linen,plaster,night]:
    grain(m,180,.33,.001)
box((-.98,.50,1.35),(3.34,.06,3),plaster)
box((1.42,.50,.455),(1.48,.06,.91),plaster)
box((1.42,.50,2.56),(1.48,.06,.76),plaster)
box((-1.48,-.4,1.35),(.04,2.3,3),plaster)
box((0,-.3,2.51),(4,3,.055),plaster)
box((.03,.432,.061),(3.1,.05,.122),wood)
box((0,0,-.02),(5,5,.04),wood)
# Actual UV-mapped city plate illuminated separately from the interior.
bpy.ops.mesh.primitive_plane_add(size=1,location=(2.28,1.45,1.787),rotation=(pi/2,0,0))
plate=bpy.context.object
plate.scale=(3.0,2.0,1)
city=mat('Dusk',(.5,.3,.18))
tree=city.node_tree
tex=tree.nodes.new('ShaderNodeTexImage')
tex.image=bpy.data.images.load(str(out.parent/'dusk.png'))
emit=tree.nodes.new('ShaderNodeEmission')
emit.inputs['Strength'].default_value=2.65
tree.links.new(tex.outputs['Color'],emit.inputs[0])
tree.links.new(emit.outputs[0],tree.nodes['Material Output'].inputs[0])
plate.data.materials.append(city)
plate.visible_shadow=False
plate.visible_diffuse=False
for x in [.705,1.065,1.435]:
    box((x,.454,1.55),(.027,.094,1.28),oak)
for z in [.91,1.57,2.18]:
    box((1.26,.45,z),(1.15,.095,.025),oak)
box((1.22,.361,.91),(1.13,.29,.052),wood,.006)
box((1.22,.34,.881),(1.12,.25,.012),oak)
# A titanium pencil holder catching light by the window.
disk((.914,.309,.99),.039,.106,teal)
disk((.914,.309,1.043),.036,.001,ink)
for j in range(8):
    shape('disk',(.914+.016*cos(j),.31+.016*sin(j),1.045),(.007,.007,.13+.017*(j%3)),[paper,ink,saffron][j%3],.001,(.16*sin(j),.17*cos(j),0))

box((1.137,.24,2.31),(1.291,.035,.028),brass)
for i in range(18):
    box((.837+.042*i,.323,.461),(.032,.115,.638),oak,.009)
box((1.194,.386,.461),(.738,.047,.517),oak)
# Woven curtain with irregular folds and a weighted hem.
verts=[]
for row in range(31):
    t=row/30
    for col in range(121):
        q=col/120
        x=.568+q*(.221-.04*t)+.038*sin(4*t)
        y=.244+.035*sin(q*9*pi+.45*t)+.014*sin(q*22*pi-t)
        verts.append((x,y,.932+1.39*t+.004*cos(19*q)))
mesh=bpy.data.meshes.new('Linen curtain')
mesh.from_pydata(verts,[],[(a,a+1,a+122,a+121) for a in range(30*121) if a%121!=120])
curtain=bpy.data.objects.new('Linen curtain',mesh)
s.collection.objects.link(curtain)
curtain.data.materials.append(linen)
for face in mesh.polygons: face.use_smooth=True
for x in (-.699,.699):
    box((x,-.04,.34),(.34,.75,.68),ink,.01)
    for i in range(4):
        box((x,-.425,.1+.16*i),(.328,.014,.155),wood)
        box((x,-.438,.13+.16*i),(.094,.014,.008),brass)
box((0,-.03,.71),(1.85,.9,.056),wood,.008)
box((0,.17,.758),(.88,.24,.033),wood,.007)
for x in (-.385,.385): box((x,.18,.745),(.04,.16,.02),ink)
rounded((0,-.12,.742),.84,.345,.005,.022,rubber)
# Wall pressings and a strip of photo proofs.
box((.395,.442,1.592),(.337,.031,.408),ink)
box((.395,.424,1.592),(.317,.01,.39),paper)
box((.395,.414,1.613),(.272,.005,.275),orange)
for i in range(13):
    disk((.395,.41-i*.0005,1.613),.122-i*.007,.001,vinyl if i%2==0 else ink,True)
disk((.395,.401,1.613),.037,.004,paper,True)
disk((.395,.398,1.613),.005,.003,ink,True)
text('STRICK9',(.395,.409,1.427),.051,ink)
text('SIDE A   /   AHMEDABAD',(.395,.409,1.409),.008,ink)
for j,(x,z,size) in enumerate([(-.403,1.65,.32),(-.75,1.66,.255),(-.107,1.576,.165),(.099,1.686,.139)]):
    box((x,.445,z),(size,.005,size*1.31),paper if j!=1 else night,.001)
    box((x,.441,z+.075*size),(size*.91,.002,size*1.052),[teal,orange,night,teal][j],0)
    if j%2==0:
        disk((x,.439,z+size*.14),size*.291,.001,saffron if j==0 else paper,True)
        for i in range(14):
            box((x,.437,z+size*(-.413+.033*i)),(size*.909,.001,size*.019),ink,0)
    else:
        for i in range(19):
            height=.052+.43*abs(sin(i*.775)*cos(i*.2))+.09
            box((x+size*(i-9)*.042,.437,z+.07*size),(size*.024,.001,size*height),ink,0)
    text(['SOUND STUDIES','MAKE NO SENSE','MIDNIGHT','SIGNAL'][j],(x,.438,z-.57*size),size*.082,ink if j!=1 else paper)
    for side in [-1,1]:
        tag=box((x+side*size*.427,.43,z+size*.626),(.054,.002,.018),oak,0)
        tag.rotation_euler.y=side*.64
# An engineer's scratchpad next to the listening wall.
for j,(x,z,label) in enumerate([(-.934,1.305,'01   LISTEN'),(-.827,1.196,'02   BUILD'),(-.96,1.109,'03   SHIP')]):
    tag=box((x,.423,z),(.118,.002,.108),[saffron,paper,teal][j],.001)
    tag.rotation_euler.y=.082*(-1)**j
    text(label,(x,.414,z-.005),.016,paper if j==2 else ink)
    disk((x,.418,z+.04),.006,.009,brass,True)
# Festoon lights. The cable and bulbs share the same curve.
for left,right,z0,z1,dip in [(-1.46,-.713,1.69,1.391,.128),(-.713,-.116,1.391,1.45,.086),(-.116,.592,1.45,1.343,.078)]:
    def bulb_pos(t):
        return (left+(right-left)*t,.308-.041*sin(t*pi),z0+(z1-z0)*t-dip*sin(pi*t))
    cable([bulb_pos(j/12) for j in range(13)],.002,ink)
    for j in range(1,13):
        x,y,z=bulb_pos(j/12)
        disk((x,y,z-.003),.005,.011,brass)
        shape('oval',(x,y,z-.014),(.013,.013,.017),gold)
        if j%3==1: light((x,y-.012,z-.015),.17,(1,.42,.11),.058,(x,.49,z))
# Walnut rack of records and books.
for z in [.06,.363,.666,.965]:
    box((-1.17,.01,z),(.455,.61,.025),wood)
for x in [-1.401,-.952]:
    box((x,.01,.49),(.022,.61,.976),wood)
for z in [.073,.376,.679]:
    for i in range(15):
        x=-1.361+i*.0265
        height=random.uniform(.183,.273)
        stock=random.choice([ink,orange,teal,paper,wood,night])
        box((x,-.14,z+height/2),(.025,.263,height),stock,.001)
        for y in [.022,.028,height-.014]:
            box((x,-.272,z+y),(.021,.001,.002),brass,0)
# Compact audio receiver with an amber level display.
box((-1.176,-.068,1.052),(.389,.23,.15),wood,.012)
box((-1.176,-.187,1.052),(.369,.01,.132),ink,.003)
for x in [-1.304,-1.048]:
    disk((x,-.196,1.052),.048,.011,brass,True)
    disk((x,-.204,1.052),.044,.011,night,True)
    disk((x,-.21,1.052),.021,.003,vinyl,True)
box((-1.176,-.195,1.074),(.121,.01,.043),ink)
for i in range(21):
    h=.009+.017*abs(cos(.41*i))
    box((-1.227+i*.005,-.202,1.058+h/2),(.002,.001,h),bulb,0)
for x in [-1.215,-1.177,-1.139]: disk((x,-.203,1.019),.012,.018,silver,True)
# Pocket notebooks, battered cases and a couple of keys.
for i in range(4):
    box((-.524,.302,.751+i*.018),(.175,.125,.016),[ink,teal,paper,orange][i]).rotation_euler.z=.04*i
    text(['SYNTH','CODE','LYRICS','MIXES'][i],(-.532,.23,.747+i*.018),.009,paper if i!=2 else ink)
for j in range(3):
    x=-.275+.022*j
    box((x,-.234,.746),(.017,.023,.003),[orange,ink,paper,teal][j%4],.001)
    box((x,-.241,.748),(.013,.014,.001),paper,.0004)
    imprint(str(j+1),x,-.242,.7486,.008,ink)
# Field camera and textured lens rings.
box((-.733,-.125,.792),(.151,.069,.103),ink,.01)
box((-.733,-.125,.834),(.151,.071,.02),silver)
box((-.728,-.127,.848),(.058,.062,.024),ink)
for x in [-.78,-.673]: disk((x,-.123,.848),.017,.012,vinyl)
for j in range(10):
    disk((-.723,-.161-.008*j,.793),.041 if j%2 else .039,.008,ink if j!=7 else brass,True)
disk((-.723,-.241,.793),.032,.003,vinyl,True)
disk((-.723,-.244,.793),.023,.001,teal,True)
cable([(-.798,-.14,.823),(-.831,-.218,.745),(-.739,-.323,.75),(-.653,-.274,.75),(-.657,-.111,.82)],.004,rubber)
# Wired studio headphones on the right.
cable([(.649,-.14,.761),(.605,-.004,.79),(.718,.108,.79),(.81,.016,.79),(.777,-.136,.761)],.013,ink)
for x in [.655,.786]:
    disk((x,-.138,.752),.058,.027,rubber)
    disk((x,-.138,.771),.052,.017,ink)
    disk((x,-.138,.782),.046,.007,brass)
    disk((x,-.138,.787),.043,.006,night)
    imprint('S9',x,-.144,.791,.02,paper)
# Monitor and computer
box((0,.15,.78),(.21,.15,.011),silver)
box((0,.175,.908),(.06,.045,.255),silver)
box((0,.115,1.08),(.619,.036,.363),ink,.009)
box((0,.096,1.08),(.60,.002,.3375),blue,0)
text('Z E B R O N I C S',(0,.095,.901),.005,silver)
rounded((.225,.123,.799),.127,.127,.046,.02,silver)
disk((.225,.123,.775),.052,.005,ink)
disk((.255,.059,.794),.002,.002,ink,True)
# Same lid mark as the original homepage Mac mini, expressed as cubic paths.
for start,segments in [
    ((50,27), [(49,14,58,3,72,1),(73,13,62,27,50,27)]),
    ((50,34), [(34,30,29,24,16,32),(-6,46,4,83,18,101),
               (30,117,36,104,50,104),(64,104,70,116,81,102),
               (88,94,93,83,95,77),(72,69,70,44,89,34),(76,19,60,30,50,34)])
]:
    verts=[]
    for x1,y1,x2,y2,x3,y3 in segments:
        for k in range(9):
            t=k/9
            u=1-t
            x=start[0]*u**3+3*u**2*t*x1+3*u*t**2*x2+t**3*x3
            y=start[1]*u**3+3*u**2*t*y1+3*u*t**2*y2+t**3*y3
            verts.append((.225+(x-50)*.00029,.123+(56-y)*.00029,.8221))
        start=x3,y3
    mesh=bpy.data.meshes.new('Lid mark')
    mesh.from_pydata(verts,[],[list(reversed(range(len(verts))))])
    obj=bpy.data.objects.new('Lid mark',mesh)
    s.collection.objects.link(obj)
    obj.data.materials.append(ink)

cable([(.225,.172,.796),(.214,.27,.79),(.095,.28,.795),(.025,.18,.947)],.0027,ink)
cable([(-.54,.04,.752),(-.6,.12,.741),(-.54,.29,.743),(-.26,.42,.742),(-.15,.46,.48)],.002,ink)
cable([(-.218,.117,.784),(-.2,.163,.778),(-.13,.213,.777),(-.062,.22,.821),(-.021,.178,.94)],.0017,ink)
for x in (.189,.204):
    box((x,.059,.794),(.009,.002,.004),ink,.0017)
    box((x,.0579,.794),(.006,.0004,.0007),silver,.0002)
disk((.269,.058,.794),.002,.002,bulb,True)
# Nearfield monitors
for x in (-.371,.371):
    box((x,.14,.872),(.115,.119,.194),ink,.01)
    for z,r in ((.839,.046),(.924,.022)):
        disk((x,.078,z),r,.01,rubber,True)
        disk((x,.071,z),r*.83,.008,brass if z<.9 else ink,True)
        disk((x,.067,z),r*.41,.009,ink,True)
        for j in range(4):
            a=pi*(j/2+.25)
            disk((x+cos(a)*r*1.09,.079,z+sin(a)*r*1.09),.002,.002,silver,True)
    text('NEARFIELD',(x,.079,.78),.005,silver)
# Rounded keys and mouse
rounded((-.042,-.125,.754),.317,.127,.02,.012,silver)
legends=[
    'Ctrl fn Alt _ _ _ _ _ _ _ Alt < v > End'.split(),
    'Shift Z X C V B N M , . / Shift ^ PgDn Del'.split(),
    'Caps A S D F G H J K L ; ’ Enter PgUp Ins'.split(),
    'Tab Q W E R T Y U I O P [ ] | Home'.split(),
    '~ 1 2 3 4 5 6 7 8 9 0 - = Back Del'.split(),
    'Esc F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12 Vol +'.split(),
]
for j in range(6):
    for i in range(15):
        if j==0 and i in range(4,10): continue
        x=-.182+.02*i
        if i==3 and j==0: box((x+.06,-.175,.768),(.134,.016,.009),silver)
        else:
            disk((x,-.175+j*.02,.768),.0087,.01,orange if (i,j) in [(0,5),(14,2)] else paper if j in (5,0) else chalk)
            key=legends[j][i]
            imprint(key,x,-.177+j*.02,.7733,.007 if len(key)==1 else .004,ink)
shape('oval',(.245,-.126,.764),(.068,.108,.042),chalk)
# Follow the mouse shell curvature for the button seams.
def mouse_surface(dx,dy):
    return (.245+dx,-.126+dy,.764+.021*max(0,1-(dx/.034)**2-(dy/.054)**2)**.5)
cable([mouse_surface(0,i*.001) for i in (-4,11,26,42,51,54)],.00054,rubber)
cable([mouse_surface(i*.001,-.004) for i in (-33,-23,-11,0,11,23,33)],.00043,teal)
shape('oval',(.245,-.099,.781),(.011,.027,.009),ink)
shape('oval',(.245,-.099,.784),(.008,.024,.009),orange)
# Brass lamp, ribbed amber glass
disk((-.537,.04,.75),.081,.019,brass)
disk((-.537,.04,.88),.009,.257,brass)
shade=mat('Lamp shade',(1,.51,.19),glow=4.2)
shape('oval',(-.537,.04,1.033),(.211,.211,.166),shade)
for i in range(22):
    disk((-.537,.04,.96+.007*i),.106*(1-((i-10.5)/12)**2)**.5,.0017,brass)
disk((-.537,.04,1.119),.024,.008,brass)
# Journal, pencil, espresso cup
box((-.46,-.156,.748),(.159,.21,.016),paper).rotation_euler.z=-.25
box((-.46,-.156,.758),(.166,.216,.005),teal).rotation_euler.z=-.25
imprint('FIELD',-.479,-.13,.761,.022,brass,-.25)
imprint('NOTES',-.485,-.157,.761,.022,brass,-.25)
box((-.412,-.168,.763),(.006,.218,.002),ink).rotation_euler.z=-.25
# Pencil with ferrule and sharpened graphite.
def pencil_part(offset,length,r1,r2,m):
    pos=(-.445+offset*sin(.35),-.161+offset*cos(.35),.765)
    bpy.ops.mesh.primitive_cone_add(vertices=8,radius1=r1,radius2=r2,depth=length,location=pos,rotation=(-pi/2,0,-.35))
    bpy.context.object.data.materials.append(m)
pencil_part(0,.14,.004,.004,orange)
pencil_part(-.075,.01,.0041,.0041,brass)
pencil_part(-.083,.006,.004,.004,paper)
pencil_part(.077,.014,.004,.0008,paper)
pencil_part(.0855,.003,.0008,.00015,ink)
disk((.481,-.138,.745),.072,.009,wood)
disk((.481,-.138,.796),.049,.096,teal)
bpy.ops.mesh.primitive_torus_add(major_radius=.045,minor_radius=.004,location=(.481,-.138,.843))
bpy.context.object.data.materials.append(teal)
disk((.481,-.138,.8441),.042,.0004,mat('Crema',(.28,.102,.029)))
coffee=mat('Coffee',(.035,.009,.003))
coffee.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.16
disk((.481,-.138,.8444),.0395,.0004,coffee)

bpy.ops.mesh.primitive_torus_add(major_radius=.027,minor_radius=.007,location=(.535,-.138,.8),rotation=(pi/2,0,0))
bpy.context.object.data.materials.append(teal)
leaf_colors=[leaf,mat('New growth',(.061,.207,.046)),mat('Olive',(.025,.133,.037)),mat('Deep jade',(.01,.051,.024))]
for green in leaf_colors:
    bsdf=green.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value=.36
    bsdf.inputs['Subsurface Weight'].default_value=.09
for x,y,z,scale in [(1.127,.357,.936,.85),(-.773,.228,.74,.71)]:
    disk((x,y,z+.069*scale),.08*scale,.138*scale,paper)
    disk((x,y,z+.14*scale),.073*scale,.009,ink)
    for i in range(23):
        a=i*2.4
        d=random.uniform(.033,.176)*scale
        h=z+.14*scale
        tip=h+(.33*scale-d*1.6)
        start=Vector((x,y,h))
        end=Vector((x+d*cos(a),y+d*sin(a),tip))
        mid=(start+end)/2+Vector((0,0,.033))
        cable([start,mid,end],.0016,leaf)
        verts=[]
        length=random.uniform(.085,.156)*scale
        width=random.uniform(.021,.041)*scale
        rib=[]
        for j in range(13):
            t=j/12
            half=sin(pi*t)**.84*width
            point=end+Vector((length*cos(a+.19*t)*t,length*sin(a+.19*t)*t,.033*sin(pi*t)-length*.75*t*t))
            rib.append(point)
            for sign in (-1,0,1):
                verts.append(point+Vector((-sin(a)*half*sign,cos(a)*half*sign,half*abs(sign)*.32)))
        mesh=bpy.data.meshes.new('Foliage')
        mesh.from_pydata(verts,[],[(j,j+1,j+4,j+3) for j in range(36) if j%3!=2])
        obj=bpy.data.objects.new('Foliage',mesh)
        s.collection.objects.link(obj)
        obj.data.materials.append(random.choice(leaf_colors))
        cable(rib[::3],.00045,leaf_colors[1])
        for f in mesh.polygons: f.use_smooth=True
# Brushed aluminium 4-port hub, status lamp and charging case.
rounded((-.196,.095,.784),.095,.044,.017,.005,silver)
for i in range(4):
    box((-.228+.021*i,.0727,.784),(.014,.001,.006),ink,.0004)
    box((-.228+.021*i,.072,.785),(.011,.0006,.002),teal,.0002)
disk((-.155,.072,.785),.001,.002,blue,True)
rounded((-.162,.168,.787),.061,.044,.024,.018,chalk)
rounded((-.162,.168,.798),.06,.043,.001,.017,rubber)
rounded((-.162,.168,.802),.06,.043,.007,.017,chalk)
# Blue ambient fill, motivated sunset key and two practicals.
bpy.ops.object.light_add(type='SUN',location=(2,1.38,1.7))
sun=bpy.context.object
sun.data.energy=3.6
sun.data.color=(1,.437,.18)
sun.data.angle=.04
sun.rotation_euler=Vector((-1.95,-1,-.53)).to_track_quat('-Z','Y').to_euler()
light((-.867,-.483,1.131),1.1,(1,.49,.18),.42,(-1.2,.0,.84))
light((1.25,.22,1.58),29,(1,.44,.195),.7,(0,-.27,.76))
light((-.65,-1.12,1.92),5.4,(.46,.59,1),1.2,(-.02,.03,.81))
light((-.537,-.004,.945),4.7,(1,.53,.255),.125,(-.466,-.185,.735))
lamp=bpy.context.object
light((-.527,.143,1.064),1.45,(1,.38,.12),.145,(-.53,.49,1.19))
bounce=bpy.context.object
light((0,.22,1.111),1.75,(.22,.4,.89),.31,(0,.48,1.12))
light((0,.019,1.015),1.54,(.58,.69,1),.33,(0,-.12,.74))
s.use_nodes=True
node=s.node_tree.nodes
node.clear()
source=node.new('CompositorNodeRLayers')
glare=node.new('CompositorNodeGlare')
glare.glare_type='FOG_GLOW'
glare.quality='HIGH'
glare.inputs['Threshold'].default_value=1.3
glare.inputs['Size'].default_value=.53
glare.inputs['Strength'].default_value=.47
s.node_tree.links.new(source.outputs[0],glare.inputs['Image'])
s.node_tree.links.new(glare.outputs[0],node.new('CompositorNodeComposite').inputs[0])
bpy.ops.object.camera_add()
cam=s.camera=bpy.context.object
cam.data.lens=35
cam.data.clip_start=.01
cam.data.dof.use_dof=True
cam.data.dof.aperture_fstop=4.5
corners=[(-.3,.095,1.24875),(.3,.095,1.24875),(.3,.095,.91125),(-.3,.095,.91125)]
def pose(i):
    u=i/47
    t=u*u*u*(10+u*(-15+6*u))
    cam.location=(-.186*(1-t)+.168*sin(pi*t),-2.465+1.944*t,1.429-.349*t+.032*sin(2*pi*t))
    target=Vector((-.017*(1-t),.095,1.095-.015*t))
    cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.dof.focus_distance=(cam.location-target).length
    bpy.context.view_layer.update()
    def project(v):
        x,y,_=world_to_camera_view(s,cam,Vector(v))
        return [round(x,7),round(1-y,7)]
    def web(v): return [v[0],v[2],-v[1]]
    return dict(eye=web(cam.location),target=web(target),screen=list(map(project,corners)))
def render(name,i):
    pose(i)
    s.render.filepath=str(out/(name+'.png'))
    bpy.ops.render.render(write_still=True)
if mode=='path':
    for i in range(48): render('frames/frame_%03d'%i,i)
else:
    data=dict(fov=2*math.degrees(math.atan(18/35)),
              frames=[pose(i) for i in range(48)],corners=[[x,z,-y] for x,y,z in corners])
    if mode=='final' and not only_unlit: (out/'room.json').write_text(json.dumps(data))
    if mode=='preview': (out/'preview.json').write_text(json.dumps(data))
    if not only_unlit: render('preview' if mode=='preview' else 'projA',0)
    if mode=='final':
        if not only_unlit: render('projB',47)
        lamp.data.energy=0
        bounce.data.energy=0
        shade.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=0
        render('unlit',0)
        if only_unlit: sys.exit(0)
        bpy.ops.export_scene.gltf(filepath=str(out/'room.glb'),export_materials='NONE',
            export_normals=False,export_texcoords=False,export_cameras=False,export_lights=False)
