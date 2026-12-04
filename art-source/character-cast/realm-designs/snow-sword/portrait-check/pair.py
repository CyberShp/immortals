import os
import platform
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path

root=Path(__file__).resolve().parent
font=ImageFont.truetype(os.getenv('CJK_FONT') or ('STHeiti Medium.ttc' if platform.system() == 'Darwin' else 'NotoSansCJK-Regular.ttc'),23)
import sys
side = 'side' in sys.argv
full = 'full' in sys.argv
names = ['qi-side.png','gold-side.png','qi-left.png','gold-left.png','qi-back.png','gold-back.png'] if side else ['qi.png','gold.png']
labels = ['练气 · 右侧','金丹 · 右侧','练气 · 左侧','金丹 · 左侧','练气 · 背','金丹 · 背'] if side else ['练气','金丹']
if full:
    names = ['qi-full.png','gold-full.png']
if full:
    bottoms=[Image.open(root/name).getchannel('A').point(lambda p:255 if p>128 else 0).getbbox()[3] for name in names]
    baseline=max(bottoms)
views=[]
for path in names:
    frame=Image.open(root/path).convert('RGBA')
    w,h=frame.size
    base=Image.new('RGB',(w,h))
    draw=ImageDraw.Draw(base)
    for y in range(h):
        t=y/h
        draw.line((0,y,w,y),fill=tuple(round(a*(1-t)+b*t) for a,b in zip((56,66,74),(85,94,97))))
    offset=(0,baseline-bottoms[len(views)]) if full else (0,0)
    base.paste(frame,offset,mask=frame.getchannel('A'))
    views.append(base)
pair=Image.new('RGB',(len(views)*w+(len(views)-1)*3,h+50),(242,240,235))
draw=ImageDraw.Draw(pair)
for i,(view,label) in enumerate(zip(views,labels)):
    x=i*(w+3)
    pair.paste(view,(x,0))
    draw.text((x+w/2,h+25),label,font=font,anchor='mm',fill=(37,43,48))
pair.save(root/('雪后剑坪-侧背接缝.png' if side else '雪后剑坪-正面全身.png' if full else '雪后剑坪-同机位胸像.png'))
