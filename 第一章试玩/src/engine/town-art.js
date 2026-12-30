import { INNER_SCALE as S, SCALE } from './region-roads.js';
import { foreground, drawSteps, light, pool } from './region-art.js';
import { frame } from './region-camera.js';
import { neighbourhoods, addedSites } from './town.js';
import { drawExits } from './exit-art.js';
import { drawCoreDoors } from './core-doors.js';
import { drawRidgeSteps } from './ridge.js';
import { drawSluiceBridge } from './sluice.js';
import { freight } from './town-trade.js';
import { waterActors, contract, market, barter } from './town-watch.js';

// Reopening a tour must reuse the same texture. Only the two gate states
// for this painting affect the rendered backdrop.
const backgrounds = new WeakMap();
const foregrounds = new WeakMap();
export function withGateways(img, area, access) {
  if (area === 'west') return img;
  const key = addedSites[area].map(p=>access[p.id].kind).join('/');
  if (!backgrounds.has(img)) backgrounds.set(img,new Map());
  const variants = backgrounds.get(img);
  if (variants.has(key)) return variants.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img,0,0);
  if (area === 'ridge') drawRidgeSteps(ctx,img);
  else if (area === 'sluice') drawSluiceBridge(ctx);
  else drawExits(ctx, area, 0, access);
  if (area === 'city' || area === 'inner') drawCoreDoors(ctx,area);
  neighbourhoods[area]?.drawDoors?.(ctx,img);
  variants.set(key,canvas);
  return canvas;
}

export function townArt(area, img, life, packSheet) {
  const place = neighbourhoods[area];
  const watchLights=[];
  const views = new Map(place.sites.map(p => [p.id,p.shot]));
  if (!foregrounds.has(img)) {
    foregrounds.set(img,place.fronts.map(args => {
      const clip = foreground(img,...args);
      return {
        ...clip, x:clip.x*2, y:clip.y*2, s:S, pixelZoom:true,
        covers: hero => clip.covers({ x:hero.x/2,y:hero.y/2 }),
      };
    }));
  }
  return {
    figureScale: .78,
    backdrop: {
      img, u:0, v:0, w:img.width, h:img.height, x:0, y:0,
      pixelZoom:true, s:2560/img.width, crisp:false,
    },
    foregrounds: foregrounds.get(img),
    residents() {
      const sprites = [];
      watchLights.length=0;
      const draw=(role,x,y,size,facing,t,walking)=>{
        if(this.slot==='night' && role==='lantern')
          watchLights.push([x+facing*6,y-8+(walking?Math.sin(t*12):0)]);
        life.person(sprites,role,x,y,size,facing,t,walking);
      };
      place.populate(draw,this.clock,this.slot,this.fog,this.tour);
      if(this.tour){
        freight(sprites,life,this,area,S,packSheet);
        if(area==='sluice')waterActors(draw,this);
      }
      return sprites;
    },
    view() {
      if (this.watchGate || (this.activity?.id==='sluice-gate' && (this.fog || this.releaseAge!=null))) {
        // The upper wheel, water and waiting crowd must fit in one view.
        return frame(area,{x:618*S,y:388*S},1,.5);
      }
      if (!this.activity) return null;
      const [x,y,zoom] = views.get(this.activity.id);
      return frame(area,{x:x*S,y:y*S},zoom,.5);
    },
    paint(ctx) {
      const { clock,hero,slot,activity,fog,end } = this;
      ctx.save();
      ctx.scale(S,S);
      light(ctx,slot,clock,{ x:hero.x/2, y:hero.y/2 },place.lamps);
      for (const [x,y] of watchLights) {
        ctx.save();
        ctx.globalCompositeOperation='destination-out';
        pool(ctx,x,y,26,'#ffffff',.86,22);
        ctx.globalCompositeOperation='source-over';
        pool(ctx,x,y,21,'#ff9d36',.68,18);
        ctx.fillStyle='#8c361b';ctx.fillRect(x-2,y-4,5,8);
        ctx.fillStyle='#ffe55c';ctx.fillRect(x-1,y-2,3,5);
        ctx.fillStyle='#ffffc4';ctx.fillRect(x,y-1,1,3);
        ctx.restore();
      }
      ctx.save();
      place.paint(ctx,life,clock,slot,fog,activity?.id,this.releaseAge,this.tour);
      if (this.tour && area==='north') market(ctx,life,this);
      if (this.tour && area==='sluice') contract(ctx,this);
      ctx.restore();
      if (fog && area==='port') riverMist(ctx,clock,slot);
      ctx.restore();
      if (!activity) drawSteps(ctx,hero,end,clock);
    },
  };
}

function riverMist(ctx,t,slot) {
  const colour=slot==='night'?'#90b2d4':'#eff7ff';
  for(let i=0;i<24;i++){
    const x=(i*451+t*(12+i%5))%2260 - 300;
    pool(ctx,x,818+(i*39)%128+Math.sin(i+t*.73)*8,285,colour,.46,68+i%4*13);
  }
}

function quarantineFlag(ctx,x,y,t) {
  ctx.save();
  ctx.translate(x,y);
  ctx.fillStyle='#3c2416';ctx.fillRect(-2,-61,4,61);
  ctx.fillStyle='#ffd080';ctx.fillRect(-1,-60,1,59);
  for(let i=0;i<37;i++){
    const y0=-58+Math.round(Math.sin(i*.17-t*3)*i*.1);
    const h=i<24?23:23-(i-24)*.88;
    ctx.fillStyle='#95391b';ctx.fillRect(i,y0,1,h);
    ctx.fillStyle='#ffcf31';ctx.fillRect(i,y0+2,1,h-4);
    const radius=8-Math.abs(i-15);
    if(radius>0){
      ctx.fillStyle='#b72f20';ctx.fillRect(i,y0+11-radius,1,radius*2);
    }
  }
  ctx.restore();
}

// The landing is closed for freight during the demonstration. Story
// access and game clocks never change with this purely visual weather.
export function waterfront(art, area, life) {
  const base=art.paint;
  art.paint=function(ctx) {
    base.call(this,ctx);
    const {clock:t,slot,fog}=this;
    if(this.tour && area==='inner' && slot==='night') {
      ctx.save();
      ctx.scale(S,S);
      barter(ctx,life,t);
      ctx.restore();
    }
    if (!fog) return;
    const scale=area==='inner'?S:SCALE;
    ctx.save();
    ctx.scale(scale,scale);
    riverMist(ctx,t,slot);
    if(area==='city') {
      quarantineFlag(ctx,398,794,t);
      life.person(ctx,'woman',92,424,1.57,1,t);
      life.person(ctx,'merchant',131,428,1.52,-1,t);
      // A raised gangway and its two cross battens on the red-sailed ferry.
      ctx.translate(395,815);
      ctx.rotate(-.13);
      ctx.fillStyle='#542f1d';ctx.fillRect(-14,-35,28,37);
      for(let i=0;i<4;i++){
        ctx.fillStyle=i%2?'#ae7040':'#ce9054';ctx.fillRect(-13+i*6.5,-33,5.5,32);
      }
      ctx.fillStyle='#72462b';ctx.fillRect(-14,-28,28,4);ctx.fillRect(-14,-10,28,4);
    } else if(area==='inner') {
      quarantineFlag(ctx,1232,818,t);
      life.person(ctx,'porter',1164,817,1,1,t);
      life.person(ctx,'merchant',1197,814,1,-1,t);
    } else quarantineFlag(ctx,1068,753,t);
    ctx.restore();
  };
  return art;
}
