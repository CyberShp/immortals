import { pool } from './region-art.js';
import { facePrice } from './town-trade.js';

const clamp = n=>Math.max(0,Math.min(1,n));
const mix=(a,b,q)=>a+(b-a)*q;

export function waterState({fog,releaseAge,weatherAge,waterFrom}) {
  const age=weatherAge??releaseAge??10;
  const from=waterFrom??(fog?{fill:1,gathered:0}:{fill:0,gathered:1});
  if(fog)return {fill:mix(from.fill,0,clamp(age/.76)),gathered:mix(from.gathered,1,clamp(age/3.5))};
  const fill=mix(from.fill,1,clamp((age-.48)/1.55));
  // The line may still be walking uphill if E followed F immediately.
  // Let it finish gathering, then file back down. A manual weather
  // change skips the ceremony and disperses from the current positions.
  const start=releaseAge==null?from.gathered:mix(from.gathered,1,clamp(age/1.85));
  const leave=clamp((age-(releaseAge==null?0:2.45))/3.5);
  return {fill,gathered:start*(1-leave)};
}

// Same walking track in both directions. The crowd files up the stairs
// at staggered intervals, parts to let the watch pass, then disperses.
export function waterActors(draw,state) {
  const {clock:t,fog}=state;
  const {gathered}=waterState(state);
  const post=(role,x,y,dir,offset=0,step=false,scale=1.16)=>draw(role,x,y,scale,dir,t+offset,step);
  post('merchant',333,557,1,1);
  post('woman',389,559,-1,2);
  const queue=[
    ['elder',238,305,559],['messenger',508,411,562],['woman',269,349,566],
    ['guard',220,323,568],['guard',492,428,566],
  ];
  queue.forEach(([role,street,station,foot],i)=>{
    const q=clamp(gathered*1.45-i*.11);
    const u=clamp(q*3),v=clamp((q-.333)*2.23),w=clamp((q-.782)*4.59);
    const x=mix(street,357+i*3,u)+(station-357-i*3)*w;
    const y=mix(678+i*3,foot,v);
    const facing=station<364?1:-1;
    const returning=!fog && (state.releaseAge==null || state.releaseAge>2.45);
    const dir=q===1?facing:(q>.78?-facing:street<360?1:-1)*(returning&&q>0?-1:1);
    post(role,x,y,dir,i*.88,q>0&&q<1,1.12);
  });
}

export function contract(ctx,state) {
  const {clock:t,fog,releaseAge}=state;
  const {fill,gathered}=waterState(state);
  ctx.save();
  // Stone measuring trough just below the bronze tags. Water rises
  // against a fixed graduation; the counterweight follows the float.
  ctx.fillStyle='#422733';ctx.fillRect(301,521,122,14);
  ctx.fillStyle='#a88b6e';ctx.fillRect(303,522,118,12);
  ctx.fillStyle='#453431';ctx.fillRect(305,523,114,9);
  const h=Math.round(2+fill*7);
  ctx.fillStyle=fill>.55?'#0ca197':'#266466';ctx.fillRect(305,532-h,114,h);
  ctx.fillStyle=fill>.55?'#a1fff4':'#96ada1';ctx.fillRect(305,532-h,114,2);
  for(let i=0;i<8;i++)ctx.fillRect(306+(i*17+t*27)%106,532-h+Math.floor(h*.45),5,1);
  ctx.fillStyle='#372536';ctx.fillRect(414,478,13,55);
  ctx.fillStyle='#bf844f';ctx.fillRect(416,479,9,52);
  for(let k=0;k<10;k++){
    ctx.fillStyle=k%2?'#592e24':'#fff1b4';
    ctx.fillRect(416,481+k*5,k%2?5:8,2);
  }
  const y=523-Math.round(fill*37);
  ctx.fillStyle=fill>.55?'#5affdb':'#f74928';ctx.fillRect(410,y,19,5);
  ctx.fillStyle='#fff4c4';ctx.fillRect(410,y,16,1);
  pool(ctx,420,y,17,fill>.55?'#62ffea':'#ff5027',.6);
  if(gathered>.9) {
    // A bamboo rule follows the steward's raised hand. Two hands meet
    // in a bow once the trough is full, before anyone leaves.
    const lowered=fill>.92;
    ctx.lineWidth=2.2;ctx.strokeStyle='#593321';
    ctx.beginPath();ctx.moveTo(395,548);ctx.lineTo(414,lowered?546:524+Math.sin(t*6)*3);ctx.stroke();
    ctx.fillStyle='#ffcc88';ctx.fillRect(393,546,4,3);
    for(const [x,d] of [[310,1],[407,-1]]) {
      const arm=lowered?0:Math.round(Math.sin(t*6+d)*4-5);
      ctx.strokeStyle=d>0?'#70362b':'#1b5a69';ctx.lineWidth=3;
      ctx.beginPath();ctx.moveTo(x,549);ctx.lineTo(x+d*6,549+arm);ctx.stroke();
      ctx.fillStyle='#ffcd9b';ctx.fillRect(x+d*6-1,547+arm,3,3);
    }
  } else if(!fog && (releaseAge==null || releaseAge>5.8)) {
    const pass=clamp((t%6-1)/2);
    const x=340+pass*42,y=542-Math.sin(pass*Math.PI)*3;
    ctx.fillStyle='#844121';ctx.fillRect(x,y,5,7);
    ctx.fillStyle='#ffe583';ctx.fillRect(x+1,y+1,3,4);
  }
  ctx.restore();
}

// Fit the price on the side bracket of the stall. Each row is one
// course of pixels, in the same units as the jar and crockery.
const priceMarks = {
  3:['11110','00001','00001','01110','00001','00001','11110'],
  4:['00010','00110','01010','10010','11111','00010','00010'],
  wen:['0001000','1111111','0100010','0010100','0001000','0010100','1100011'],
};
function priceTag(ctx,price) {
  const stopped=price===4;
  function block(c,x,y,w,h){ctx.fillStyle=c;ctx.fillRect(x,y,w,h);}
  ctx.save();ctx.translate(261,585);
  block('#523231',-5,-6,26,3);block('#c88037',-4,-6,23,1);
  for(const x of [3,15])block('#593a2c',x,-3,1,5);
  block('#3c2030',-1,1,21,13);block('#542925',0,0,19,15);
  block('#eda947',0,1,19,1);block('#b47734',0,12,19,1);
  block(stopped?'#872822':'#12423c',1,2,17,10);
  block(stopped?'#a83b24':'#195148',1,3,17,7);
  for(const [mark,dx] of [[price,3],['wen',9]])priceMarks[mark].forEach((row,y)=>{
    for(let x=0;x<row.length;x++) if(row[x]==='1') block('#ffe495',x+dx,y+3,1,1);
  });
  ctx.restore();
}

// One stone passes left, a string of cash goes right, then the same
// customer buys noodles. All three props live on the same ten-second beat.
export function market(ctx,life,state) {
  const {fog,clock:t,activity,quiet}=state;
  const age=activity?.id==='north-market'?t-activity.start:t;
  const p=quiet?3.5:Math.max(0,age)%10;
  const price=facePrice(fog);
  const walk=clamp((p-3.45)/2)-clamp((p-8.55)/1.45);
  const x=250+53*walk;
  ctx.save();
  life.person(ctx,'elder',227,633,1.14,1,t);
  life.person(ctx,'merchant',326,638,1.12,-1,t);
  life.person(ctx,'woman',x,636,1.13,p<3.35||p>8.55?-1:1,t,walk>0&&walk<1);
  priceTag(ctx,price);
  if(p<2.4) {
    const px=Math.round(246-15*clamp((p-.6)/1.1));
    pool(ctx,px,624,9,'#7bffe9',.68);
    ctx.fillStyle='#194347';ctx.beginPath();ctx.moveTo(px,619);ctx.lineTo(px+4,623);
    ctx.lineTo(px+1,628);ctx.lineTo(px-4,625);ctx.closePath();ctx.fill();
    ctx.fillStyle='#77f3ce';ctx.fillRect(px-2,622,4,4);
    ctx.fillStyle='#f3ffee';ctx.fillRect(px-1,621,2,2);
  }
  if(p>1.8&&p<6.6){
    const handed=clamp((p-5.45)/1.1);
    const px=p<3.45?232+15*clamp((p-1.8)/1.3):x-3+16*handed;
    for(let i=0;i<4;i++){
      const coinX=px+i*2-2-(i>=price?handed*16:0);
      ctx.fillStyle='#613417';ctx.fillRect(coinX,624+i,4,4);
      ctx.fillStyle='#ffcf4a';ctx.fillRect(coinX+.5,624+i,3,3);
      ctx.fillStyle='#94512a';ctx.fillRect(coinX+1.5,625+i,1,1);
    }
  }
  if(p>6.3 && p<8.6){
    const px=Math.round(319-13*clamp((p-6.3)/.8));
    ctx.fillStyle='#39283a';ctx.fillRect(px-4,624,9,2);ctx.fillRect(px-3,626,7,2);
    ctx.fillRect(px-2,628,5,1);
    ctx.fillStyle='#f7e4ad';ctx.fillRect(px-3,625,7,1);ctx.fillRect(px-2,626,5,1);
    ctx.fillStyle='#26627b';ctx.fillRect(px-2,627,5,1);
    ctx.fillStyle='#da882e';ctx.fillRect(px-3,623,7,1);
    ctx.fillStyle='#7a962e';ctx.fillRect(px-2,622,2,1);ctx.fillRect(px+2,622,1,1);
    ctx.fillStyle='#ffefd581';
    for(let i=0;i<3;i++)ctx.fillRect(px+i*2-2,619-Math.sin(p*6+i),.7,3);
  }
  ctx.restore();
}

export function barter(ctx,life,t) {
  // Small pools of lamplight by the night bookseller and the ticket arch.
  ctx.save();
  for (const [x,y] of [[506,619],[569,145]]) {
    pool(ctx,x,y-10,45,'#ffc670',.55);
    life.person(ctx,'merchant',x-16,y,1.05,1,t+2);
    life.person(ctx,'woman',x+15,y+2,1.08,-1,t);
    ctx.fillStyle='#42223a';ctx.fillRect(x-10,y-8,20,9);
    ctx.fillStyle='#bd854d';ctx.fillRect(x-12,y-9,24,2);
    ctx.fillStyle='#ffda74';ctx.fillRect(x-9,y-13,5,4);
    ctx.fillStyle='#89ffff';ctx.fillRect(x+Math.sin(t*1.6)*8,y-14,5,4);
    pool(ctx,x,y-14,13,'#75ffec',.4);
  }
  ctx.restore();
}
