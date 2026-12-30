import { createNavigator } from './navigation.js';
import { INNER_SCALE, roadBuilder } from './region-roads.js';

// Surveyed in the source painting's 1672 × 941 coordinates. The inner
// district uses two stage widths and heights, including both eastern exits.
export function makeInnerRoads(access, inset = 0) {
  const { walkable, square, road } = roadBuilder(inset, INNER_SCALE);
  function apron(left, top, right, bottom) {
    square((left + right) / 2, (top + bottom) / 2,
      left, top, right, top, right, bottom, left, bottom);
  }
  const teaEnd = access?.['inner-east-tea']?.kind === 'closed' ? 1570 : 1653;
  const quayEnd = access?.['inner-east-quay']?.kind === 'closed' ? 1570 : 1653;

  // The two main streets carry through to the western gates. Their
  // eastern ends are controlled independently by the streets visited.
  apron(20, 362, teaEnd, 384);
  apron(20, 608, quayEnd, 631);
  apron(240, 349, 269, 764);
  apron(1383, 349, 1415, 749);

  // Sword gallery. The two racks stand on either side of the open arch.
  apron(224, 268, 281, 378);
  square(253, 254, 111, 229, 385, 229, 384, 251, 328, 273, 289, 278,
    216, 278, 169, 270, 111, 252);
  apron(233, 161, 274, 251);
  apron(194, 225, 317, 241);

  // Stairs to the two halls, the tower and the winding passages outside.
  for (const x of [613, 1051]) {
    apron(x - 21, 292, x + 22, 332);
    apron(x - 25, 315, x + 25, 374);
    apron(x - 34, 348, x + 34, 371);
  }
  apron(815, 253, 861, 384);
  road(8, 483, 367, 452, 313, 470, 265, 454, 213, 487, 153);
  if (access?.['inner-north-tower']?.kind !== 'closed') {
    road(8, 487, 153, 511, 147, 587, 145, 651, 145, 697, 151, 738, 150);
  }
  road(8, 739, 366, 741, 330, 727, 303, 743, 274);
  road(8, 936, 367, 936, 326, 948, 302, 934, 272);
  road(8, 1150, 367, 1176, 317, 1168, 267, 1184, 222, 1160, 159, 1147, 151);
  road(8, 1147, 151, 1090, 149, 1038, 149, 981, 151, 952, 151);

  // Upper herb terraces and the furnace landing.
  square(1400, 271, 1387, 197, 1427, 197, 1434, 354, 1435, 377, 1365, 377);
  apron(1386, 197, 1430, 231);
  apron(1382, 200, 1563, 213);
  apron(1502, 197, 1532, 215);
  apron(1381, 178, 1393, 212);
  if (access?.['inner-north-herb']?.kind !== 'closed') apron(1379, 144, 1396, 201);
  // Reach the rear dispensaries from the sides. The planting beds and
  // the raised channel to the sluice stay on the far side of the coping.
  road(8, 1184, 222, 1196, 206, 1218, 154, 1235, 140, 1264, 138, 1338, 139);
  road(8, 1542, 206, 1582, 205, 1593, 175, 1600, 148, 1643, 144);
  apron(1215, 349, 1341, 373);
  apron(1285, 335, 1307, 369);
  apron(1474, 345, 1526, 373);
  if (teaEnd > 1570) apron(1569, 357, 1641, 376);

  // The plaza surrounds a raised stele. Its rear edge passes behind the
  // stone, leaving both side aisles and the front of the pedestal clear.
  apron(814, 372, 858, 496);
  square(840, 464, 805, 412, 877, 412, 928, 439, 951, 486,
    945, 498, 729, 498, 730, 475, 753, 442);
  square(764, 515, 732, 470, 784, 470, 788, 563, 760, 563, 733, 540, 722, 502);
  square(913, 517, 890, 469, 946, 469, 956, 506, 944, 543, 919, 567, 889, 567);
  apron(756, 551, 919, 581);
  apron(823, 553, 858, 764);

  // Forge, cloth and wheel shops, and the lane between the workshops.
  apron(101, 582, 141, 619);
  apron(26, 601, 220, 620);
  apron(47, 584, 61, 618);
  apron(176, 583, 193, 616);
  road(8, 252, 445, 225, 444, 204, 434, 143, 433);
  apron(377, 588, 431, 618);
  apron(602, 581, 634, 618);
  road(8, 520, 615, 514, 552, 529, 500, 524, 464, 505, 438);
  // The winding alley ends at a T. Both rear workshops open here,
  // on the narrow terrace above the awnings of the two front shops.
  road(8, 524, 464, 491, 460, 441, 460, 402, 466);
  road(8, 522, 457, 572, 454, 611, 446, 636, 441);
  apron(294, 599, 432, 618);
  apron(637, 599, 684, 619);
  // The garden's gate opens onto the stone path between its two trees.
  apron(1158, 584, 1220, 618);
  apron(1171, 538, 1206, 603);
  apron(1180, 465, 1200, 556);
  road(8, 1113, 474, 1189, 470, 1266, 476);
  apron(1519, 583, Math.min(quayEnd, 1585), 619);
  apron(1460, 599, Math.min(quayEnd, 1640), 620);
  apron(431, 599, 607, 618);
  apron(95, 601, 206, 623);

  // Warehouse entrances above the river wall.
  apron(29, 744, 1547, 755);
  apron(137, 731, 154, 754);
  apron(492, 708, 561, 754);
  apron(1074, 710, 1115, 754);
  road(8, 1534, 749, 1558, 748, 1579, 730);
  apron(1568, 714, 1594, 738);

  // Stone stairs descend to the two quays. The east wharf is only
  // accessible from the central landing, never through the retaining wall.
  apron(238, 743, 283, 817);
  apron(57, 807, 735, 818);
  apron(245, 811, 263, 853);
  apron(810, 733, 865, 819);
  apron(759, 804, 931, 819);
  apron(810, 805, 864, 841);
  apron(823, 830, 858, 874);
  apron(917, 801, 950, 812);
  apron(940, 806, 1256, 818);
  road(8, 1244, 812, 1267, 856);
  return { walkable, width: 2560, height: 1440 };
}

export function createInnerNav(access) {
  // Eight logical pixels here cover the same distance on the artwork
  // as the four-pixel route grid of either adjoining district.
  const floor = createNavigator(makeInnerRoads(access));
  const path = createNavigator(makeInnerRoads(access, 2.7));
  return { ...floor, findPath: path.findPath, nearestWalkable: path.nearestWalkable };
}
