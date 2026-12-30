// All coordinates are on the 1672 × 941 painting. Signs sit above the
// scenery, while x/y locate the visitor's soles on a stair or paving stone.
const sites = [
  {
    id: 'heights-estate', name: '世家祖宅', x: 449, y: 451, u: 439, v: 323, w: 200, h: 103,
    verb: '看家课', detail: '老修抬了抬手，阶下的孩子捧卷作揖。', shot: [448, 412, 1.68],
  },
  {
    id: 'heights-spring', name: '合租泉院', x: 1161, y: 485, u: 1308, v: 444, w: 193, h: 64,
    verb: '听泉', detail: '泉水分成三股，沿石槽流进院心。', shot: [1303, 424, 1.76],
  },
  {
    id: 'heights-market', name: '坡市', x: 620, y: 222, u: 622, v: 167, w: 121, h: 62,
    verb: '逛坡市', detail: '背篓的脚夫在果摊边歇脚。', shot: [607, 181, 1.65],
  },
  {
    id: 'heights-side', name: '家宅角门', x: 92, y: 579, u: 94, v: 535, w: 70, h: 56,
    verb: '看点货', detail: '车上还剩几捆，管事翻开了账册。', shot: [162, 549, 1.86],
  },
  {
    id: 'heights-bell', name: '更钟亭', x: 885, y: 445, u: 892, v: 386, w: 88, h: 68,
    verb: '听更', detail: '钟声沿石阶传下去，门前换了班。', shot: [872, 471, 1.75],
  },
  {
    id: 'heights-north-west', name: '西石阶', x: 246, y: 820, u: 253, v: 773, w: 74, h: 108,
    verb: '去北郭', detail: '顺着祖宅前的石阶下坡。', link: 'north-heights-west',
  },
  {
    id: 'heights-north-east', name: '东石阶', x: 1309, y: 823, u: 1296, v: 773, w: 75, h: 108,
    verb: '去北郭', detail: '从泉院前的石阶下到北街。', link: 'north-heights-east',
  },
  {
    id: 'heights-sluice', name: '泉院东坡', x: 1645, y: 588, u: 1623, v: 563, w: 72, h: 76,
    verb: '去分水坊', detail: '出泉院向东，沿着石槽下坡。', link: 'sluice-heights',
  },
  {
    id: 'heights-ridge', name: '西岭阶', x: 170, y: 40, u: 132, v: 112, w: 88, h: 94,
    verb: '去西岭', detail: '从坡市西头的长阶上山。', link: 'ridge-heights',
  },
];

// Restore the short side landings where house thresholds met a retaining
// wall. Sample bare paving and stonework from this painting, once at load.
function drawDoors(ctx, src = ctx.canvas) {
  ctx.save();
  function ledge(x, y, end, rise, height, curbLeft, curbRight) {
    ctx.save();
    const w = end - x;
    ctx.transform(1, rise / w, 0, 1, x, y);
    for (let i = 0; i < w; i += 101) {
      const part = Math.min(101, w - i);
      ctx.drawImage(src, 957, 632, part, 20, i, 0, part, height);
    }
    // Keep the curb out of the stair opening. Bring the original parapet
    // back at the edge of the landing, with the joints staggered.
    for (let i = curbLeft; i < curbRight; i += 62) {
      const part = Math.min(62, curbRight - i);
      ctx.drawImage(src, 1095, 661, part, 17, i - x, height - 1, part, 14);
    }
    ctx.restore();
  }
  // Upper shop steps and two ends of the north terrace.
  ledge(66, 151, 167, 3, 14, 66, 132);
  ledge(773, 147, 861, 3, 15, 773, 842);
  ledge(1509, 139, 1651, -1, 15, 1556, 1651);
  // A public gallery opens onto both staircases. The lower face of the
  // wall follows the slope between the two, leaving both stairheads clear.
  ledge(61, 724, 303, 0, 16, 61, 233);
  ledge(228, 777, 856, -1, 17, 289, 856);
  ledge(856, 776, 1095, 15, 17, 856, 1095);
  ledge(1095, 791, 1334, -1, 17, 1095, 1268);
  ledge(1329, 805, 1547, 1, 15, 1346, 1547);
  // The two smaller doors share the main hall's carved wood and stone
  // treads. Both garden paths end on the courtyard side of the thresholds.
  ledge(329, 382, 367, 0, 24, 329, 329);
  ledge(328, 396, 403, 8, 17, 328, 384);
  ledge(486, 394, 587, -15, 17, 551, 587);
  ctx.drawImage(src, 402, 323, 87, 74, 329, 338, 37, 55);
  ctx.drawImage(src, 402, 323, 87, 74, 541, 335, 45, 50);
  // Move the willow down to the corner of the moon gate. Leave the side
  // landing visible between its crown and the hall.
  ctx.drawImage(src, 670, 616, 80, 19, 506, 403, 78, 18);
  ctx.drawImage(src, 681, 618, 80, 18, 506, 420, 78, 16);
  ctx.drawImage(src, 1096, 661, 60, 16, 520, 435, 60, 13);
  ctx.save();
  ctx.translate(583, 449);
  ctx.scale(.62, .52);
  ctx.translate(-573, -463);
  ctx.clip(new Path2D('M517 424L519 396 533 375 565 364 583 373 593 389 610 398 609 428 602 418 597 447 591 438 589 452 602 463 568 463 566 435 551 425 537 440 529 427 524 433 524 414Z'));
  ctx.drawImage(src, 0, 0);
  ctx.restore();
  // Keep the little pine in front of the western wall.
  ctx.save();
  ctx.translate(-39, -27);
  ctx.clip(new Path2D('M376 472L372 457 382 452 384 443 394 437 402 439 408 443 421 445 425 455 418 467 403 464 386 469Z'));
  ctx.drawImage(src, 0, 0);
  ctx.restore();
  // Original crowns of the pines and the foreground eaves.
  ctx.save();
  ctx.clip(new Path2D(
    'M264 312H360L365 335 349 340 340 349 320 355 330 396 326 404 329 415 349 427 344 442H264Z ' +
    'M367 379L381 375 393 376 406 384 416 395 406 396 404 399 395 398 377 394 368 393Z ' +
    'M490 439H546Q560 430 566 443L562 456 580 478H495Z ' +
    'M480 371H523L537 365 543 375 527 380 522 391 515 398 510 395 493 388Z ' +
    'M328 828L365 805 361 789 373 788 377 803 465 803 468 791 480 793 479 806 504 813V841H328Z ' +
    'M674 836L691 818 738 804 733 789 744 788 751 799 826 799 833 790 842 796 837 804 860 818V843H674Z ' +
    'M1530 838Q1529 821 1567 814L1561 793 1572 790 1585 804H1667V846H1530Z'));
  ctx.drawImage(src, 0, 0);
  ctx.restore();
  ctx.restore();
}

function roads({ road, rect }) {
  // Lower terrace and the two flights of stairs through the retaining wall.
  road(15, 195, 621, 392, 622, 773, 625, 927, 638, 1212, 641, 1517, 633, 1582, 622);
  road(10, 1580, 622, 1623, 605, 1659, 577);
  road(11, 1631, 600, 1653, 582);
  road(21, 284, 629, 285, 673, 262, 752, 246, 817);
  road(19, 1270, 643, 1273, 680, 1290, 753, 1309, 824);
  rect(223, 803, 268, 839);
  rect(1287, 805, 1334, 841);
  // The cart stands against the wall, above the curve to the postern.
  road(9, 201, 623, 154, 625, 110, 611, 66, 590, 30, 565, 12, 534);
  road(8, 66, 588, 92, 579);

  // The covered entrance opens onto a stone roundel. Leave the bronze
  // brazier solid, with a passage on either side and steps up to the hall.
  rect(496, 507, 537, 629);
  road(15, 516, 519, 512, 487, 481, 451);
  rect(402, 436, 495, 460);
  rect(402, 399, 425, 448);
  rect(470, 398, 491, 451);
  rect(406, 392, 485, 407);
  rect(415, 381, 472, 403);
  road(8, 409, 419, 376, 411, 347, 405, 347, 386);
  road(8, 479, 405, 502, 401, 564, 391);
  road(9, 558, 393, 565, 373);
  road(8, 507, 484, 505, 448, 491, 440);

  // The long central staircase bends twice. A narrow path around the
  // flower bed connects the bell landing back to the lower steps.
  road(22, 870, 630, 867, 575, 847, 509, 813, 449, 787, 326, 797, 222);
  road(10, 821, 451, 881, 444, 934, 445, 956, 463, 955, 480, 903, 507, 852, 514);
  rect(868, 432, 921, 448);

  // Ridge market. Keep the walking band below the stall baskets.
  road(8, 144, 197, 214, 216, 408, 220, 512, 215, 555, 223, 644, 225, 729, 222, 798, 218,
    958, 223, 1193, 218, 1420, 217, 1512, 206, 1553, 190);
  road(12, 152, 200, 146, 177, 174, 125, 161, 68, 174, 27);
  road(13, 168, 51, 179, 24);
  road(12, 1553, 190, 1538, 154, 1497, 91, 1480, 39);
  road(12, 795, 221, 820, 199, 865, 177);
  road(10, 195, 215, 80, 225, 65, 319, 40, 392, 13, 431);

  // Side thresholds fan out from the centre of the stone market. The
  // narrowest crossing stays below the display tables and the baskets.
  for (const [x, y, street] of [
    [44,221,225],[219,203,218],[256,205,218],[305,211,218],
    [378,217,222],[449,214,218],[486,198,215],[570,218,224],
    [649,223,228],[701,215,223],[753,200,218],[915,213,222],
    [982,222,227],[1052,218,224],[1118,216,222],[1211,208,219],
    [1294,210,218],[1382,202,215],[1420,207,217],[1474,204,211],
  ]) road(8,x,street,x,y);
  road(8,153,167,134,162,83,159);
  road(8,80,225,42,223);
  road(8,851,183,854,157,797,155);
  road(8,1532,143,1601,145,1638,146);
  road(9,243,732,80,732);
  // Lower residential terraces now have a continuous doorstep lane.
  road(8,261,786,504,786,649,785,856,785,1095,800,1298,799);
  road(7,1305,813,1522,814);
  road(8,496,787,492,776);
  road(8,758,785,758,774);
  road(8,1166,800,1166,791);

  // Shared spring court. Enter under the open arch and pass between the
  // lamps and the pool rim. Each flight stops at the last door beside the cascade.
  rect(1330, 519, 1374, 642);
  road(11, 1352, 525, 1300, 520, 1245, 517, 1193, 503, 1162, 486, 1116, 488, 1083, 478);
  road(10, 1346, 519, 1400, 515, 1441, 497, 1481, 475, 1504, 444);
  road(6.5, 1161, 489, 1161, 454); // Gap between the bench and planter.
  road(9, 1161, 454, 1128, 444, 1143, 410, 1195, 369, 1187, 350);
  road(8, 1142, 410, 1128, 397);
  road(8, 1136, 448, 1104, 445, 1073, 464);
  road(9, 1482, 475, 1504, 444, 1473, 420, 1455, 382, 1400, 354, 1404, 335);
  road(8, 1455, 382, 1476, 371);
  road(8, 1496, 442, 1527, 426);
  road(8, 1114, 483, 1086, 492, 1081, 514);
}

const lamps = [
  [237, 661], [334, 663], [199, 791], [304, 791], [1229, 666], [1325, 665],
  [1258, 795], [1351, 793], [468, 538], [570, 537], [391, 334], [494, 334],
  [816, 582], [920, 562], [787, 457], [868, 456], [747, 305], [825, 314],
  [770, 224], [847, 225], [1286, 590], [1421, 590], [1184, 478], [1270, 496],
  [1445, 465], [1076, 430], [1511, 397],
];

const fronts = [
  // Only the roofs cover the actor. The openings below the lintels stay clear.
  [409, 424, 207, 105,
    'M410 479 Q443 497 464 445 L460 430 L477 440 L546 439 L557 427 Q557 473 609 474 L602 495 L610 516 L566 519 L549 526 L481 526 L456 517 L418 519Z', 527],
  [1284, 495, 133, 64,
    'M1286 532 Q1307 539 1315 502 L1326 509 L1374 509 L1388 499 Q1386 530 1414 531 L1400 547 L1379 547 Q1349 538 1317 550 L1293 545Z', 550],
  [1195, 244, 281, 205,
    'M1198 411 L1215 382 L1241 375 L1259 337 L1252 305 L1270 282 L1298 282 L1319 249 L1345 249 L1364 285 L1373 345 L1406 356 L1419 370 L1446 386 L1468 439 L1398 432 L1368 413 L1322 440 L1272 433 L1223 445Z', 441],
  [430, 399, 38, 35, 'M431 408 L439 411 L438 401 L457 401 L458 411 L465 410 L463 432 L434 432Z', 432],
];

function spring(ctx, t, close, fog) {
  ctx.save();
  ctx.strokeStyle = '#c3fff2';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 5; i++) {
    const p = (t * 0.37 + i / 5) % 1;
    ctx.globalAlpha = (1 - p) * (close ? 0.9 : 0.65);
    ctx.beginPath();
    ctx.ellipse(1305, 443 + p * 24, 12 + p * 78, 4 + p * 19, 0, 0.1, 3.05);
    ctx.stroke();
  }
  ctx.fillStyle = '#ecfffa';
  for (const [x, y, len] of [[1332, 318, 28], [1296, 377, 20], [1275, 406, 26], [1310, 409, 30]]) {
    for (let i = 0; i < 7; i++) {
      const f = (i * 0.39 + t * 2.7) % 1;
      ctx.globalAlpha = 0.8 * Math.sin(Math.PI * f);
      ctx.fillRect(x + (i * 5 % 13) - 6 + f * 3, y + f * (len - 6), 1.6, 7);
    }
  }
  if (fog) {
    for (let i = 0; i < 8; i++) {
      const f = (t * 0.2 + i * 0.39) % 1;
      ctx.globalAlpha = 0.13 * Math.sin(f * Math.PI);
      ctx.beginPath();
      ctx.ellipse(1240 + i * 17 + 19 * f, 463 - 29 * f, 17 + 19 * f, 5 + 6 * f, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function populate(actor, t, slot) {
  const night = slot === 'night';
  const person = (role, x, y, dir, offset = 0, moving = false) =>
    actor(role, x, y, 1, dir, t + offset, moving);
  // Pause at each end of a delivery, with a different beat for each carrier.
  function carry(a, b, y, phase) {
    const length = b - a;
    const d = ((t + phase) * 29) % (2 * (length + 62));
    const back = d > length + 62;
    const step = back ? d - length - 62 : d;
    const offset = Math.min(step, length);
    person('porter', back ? b - offset : a + offset, y, back ? -1 : 1, phase, step < length);
  }
  if (!night) {
    person('merchant', 541, 217, 1);
    person('woman', 940, 220, -1, 1.3);
    person('merchant', 1008, 222, -1, 1.9);
    carry(659, 735, 225, 2);
    carry(1069, 1365, 221, 4);
  }
  person('elder', 413, 405, 1);
  person('child', 479, 439, -1, 0.7);
  person(night ? 'lantern' : 'woman', 1134, 447, 1, 2);
  person('elder', 1476, 475, -1, 1.3);
  person(night ? 'lantern' : 'merchant', 74, 584, 1, 0.9);
  if (!night) carry(204, 356, 618, 0);

  // The relief passes the outgoing watch on a second line of paving.
  const watch = (t % 20) / 10;
  const stride = Math.min(1, Math.max(0, (watch % 1 - 0.24) * 2));
  const dx = 141 * (watch < 1 ? stride : 1 - stride);
  const moving = stride > 0 && stride < 1;
  person(night ? 'lantern' : 'guard', 617 + dx, 617, watch < 1 ? 1 : -1, 0, moving);
  person('guard', 758 - dx, 632, watch < 1 ? -1 : 1, 1.1, moving);
  person(night ? 'lantern' : 'guard', 942, 453, -1, 1.8);
  if (night) carry(1000, 1200, 639, 6);

}

function paint(ctx, life, t, slot, fog, id) {
  spring(ctx, t, id === 'heights-spring', fog);
  ctx.save();
  // The same five-petal mark appears on the rent cart in the north quarter.
  ctx.fillStyle = '#ffde8a';
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 0.4;
    ctx.fillRect(511 + 4 * Math.sin(a), 478 + 4 * Math.cos(a), 2.5, 2.5);
    ctx.fillRect(91 + 3 * Math.sin(a), 544 + 3 * Math.cos(a), 2, 2);
  }
  // Smoke drifts off the tripod without covering the school landing.
  ctx.fillStyle = '#fff4d5';
  for (let i = 0; i < 11; i++) {
    const f = (t * 0.37 + i / 11) % 1;
    ctx.globalAlpha = (1 - f) * (id === 'heights-estate' ? 0.9 : 0.6);
    ctx.fillRect(448 + 5 * Math.sin(8 * f + t) + 6 * f, 406 - 46 * f, 1.8 + f * 2, 3);
  }
  const beat = (t + 8) % 10;
  if (slot==='night') {
    ctx.globalAlpha=1;
    const swing=beat<1.25 ? Math.sin(beat*8)*Math.exp(-beat*2)*.47 : 0;
    ctx.save();
    ctx.translate(892,375);
    ctx.rotate(swing);
    ctx.fillStyle='#513135';ctx.fillRect(-2,0,4,26);
    ctx.fillStyle='#f8c969';ctx.fillRect(-1,6,2,16);
    ctx.fillStyle='#a05423';ctx.fillRect(-4,20,8,6);
    ctx.fillStyle='#ffee94';ctx.fillRect(-3,21,6,2);
    ctx.restore();
  }
  if (beat < 1.25) {
    ctx.globalAlpha = 0.64 * (1 - beat / 1.25);
    ctx.strokeStyle = '#ffec9a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(892, 408, 15 + beat * 26, 5 + beat * 11, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export const heights = { drawDoors, sites, roads, lamps, fronts, populate, paint };
