// One convoy clock for the entire tour. Each consignment has one position,
// including while its owner is outside the player's current district.
// Footprints in native coordinates, measured on the two working trade roads.
const consignments = [
  ['ore',38,[
    ['port',[[358,748],[387,711],[455,705],[444,658],[298,523],[324,449],[340,444],
      [1113,381],[1139,334],[1139,329],[1092,303],[1061,261],[1061,246],[1092,219],[1093,188]]],
    ['ridge',[[78,272],[204,324],[1035,350],[1583,350],[1646,286]]],
    ['heights',[[170,40],[162,157],[152,183],[162,199],[230,214],[620,222],[773,225],
      [779,225],[852,596],[852,622],[136,622],[78,590],[89,580],[92,579]]],
  ]],
  ['herbs',31,[
    ['heights',[[1161,485],[1270,517],[1338,528],[1332,632],[1285,648],[1306,820],[1309,823]]],
    ['north',[[1264,100],[1359,428],[1338,585],[1296,601],[1061,622],[1058,462]]],
  ]],
];

function itinerary([kind,speed,sections]) {
  const legs=[];
  let elapsed=0;
  for(const [area,points] of sections) {
    let dir=1;
    const leg=([x,y],[u,v],duration)=>{
      if(Math.abs(u-x)>3)dir=Math.sign(u-x);
      legs.push({area,x,y,dx:u-x,dy:v-y,dir,start:elapsed,end:elapsed+duration});
      elapsed+=duration;
    };
    leg(points[0],points[0],area===sections[0][0]?5:1);
    for(let i=1;i<points.length;i++) {
      const [x,y]=points[i-1], [u,v]=points[i];
      leg(points[i-1],points[i],Math.hypot(u-x,v-y)/speed);
    }
    leg(points.at(-1),points.at(-1),area===sections.at(-1)[0]?6:1);
  }
  return {kind,legs,period:elapsed,count:kind==='ore'?4:2};
}
export const lines=consignments.map(itinerary);

export function consignmentsAt(seconds, district) {
  const loads=[];
  for(const {legs,kind,period,count} of lines) {
    for(let i=0;i<count;i++) {
      const t=(seconds+i*period/count)%period;
      const leg=legs.find(s=>t<s.end) || legs.at(-1);
      if (leg.area!==district) continue;
      const {x,y,dx,dy,start,end,dir}=leg;
      const progress=(t-start)/(end-start);
      // The mule cart belongs to the ridge road. Porters take the marked
      // load at the two boundaries, where the route changes to stone stairs.
      const vehicle=kind==='ore' && district==='ridge'?'wagon':'pole';
      loads.push({kind,vehicle,number:i+1,x:x+dx*progress,y:y+dy*progress,dir,moving:!!(dx||dy)});
    }
  }
  return loads;
}

export function facePrice(fog) {return fog?4:3;}

function plum(ctx,x,y,r) {
  ctx.fillStyle='#ae2a26';ctx.fillRect(x-r-1,y-r-1,r*2+3,r*2+3);
  ctx.fillStyle='#ffdf79';
  for(let i=0;i<5;i++){
    const a=i*Math.PI*.4;
    ctx.fillRect(x+Math.round(r*.73*Math.sin(a)),y+Math.round(r*.73*Math.cos(a)),2,2);
  }
}

// One small reusable gait strip. Harness, axle and distant hooves are
// drawn behind the pack and its plum seal, the near wheel in front.
// Reuse the blue-saddled pack animal at the ridge inn, keeping the
// station rail outside the silhouette. Hooves rotate about the hocks.
function packAnimal(c,sheet,step,bounce) {
  c.save();
  c.translate(14,bounce);
  c.scale(-.51,.51);
  c.translate(-498,-319);
  function piece(shape,x,y,phase){
    c.save();
    if(x!=null){
      c.translate(x,y);
      c.rotate(.28*Math.sin(step+phase));
      c.translate(-x,-y+Math.min(0,Math.cos(step+phase)*3));
    }
    c.clip(new Path2D(shape));
    c.drawImage(sheet,466,264,66,57,466,264,66,57);
    c.restore();
  }
  piece('M488 299L494 299 495 318 488 320 490 309Z',491,299,Math.PI);
  piece('M511 297L517 302 515 313 510 320 506 319 511 310Z',514,298,0);
  piece('M482 296L491 301 486 320H481L485 307Z',486,299,0);
  piece('M515 297L523 295 527 308 526 320H520L522 310Z',519,299,Math.PI);
  piece('M468 292L473 276 482 279 487 265 502 271 504 278 511 278 516 280Q531 281 529 305L525 300 522 305 515 302 510 301Q500 308 491 305L483 304 481 295 478 296 475 293 471 301 468 300Z');
  c.restore();
}
const bySheet=new WeakMap();
function wagonFrames(kind,sheet) {
  if(!bySheet.has(sheet))bySheet.set(sheet,new Map());
  const strips=bySheet.get(sheet);
  if (strips.has(kind)) return strips.get(kind);
  const strip=document.createElement('canvas');
  strip.width=8*64;strip.height=40;
  const c=strip.getContext('2d');
  for(let f=0;f<8;f++){
    c.save();
    c.translate(f*64+32,36);
    const step=f*Math.PI/4, bounce=(f%4===1)?-1:0;
    function block(col,x,y,w,h){c.fillStyle=col;c.fillRect(x,y,w,h);}
    const outline='#382030',wood='#92512a',gold='#ffc354';
    if(kind!=='wagon'){
      c.translate(0,bounce);
      block(outline,-16,-18,32,2);
      block('#edb45c',-15,-18,30,1);
      for(const x of [-13,13]){
        block(outline,x,-17,1,12);
        block(outline,x-5,-11,11,9);block('#bc702d',x-4,-10,9,7);
        block('#ffe48c',x-5,-10,11,2);
        for(let i=-4;i<=4;i+=2) {
          const tone=kind==='herbs'?(i%4?'#397641':'#84b52a'):(i%4?'#3b3041':'#8e9cb2');
          block(tone,x+i,-15+(i&2),2,5);
        }
        plum(c,x,-7,2);
      }
    }else{
      block(outline,-24,-12,42,3);block(wood,-23,-12,39,1);
      packAnimal(c,sheet,step,bounce);
      c.translate(0,bounce);
      block(outline,-29,-18,26,11);block(wood,-28,-17,24,9);
      for(const x of [-27,-22,-15,-10]) {
        block('#292333',x,-22,6,6);block('#66738b',x+1,-22,4,4);
        block('#b1f5de',x+1,-22,3,1);
      }
      block(gold,-29,-17,25,2);plum(c,-12,-17,4);
      c.translate(-21,-6-bounce);
      c.strokeStyle=outline;c.lineWidth=3;
      c.beginPath();c.arc(0,0,5,0,Math.PI*2);c.stroke();
      c.strokeStyle='#cb884b';c.lineWidth=1.3;c.stroke();
      c.rotate(step/2);
      for(let j=0;j<3;j++){c.rotate(Math.PI/3);block('#673824',-5,-.5,10,1);}
      block(gold,-1,-1,2,2);
    }
    c.restore();
  }
  strips.set(kind,strip);
  return strip;
}

export function freight(sprites,life,state,area,scale,sheet) {
  const t=state.tradeTime;
  for(const item of consignmentsAt(t,area)) {
    const {x,y,dir,kind,vehicle}=item;
    const walking=item.moving && !state.fog && state.slot!=='night' && !state.quiet;
    if(vehicle==='pole')life.person(sprites,'porter',x,y,1.06,dir,t,walking);
    const s=scale*(vehicle==='wagon' ? .89 : 1);
    const strip=wagonFrames(vehicle==='wagon'?'wagon':kind,sheet);
    sprites.push({img:strip, x:x*scale-32*s*dir,y:y*scale-36*s,
      footX:x*scale,footY:y*scale+.05,dir,s,u:walking?Math.floor(t*10)%8*64:0,v:0,w:64,h:40,crisp:true});
  }
}
