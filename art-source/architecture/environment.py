"""Register the architecture-free painted landscape plates to the game's surveyed UV corners."""
from pathlib import Path
import json
import cv2
import numpy as np
from PIL import Image,ImageFilter

HERE=Path(__file__).resolve().parent
REPO=HERE.parents[1]
REF=HERE/'references'
DEST=REPO/'public/assets/architecture'
V4=REPO/'public/assets/world-v4'
layout=json.loads((REPO/'src/render/world-v4-layout-v15.json').read_text())
frame=layout['frame']
def uv(x,z):
    return ((frame['a']*(x-z)+frame['x0'])*frame['canvas_transform']['sx']+342,
            (frame['b']*(x+z)+frame['y0'])*frame['canvas_transform']['sy']-33+200)

def warped(file,source_size,measured,target,size,feather=False):
    src=Image.open(REF/file).convert('RGBA')
    a=np.float32(measured)*np.float32([src.width/source_size[0],src.height/source_size[1]])
    h=cv2.getPerspectiveTransform(a,np.float32(target))
    # A premultiplied warp keeps the cloud-hazed cliff edges free of color fringes.
    img=np.asarray(src).astype(np.float32)
    if feather:
        yy,xx=np.ogrid[:src.height,:src.width]
        edge=np.minimum(np.minimum(xx,src.width-1-xx),np.minimum(yy,src.height-1-yy))
        t=np.clip(edge/(src.width*.058),0,1)
        img[:,:,3] *= t*t*(3.-2.*t)
    img[:,:,:3]*=img[:,:,3:]/255.
    raw=cv2.warpPerspective(img,h,size,flags=cv2.INTER_CUBIC,
                            borderMode=cv2.BORDER_CONSTANT)
    raw[:,:,:3]*=255/np.maximum(raw[:,:,3:],1)
    return Image.fromarray(np.uint8(np.clip(raw,0,255)),'RGBA')

def restored_main():
    original=Image.open(V4/'main-platform/main_platform_v4refine_v3_3600x1920.webp').convert('RGB')
    clean=Image.open(REF/'main-clean-detail.png').convert('RGB').resize(original.size,Image.Resampling.LANCZOS)
    # Coordinate system is one third of the 3600 x 1920 art master. Keep the
    # original stone, pine canopies, crags, mist and shadow values wherever built
    # objects do not need removal. Corresponding distant landmarks register to
    # within roughly two pixels on this 1200-wide drafting plate.
    # Replace the occupied plateau continuously. Small per-object alpha mattes
    # slice through pine crowns, parapets and roof shadows at oblique angles.
    outline=[(20,301),(30,253),(386,101),(431,89),(432,53),(453,33),
             (509,30),(530,-20),(643,-20),(659,22),(708,18),(715,73),
             (771,89),(806,106),(809,57),(865,53),(870,121),(904,142),
             (969,159),(1022,217),(1046,261),(1110,289),(1179,322),
             (1201,349),(1198,380),(1115,427),(1035,469),(878,544),
             (750,608),(719,607),(600,556),(458,497),(393,439),
             (358,438),(260,474),(130,493),(101,477),(86,433),
             (175,389),(209,378),(124,349),(30,315)]
    def matte(polygons,blur):
        alpha=np.zeros((original.height,original.width),np.uint8)
        for polygon in polygons:
            cv2.fillPoly(alpha,[np.int32(polygon)*3],255)
        return Image.fromarray(cv2.GaussianBlur(alpha,(0,0),blur*3))
    environment=Image.composite(clean,original,matte([outline],3.8))
    # Retain the original naturally broken stone, warm sunlight and local
    # gardens in areas well away from the removed architecture and shadows.
    restored=[
        [(317,210),(386,167),(386,191),(433,211),(349,263),(333,271),(320,259),(325,249),(298,238)],
        [(822,433),(807,418),(829,394),(866,365),(880,359),(900,362),(925,345),(949,337),
         (984,338),(1003,350),(1003,376),(977,393),(921,425),(868,448)],
        [(938,175),(964,151),(1002,165),(1017,200),(1038,220),(1065,222),
         (1081,254),(1088,281),(1073,297),(1032,308),(1021,289),(1020,267),(1007,246),(990,221)]]
    return Image.composite(original,environment,matte(restored,4.8)).convert('RGBA')


def build():
    old=Image.open(V4/'background/background_world_v2_4997x2320.webp').convert('RGBA')
    dest=old.copy()
    dest.alpha_composite(restored_main(),(342,200))
    for name,offset,oldsize,view,points in [
        ('east',(3580,1203),(1268,1298),(480,480),[(227,76),(453,158),(229,265),(10,160)]),
        ('south',(188,1302),(1460,1277),(550,480),[(173,25),(538,205),(383,290),(7,103)])]:
        x0,x1,z0,z1=layout[name+'_platform']['top_uv']
        target=[uv(x,z) for x,z in [(x0,z0),(x1,z0),(x1,z1),(x0,z1)]]
        piece=warped(name+'-clean.png',view,points,target,old.size)
        dest.alpha_composite(piece)
    dest.convert('RGB').save(DEST/'environment.webp','WEBP',quality=91,method=5)
    Image.open(REF/'finishes.png').convert('RGB').resize((2048,1024),Image.Resampling.LANCZOS).save(DEST/'finishes.webp','WEBP',quality=91,method=5)

if __name__=='__main__':
    build()
