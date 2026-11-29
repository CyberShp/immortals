"""Inlaid surfaces on solid structures. The imperial cloud scroll follows the original painting."""
from pathlib import Path
from io import BytesIO
from functools import lru_cache
import cv2
import numpy as np
from PIL import Image

HERE=Path(__file__).resolve().parent
def design(s):
    # The radial gold work is inlaid in the slate. Its stone drum, lip, stair
    # and open balustrade remain separately modelled pieces.
    disk=s.part('m_array_celestial_enamel','聚灵坛 · 星盘错金云章','cylinder',(2.82,.028,2.82),'#496473',
                segments=96)
    disk_spec=s.assets[disk]
    disk_spec['painting']='array-inlay'
    rec=s.assets['m_array_disc']
    rec['children']=[c for c in rec['children'] if c[0] not in ('m_array_center','m_array_line','m_gua_mark')]
    rec['children'].append((disk,0,.318,0))
    s.assets['m_pond_water']['painting']='pond-water'
    s.assets['m_wallface'].update(painting='courtyard-lime',paintAxis='front')
    s.assets['m_wall_banner'].update(painting='wall-banner',paintAxis='front')
    s.assets['land-runner']['size']=(1.57,.014,1)
    s.assets['m_floor']['painting']='monastery-carpentry'
    carving=s.part('outer-drum-ruyi','南桥 · 抱鼓石如意浅浮雕','cylinder',(.398,.011,.398),
                   'lightstone',segments=48)
    s.assets[carving]['painting']='carved-ruyi'
    for side in (-1,1):
        s.assets['outer-bridge-gate-drum']['children'].append((carving,0,.404,side*.132,side*90,0,0))

    for key in ('court-crackle-jar','m_watering_urn'):
        s.assets[key].update(painting='garden-ceramic',paintAxis='wrap')
    # Flowers grow within the planted soil of the surveyed beds. Vary their
    # mature heights and leave the facing ends of the six rows visibly distinct.
    nursery=s.group('nursery-flowering-clump','药圃 · 芍药丹参与石蕨混植',[
        ('court-salvia-crown',0,0,0,0,23,0,.74,1.18,.63),
        ('court-plantain-crown',-.12,0,.05,0,-28,0,.58,.83,.55),
        ('m_sage',.08,0,-.09,0,98,0,.73,.86,.60)])
    for u,v,az in [(33.54,3.62,20),(33.62,4.49,155),(34.52,4.98,49),
                   (36.34,5.03,180),(35.55,4.84,78),(36.44,3.32,-48)]:
        s.place(nursery,u,v,y=.11,yaw=az)
        s.assets['m_herb_garden']['children'].append((nursery,u-35.13,.11,v-4.673,0,az,0))

    panel=s.assets['m_scroll_panel']
    screen=s.assets['m_screen']
    leaves=[]
    for i,child in enumerate(screen['children']):
        if child[0]!='m_scroll_panel':
            leaves.append(child)
            continue
        key=child[0] if i==0 else child[0]+'_'+str(i+1)
        if i:
            s.define(key,'三折绢画 · '+('中幅' if i==1 else '右幅'),
                     **{k:v for k,v in panel.items() if k not in ('label','painting','paintAxis')})
        s.assets[key].update(painting='silk-leaf-'+str(i),paintAxis='front')
        leaves.append((key,*child[1:]))
    screen['children']=leaves
    road=s.assets['land-inlay']
    road['children']=[k for k in road['children'] if k[0]=='land-runner']
    s.assets['land-runner']['painting']='imperial-cloudstone'

    # Each bridge deck is built from individually bevelled slabs. Their top UVs
    # join into a continuous surveyed pavement, including the south cloud strip.
    for direction,depth in [('east',1.99),('south',3.30)]:
        bridge=s.assets['outer-'+direction+'-bridge']
        bridge['children']=[c for c in bridge['children'] if c[0] not in ('outer-bridge-pave','outer-bridge-pave-warm')]
        paving=s.part('outer-'+direction+'-pavement','南桥 · 云纹铺石' if direction=='south' else '东桥 · 青石铺面',
                      'tiledeck',(3.05,.018,depth-.16),'#BDC0B8',rows=round((depth-.16)/.32),cols=8)
        s.assets[paving]['painting']=direction+'-bridge-stone'
        bridge['children'].append((paving,0,.002,0))
    s.assets['outer-bridge-edge'].update(size=(3.13,.075,.101),material='#93968E')
    s.assets['outer-bridge-line'].update(size=(3.03,.010,.024),material='#767E78')

def texture(name):
    if name=='carved-ruyi':
        panel=Image.open(HERE.parents[1]/'public/assets/world-v4/bridges/south_gate_end_cover_v2_right.webp').convert('RGB')
        axis=np.linspace(-1,1,512,dtype=np.float32)
        u,v=np.meshgrid(axis,axis)
        return Image.fromarray(cv2.remap(np.asarray(panel),39+20.3*u,50+10.2*u+26.9*v,
                                         cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT))
    if name=='garden-soil':
        # The nursery has richer, cooler soil than the sun-bleached paths.
        base=Image.open(HERE/'references/garden-soil.png').convert('RGB')
        moss=Image.open(HERE/'references/meadow-ground.png').convert('RGB').resize(base.size,Image.Resampling.LANCZOS)
        return Image.blend(base,moss,.74)
    if name.startswith('silk-leaf-'):
        silk=Image.open(HERE/'references/hall-silk.png').convert('RGB')
        i=int(name.rsplit('-',1)[1])
        return silk.crop((silk.width*i//3,0,silk.width*(i+1)//3,silk.height))
    if name=='pond-water':
        master=Image.open(HERE.parents[1]/'public/assets/world-v4/main-platform/main_platform_v4refine_v3_3600x1920.webp')
        tile=np.asarray(master.crop((395,637,984,934)).convert('RGB'))
        H=cv2.getPerspectiveTransform(np.float32([(311,67),(511,133),(278,247),(90,176)]),
                                      np.float32([(0,0),(767,0),(767,767),(0,767)]))
        tile=cv2.warpPerspective(tile,H,(768,768))
        hsv=cv2.cvtColor(tile,cv2.COLOR_RGB2HSV)
        water=((hsv[:,:,0]>=78)&(hsv[:,:,0]<=106)&(hsv[:,:,1]>18)&(hsv[:,:,2]<202)).astype(np.uint8)
        water=cv2.erode(water,np.ones((5,5),np.uint8))
        # Average only open water pixels. Lily leaves, flowers and the stone
        # planter are modelled above the water and must not be baked in twice.
        sample=water.astype(np.float32)
        summed=cv2.GaussianBlur(tile.astype(np.float32)*sample[:,:,None],(0,0),21)
        weight=cv2.GaussianBlur(sample,(0,0),21)[:,:,None]
        fallback=np.array([91,119,123],np.float32)
        base=(summed+.025*fallback)/(weight+.025)
        caustic=np.array(Image.open(HERE/'references/pond-water.png').convert('L').resize((768,768)),np.float32)
        caustic-=cv2.GaussianBlur(caustic,(0,0),9)
        return Image.fromarray(np.uint8(np.clip(base+caustic[:,:,None]*.27,0,255)))
    if name=='array-inlay':
        # Inverse the game's isometric projection to recover the actual gilt
        # characters and the slightly off-centre altar from the approved plate.
        master=Image.open(HERE.parents[1]/'public/assets/world-v4/main-platform/main_platform_v4refine_v3_3600x1920.webp')
        source=np.asarray(master.crop((1930,1230,2430,1580)).convert('RGB')).copy()
        yy,xx=np.mgrid[:350,:500].astype(np.float32)
        mask=np.zeros(source.shape[:2],np.uint8)
        for polygon in [[(177,269),(189,268),(204,288),(199,301),(172,301),(170,286)],
                        [(255,265),(264,263),(278,281),(275,300),(243,301),(243,283)]]:
            cv2.fillPoly(mask,[np.int32(polygon)],255)
        mirrored=cv2.remap(source,506-xx,417-yy,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT)
        alpha=cv2.GaussianBlur(mask,(7,7),1.1).astype(float)[:,:,None]/255
        source=np.uint8(source*(1-alpha)+mirrored*alpha)
        axis=np.linspace(0,1,1024,dtype=np.float32)
        u,v=np.meshgrid(axis,axis)
        x=253+np.sqrt(2)*166*(u-v)
        y=208.5+np.sqrt(2)*90*(u+v-1)
        return Image.fromarray(cv2.remap(source,x.astype(np.float32),y.astype(np.float32),cv2.INTER_CUBIC,
                                         borderMode=cv2.BORDER_REFLECT))
    if name in ('east-bridge-stone','south-bridge-stone'):
        if name.startswith('east'):
            source='east_bridge_v5.webp'
            corners=[(179,36),(445,158),(309,219),(43,98)]
        else:
            source='south_bridge_v1.webp'
            corners=[(549,164),(289,288),(54,187),(324,66)]
        image=Image.open(HERE.parents[1]/'public/assets/world-v4/bridges'/source).convert('RGB')
        target=np.float32([(0,0),(895,0),(895,767),(0,767)])
        transform=cv2.getPerspectiveTransform(np.float32(corners),target)
        return Image.fromarray(cv2.warpPerspective(np.asarray(image),transform,(896,768),flags=cv2.INTER_CUBIC))
    if name=='imperial-cloudstone':
        source=Image.open(HERE.parents[1]/'public/assets/world-v4/main-platform/main_platform_v4refine_v3_3600x1920.webp').convert('RGB')
        # Both narrow blue outer fillets and the limestone shoulder are part
        # of the measured band. Stop above the gate roof that occludes it.
        pts=np.float32([(1413,677),(1548,733),(1183,932),(1048,876)])
        uv=np.float32([(0,0),(384,0),(384,1280),(0,1280)])
        src=np.asarray(source)
        result=cv2.warpPerspective(src,cv2.getPerspectiveTransform(pts,uv),(384,1280))
        return Image.fromarray(result)
    image=Image.open(HERE/'references'/(name+'.png')).convert('RGB')
    if name=='courtyard-lime':
        # Neutral lime from the original court wall, with the brushwork intact.
        rgb=np.asarray(image).astype(np.int16)+np.array([-12,-2,5],np.int16)
        return Image.fromarray(np.uint8(np.clip(rgb,0,255)))
    return image

@lru_cache(None)
def encoded(name):
    im=texture(name)
    im.thumbnail((1280,1280),Image.Resampling.LANCZOS)
    buf=BytesIO()
    im.save(buf,'JPEG',quality=93,subsampling=0)
    return buf.getvalue()
