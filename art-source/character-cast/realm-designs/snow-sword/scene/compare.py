import json,sys
from pathlib import Path
import os
import platform
from PIL import Image,ImageDraw,ImageFont,ImageChops
scratch,frames,out=map(Path,sys.argv[1:4])
trace=json.loads((scratch/'trace.json').read_text())
font=ImageFont.truetype(os.getenv('CJK_FONT') or ('STHeiti Medium.ttc' if platform.system() == 'Darwin' else 'NotoSansCJK-Regular.ttc'),29)
n=0
paired_differences = {}
for key,items in trace.items():
    boxes=[]
    for i,state in enumerate(items):
        a,b=(Image.open(scratch/(v+'-'+key)/f'{i:03}.jpg') for v in ('base','snow'))
        bbox=ImageChops.difference(a,b).getbbox()
        if bbox:
            x,y=state['foot']['x'],state['foot']['y']
            if bbox[0]<x-96 or bbox[1]<y-98 or bbox[2]>x+96 or bbox[3]>y+48:
                raise ValueError(f'Scene desynchronization on {key} frame {i}: {bbox}')
        boxes.append(bbox)
    if '--test' not in sys.argv[4:] and sum(bool(b) for b in boxes)<len(boxes)//2:
        raise ValueError(f'Too few visible outfit differences on {key}')
    paired_differences[key]=boxes
(out/'comparison-verification.json').write_text(json.dumps(paired_differences))
for magnification in (1,2):
    for key,items in trace.items():
        for i,state in enumerate(items):
            pair=Image.new('RGB',(2560,768),'#202825')
            pen=ImageDraw.Draw(pair)
            for j,(v,name) in enumerate([('base','练气'),('snow','金丹')]):
                src=Image.open(scratch/(v+'-'+key)/f'{i:03}.jpg')
                if magnification==2:
                    x,y=state['foot']['x'],state['foot']['y']
                    x=min(max(0,round(x)-320),src.width-640)
                    y=min(max(0,round(y)-228),src.height-360)
                    src=src.crop((x,y,x+640,y+360)).resize((1280,720),Image.Resampling.LANCZOS)
                pair.paste(src,(1280*j,48))
                place='引仙石阶' if key=='stairs' else '入竹桥'
                view='游戏原始画面  1×' if magnification==1 else '同帧局部放大  2×'
                pen.text((1280*j+24,3),f'{name}    {place}    {view}',font=font,fill='#f0eee3')
            pair.save(frames/f'{n:03}.jpg',quality=94)
            if i==16:
                pair.save(out/f'{key}-{magnification}x-comparison.jpg',quality=96)
            n+=1
