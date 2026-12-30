import { pool } from './region-art.js';

// Points are feet, then the sign centre and its clickable facade, all in
// the 1672 × 941 painting. The audience sits between two side aisles.
function spot(id, name, x, y, u, v, w, h, verb, detail, target) {
  const action = typeof target === 'string' ? {link:target} : {shot:target};
  return { id:'north-'+id, name, x,y,u,v,w,h,verb,detail,...action };
}

// Open a real alley between the two roofs. Reuse paving, stairs, wall
// coping and the lintel already present in this district's painting.
function drawDoors(ctx, source = ctx.canvas) {
  ctx.save();
  function landing(x, y, w, h) {
    ctx.drawImage(source, 542, 508, 44, 18, x, y, w, h);
  }
  // The inn and the washing line flank the stair. Leave their eaves
  // standing over the entry, and turn each wall into the return.
  for (let i = 0; i < 5; i++) landing(1036, 521 + i * 19, 39, 20);
  for (let i = 0; i < 3; i++) {
    ctx.drawImage(source, 1045, 494, 38, 23, 1038, 516 + i * 22, i===0 ? 46 : 34, 23);
  }
  for (const x of [1034, 1069]) {
    for (let y = 524; y < 606; y += 21) {
      ctx.drawImage(source, 311, 179, 7, 21, x, y, 7, 21);
    }
    ctx.fillStyle = '#56333c55';
    ctx.fillRect(x === 1034 ? 1040 : 1066, 525, 4, 84);
    ctx.drawImage(source, 1419, 433, 9, 17, x - 1, 598, 9, 17);
  }
  ctx.save();
  ctx.clip(new Path2D(
    'M1001 478H1033L1038 510 1048 520 1044 539 1034 543V568H1001Z ' +
    'M1083 520H1106V626H1075V559L1072 554V539H1083Z'));
  ctx.drawImage(source, 0, 0);
  ctx.restore();
  // Mirror the remaining corner of the laundry roof over the stair.
  ctx.save();
  ctx.translate(2177, 0);
  ctx.scale(-1, 1);
  ctx.clip(new Path2D('M1086 521H1091Q1096 514 1101 521L1099 525Q1104 541 1116 543L1115 551 1105 553V568H1100V554H1086Z'));
  ctx.drawImage(source, 0, 0);
  ctx.restore();
  // The door at the back of the round gate was cut off by a planter.
  ctx.save();
  ctx.clip(new Path2D('M111 332H144L184 374 157 388 124 363Z'));
  for (let i = 0; i < 3; i++) landing(110, 332 + i * 18, 76, 19);
  ctx.restore();
  // The terrace on each side meets a full-width stair landing.
  for (const [x, y, w, ledges] of [
    [195,74,73,[[195,232]]], [238,98,96,[[292,334]]],
    [252,177,132,[[252,280],[340,384]]], [1217,86,77,[[1217,1244]]],
  ]) {
    for (let i=0; i<w; i+=44) landing(x+i, y, Math.min(44,w-i), 14);
    for (const [left, right] of ledges) {
      ctx.drawImage(source, 334, 101, 42, 12, left, y+12, right-left, 12);
    }
  }
  // Only the paving behind each arch is visible from the north.
  for (const x of [398, 1141]) {
    landing(x - 19, 650, 38, 13);
    ctx.drawImage(source, 456, 391, 23, 22, x - 19, 661, 38, 12);
  }
  ctx.restore();
}

export const north = {
  sites: [
    spot('stage','旧岁坊戏坪',584,508,582,275,248,180,'听戏','台上换了孙女唱，台下老人还坐老位子。',[580,394,1.75]),
    spot('cart','老宅角门',194,468,115,425,75,56,'看交租','车上那朵梅花，和坡上祖宅的瓦当一样。',[214,407,1.89]),
    spot('herbs','收药分舵',1058,462,1017,219,141,104,'看晒场','来客在前院歇脚，留种的药材另放一盘。',[1052,342,1.71]),
    spot('school','蒙学堂',1544,374,1546,256,180,168,'听书声','放学了，两个孩子还凑在一张桌前。',[1498,298,1.82]),
    spot('market','北街面棚',208,631,205,564,94,92,'看早市','棚底还留着散场后给戏班下的面。',[272,601,2.42]),
    spot('inner-tower','塔西券门',401,872,398,766,152,136,'去内城','穿过券门，沿辅街到塔西。','inner-north-tower'),
    spot('inner-herb','药田券门',1141,872,1141,766,146,138,'去内城','下阶往南，就是灵药廊。','inner-north-herb'),
    spot('city-school','书院背坡',1382,427,1303,422,42,54,'去东城','沿书院后墙下坡，能到茶楼。','city-north-school'),
    spot('city-home','宅外巷',1636,553,1628,493,72,56,'去东城','沿外墙绕回家门口。','city-north-home'),
    spot('heights-west','祖宅西阶',249,62,250,77,72,110,'去上坊','从西阶上去，老宅就在左手边。','heights-north-west'),
    spot('heights-east','泉院东阶',1264,100,1270,119,66,104,'去上坊','沿石阶上去，能听见泉水。','heights-north-east'),
    spot('sluice','分水街',1655,412,1646,410,40,43,'去分水坊','沿蒙学堂东侧的石栏出街。','sluice-north'),
  ],
  drawDoors,
  roads({rect,road}) {
    // The archways continue under the gate roofs. Their open side faces south.
    rect(380,640,417,925); rect(1121,624,1162,925);
    rect(352,635,461,661); rect(1098,619,1178,651);
    road(12,90,616,165,637,282,636,404,647,545,637,720,635,853,642,
      972,637,1095,628,1175,620,1306,604,1384,592,1458,571,1546,561,1655,551);
    rect(149,630,349,647);
    rect(452,632,749,648);
    // Stall fronts stop short of the jars, baskets and umbrella poles.
    for (const [x,y,street] of [
      [94,605,619],[207,631,639],[259,617,639],[365,629,645],[439,631,644],
      [533,624,640],[607,629,637],[659,626,636],[700,620,636],[752,624,638],
      [798,634,641],[848,631,641],[973,617,637],[1017,624,635],[1106,619,630],
      [1158,613,620],[1205,610,620],[1276,600,612],[1409,576,589],
      [1513,551,566],[1580,552,562],[1653,542,555],
    ]) road(8,x,street,x,y);
    road(13,304,637,305,595,302,561,283,523);
    road(12,41,503,103,512,218,512,313,523,408,513,538,515,654,514,730,509);
    road(9,71,511,67,489);
    rect(176,495,255,517);
    rect(358,483,404,527);

    // The round gate is hollow. Turn behind its lintel to approach the hall.
    road(12,194,511,194,444,201,417,174,382,137,357,126,328);
    road(12,389,512,385,455,371,392,350,313,331,211,298,154,270,116,244,51,225,22);
    road(9,366,380,400,365,419,314);
    road(9,309,186,211,186,152,192,112,189);
    road(10,308,183,392,180,472,182,565,180,614,177);
    road(9,264,112,291,105,343,103);
    road(8,254,84,211,80,133,80);
    road(8,1264,100,1248,92,1233,92);

    // The audience seats and temporary benches are solid. Use the end aisles.
    road(12,391,457,410,489,448,507,511,515);
    road(10,406,479,401,423,422,415,460,423,465,399);
    road(12,718,512,760,478,776,422,777,374,781,322);
    road(9,775,418,747,410,714,422,704,399);
    road(8,737,509,754,498);

    // From the street take the open slot beside the laundry, not the roof.
    road(10,1054,631,1054,532,1062,500,1062,449,1051,406,1031,328,1021,290);
    rect(1044,442,1081,491);
    rect(969,483,1168,499);
    road(9,887,295,1001,293,1128,292,1145,326,1172,398);
    rect(1000,285,1030,304);
    road(8,1046,389,988,391,958,390);

    // Approach the desks around the end of the row.
    road(15,1348,592,1338,532,1365,453,1367,414,1341,364,1320,271,1296,190,1262,97);
    road(10,1368,422,1390,426,1408,391,1460,386,1502,378,1551,371,1648,370);
    rect(1539,360,1576,381);
    road(9,1486,384,1493,427,1544,430,1657,431,1652,369);
    rect(1645,390,1665,426);
    rect(1313,579,1380,608);
    road(8,1341,490,1325,501);
  },
  fronts:[
    ...[398,1141].map(x=>[x-77,658,154,224,
      'M'+(x-77)+' 688l16 -22h122l16 22v191h-33v-48a44 44 0 0 0 -88 0v48h-33Z',880]),
    [984,366,158,111,'M988 399L1025 371H1099L1136 400 1117 425V477H1090V436H1033V477H1010V425Z',475],
    [137,371,110,116,'M139 403Q193 349 245 403V477H220V447A27 27 0 0 0 166 447V477H139Z',480],
    [1392,367,102,67,'M1393 390Q1430 354 1469 379L1490 407 1453 400 1447 431H1435L1430 404 1399 417Z',431],
  ],
  lamps:[[105,282],[194,430],[421,400],[472,315],[700,312],[748,399],[510,380],
    [662,380],[593,359],[221,579],[419,563],[623,581],[808,574],[1004,556],
    [970,247],[1071,253],[1060,456],[1211,553],[1439,325],[1550,304],[1600,469],
    [342,239],[261,94],[1291,184],[1334,293],[394,850],[1145,850]],
  populate(draw,t,slot,fog,tour) {
    const night=slot==='night';
    const actor=(key,x,y,dir=1,s=1,moving=false,phase=0)=>draw(key,x,y,s,dir,t+phase,moving);
    if(!night) {
      actor('elder',1010,294,1);
      actor('woman',1038,378,-1);
      actor('merchant',242,506,-1);
      if(!tour)actor('merchant',231,637);
      actor('child',1514,430,1);
      actor('child',1535,429,-1);
      actor('woman',1487,384,1);
      actor('guard',1082,484,-1);
      const u=(t*28)%382;
      actor('porter',348+Math.min(u,382-u),518,u<191?1:-1,1,true);
      const q=(t*25)%402;
      actor('woman',1073+Math.min(q,402-q),629-Math.min(q,402-q)*.105,q<201?1:-1,1,true);
    } else {
      actor('lantern',411,846);actor('lantern',1125,846,-1);
      actor('merchant',746,622,-1);
    }
  },
  paint(ctx, life, t, slot, fog) {
    const actor=(key,x,y,dir=1,s=1,moving=false,phase=0)=>
      life.person(ctx,key,x,y,s,dir,t+phase,moving);
    // Performance, changing audience and households have separate schedules.
    actor('musician',526,386,1,1.11);
    actor('performer',583+11*Math.sin(t*1.4),389,Math.cos(t*.93)>0?1:-1,1.25);
    actor('performer',632,380,-1,1.07,false,1.5);
    for(const [x,y,who] of [[507,433,3],[643,435,6],[677,427,4],
      [498,447,1],[565,452,0],[592,452,2],[683,444,5],[697,458,7],
      [482,459,6],[604,468,3],[468,472,7],[520,468,2],[585,482,5],[623,483,1],[690,477,4]]) {
      life.seated(ctx,who,x,y);
    }
    if(fog) {
      // Two short temporary benches leave the paving and aisles free.
      for(const x of [431,710]) {
        ctx.fillStyle='#6a3524';ctx.fillRect(x,458,34,4);
        ctx.fillRect(x+3,462,3,5);ctx.fillRect(x+28,462,3,5);
        ctx.fillStyle='#e69a4a';ctx.fillRect(x,458,34,2);
        life.seated(ctx,4,x+8,460);life.seated(ctx,6,x+26,460);
      }
    }
    for (const x of [474,699]) pool(ctx,x,317,31,'#ff892f',.38+.12*Math.sin(t*3));
    // The plum stamp reappears on the family's other properties.
    ctx.fillStyle='#ffde8a';
    for(let i=0;i<5;i++)ctx.fillRect(310+3*Math.sin(i*1.257),476+3*Math.cos(i*1.257),2,2);
  },
};
