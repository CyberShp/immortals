/* exported W, H, sites, portalIn, portalBack, length, ground, deckY */
'use strict';
// Coordinates of the approved D frame, measured at the sole of the standing foot.
// The pixel road behind the shop is painted in a second, larger framing.
const W = 1672,
  H = 941,
  ox = 71,
  oy = 368,
  kx = 0.532,
  ky = 0.532;
const loc = (x, y) => [(x - ox) / kx, (y - oy) / ky];
const plot = (x, y) => [x * kx + ox, y * ky + oy];
const rect = (l, t, r, b) => [l, t, r, t, r, b, l, b];
const fromPlate = (poly) =>
  poly.map((n, i) => (i % 2 ? (n - oy) / ky : (n - ox) / kx));
const worldMap = mesh([
  [1, rect(108, 579, 1592, 637)],
  [1, rect(931, 358, 1016, 1162)],
  [1, rect(998, 511, 1342, 616)],
  [1, rect(1211, 484, 1342, 579)],
  // Gate and its five treads divide two otherwise separate regions.
  [2, rect(1234, 376, 1320, 500)],
  [3, rect(1090, 305, 1346, 363)],
  [3, rect(1234, 353, 1320, 384)],
  [3, rect(1115, 258, 1162, 321)],
  [0, rect(1227, 280, 1360, 345)],
  // Three landings on a continuous stone arch. Remove the rectangular
  // approximation through the balustrades before applying the deck profile.
  [0, rect(402, 544, 783, 667)],
  [
    4,
    [
      382, 588, 428, 568, 505, 552, 595, 547, 676, 551, 758, 569, 810, 589, 810,
      631, 758, 615, 661, 589, 589, 586, 514, 589, 430, 607, 382, 628,
    ],
  ],
  [1, rect(194, -21, 271, 601)],
  [1, [239, 12, 252, -120, 270, -240, 326, -230, 300, 6]],
  [1, fromPlate([113, 503, 119, 226, 138, 214, 145, 366, 122, 523])],
  [
    1,
    fromPlate([
      812, 678, 912, 678, 976, 659, 1000, 637, 1016, 601, 1023, 338, 1003, 316,
      1003, 290, 1041, 291, 1070, 325, 1076, 568, 1060, 630, 1036, 667, 986,
      690, 903, 704, 807, 704,
    ]),
  ],
  [1, fromPlate(rect(559, 282, 1034, 317))],
  [1, fromPlate(rect(870, 302, 1025, 331))],
  [1, fromPlate(rect(968, 267, 1006, 308))],
  [1, fromPlate(rect(749, 247, 828, 298))],
  [5, fromPlate(rect(759, 98, 812, 256))],
  [1, fromPlate(rect(759, 87, 812, 103))],
  [1, fromPlate(rect(647, 304, 695, 330))],
  [1, fromPlate(rect(97, 677, 235, 702))],
  [
    1,
    fromPlate([
      98, 676, 126, 678, 128, 704, 63, 705, 61, 947, 29, 947, 23, 851, 44, 717,
      64, 686,
    ]),
  ],
  [1, fromPlate(rect(24, 938, 82, 981))],
  [1, fromPlate(rect(53, 971, 224, 999))],
]);
const roomMap = mesh([
  [
    6,
    [
      247, 437, 620, 437, 656, 360, 788, 355, 817, 299, 886, 299, 902, 356,
      1001, 358, 1054, 440, 1417, 440, 1510, 597, 1561, 765, 1557, 824, 913,
      824, 893, 913, 773, 913, 762, 824, 105, 824, 105, 712,
    ],
  ],
  [
    0,
    [
      302, 565, 570, 565, 571, 615, 643, 619, 642, 698, 559, 710, 555, 791, 294,
      791, 283, 695, 196, 686, 195, 616, 282, 615,
    ],
  ],
  [
    0,
    [
      1117, 563, 1406, 563, 1408, 604, 1483, 613, 1483, 696, 1413, 706, 1401,
      794, 1112, 791, 1113, 690, 1034, 688, 1036, 610, 1118, 608,
    ],
  ],
  [6, rect(790, 288, 897, 367)],
]);
const sites = {
  start: [970, 628],
  stone: [580, 575],
  river: [970, 392],
  gate: [1275, 514],
  chef: [1205, 336],
  entry: [1140, 265],
  rear: [1130, -88],
  rack: loc(985, 278),
  east: loc(1051, 460),
  view: loc(784, 96),
  south: [973, 1122],
  room: [837, 589],
  fromBack: [847, 300],
  fromFront: [835, 899],
  counter: [1238, 465],
  lunch: [715, 654],
};
const portalIn = [1140, 323],
  portalBack = [1127, -130];
const floorMap = () => (place === 'room' ? roomMap : worldMap);
const length = (x, y, u, v) => Math.hypot(x - u, y - v);
function ground(x, y) {
  if (place === 'bridge')
    return { z: 0, offset: 0, kind: 'wood', name: '悬桥' };
  const n = floorMap().at(x, y);
  if (n === 6 || n === 3)
    return {
      z: 45,
      offset: 0,
      kind: n === 6 ? 'wood' : 'stone',
      name: n === 6 ? '堂内' : '前院',
    };
  if (n === 2 || n === 5) {
    const count = n === 2 ? 5 : 14,
      h = n === 2 ? 9 : 10;
    const t =
      clamp(n === 2 ? (476 - y) / 94 : (251 - plot(x, y)[1]) / 153, 0, 1) *
      count;
    const step = Math.floor(t) + smooth(((t % 1) - 0.31) * 2.6);
    return {
      z: h * step,
      offset: h * (t - step),
      kind: 'stone',
      name: n === 2 ? '门阶' : '山阶',
    };
  }
  if (n === 4)
    return {
      z: 39 * clamp(1 - ((x - 595) / 202) ** 2, 0, 1),
      offset: 0,
      kind: 'stone',
      name: '石桥',
    };
  const name =
    y < -430
      ? '山径'
      : y < -60
        ? '屋后'
        : x > 1580
          ? '东巷'
          : x < 401
            ? '枫下'
            : y > 880
              ? '村口'
              : y < 500 && x < 1044
                ? '水车'
                : '铺前';
  return { z: name === '山径' ? 140 : 0, offset: 0, kind: 'stone', name };
}
function deckY(x) {
  if (x <= 397 || x >= 795) return 604;
  return 604 - 38 * (1 - ((x - 596) / 199) ** 2);
}
