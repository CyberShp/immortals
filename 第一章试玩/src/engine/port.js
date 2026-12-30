import { pool } from './region-art.js';

// All measurements are on the 1672 × 941 painting. Put signs on roofs and
// equipment, leaving the stairs, courtyards and both routes to the west clear.
const sites = [
  {
    id: 'port-dispatch', name: '传讯分舵', x: 466, y: 281, u: 467, v: 142, w: 144, h: 155,
    verb: '看传讯', detail: '弟子扬起手，纸信掠过塔檐。', shot: [456, 151, 1.56],
  },
  {
    id: 'port-stable', name: '车马歇场', x: 151, y: 407, u: 173, v: 347, w: 134, h: 74,
    verb: '歇脚', detail: '马厩前停着几辆扎好篷布的车。', shot: [228, 387, 1.9],
  },
  {
    id: 'port-cargo', name: '重货埠', x: 358, y: 748, u: 408, v: 817, w: 151, h: 58,
    verb: '看装船', detail: '吊索绷紧，船边的水纹一圈圈散开。', shot: [439, 772, 1.67],
  },
  {
    id: 'port-forge', name: '炼器分舵', x: 865, y: 642, u: 821, v: 530, w: 195, h: 121,
    verb: '看炉火', detail: '炉膛一亮，火星从铁砧边迸开。', shot: [842, 566, 1.72],
  },
  {
    id: 'port-trial', name: '试器场', x: 1107, y: 653, u: 1120, v: 517, w: 109, h: 83,
    verb: '看试器', detail: '四根石桩上的刻痕轮番亮起。', shot: [1110, 604, 1.99],
  },
  {
    id: 'port-yard', name: '灵舟船坞', x: 1353, y: 691, u: 1409, v: 754, w: 146, h: 72,
    verb: '看造船', detail: '新船还在木架上，肋骨一根根立着。', shot: [1405, 743, 1.81],
  },
  {
    id: 'port-west-road', name: '西郭城门', x: 1641, y: 383, u: 1630, v: 379, w: 65, h: 62,
    verb: '去西郭', detail: '顺着驮道回到西郭城门。', link: 'west-port-road',
  },
  {
    id: 'port-west-dock', name: '西郭木埠', x: 1651, y: 744, u: 1631, v: 712, w: 64, h: 73,
    verb: '去西郭', detail: '从船坞东头搭船回西郭。', link: 'west-port-dock',
  },
  {
    id: 'port-ridge', name: '西岭坡', x: 1093, y: 188, u: 1136, v: 164, w: 94, h: 92,
    verb: '去西岭', detail: '绕过棚铺，顺后巷的石阶上西岭。', link: 'ridge-port',
  },
];

function roads({ road, rect }) {
  // Pass the two parked wagon trains on the river side of their wheels.
  road(9, 62, 430, 103, 435, 147, 452, 198, 458, 273, 455, 321, 444);
  rect(308, 415, 583, 449);
  road(16, 567, 435, 641, 430, 730, 404, 829, 398, 970, 392, 1091, 390, 1190, 416, 1290, 416);
  road(9, 1273, 417, 1352, 422, 1419, 416, 1476, 405, 1512, 396, 1652, 381);
  rect(106, 403, 174, 441);
  rect(143, 396, 174, 418);
  rect(124, 394, 245, 405);
  road(9, 165, 401, 165, 447);
  rect(253, 410, 326, 421);
  rect(303, 403, 452, 435);
  rect(735, 380, 1047, 408);
  rect(905, 370, 1046, 398);
  rect(1152, 401, 1330, 430);
  road(10, 1110, 394, 1127, 360, 1155, 323);
  // A public stair in the gap between the tiled shops. Follow the
  // retaining wall around the trees to meet the upper flight.
  road(9, 1155, 323, 1127, 324, 1099, 313, 1069, 281, 1067, 270);
  road(8, 1067, 270, 1054, 249, 1067, 239, 1092, 227, 1093, 183);
  road(8, 1261, 407, 1305, 391, 1317, 389);
  road(9, 1576, 392, 1581, 368);

  // The market has two levels. Reach the upper awnings from the turn
  // in the stone stair. The far warehouse has its own lane on the right.
  road(9, 1152, 324, 1195, 312, 1258, 311, 1322, 315, 1387, 308, 1433, 310);
  road(9, 1232, 309, 1231, 278, 1226, 239);
  road(9, 1092, 231, 1154, 237, 1210, 237, 1312, 236, 1377, 230);
  road(9, 1314, 408, 1316, 376, 1378, 376);
  road(9, 1641, 381, 1653, 345, 1656, 268, 1612, 260, 1532, 250);

  // The upper houses face a separate terrace, reached by the narrow
  // stair behind the striped awning, above the warehouse wall.
  road(9, 1375, 232, 1396, 193, 1421, 182, 1441, 174, 1469, 144, 1504, 142, 1552, 132, 1583, 133, 1628, 155);
  road(9, 1421, 182, 1413, 151, 1363, 147, 1331, 145, 1294, 109, 1271, 105);
  road(9, 1469, 144, 1490, 126, 1492, 91, 1544, 91, 1593, 85);
  road(9, 1093, 187, 1087, 166, 1065, 155);

  // The tower stands inside the walled compound. Its only street entrance
  // is the open arch beside the stables, west of the tower's axis.
  rect(341, 326, 376, 424);
  road(11, 358, 352, 358, 310, 393, 307, 432, 309, 462, 289);
  rect(421, 260, 511, 295);
  rect(447, 248, 485, 292);
  road(10, 479, 287, 502, 305, 535, 306, 562, 291);
  road(9, 358, 312, 316, 297, 268, 294, 260, 277, 198, 274);
  road(9, 316, 297, 333, 276);
  // A through gate below the blue eaves joins the stairs by the falls.
  rect(256, 193, 277, 297);
  road(9, 266, 194, 249, 187, 228, 159, 244, 133, 294, 110, 305, 86, 269, 57, 242, 22);
  // Lane between the blue flags and the tea stalls, up to the hillside.
  road(10, 718, 404, 696, 359, 682, 324, 649, 267, 630, 247, 664, 245,
    680, 216, 685, 189, 646, 169, 619, 145, 645, 111, 679, 99, 738, 99);
  road(8, 679, 222, 719, 235, 764, 236);
  road(9, 732, 98, 790, 103, 862, 111, 928, 117, 959, 87, 979, 81, 990, 47, 1038, 37);
  road(9, 761, 236, 830, 234, 877, 229, 930, 230, 994, 243, 1054, 249);

  // The western stairs bend twice beside the stream. At the eastern end
  // another flight descends behind the willow to the boatyard.
  road(12, 326, 440, 301, 487, 293, 518, 300, 537, 352, 561, 391, 611,
    403, 633, 450, 656, 463, 708);
  road(10, 1544, 397, 1529, 443, 1530, 466, 1578, 495, 1594, 527,
    1624, 545, 1633, 573, 1652, 602, 1660, 651, 1660, 683);
  // The raised ore stores have a stone landing beside the western stair.
  road(9, 194, 686, 403, 686, 430, 690, 459, 689, 475, 696, 626, 695);
  road(9, 361, 571, 329, 574, 295, 580, 238, 580);
  road(9, 412, 640, 450, 638, 480, 639, 522, 624, 550, 623);

  // The forge has a clear central stair. Leave solid plinths under its
  // anvil, tool benches, furnaces and the four trial stones.
  road(14, 830, 723, 811, 680, 810, 655);
  road(9, 811, 678, 711, 677, 676, 665, 639, 623, 527, 621);
  rect(791, 648, 883, 665);
  rect(856, 622, 875, 659);
  rect(790, 620, 805, 656);
  road(9, 870, 649, 946, 645, 984, 644, 1001, 661, 1021, 680, 1222, 679, 1268, 679);
  road(9, 1005, 664, 990, 605, 982, 583, 1027, 583, 1109, 580, 1177, 581,
    1208, 615, 1236, 664, 1243, 680);
  rect(1080, 564, 1169, 596);
  rect(1088, 580, 1131, 684);
  rect(1000, 630, 1216, 641);
  rect(1021, 637, 1049, 683);
  rect(1198, 634, 1221, 682);
  rect(1049, 582, 1085, 636);
  rect(1164, 580, 1188, 635);
  rect(1093, 677, 1127, 723);

  // Rear court of the armoury, behind a second lintel and two weapon racks.
  road(10, 1254, 678, 1294, 692, 1396, 692, 1471, 683, 1531, 680, 1615, 682, 1660, 680);
  rect(1400, 552, 1429, 701);
  road(9, 1248, 549, 1315, 547, 1370, 553, 1419, 555, 1440, 542, 1484, 551, 1527, 574);
  rect(1364, 541, 1401, 565);
  road(9, 1660, 680, 1661, 707, 1651, 746, 1651, 768);
  road(9, 1651, 763, 1647, 778, 1609, 784, 1635, 830);
  rect(1520, 780, 1617, 797);

  // A narrow strip of paving passes behind the crane jibs. All spurs
  // towards the water pass between the stacks of ingots, timber and crates.
  road(10, 70, 730, 166, 730, 242, 719, 346, 715, 452, 710);
  rect(438, 701, 719, 714);
  rect(690, 706, 1024, 723);
  road(9, 1007, 718, 1160, 718, 1259, 714, 1277, 693, 1297, 691);
  rect(120, 723, 146, 775);
  road(10, 136, 762, 166, 824);
  rect(341, 710, 382, 776);
  rect(433, 710, 457, 775);
  rect(695, 706, 733, 737);
  rect(866, 710, 906, 784);
  road(11, 882, 774, 916, 830);
  rect(1136, 712, 1163, 777);
  road(9, 1148, 768, 1178, 796, 1205, 832);
}

const stones = [[1032, 575], [1148, 572], [1069, 610], [1180, 608]];
const fronts = [
  [227, 184, 77, 87, 'M228 202L255 202 267 192 284 201 302 199V219L286 221V266H277V226H255V267H244V220H231Z', 266],
  [226, 291, 100, 47, 'M227 298L261 302 301 295 320 299V329H227Z', 318],
  [1058, 205, 135, 67, 'M1069 243L1119 216 1149 238 1179 249 1163 264 1093 263Z', 253],
  [1302, 200, 156, 67, 'M1306 216L1326 218 1350 210H1410L1446 225 1452 218 1442 246H1322Z', 244],
  [1443, 146, 157, 51, 'M1446 180L1469 153 1478 156 1571 156 1595 196H1446Z', 189],
  [196, 578, 184, 41, 'M200 618L241 585 270 589 278 583 292 577 354 583 371 603H201Z', 600],
  [1495, 559, 75, 40, 'M1499 587L1549 557 1566 568 1527 595Z', 582],
  [302, 287, 112, 109, 'M304 294L316 299 339 296 353 288 374 297 406 293 399 320 391 326V391H376V334H340V392H321V325L308 319Z', 391],
  [1370, 565, 90, 112, 'M1371 572L1381 576 1409 566 1438 576 1458 572 1452 600 1446 607V674H1429V624H1400V675H1383V610L1373 603Z', 674],
  ...stones.map(([x, y]) => [x - 18, y, 36, 57, 'M' + (x - 9) + ' ' + y + 'h18v41h8v14h-34v-14h8Z', y + 55]),
  [1610, 595, 62, 108, 'M1612 640Q1632 586 1672 609V696L1660 666 1652 686 1642 661 1629 681 1628 655 1616 674Z', 697],
  [264, 665, 165, 118, 'M266 771L276 691 294 691 295 705 419 668 426 687 304 738 308 773Z', 777],
  [686, 679, 144, 115, 'M689 702L691 683 771 710 770 701 790 702 815 770 800 777 759 777 761 742Z', 781],
  [1173, 668, 138, 118, 'M1174 777L1198 705 1216 701 1218 711 1295 672 1303 687 1223 742 1219 780Z', 782],
];

// Restore the lanes on the ground layer. Sample local masonry and joinery
// before drawing: all patches are from this painting, at the same scale.
function drawPortApproaches(ctx, src = ctx.canvas) {
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const tile = document.createElement('canvas');
  tile.width = 68; tile.height = 20;
  tile.getContext('2d').drawImage(src, 386, 415, 68, 20, 0, 0, 68, 20);
  const stone = ctx.createPattern(tile, 'repeat');
  const wall = document.createElement('canvas');
  wall.width = 55; wall.height = 20;
  wall.getContext('2d').drawImage(src, 1020, 690, 55, 20, 0, 0, 55, 20);
  const blocks = ctx.createPattern(wall, 'repeat');
  function lane(...points) {
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const [w,c,dy] of [[24,'#42283395',12],[22,blocks,11],[23,'#97796c',1],[21,'#fff1db',1],[19,stone,0]]) {
      ctx.beginPath();
      for (let i=0; i<points.length; i+=2) ctx.lineTo(points[i], points[i+1]+dy);
      ctx.lineWidth=w; ctx.strokeStyle=c; ctx.stroke();
    }
  }
  function stairs(x, y, u, v) {
    for(let j=0; j<v-y; j++) {
      const left = Math.round(x + (u-x)*j/(v-y)) - 12;
      ctx.fillStyle = '#674c43';
      ctx.fillRect(left-2, y+j, 28, 1);
      ctx.fillStyle = j%8 ? '#efdac6' : '#94766a';
      ctx.fillRect(left-1, y+j, 26, 1);
      ctx.drawImage(src, 1520, 442+j%15, 24, 1, left, y+j, 24, 1);
    }
  }
  // The old stair ended at a tiled roof. Open a smaller copy of the
  // stable arch under it and extend the paving behind the flowering tree.
  lane(340,305,316,297,268,294,260,276,198,274);
  lane(313,299,333,279);
  stairs(239,178,265,206);
  ctx.drawImage(src, 305, 287, 106, 110, 227, 188, 77, 84);
  ctx.drawImage(src, 959, 338, 29, 33, 182, 240, 26, 28);
  ctx.drawImage(src, 959, 338, 29, 33, 322, 244, 24, 27);

  // Make the terraced side streets legible between the roof overhangs.
  lane(741,98,790,103,862,111,921,117);
  lane(980,80,991,46,1038,37);
  stairs(991,46,980,80);
  lane(770,236,830,234,877,229,930,230,994,243,1045,249);
  ctx.drawImage(src, 959, 338, 29, 33, 977, 211, 19, 24);
  lane(1099,231,1154,237,1210,237);
  lane(1160,321,1195,312,1258,311,1322,315,1387,308,1429,310);
  stairs(1226,238,1232,311);
  lane(1419,179,1413,151,1363,147,1331,145);
  stairs(1290,109,1331,145);
  lane(1411,185,1441,174,1469,144,1504,142,1552,132,1583,133,1621,152);
  lane(1492,91,1544,91,1593,85);
  ctx.drawImage(src, 959, 338, 29, 33, 1619, 123, 21, 25);
  stairs(1492,90,1490,126);
  stairs(1490,126,1469,144);
  stairs(1469,144,1441,174);
  stairs(1656,268,1652,353);
  // Clear the wagon in front of the striped stalls. Keep the covered
  // wagon on the east side, where there is space for the road below it.
  ctx.fillStyle = stone;
  ctx.fill(new Path2D('M1323 409L1326 380Q1335 358 1343 358L1388 358 1404 385 1400 395 1408 396 1390 415 1343 416Z'));
  ctx.drawImage(src, 1320, 339, 79, 23, 1320, 341, 79, 27);
  // Lower the old ore shelf to the side stair and bridge the retaining
  // wall of the trial ground with the same flight as at the forge.
  lane(191,686,403,686,430,690);
  lane(238,580,295,580,329,574,355,571);
  ctx.drawImage(src, 959, 338, 29, 33, 228, 550, 21, 24);
  for (let j = 0; j < 36; j++) {
    // The forge stair slopes to the right. Centre each tread on the trial axis.
    ctx.drawImage(src, 781 + Math.round(j*.51), 681+j, 60, 1, 1080, 681+j, 60, 1);
  }
  lane(1247,549,1315,547,1370,553,1419,555,1440,548,1484,551,1522,572);
  stairs(1414,552,1414,577);
  for (const [x,y] of [[1240,539],[1442,532],[1535,566]]) {
    ctx.drawImage(src, 959,338,29,33,x-12,y-25,24,26);
  }
  // Carry the stone lip along the yard shed to the boarding stair.
  ctx.fillStyle=blocks;
  ctx.fillRect(1506,793,102,15);
  ctx.fillStyle=stone;
  ctx.fillRect(1506,779,102,17);
  // These eaves and tree tops are in front of the paths. Restore their
  // silhouettes on the texture as well as on the walker's occlusion layer.
  ctx.save();
  ctx.clip(new Path2D(
    'M222 298L285 302 305 294 312 328H222Z M305 292L334 297 355 287 383 294 407 292V327H305Z '+
    'M296 237Q302 212 320 259L308 282 281 300 270 285Z '+
    'M680 131L716 132 745 112 812 116 831 139 909 142V171H700Z '+
    'M775 224Q811 175 866 204L861 229 798 246Z '+
    'M878 250L905 251 913 233 928 248 968 249 980 245 1030 248 1056 264V294H895Z '+
    'M1067 242L1118 215 1151 235 1187 255 1173 269H1073Z '+
    'M1160 312L1175 313 1184 296 1207 301 1281 296 1307 321 1371 315 1411 295 1433 322 1433 339H1166Z '+
    'M1241 231L1275 234 1312 234 1326 216 1351 225 1438 216 1455 248V257H1242Z '+
    'M1446 180L1469 153 1478 156 1571 156 1595 196H1446Z M1584 127L1627 99 1662 119V125H1611Z '+
    'M1430 259L1467 249 1494 269 1527 264V285H1444Z M1596 249L1624 178 1672 189V258H1620Z '+
    'M200 618L241 585 270 589 278 583 292 577 354 583 371 603H201Z '+
    'M267 748L414 667 429 681 269 754Z M1370 571L1409 566 1456 570V608H1379Z '+
    'M1213 541L1247 540 1298 595V612H1249Z M1509 581L1551 557 1563 574 1534 604Z'
  ));
  ctx.drawImage(src,0,0);
  ctx.restore();
  ctx.restore();
}

const lamps = [
  [454, 106], [482, 139], [470, 220], [352, 317], [145, 364], [152, 438],
  [587, 437], [758, 180], [786, 304], [978, 303], [1081, 89], [1270, 71],
  [1268, 418], [1332, 272], [1488, 49], [1534, 397], [552, 604], [606, 602],
  [848, 589], [970, 552], [1019, 555], [1245, 525], [1454, 498], [1416, 602],
  [382, 830], [418, 830], [499, 829], [1544, 724],
];

// Hoist the warning on existing lantern posts and crane tips.
function pennant(ctx, x, y, t) {
  const lift = Math.sin(t * 4 + x) * 3;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-14, -5, -33, lift);
  ctx.lineTo(-24, 7 + lift);
  ctx.lineTo(-34, 14 + lift);
  ctx.quadraticCurveTo(-14, 10, 0, 15);
  ctx.closePath();
  ctx.fillStyle = '#ffda42';
  ctx.fill();
  ctx.strokeStyle = '#783319';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#b7441f';
  ctx.fillRect(-6, 0, 2, 14);
  ctx.translate(-16, 6 + lift * 0.25);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-3, -3, 6, 6);
  ctx.restore();
}

function furnace(ctx, t, close) {
  const heat = 0.5 + 0.1 * Math.sin(11 * t) + 0.08 * Math.cos(17 * t);
  pool(ctx, 845, 589, 58, '#ff882e', heat, 40);
  for (let i = 0; i < 11; i++) {
    const x = 823 + i * 4;
    const h = (9 - Math.abs(i - 5)) * (1.7 + Math.sin(12 * t + i * 2.6));
    ctx.fillStyle = i % 2 ? '#fff5a8' : '#ffcf4e';
    ctx.fillRect(x, 593 - Math.floor(h), 3, h);
  }
  const p = (t * 0.8) % 1;
  for (let i = 0; i < (close ? 20 : 9); i++) {
    ctx.fillStyle = i % 2 ? '#fff3a9' : '#ffaa37';
    ctx.globalAlpha = 1 - p;
    ctx.fillRect(824 + p * ((i * 53) % 78 - 39), 628 - p * (43 + (i * 17) % 61) + 98 * p * p, 2, 2);
  }
  ctx.globalAlpha = 1;
}

let lastTime = 0, workingTime = 0, dispatch = 0;
function populate(actor, t, slot, fog) {

  const night = slot === 'night';
  // Keep the couriers' gestures continuous when the weather changes, and
  // resume each carrier from the exact stone where the warning stopped him.
  if (t < lastTime) lastTime = workingTime = dispatch = 0;
  dispatch += (t - lastTime) * (fog ? 1.8 : 1);
  if (!night && !fog) workingTime += t - lastTime;
  lastTime = t;
  actor('guard', 402, 407, 1, -1, t);
  actor('merchant', 795, 644, 1.1, 1, t + 1);
  actor('guard', 1208, 640, 1.08, -1, t + 2);
  actor('lantern', 1557, 678, 1, -1, t);

  if (!night) {
    actor('elder', 113, 414, 1, 1, t);
    actor('merchant', 312, 427, 1, -1, t + 2);
    actor('woman', 775, 385, 1, 1, t);
    actor('child', 797, 392, 1, -1, t + 2);
    actor('merchant', 1309, 396, 1, -1, t);
    actor('elder', 1377, 552, 0.93, 1, t);
    actor('guard', 447, 753, 1, -1, t);
    actor('merchant', 1465, 682, 1, -1, t);
    for (const [left, y, length, offset] of [[344, 437, 215, 6], [748, 399, 187, 92], [871, 718, 275, 137]]) {
      const d = (workingTime * 31 + offset) % (2 * length);
      const x = left + Math.min(d, length * 2 - d);
      actor('porter', x, y, 1, d < length ? 1 : -1, workingTime, !fog);
    }
  } else {
    actor('lantern', 591, 443, 1, -1, t);
    actor('lantern', 877, 744, 1, 1, t + 2);
  }
}

function paint(ctx, life, t, slot, fog, id) {
  ctx.save();
  furnace(ctx, t, id === 'port-forge');
  const night = slot === 'night';
  life.person(ctx, 'messenger', 428, 275, 1, 1, dispatch);
  life.person(ctx, 'messenger', 507, 275, 1, -1, dispatch + 1.8);
  if (fog) {
    for (const [x, y] of [[578, 418], [1519, 383], [418, 673], [1294, 679]]) pennant(ctx, x, y, t);
    life.person(ctx, 'messenger', 1261, 692, 1, 1, dispatch + 0.7);
  }
  for (let i = 0; i < stones.length; i++) {
    const [x, y] = stones[i];
    const pulse = Math.max(0, Math.cos(t * 3.3 - i * Math.PI / 2)) ** 3;
    pool(ctx, x, y + 20, 15, '#7ceaff', pulse * (id === 'port-trial' ? 1 : 0.48), 25);
  }
  for (let i = 0; i < 24; i++) {
    const p = (i / 24 + t * 0.24) % 1;
    ctx.globalAlpha = Math.sin(p * Math.PI) * (night ? 0.38 : 0.75);
    ctx.fillStyle = '#d2fff9';
    ctx.fillRect(303 + (i * 137) % 431, 880 + p * 15, 3 + i % 9, 1.5);
  }
  ctx.restore();
}

export const port = { sites, roads, lamps, fronts, populate, paint, drawDoors: drawPortApproaches };
