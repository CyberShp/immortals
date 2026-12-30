import { pool } from './region-art.js';

// Native painting coordinates. All three entrances to the drill yard and the
// public lanes outside the gold-tiled residence stay clear of the targets.
const sites = [
  {
    id: 'ridge-camp', name: '巡卫营', x: 549, y: 655, u: 550, v: 514, w: 164, h: 106,
    verb: '看换防', detail: '巡卫穿过东营门，沿街换防。', shot: [685, 625, 1.55],
  },
  {
    id: 'ridge-watch', name: '西岭哨台', x: 297, y: 668, u: 175, v: 484, w: 109, h: 140,
    verb: '望山', detail: '山风掠过哨旗，守夜人沿台边巡视。', shot: [227, 537, 1.56],
  },
  {
    id: 'ridge-pack', name: '驮骡棚', x: 547, y: 349, u: 408, v: 242, w: 152, h: 101,
    verb: '看卸货', detail: '随从从骡背卸下包袱，送到棚下。', shot: [496, 285, 1.9],
  },
  {
    id: 'ridge-villa', name: '金瓦别院', x: 1209, y: 279, u: 1269, v: 119, w: 196, h: 122,
    verb: '观院', detail: '隔墙听见水响，两道清泉落进院里。', shot: [1241, 155, 1.56],
  },
  {
    id: 'ridge-inn', name: '散修客舍', x: 1204, y: 539, u: 1142, v: 447, w: 169, h: 97,
    verb: '看迎客', detail: '店家招呼坡上来客，檐下还留着热茶。', shot: [1187, 491, 1.8],
  },
  {
    id: 'ridge-slope', name: '石坡果市', x: 1354, y: 745, u: 1282, v: 627, w: 153, h: 77,
    verb: '逛果摊', detail: '果摊前有人挑拣，脚夫从街边经过。', shot: [1256, 719, 1.78],
  },
  {
    id: 'ridge-heights', name: '上坊东道', x: 1646, y: 286, u: 1623, v: 254, w: 74, h: 83,
    verb: '去上坊', detail: '沿着别院外墙往东去上坊。', link: 'heights-ridge',
  },
  {
    id: 'ridge-west', name: '西郭长阶', x: 984, y: 894, u: 979, v: 787, w: 91, h: 87,
    verb: '去西郭', detail: '顺长阶下到西郭。', link: 'west-ridge',
  },
  {
    id: 'ridge-port', name: '关厢西坡', x: 78, y: 272, u: 69, v: 242, w: 77, h: 74,
    verb: '去关厢', detail: '沿崖边的驮道下到关厢。', link: 'port-ridge',
  },
];


// Build both sides of the street opening from the camp's own stone,
// tiles, gold-capped standards and sentry roofs. No header across the
// street: even in overhead view the whole east-west passage stays visible.
function musterGate(ctx, sheet) {
  function tile(sx,sy,w,h,x,y,dw=w,dh=h) {
    ctx.drawImage(sheet,sx,sy,w,h,x,y,dw,dh);
  }
  function cut(d,sx,sy,w,h,x,y,dw=w,dh=h) {
    ctx.save();
    ctx.clip(new Path2D(d));
    tile(sx,sy,w,h,x,y,dw,dh);
    ctx.restore();
  }
  // Remove only the blocked strip, using clean paving between rack and
  // court seal. The inner and outer courses meet at a flush stone sill.
  ctx.save();
  ctx.clip(new Path2D('M785 584L804 578 835 574 863 596 880 597 909 595 913 621 925 626 939 658 938 704 923 703 910 684 890 705 831 720 790 713 761 680 774 661 773 619 785 619Z M672 652H734V721H673Z'));
  for (let y=574;y<719;y+=44)
    for (let x=670;x<941;x+=63) tile(383,622,63,44,x,y);
  ctx.restore();
  ctx.fillStyle='#54284e32';
  ctx.fill(new Path2D('M785 585L860 570 915 593 901 621 839 620 803 608Z'));
  ctx.fill(new Path2D('M792 675L873 658 909 670 905 713 820 719 771 712Z'));
  // Three separate straw targets, backed by the southern curtain wall.
  for (const x of [670,702,734]) {
    ctx.save();
    ctx.translate(x,667);
    ctx.fillStyle='#4f263d59';
    ctx.beginPath();ctx.ellipse(5,43,16,5,.2,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#49273a40';
    ctx.beginPath();ctx.ellipse(3,40,11,6,.3,0,Math.PI*2);ctx.fill();
    cut('M-3 19Q5 -3 16 0Q30 3 18 31L15 49H11L13 34H5L-1 45H-5L0 32Q-7 27 -3 19Z',
      784,584,34,50,-6,0);
    ctx.fillStyle='#502b22';ctx.fillRect(17,30,3,15);
    ctx.fillStyle='#ce853b';ctx.fillRect(17,33,1,11);
    ctx.restore();
  }
  // The two towers stand on opposite sides of an open road. A paved
  // reveal, two golden strips and post shadows give depth without a lintel.
  tile(587,630,49,19,785,641,49,14);
  const guardhouse='M778 680 Q784 686 798 681 L802 667 H846 L853 682 Q863 689 870 678 L868 692 857 699 V713 L862 720 861 743 H791 V713 H794 V700 L781 691Z';
  const pennant='M739 495H777V504H770V565L757 552 744 565V504H739Z';
  for(const y of [601,727]){
    ctx.save();
    ctx.translate(865,y);
    ctx.scale(.95,.95);
    ctx.translate(-824,-743);
    cut(guardhouse,776,664,98,80,776,664);
    ctx.restore();
    tile(799,746,57,24,833,y-1,64,12);
    ctx.save();
    ctx.translate(901,y+9);
    ctx.scale(.8,.8);
    ctx.translate(-757,-565);
    cut(pennant,738,492,40,76,738,492);
    ctx.restore();
    const post='M318 349H322V341H325L331 334 338 341H341V350H344V364H319Z';
    ctx.save();
    ctx.translate(825,y+10);
    ctx.translate(-331,-364);
    cut(post,317,333,29,33,317,333);
    ctx.restore();
  }
  tile(390,626,58,13,759,702);
  tile(311,713,50,34,768,713,48,34);
  tile(797,749,64,18,792,740,64,13);
  tile(385,629,21,8,680,713);
  tile(385,629,12,8,777,713);
  tile(670,723,9,16,684,721);
  tile(670,723,9,16,813,721);
}

function stoneGallery(ctx, sheet) {
  // Continue the original limestone apron and its corbelled lower edge.
  // The flight to the east opens directly onto this landing.
  // Extend the retaining wall down into the crags. Round vaults between
  // buttresses leave patches of stone and creepers visible below the walk.
  ctx.save();
  const wall = new Path2D('M451 855H913V930H881V919L806 913 682 920 543 898 458 912Z');
  for(let x=483;x<888;x+=82) {
    wall.moveTo(x,937);
    wall.lineTo(x,910);
    wall.bezierCurveTo(x,867,x+52,867,x+52,910);
    wall.lineTo(x+52,937);wall.closePath();
  }
  ctx.clip(wall,'evenodd');
  for(let x=451;x<910;x+=58)
    ctx.drawImage(sheet,798,745,58,38,x,870,58,64);
  ctx.fillStyle='#361f3f5e';ctx.fillRect(449,870,456,60);
  ctx.strokeStyle='#3f2b38';ctx.lineWidth=5;ctx.stroke(wall);
  ctx.strokeStyle='#c59d80';ctx.lineWidth=2;ctx.stroke(wall);
  ctx.restore();
  for (let x=448;x<927;x+=76) {
    const w=Math.min(76,927-x);
    for (let y=834;y<862;y+=13)
      ctx.drawImage(sheet,1170,341,w,13,x,y,w,13);
    ctx.drawImage(sheet,487,849,w,11,x,861,w,15);
  }
  ctx.drawImage(sheet,447,804,212,39,447,804,212,39);
  ctx.drawImage(sheet,922,789,12,36,909,789,13,39);
  // Under the red maple, a low inside coping marks the cliff-side gallery.
  for(let x=701;x<920;x+=44) ctx.drawImage(sheet,508,849,44,13,x,824,44,11);
  for(let x=464;x<907;x+=82) {
    ctx.drawImage(sheet,714,574,15,33,x,845,11,24);
    ctx.drawImage(sheet,807,733,21,43,x-4,870,21,53);
    if (x>=710) ctx.drawImage(sheet,715,574,15,33,x,813,10,19);
  }
  // Bring actual crags and hanging vines around the footings, preserving
  // the lantern at the base of the stair and the flowering tree on the left.
  ctx.save();
  ctx.clip(new Path2D('M403 834L446 835 455 859 487 868 502 884 532 891 551 905 574 895 596 903 632 898 669 918 707 887 742 894 759 917 823 910 852 890 908 925V941H403Z M888 875L901 862 913 878V941H888Z'));
  ctx.drawImage(sheet,0,0);
  ctx.restore();
  ctx.save();
  ctx.clip(new Path2D('M884 882L887 867 901 850 917 867 916 893 887 893Z'));
  ctx.drawImage(sheet,0,0);
  ctx.restore();
  ctx.drawImage(sheet,969,819,26,52,927,819,26,52);
}

// Carry the actual stair treads through the gap in the rear battlement.
// Downhill, the old ceremonial door opens onto the new stone gallery.
export function drawRidgeSteps(ctx, sheet) {
  const img = ctx.canvas;
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  musterGate(ctx,sheet);
  stoneGallery(ctx,sheet);
  // Small stair landings, aligned with the shopfronts. Extend the
  // western switchback to the first pair of doors above the hay shed.
  ctx.save();
  ctx.clip(new Path2D('M83 263L109 217 192 214 192 230H131L106 271Z M339 186H506L510 194H352Z M1115 532L1176 531 1185 538 1177 537 1167 542 1154 539 1148 545 1135 541 1125 546 1117 543Z M1444 502L1499 472H1524L1511 482L1499 481L1458 518Z M1477 831H1600L1594 836L1552 842H1484Z'));
  for (let y=182;y<850;y+=16) for(let x=82;x<1632;x+=84)
    ctx.drawImage(sheet,1103,343,84,16,x,y,84,16);
  ctx.restore();
  ctx.restore();
  ctx.save();
  for (const y of [455,500,545]) {
    ctx.drawImage(sheet,951,795,45,45,364,y,41,45);
    for (const x of [358,403]) ctx.drawImage(sheet,912,803,11,43,x,y,7,45);
  }
  ctx.drawImage(sheet,948,795,45,15,364,590,40,15);
  const shade=ctx.createLinearGradient(0,450,0,606);
  shade.addColorStop(0,'#39244714');shade.addColorStop(.54,'#3d284875');
  shade.addColorStop(1,'#41283e14');
  ctx.fillStyle=shade;ctx.fillRect(357,454,54,151);
  // The hillside flight is wider and offset. A turning landing joins it
  // to the narrower postern stair instead of leaving a straight cut.
  ctx.save();
  ctx.clip(new Path2D('M336 447H389L405 459V466H358L348 462H334Z'));
  ctx.drawImage(sheet,1170,341,76,19,332,447,76,19);
  ctx.restore();
  for (const x of [356,405]){
    ctx.drawImage(sheet,908,783,10,73,x,465,6,68);
    ctx.drawImage(sheet,719,718,14,18,x-4,453,13,16);
  }
  ctx.fillStyle='#582f3d5c';ctx.fillRect(364,465,40,2);
  // A shallow postern under a tiled lintel, with a clear opening below.
  ctx.drawImage(img, 513, 544, 16, 31, 359, 531, 8, 58);
  ctx.drawImage(img, 572, 544, 17, 31, 401, 531, 8, 58);
  const roof = new Path2D('M347 518 Q357 527 363 509 H405 Q409 526 421 518 L414 536 L404 540 H365 L352 536Z');
  ctx.save();
  ctx.clip(roof);
  ctx.drawImage(img, 471, 473, 155, 62, 346, 508, 76, 32);
  ctx.restore();
  ctx.strokeStyle='#532e24';ctx.lineWidth=1.5;ctx.stroke(roof);

  ctx.restore();
}

function roads({ road, rect }) {
  // Upper street. The turning on the right follows the outside of the wall.
  road(14, 71, 263, 128, 301, 190, 329, 325, 340, 675, 339, 759, 344,
    895, 357, 1230, 358, 1507, 357, 1574, 347, 1628, 315, 1646, 286);
  rect(223, 322, 680, 355);
  rect(823, 344, 1488, 373);
  road(12, 1646, 289, 1659, 252, 1653, 193, 1625, 126, 1583, 71, 1565, 29, 1574, 14);
  road(11, 731, 339, 714, 270, 704, 229, 715, 199, 748, 179,
    754, 144, 780, 113, 789, 83, 867, 37);
  road(9, 681, 335, 669, 290, 622, 273, 597, 258, 580, 257);
  rect(354, 311, 398, 341);
  // The two upper terraces share the rear of the mule shed. Do not
  // shortcut between the saddles or the fruit baskets.
  road(8,134,294,94,264,118,225,184,223);
  road(7,526,193,468,190,376,190,348,190);
  road(8,527,191,510,166,528,128,549,82);
  road(7,526,190,535,213,557,237,560,253,587,261);
  road(8,516,160,524,134,534,108,536,88,513,93);
  road(8,582,254,602,249);
  road(8,736,156,765,97,798,89);
  road(7,532,111,550,77,550,69);

  // Courtyard walk between the two pools. The side lanes remain public.
  rect(1190, 263, 1227, 366);
  road(12, 1207, 289, 1207, 249, 1268, 242, 1286, 180);
  rect(1240, 185, 1305, 237);
  road(9, 1275, 232, 1222, 233, 1134, 209, 1116, 166, 1082, 164);
  road(8,1112,170,1037,152,997,148);
  road(7,1285,197,1313,189);

  // Rear stairs and drill yard. Leave the racks and archery targets solid.
  road(17, 382, 341, 366, 455, 384, 477);
  rect(370, 461, 398, 620);
  rect(385, 607, 717, 650);
  rect(322, 627, 654, 709);
  rect(639, 625, 799, 655);
  rect(292, 650, 359, 707);
  rect(768, 625, 935, 673);
  rect(509, 572, 594, 628);
  rect(533, 675, 571, 821);
  rect(516, 812, 590, 849);
  rect(460,839,970,858);

  // Middle stairs divide at the inn. The eastern route descends between
  // the stable wall and the handcart, then rejoins the fruit stalls.
  road(21, 929, 362, 953, 507, 924, 558, 925, 621, 959, 693, 987, 748);
  rect(947, 722, 1023, 767);
  road(13, 972, 741, 1094, 738, 1231, 754, 1362, 745, 1462, 718, 1619, 714);
  rect(943, 747, 1024, 927);
  road(10, 992, 738, 1026, 727, 1187, 729);
  road(12, 1483, 717, 1485, 649, 1457, 576, 1459, 524, 1420, 468);
  road(10, 1442, 584, 1326, 582, 1250, 582, 1201, 548, 1204, 510);
  rect(1185, 517, 1220, 556);
  road(10, 1392, 736, 1382, 686, 1380, 634);
  road(9, 1475, 697, 1520, 699, 1544, 711);
  road(10, 1453, 715, 1459, 798, 1415, 881, 1337, 912, 1157, 923);
  road(7,1445,825,1507,837,1554,837,1621,837);
  road(7,1426,471,1456,511,1500,480,1528,479);
  road(8,1477,598,1511,596,1532,590);
  road(7,1514,690,1505,656,1514,629);
  road(8,1208,539,1158,534,1124,536,1107,517,1065,518);
  road(9,1210,533,1207,500);
  road(9,1245,579,1246,570,1414,575);
}

const fronts = [
  [443, 674, 215, 133, 'M445 700Q494 707 489 678L603 678Q611 707 655 700L639 724 620 730V805H592V764H525V805H487V733L459 721Z', 804],
  [349, 509, 72, 83, 'M349 510H420V538H409V589H401V538H367V589H359V538H349Z', 588],
  [1110, 180, 198, 139, 'M1113 232L1146 207 1147 186 1260 186 1264 212 1301 234 1291 252 1262 253V314H1240V276Q1208 228 1176 276V314H1152V250L1125 249Z', 314],
  [809, 646, 108, 93, 'M815 706H829L820 667Q836 680 844 655H885Q892 675 910 666V738H815Z', 737],
  [323, 162, 173, 74, 'M329 196L348 170H449L493 194L472 231H325Z', 233],
  [454, 211, 128, 61, 'M454 258L476 222H548L582 241 549 252 537 263Z', 267],
  [988, 508, 164, 86, 'M988 533L1027 516H1103L1148 540V576H988Z', 571],
  [1352, 586, 62, 70, 'M1354 589H1411V655H1402V631Q1382 593 1360 631V655H1354Z', 649],
  [1369, 713, 98, 120, 'M1372 749L1394 725 1437 716 1464 731 1447 754 1420 756 1415 809 1395 820 1401 760 1376 766Z', 802],
];

const lamps = [
  [129, 457], [235, 457], [171, 523], [496, 547], [604, 547], [496, 763], [609, 763],
  [93, 293], [331, 348], [438, 349], [695, 289], [762, 289], [870, 361], [975, 360],
  [1140, 301], [1275, 301], [1266, 155], [1451, 360], [1598, 352], [1648, 332],
  [1007, 481], [1082, 490], [1120, 455], [1186, 456], [1510, 449], [1414, 639],
  [912, 754], [1057, 745], [902, 875], [1070, 875], [1579, 726], [1280, 873],
];

// The bundle and the carrier share the same four beats: lift from the blue
// saddle, carry to the shelter, set down under the eaves and walk back.
function delivery(t) {
  const p = t % 10;
  const carry = Math.max(0, Math.min(1, (p - 1.3) / 3.5));
  const back = Math.max(0, Math.min(1, (p - 5.7) / 3.5));
  return { p, x: 473 - 87 * (carry - back), moving: (p > 1.3 && p < 4.8) || (p > 5.7 && p < 9.2) };
}

function populate(actor, t, slot) {
  const night = slot === 'night';
  function patrol(role, a, b, y, phase, speed = 28) {
    const leg = (b - a) / speed;
    const cycle = (t + phase) % (2 * (leg + 1.6));
    const back = cycle >= leg + 1.6;
    const step = Math.min(leg, back ? cycle - leg - 1.6 : cycle);
    actor(role, back ? b - step * speed : a + step * speed, y, 1, back ? -1 : 1, t + phase, step < leg);
  }
  // All three guards turn together, never bunching up at the racks.
  for (let i = 0; i < 3; i++) patrol(night?'lantern':'guard', 472 + i * 26, 891 + i * 26, 638, 0, 36);
  actor('guard', 812, 629, 1, 1, t);
  actor(night?'lantern':'guard', 936, 668, 1, -1, t+1);
  patrol('lantern', 313, 437, 695, 3, 23);
  patrol(night ? 'lantern' : 'guard', 868, 1158, 363, 6);
  actor('guard', 519, 603, 1, 1, t + 1);
  actor('guard', 616, 852, 1, -1, t);
  actor('elder', 1285, 203, 1, -1, t + 2);
  actor('guard', 1177, 345, 1, 1, t);
  actor('merchant', 1189, 531, 1, 1, t);
  actor('woman', 1238, 576, 1, -1, t + 1);
  if (night) {
    actor('lantern', 434, 332, 1, 1, t);
    actor('lantern', 1505, 717, 1, -1, t + 1);
  } else {
    const { p, x, moving } = delivery(t);
    actor('porter', x, 325, 1, p < 1 || p > 5.7 ? 1 : -1, t, moving);
    actor('merchant', 602, 330, 1, -1, t);
    actor('elder', 344, 340, 1, 1, t + 1);
    actor('merchant', 1231, 745, 1, 1, t);
    actor('child', 1256, 749, 1, -1, t);
    patrol('porter', 1005, 1176, 741, 1.5);
    patrol('woman', 1264, 1414, 582, 2, 23);
  }
}

function paint(ctx, life, t, slot, fog, id) {
  ctx.save();
  if (slot !== 'night') {
    const { p, x, moving } = delivery(t);
    const lift = Math.min(1, p / 1.3);
    const lower = Math.max(0, Math.min(1, (p - 4.8) / 0.9));
    const left = (p < 1.3 ? 502 - lift * 37 : p < 4.8 ? x - 8 : 378) - 9 * lower;
    const y = 284 + 26 * lift - 7 * Math.sin(lift * Math.PI) + 8 * lower;
    ctx.save();
    ctx.translate(Math.round(left), Math.round(y) + (moving && p < 4.8 ? Math.round(Math.sin(18 * t)) : 0));
    ctx.fillStyle = '#452439';
    ctx.fillRect(-7, -5, 14, 10);
    ctx.fillStyle = '#bd6736';
    ctx.fillRect(-6, -4, 12, 8);
    ctx.fillStyle = '#ffda86';
    ctx.fillRect(-6, -4, 12, 2);
    ctx.fillRect(-3, -4, 1, 8);
    ctx.fillRect(3, -4, 1, 8);
    ctx.restore();
  }
  for (const x of [412, 446, 662, 696]) {
    const f = (t * 0.48 + x * 0.013) % 1;
    pool(ctx, x, 570 - f * 68, 14, '#91ffdb', 0.7 * Math.sin(f * Math.PI), 24);
  }
  ctx.fillStyle = '#dcfffe';
  for (const [x, y] of [[955, 170], [1392, 199]]) {
    for (let i = 0; i < 8; i++) {
      const f = (t * 2.6 + i / 8) % 1;
      ctx.globalAlpha = Math.sin(f * Math.PI) * 0.78;
      ctx.fillRect(x + Math.sin(i * 4) * 6 + f * (x < 1000 ? 9 : -6), y + f * 18, 2, 6);
    }
  }
  ctx.restore();
}

export const ridge = { sites, roads, fronts, lamps, populate, paint };
