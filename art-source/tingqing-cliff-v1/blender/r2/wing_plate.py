"""Lay out the southeast wing detail using the four photographs of cut geometry."""
from functools import lru_cache
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root=Path(__file__).resolve().parent
work=root/'render'/'wing'
meta=json.loads((work/'wing-data.json').read_text())
page=Image.new('RGB',(2340,1660),'#f8f7f2')
draw=ImageDraw.Draw(page)
ink='#284339';body='#2c3932';muted='#56615c';rule='#c7ccc3';lead='#82968a';accent='#985139'

@lru_cache(None)
def font(size,style):
    family='Serif' if 'serif' in style else 'Sans'
    weight='Bold' if 'bold' in style else 'Regular'
    return ImageFont.truetype(f'/usr/share/fonts/opentype/noto/Noto{family}CJK-{weight}.ttc',size,index=2)
def text(x,y,s,sz,color=body,style='sans',anchor='lm'):
    draw.text((x,y),s,font=font(sz,style),fill=color,anchor=anchor)
def line(xy,color=rule,width=2):
    draw.line(xy, fill=color, width=width)
def paste(key,box,crop=True):
    frame=Image.open(work/(key+'.png')).convert('RGBA')
    if crop:
        bbox=frame.getchannel('A').getbbox()
    else:
        bbox=(0,0,frame.width,frame.height)
    im=frame.crop(bbox)
    x,y,w,h=box
    scale=min(w/im.width,h/im.height)
    dest=(round(im.width*scale),round(im.height*scale))
    im=im.convert('RGBa').resize(dest,Image.Resampling.LANCZOS).convert('RGBA')
    x+=round((w-im.width)*.5);y+=round((h-im.height)*.5)
    page.paste(im,(x,y),im)
    return lambda p:(x+(p[0]-bbox[0])*scale,y+(p[1]-bbox[1])*scale)

draw.rectangle((0,0,2340,10),fill=ink)
text(64,58,'听磬崖  ／  问衡山庭',24,muted,'bold')
text(60,134,'问衡堂 · 东南翼角',72,ink,'serif-bold')
text(2276,83,'南立面构件白模',34,ink,'bold','rm')
text(2276,139,f'R2 可行走场景  /  局部截取 {meta["members"]} 个安装件',25,muted,anchor='rm')
line((64,200,2276,200),ink)
line((1110,245,1110,1577))
text(66,266,'翼角合装',40,ink,'serif-bold')
text(66,326,'从东南侧看瓦垄沿两道坡面上扬，在戗首下方交会。',25,muted)
paste('wing-built',(78,381,985,490))
line((65,930,1054,930))
text(65,995,'角梁与扇椽',35,ink,'serif-bold')
text(65,1046,'移开上层的瓦、瓦床和望板。',24,muted)
paste('wing-frame',(80,1120,602,378))
line((714,980,714,1517))
text(754,997,'卷尾戗首',32,ink,'serif-bold')
text(754,1047,'取出戗脊末端的双翘头。',21,muted)
paste('wing-terminal',(757,1136,280,305))
text(1169,266,'同一翼角，逐层拆开',40,ink,'serif-bold')
text(1169,326,'竖向拉开六组构件，保留每件的水平安装位置。',25,muted)
project=paste('wing-stacked',(1142,385,740,1070))
labels=[
 ('crest','戗脊与卷尾','两道瓦面在脊下合角。'),
 ('tiles','瓦面与灰背','仰瓦、筒瓦和檐头瓦。'),
 ('boards','望板','沿起翘的坡面分缝。'),
 ('rafters','扇椽与连檐','两侧椽头像扇面展开。'),
 ('primary','角梁与檩木','角梁斜向伸至檐尖。'),
 ('foot','柱头与梁枋','斗、栱和檩托承接木架。'),
]
ys=(464,635,812,999,1191,1381)
for j,((group,title,detail),y) in enumerate(zip(labels,ys)):
    px,py=project(meta['targets'][group])
    elbow=1880
    line([(px,py),(elbow-68,py),(elbow+20,y),(1924,y)],lead,2)
    draw.ellipse((px-5,py-5,px+5,py+5),fill=accent,outline='#f8f7f2',width=1)
    text(1940,y-7,title,30,ink,'bold')
    text(2276,y-5,f'{meta["bands"][group]} 件',21,muted,anchor='rm')
    text(1940,y+39,detail,23,muted)
line((64,1580,2276,1580))
text(66,1620,'问衡堂南立面最东一跨   ·   沿两道断面取至檐尖，移开檐下护壁以观察角部木架',22,muted)
text(2277,1620,'Blender 4.3.2   /   原网格正交渲染',22,muted,anchor='rm')
out=root/'out'/'wing-breakdown.jpg'
out.parent.mkdir(exist_ok=True,parents=True)
page.save(out,quality=94,optimize=True)
page.thumbnail((1050,800));page.save(work/'wing-proof.jpg',quality=89)
print(out)
