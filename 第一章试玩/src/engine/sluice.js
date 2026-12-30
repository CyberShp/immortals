import { pool } from './region-art.js';

// Pixel positions on the 1672 × 941 picture. The marker and the soles
// are independent, particularly in front of a weir or a high stone wall.
function spot(key,name,x,y,u,v,w,h,verb,detail,dest) {
  return { id:'sluice-'+key,name,x,y,u,v,w,h,verb,detail,
    ...(typeof dest==='string' ? {link:dest} : {shot:dest}) };
}
const sites=[
  spot('gate','分脉总闸',801,276,803,166,173,144,'看闸','铜轮下三道泉水，正往江边去。',[801,300,1.45]),
  spot('family','世家暗涵',524,455,337,335,169,109,'看分水','石涵下的水往老宅田里去。',[352,349,1.63]),
  spot('tokens','候闸契墙',363,556,359,488,152,105,'看换签','值守人收了旧签，递出一枚铜牌。',[363,506,2.04]),
  spot('lodge','悬铃租坊',1234,390,1269,263,195,143,'听铃','门口的铃响了，轮到楼上那一间。',[1249,323,1.59]),
  spot('market','散修小市',431,678,466,617,150,72,'赶集','摊主掀开竹篓，脚夫停下了担子。',[417,632,1.69]),
  spot('plots','灵田石埂',411,798,554,791,160,86,'看灌田','两层药畦之间，清水漫过石埂。',[573,791,1.68]),
  spot('south','南渠下桥',805,671,830,710,135,58,'听水','水从桥洞下泻，远处传来船铃。',[815,746,1.65]),
  spot('north','北郭东街',32,484,48,476,90,72,'去北郭','沿石街往西，能听见戏台锣鼓。','north-sluice'),
  spot('heights','上坊泉径',116,29,116,70,83,102,'去上坊','顺峡边石阶上行，泉院在坡顶。','heights-sluice'),
  spot('city','书院外坡',1243,911,1234,783,99,93,'去东城','下坡转过书院外墙，便是东城。','city-sluice'),
];

function roads({road,rect}) {
  // Upstream and downstream bank roads connect independently. Joining
  // them across water is allowed only on the two curved bridge decks.
  rect(14,462,130,513);
  road(15,40,472,160,471,222,463,241,462);
  road(15,44,470,52,419,54,342,64,305,50,253,56,197,88,125,100,63,126,8);
  road(23,67,491,68,596,89,645,174,685,307,680,450,684,563,673,626,704);
  rect(217,670,524,700);
  rect(531,674,605,704);
  // Mid-market stair goes between the baskets and the herb stall.
  road(10,359,679,362,631,361,569,363,557);
  rect(297,552,427,566);
  road(15,593,676,588,646,622,618,601,550,585,503,586,461,607,419);
  rect(559,457,650,502);
  rect(591,437,645,462);
  rect(522,446,595,468);
  road(12,529,454,545,474,582,481);
  road(14,459,685,440,743,411,797,395,858);
  road(11,330,684,312,713,267,725);
  // The western compound has a dry side gate high above the culvert.
  // The arch on the water line never doubles as a foot passage.
  road(9,62,216,112,217,185,218,228,208,255,217,321,194,327,178);
  road(8,319,194,423,195,456,218,482,220);
  // Keep the flowering tree beyond the two end piers solid.
  rect(293,552,434,570);
  road(9,75,622,157,656,240,671);
  road(10,550,674,558,654,588,644);
  // Two lower landings have separate stair flights to the market.
  road(8,182,684,179,722,179,827,148,861,77,861);
  road(7,178,827,204,831,248,831);
  road(8,397,849,384,891,359,928,301,932);
  // The gateside paths climb both stairs. The wheel, rail and dragon
  // mouths stay solid, with a thin traversable landing behind the rail.
  road(18,604,448,617,381,642,273);
  rect(636,269,683,281);
  rect(659,273,953,284);
  rect(757,269,843,283);
  road(17,949,277,970,349,993,417,1012,460);
  rect(953,448,1060,491);
  rect(1012,475,1131,542);
  // Each abutment has an open turning area between the four lanterns.
  road(13,600,483,655,493,733,476,803,469,871,474,951,491,1004,488);
  road(12,594,510,658,503,734,488,802,482,875,488,941,507,1015,502);
  rect(573,489,617,528);
  rect(1009,486,1057,525);
  road(17,560,697,628,700,715,681,800,670,879,675,967,697,1080,696);
  rect(527,685,572,714);
  rect(1059,677,1154,707);
  // Past the lodgings the public lane bends around the stalls and
  // splits at the top of the stairs. The plank bridge ends at the door.
  road(16,1015,454,1062,467,1127,492,1172,479,1200,459,1346,453,1430,438,1517,417,1541,381);
  road(10,1180,478,1180,390,1250,389,1353,394);
  road(8,1333,390,1364,386,1392,367,1448,362);
  // Rear terrace, split off before the high bridge to the lodging.
  road(8,1510,193,1435,181,1331,178,1210,176,1239,105,1262,104);
  road(8,1497,177,1493,104,1519,97);
  road(8,1539,254,1583,251,1611,246);
  rect(1144,384,1242,399);
  road(11,1530,401,1542,359,1522,306,1549,244,1541,215,1506,186,1475,179);
  road(19,1089,512,1127,568,1151,626,1192,687,1218,720);
  road(16,1097,693,1197,692,1305,689,1379,687,1465,679,1513,653);
  road(11,1513,654,1486,601,1470,560);
  road(8,1416,444,1407,515,1407,560,1338,559);
  road(8,1470,560,1516,554,1593,556,1651,555);
  road(8,1511,652,1528,680,1600,691,1641,690);
  road(9,1135,693,1125,667,1040,664,990,669);
  road(31,1213,698,1227,775,1235,849,1246,931);
  rect(1203,895,1280,930);
  road(9,1241,831,1377,831,1436,840,1490,849,1533,860,1605,867);
}

const lamps = [
  [7,407],[96,405],[152,490],[269,514],[462,514],[544,435],[576,353],[655,355],
  [704,202],[897,202],[947,357],[1029,352],[670,437],[950,438],[634,498],[988,498],
  [627,645],[978,645],[590,709],[1040,707],[474,701],[1106,627],[1166,692],[1284,697],
  [1172,869],[1313,869],[1162,266],[1364,267],[1468,298],[689,585],[920,584],
];
const fronts=[
  [634,490,357,59,'M634 515 L693 511 Q803 468 915 514 L989 522 L989 535 L909 532 Q804 489 705 529 L634 535Z',518],
  [581,683,468,66,'M588 717 L641 716 Q804 657 972 715 L1048 715 L1048 736 L966 734 Q808 689 647 739 L586 742Z',720],
  [116,517,58,120,'M122 575 L155 542 L172 553 L154 605 L145 628 L125 616Z',609],
  [496,455,96,119,'M504 482 Q543 446 581 505 L578 533 L552 550 L533 543 L518 516Z',535],
  [652,225,296,66,'M663 257 H949 V268 H661Z',271],
  [177,134,93,127,'M185 182H247L233 204L221 222L239 243L223 253L192 245L201 222Z',251],
  [142,809,211,63,'M142 855L182 830H309L353 855V872H142Z',863],
  [1471,115,100,63,'M1471 118L1568 124V154L1471 158Z',155],
];

// Reuse the local courses of flagstone, covered stairs and blue lintel.
// Keep the face of the contract wall and the running water intact.
function drawDoors(ctx, sheet) {
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  function landing(x,y,w,h) {
    ctx.save();
    ctx.translate(x,y);
    ctx.fillStyle='#341b2e86';
    ctx.fillRect(0,h+9,w,5);
    for (let i=0;i<w;i+=57) {
      const n=Math.min(w-i,57);
      ctx.drawImage(sheet,1199,745,n,19,i,0,n,h);
      ctx.drawImage(sheet,287,550,n,24,i,h-3,n,16);
    }
    for(const xx of [3,w-10])ctx.drawImage(sheet,451,544,22,22,xx,h-10,9,22);
    ctx.fillStyle='#5f354337';ctx.fillRect(0,0,w,h-3);
    ctx.restore();
  }
  function flight(x,y,w,h) {
    for(let i=0;i<h;i+=36) {
      const len=Math.min(36,h-i);
      ctx.drawImage(sheet,37,361,28,len,x,y+i,w,len);
      for(const side of [x-3,x+w])ctx.drawImage(sheet,22,361,7,len,side,y+i,4,len);
    }
  }
  // The old lamp stood on the only tread. Keep the two lamps at the wall.
  flight(349,566,32,95);
  // West estate and its small door at the bend of the hillside stairs.
  landing(80,208,103,20);
  landing(359,186,88,19);
  for (const x of [106,143]) ctx.drawImage(sheet,286,266,12,47,x,185,10,49);
  ctx.save();
  ctx.clip(new Path2D('M91 175Q104 182 111 164H147Q152 180 167 174L159 191H101Z'));
  ctx.drawImage(sheet,264,203,156,52,90,163,78,29);
  ctx.restore();
  flight(163,711,32,109);
  landing(140,818,79,19);
  landing(341,917,34,18);
  // Cut stairs at the terrace edges before connecting the alleys.
  landing(1360,170,119,20);
  flight(1480,95,26,78);
  ctx.drawImage(sheet,1467,119,103,38,1467,119,103,38);
  landing(1550,239,66,16);
  ctx.drawImage(sheet,1201,765,64,19,1273,820,64,19);
  ctx.drawImage(sheet,1201,791,41,18,1336,820,41,19);
  ctx.drawImage(sheet,1296,781,15,35,1269,783,15,37);
  landing(1499,545,173,17);
  landing(1329,552,92,16);
  ctx.save();
  ctx.clip(new Path2D('M1291 862L1319 854 1324 841 1346 836 1363 840 1365 854 1380 856V888H1291Z'));
  ctx.drawImage(sheet,0,0);
  ctx.restore();
  ctx.restore();
}

// Narrow footbridge at the boarding house, distinct from the two broad
// stone crossings on the south canal. This is drawn into the cached base.
export function drawSluiceBridge(ctx) {
  ctx.save();
  ctx.translate(1180,400);
  ctx.fillStyle='#40231d';ctx.fillRect(-17,-1,34,45);
  for(let i=0;i<9;i++){
    ctx.fillStyle=i%2?'#b57945':'#cb8c56';ctx.fillRect(-15,i*5,30,4);
    ctx.fillStyle='#f5c784';ctx.fillRect(-15,i*5,29,1);
  }
  for(const side of [-17,14]){
    ctx.fillStyle='#522620';ctx.fillRect(side,-12,4,51);
    ctx.fillStyle='#ce7035';ctx.fillRect(side,-12,2,51);
    for(const y of [0,22,44]){
      ctx.fillStyle='#402320';ctx.fillRect(side-1,y-15,6,16);
      ctx.fillStyle='#f9b854';ctx.fillRect(side,y-14,4,3);
    }
  }
  ctx.restore();
}

function populate(draw,t,slot,fog,tour) {
  const night = slot==='night';
  const person = (role,x,y,dir=1,phase=0,walk=false) => draw(role,x,y,1,dir,t+phase,walk);
  const shuttle = (role,x1,x2,y,phase) => {
    const span=x2-x1, d=((t+phase)*26)%(span*2+96), back=d>span+48;
    const run=d-(back?span+48:0), x=Math.min(span,run);
    person(role,back?x2-x:x1+x,y,back?-1:1,phase,run<span);
  };
  person('guard',694,278,1);
  person('elder',867,277,-1,1);
  person('lantern',1012,453,-1,3);
  if(!tour) {
    person('merchant',335,556,1,1.4);
    person('woman',386,559,-1,2);
  }
  person('elder',1221,393,1,3);
  if (fog) {
    person('woman',1201,395,1,1);
    person('guard',569,471,1,2);
    person('porter',1148,642,1,4);
  }
  if(night) {
    shuttle('lantern',169,504,684,0);
    person('lantern',999,690,-1,1.2);
    return;
  }
  person('merchant',202,671,1,0.4);
  person('woman',245,677,-1,2.4);
  person('merchant',494,676,-1,1.8);
  person('elder',398,677,1,1.6);
  person('child',282,685,1);
  person('merchant',1303,689,-1,.6);
  person('woman',1274,685,1,2.4);
  person('woman',1286,391,-1,.5);
  person('elder',104,479,1,1.7);
  shuttle('porter',138,332,692,3);
  shuttle('woman',386,525,694,1);
  shuttle('porter',1144,1382,698,5);
  shuttle('merchant',91,210,471,2);
  // Follow the crest of the lower bridge, in two directions.
  const k=(t*32)%792, x=610+Math.min(k,792-k);
  person('porter',x,673+Math.min(26,Math.abs(806-x)*.153),k<396?1:-1,1,true);
  // A keeper sweeps the upper spillway from the west landing.
  person('porter',630,451,-1,4);
}

// Mask only the wet surfaces. The stone railings and both bridge decks
// remain dry at every phase, including the leading edge of the flood.
const reaches = [
  [0,'M694 417 L912 416 L919 457 Q804 420 689 457Z'],
  [.55,'M741 536 Q805 500 873 536 L870 558 L850 563 L849 586 H757 L756 563 L740 556Z'],
  [.98,'M709 611 L751 593 L859 593 L902 612 L904 642 Q807 614 709 641Z'],
  [1.39,'M737 751 Q801 711 879 750 L874 777 L845 782 L846 813 L774 812 L770 784 L734 775Z'],
  [1.8,'M744 813 L866 815 L843 841 L862 873 L902 887 L922 941 L707 941 L737 893 L722 855Z'],
];
const wet = new Map();
const clamp = n=>Math.max(0,Math.min(1,n));
function paint(ctx,life,t,slot,fog,id,releaseAge,tour) {
  const age = fog ? -1 : releaseAge ?? 9;
  const open = clamp(age/1.05);
  ctx.save();
  for (const [lag,d] of reaches) {
    if(!wet.has(d)) wet.set(d,new Path2D(d));
    ctx.save();
    ctx.clip(wet.get(d));
    const bloom=age-lag, f=clamp((bloom-.25)/.8);
    ctx.fillStyle='rgba(29,52,62,'+(.73*(1-f))+')';
    ctx.fillRect(663,415,267,530);
    if (f>0 && bloom<1.6) {
      ctx.fillStyle='rgba(153,255,248,'+(.6*Math.sin(f*Math.PI))+')';
      ctx.fillRect(663,415,267,530);
    }
    ctx.restore();
  }
  // Brass shutters slide up into the dragon mouths. A blue-white surge
  // spreads over the first basin and runs through successive spillways.
  for(const [x,y] of [[722,339],[804,337],[884,339]]) {
    const h=Math.round((1-open)*76);
    if(h){
      ctx.save();ctx.beginPath();ctx.rect(x-15,y,30,h+4);ctx.clip();
      ctx.fillStyle='#392a26';ctx.fillRect(x-15,y,30,h+4);
      for(let j=-1;j<2;j++){
        const u=x+8*j;
        ctx.fillStyle='#794227';ctx.fillRect(u-4,y,7,h);
        ctx.fillStyle='#b97835';ctx.fillRect(u-3,y,3,h);
        ctx.fillStyle='#d5954f';ctx.fillRect(u-3,y,1,h);
      }
      for(const side of [-14,11]) {
        ctx.fillStyle='#b68242';ctx.fillRect(x+side,y,3,h);
        ctx.fillStyle='#fddc76';ctx.fillRect(x+side+1,y,1,h);
      }
      for(const row of [y+h-5,y+h-38,y+h-67]) {
        ctx.fillStyle='#402523';ctx.fillRect(x-15,row-3,30,8);
        ctx.fillStyle='#bc7537';ctx.fillRect(x-14,row-2,28,5);
        ctx.fillStyle='#ffe097';ctx.fillRect(x-14,row-2,28,1);
        for(const side of [-11,9])ctx.fillRect(x+side,row,2,2);
      }
      ctx.save();ctx.translate(x,y+h-38);ctx.rotate(Math.PI/4);
      for(const [r,c] of [[8,'#392127'],[7,'#f3bd55'],[5,'#196466'],[2,'#82ede9']]){
        ctx.fillStyle=c;ctx.fillRect(-r,-r,r*2,r*2);
      }
      ctx.restore();
      ctx.fillStyle='#392019aa';ctx.fillRect(x-15,y,30,5);
      ctx.restore();
      pool(ctx,x,420,33,'#213f48',.68,14);
    }
    if(open>0) {
      pool(ctx,x,428,35,'#65ffef',.4*open,14);
      for(let j=0;j<12;j++){
        const p=(t*1.75+j*.27)%1;
        const yy=y+p*82;
        if(yy<y+h) continue;
        ctx.fillStyle=j%2?'#e3fffc':'#89ffee';
        ctx.globalAlpha=.78*Math.sin(p*3.14);
        ctx.fillRect(x-7+j*7%14,yy,1.65,7);
      }
      ctx.globalAlpha=1;
      ctx.strokeStyle='#e5fffb';ctx.lineWidth=1.6;
      for(let j=0;j<3;j++){
        const p=(t*.87+j/3)%1;
        ctx.globalAlpha=(1-p)*open;
        ctx.beginPath();ctx.ellipse(x,427,7+21*p,1+5*p,0,0,Math.PI*2);ctx.stroke();
      }
      ctx.globalAlpha=1;
    }
  }
  // A turning ring of brass pins transmits the lift of the gates.
  for(let j=0;j<12;j++) {
    const a=j*Math.PI/6+open*1.57;
    const x=800+Math.cos(a)*49, y=232+Math.sin(a)*47;
    if(y>252)continue;
    const live=!fog && (age<2.1 || j%3===0);
    ctx.fillStyle=live?'#a6fff2':'#ffcd6c';ctx.fillRect(x-2,y-2,4,4);
    if(live)pool(ctx,x,y,10,'#76fff0',.67);
  }
  for(const [x,y,width,len,delay] of [[805,561,101,34,.55],[807,780,62,33,1.4],[810,873,85,37,1.83],[1294,399,20,27,0]]) {
    for(let i=0;i<15;i++){
      const p=(t*2.2+i*.39)%1;
      ctx.globalAlpha=.86*Math.sin(Math.PI*p)*(x>1200?1:clamp(age-delay));
      ctx.fillStyle=i%2?'#cafffa':'#ffffff';
      ctx.fillRect(x-width/2+i*17%width,y+p*(len-5),1.8,6);
    }
  }
  ctx.globalAlpha=1;
  // A brass tenancy token passes from the seated clerk to the next tenant.
  if (!tour) {
    const pass=clamp((t%6-1)/2);
    ctx.fillStyle='#844121';ctx.fillRect(340+pass*40,542-Math.sin(pass*3.14)*3,5,7);
    ctx.fillStyle='#ffe583';ctx.fillRect(341+pass*40,543-Math.sin(pass*3.14)*3,3,4);
  }
  const bell=t%5;
  for(const x of [1145,1371]){
    ctx.save();ctx.translate(x,281);ctx.rotate(.29*Math.sin(bell*12)*Math.exp(-bell));
    ctx.fillStyle='#7b2516';ctx.fillRect(-1,0,2,23);
    ctx.fillStyle='#ffdc68';ctx.fillRect(-3,13,6,6);ctx.fillRect(-5,18,10,2);
    ctx.restore();
  }
  if(slot!=='night'){
    ctx.strokeStyle='#80512a';ctx.lineWidth=1.8;
    const dy=Math.sin(t*2)*3;
    ctx.beginPath();ctx.moveTo(623,435);ctx.lineTo(673,448+dy);ctx.stroke();
    ctx.fillStyle='#c4a06e';ctx.fillRect(669,445+dy,6,6);
  }
  ctx.restore();
}
export const sluice = {sites,roads,lamps,fronts,populate,paint,drawDoors};
