"""Lay out R1/R2 Blender photographs with matched cameras and walking captions."""
import json
import subprocess
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageFilter

ROOT=Path(__file__).resolve().parent
OUT=ROOT/'out'
OUT.mkdir(exist_ok=True)
R=ROOT/'render'
N=Path('/usr/share/fonts/opentype/noto')
PAPER='#f6f3e9'; TEXT='#263c34'; GREEN='#547067'; MUTED='#64716a'; LINE='#b1bdb0'; RED='#95533d'
SERIF=N/'NotoSerifCJK-Bold.ttc';SANS=N/'NotoSansCJK-Regular.ttc';BOLD=N/'NotoSansCJK-Bold.ttc'
FONTS={}
def write(draw,x,y,text,size,fg=TEXT,font=SANS,anchor='lt'):
    key=(size,font)
    if key not in FONTS:
        FONTS[key]=ImageFont.truetype(str(font),size,index=2)
    draw.text((x,y),text,font=FONTS[key],fill=fg,anchor=anchor)

W=2152;M=60;GAP=28;CW=(W-2*M-GAP)//2;PH=round(CW*910/1500)
def prep(im,size):
    # Preserve beam edges and the relief on the tiles; reduce only chroma noise.
    if 'A' in im.getbands():
        im=Image.alpha_composite(Image.new('RGBA',im.size,'#dce0d5'),im.convert('RGBA'))
    y,cb,cr=im.convert('YCbCr').split()
    merged=Image.merge('YCbCr',(y,cb.filter(ImageFilter.MedianFilter(3)),cr.filter(ImageFilter.MedianFilter(3))))
    return merged.convert('RGB').resize(size,Image.Resampling.LANCZOS)

def photo_negative(revision,shot):
    original=R/f'{revision}-final-{shot}.png'
    if shot=='frame':return original
    clean=R/f'{revision}-clean-{shot}.png'
    if clean.is_file() and clean.stat().st_mtime_ns>=original.stat().st_mtime_ns:
        return clean
    # Block-matching denoise in two passes: a soft estimate guides the final
    # pass on the original photo. This leaves edges between individual rafters
    # and tile rows intact while suppressing grain in broad wood/shadow areas.
    strength=13 if shot=='wing' else 12
    settings=f'sigma={strength}:block=8:bstep=3:group=8:range=7:planes=7'
    filters=f'format=yuv444p,split[a][b];[a]bm3d={settings}[guide];[b][guide]bm3d={settings}:estim=final:ref=1,format=rgb24'
    subprocess.run(['ffmpeg','-y','-loglevel','error','-filter_complex_threads','4',
                    '-i',str(original),'-filter_complex',filters,'-threads','2',str(clean)],check=True)
    return clean

def photo(sheet,revision,shot,x,y,w=CW,h=PH):
    with Image.open(photo_negative(revision,shot)) as im:
        sheet.paste(prep(im,(w,h)),(x,y))

def base_sheet(title,subtitle,section,height):
    sheet=Image.new('RGB',(W,height),PAPER);d=ImageDraw.Draw(sheet)
    d.rectangle((M,40,M+38,47),fill=RED)
    write(d,M+51,28,'听磬崖  /  问衡山庭',24,GREEN,BOLD)
    write(d,W-M,28,section,24,GREEN,SANS,'rt')
    write(d,M,79,title,59,TEXT,SERIF)
    write(d,M,165,subtitle,27,MUTED)
    d.line((M,218,W-M,218),fill=GREEN,width=2)
    return sheet,d
def foot(d,y,l,r):
    d.line((M,y,W-M,y),fill=GREEN,width=2)
    write(d,M,y+16,l,20,MUTED)
    write(d,W-M,y+16,r,20,GREEN,SANS,'rt')

def comparison():
    first=290; second=first+PH+121;third=second+PH+121;strip=round(CW*540/1500);last=third+strip+79
    sheet,d=base_sheet('问衡堂南檐 · 五开间与翼角','从山台看整堂，从檐下看翼角，再拆去窗墙和屋面，对照两版南立面的梁柱。','南立面构件对照    /    R1—R2',last+79)
    x1=M;x2=M+CW+GAP
    for x,revision,caption in [(x1,'R1','原南檐'),(x2,'R2','五开间构件拼装')]:
        write(d,x,245,revision,29,RED,BOLD)
        write(d,x+69,245,caption,26,TEXT,BOLD)
        photo(sheet,revision,'exterior',x,first)
        photo(sheet,revision,'wing',x,second)
        photo(sheet,revision,'frame',x,third,CW,strip)
    write(d,M,first+PH+17,'南侧三分之四视图',34,TEXT,SERIF)
    write(d,W-M,first+PH+25,'两幅均从东南望向正门，保留山台、正脊与两端檐角。',23,MUTED,SANS,'rt')
    d.line((M,second-19,W-M,second-19),fill=LINE)
    write(d,M,second+PH+16,'东南翼角仰视',34,TEXT,SERIF)
    write(d,W-M,second+PH+24,'站在翼角斜前方向上观察转角收头、檐下梁栱与椽端。',23,MUTED,SANS,'rt')
    d.line((M,third-19,W-M,third-19),fill=LINE)
    write(d,M,third+strip+16,'南立面骨架',34,TEXT,SERIF)
    write(d,W-M,third+strip+24,'单独显示石础、檐柱、梁栱与门框，统一使用浅色材质。',23,MUTED,SANS,'rt')
    foot(d,last,'同组相机和曝光一致，翼角仰视另设柔光补足檐底。','问衡堂    /    立面对照')
    sheet.save(OUT/'wenheng-r2-comparison.jpg',quality=95,optimize=True,subsampling=0)

def mark_fork(draw,x,y):
    recorded=json.loads((R/'R2-final-cameras.json').read_text())['junction']['route_targets']
    for id,label,mark in [('turn','左转 · 问衡堂',(.17,.24)),('bridge','直行 · 修竹院',(.75,.26))]:
        a,b=recorded[id]
        # Thin, high-contrast leaders attach directly to one stair and one bridge surface.
        target=(round(x+CW*a),round(y+PH*b))
        lx=round(x+CW*mark[0]); ly=round(y+PH*mark[1])
        if not (x+2<target[0]<x+CW-2 and y+2<target[1]<y+PH-2):
            raise ValueError('Fork annotation outside final photograph')
        rad=3;line=[(lx,ly+22),(lx,ly+46),(target[0],target[1])]
        draw.line(line,fill=PAPER,width=6,joint='curve');draw.line(line,fill=GREEN,width=2,joint='curve')
        draw.ellipse((target[0]-rad,target[1]-rad,target[0]+rad,target[1]+rad),fill=PAPER,outline=GREEN,width=2)
        box=(lx-93,ly-17,lx+93,ly+21)
        draw.rounded_rectangle(box,radius=3,fill=PAPER,outline='#a2b0a0')
        write(draw,lx,ly+2,label,23,TEXT,BOLD,'mm')


def walk():
    y1=297;y2=y1+PH+158;last=y2+PH+93
    sheet,d=base_sheet('从入竹桥头走到问衡堂南门','四张照片沿同一条上堂路拍摄，镜头距每个落脚点的实际地面 1.60 米。','南门进入路线    /    R2',last+72)
    x1=M;x2=M+CW+GAP
    panels=[
        (x1,y1,'junction','01','同坪分路','看向东桥，左手是沿堂侧上山的石阶，直行过桥进修竹院。'),
        (x2,y1,'far-up','02','左转看堂','在同一落脚点向左转，问衡堂南檐出现在弯阶上方。'),
        (x1,y2,'climb','03','绕过弯阶','登上转折处后，正门、堂前圆台与柱列逐渐展开。'),
        (x2,y2,'under','04','从圆台抬头','到达南门前圆台，近距离看抱框、柱头与檐下构件。')]
    for x,y,shot,num,title,desc in panels:
        write(d,x,y-50,num,30,RED,BOLD)
        write(d,x+59,y-55,title,33,TEXT,SERIF)
        photo(sheet,'R2',shot,x,y)
        if shot=='junction':mark_fork(d,x,y)
        write(d,x,y+PH+16,desc,23,MUTED)
    foot(d,last,'镜头均位于实际场景中，沿途的栏杆、桥面和地形保留。','问衡堂    /    桥头至南正门')
    sheet.save(OUT/'wenheng-r2-walk.jpg',quality=95,optimize=True,subsampling=0)

if __name__=='__main__':
    comparison()
    walk()
