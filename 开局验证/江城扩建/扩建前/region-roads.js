// Surveyed on the 1672 × 941 painting. Coordinates in the public interface
// are always the existing 1280 × 720 stage coordinates, including footfalls.
import { createNavigator } from './navigation.js';
import { SCENES, STAGE_WIDTH } from './scenes.js';

export const SCALE = STAGE_WIDTH / 1672;
const point = (x, y) => ({ x: x * SCALE, y: y * SCALE });
function place(id, x, y, lampX, lampY, width, height, detail) {
  return {
    id,
    name: SCENES[id].name,
    ...point(x, y),
    lamp: point(lampX, lampY),
    width: width * SCALE,
    height: height * SCALE,
    detail,
  };
}

// Foot and roof targets are intentionally distinct. No sign is part of the painting.
export const PLACES = [
  place('family-hall', 524, 156, 524, 111, 163, 82, '正堂门开着，廊下落了一地金叶。'),
  place('courtyard', 524, 326, 524, 260, 100, 76, '穿过这道门，就是家里的练武场。'),
  place('academy-hall', 153, 220, 126, 178, 130, 145, '书院在石阶尽头，塔檐挂着铜铃。'),
  place('tea-house', 180, 417, 105, 372, 160, 106, '茶楼窗下，一条水巷穿城而过。'),
  place('craft-lane', 110, 739, 105, 689, 162, 80, '沿江的彩棚下，炉火还旺着。'),
  place('south-street', 518, 613, 614, 553, 144, 74, '从面棚往东，石桥那头就是山路。'),
  place('river-pier', 471, 785, 512, 753, 90, 60, '青石阶下，跳板一头搭上了船舷。'),
  place('ferry-deck', 343, 830, 282, 827, 208, 118, '登上红帆船，回头还能望见长街。'),
  place('herb-slope', 1090, 507, 1092, 476, 148, 95, '花丛间有条小径，往北通到药圃。'),
  place('medicinal-valley', 1026, 231, 1019, 190, 111, 90, '茅屋旁的田埂上开着紫花。'),
  place('bamboo-woods', 1375, 320, 1344, 269, 139, 88, '竹梢挨得密，只漏下几星日光。'),
  place('cliff-pavilion', 1511, 146, 1550, 95, 98, 81, '从古亭往下看，红帆只有巴掌大。'),
  place('old-shrine', 1466, 447, 1482, 405, 123, 89, '一对石灯守着旧祠的门。'),
  place('moon-bridge', 965, 775, 1044, 733, 133, 62, '石栏断了，旧桥边还留着一截石阶。'),
  place('mist-cave', 1393, 702, 1370, 667, 93, 85, '过了潭上的汀步，水声从洞里传来。'),
  place('hidden-grotto', 1610, 607, 1610, 561, 86, 92, '石壁裂开一道缝，透出冰蓝的光。'),
];
export const BY_ID = Object.fromEntries(PLACES.map((p) => [p.id, p]));
export function hitPlace(x, y) {
  return PLACES.find((p) => Math.abs(x - p.lamp.x) < p.width / 2 && Math.abs(y - p.lamp.y) < p.height / 2);
}

// A ribbon follows the centre of each street, flight of stairs and stepping stone.
// Rounded joints close the inside corners without extending across the bank.
export function makeRoads(access, inset = 0) {
  const walkable = [];
  const open = (...ids) => ids.some((id) => access[id].kind !== 'closed');
  function area(...xy) {
    walkable.push(xy.map((v) => v * SCALE));
  }
  function square(cx, cy, ...xy) {
    area(...xy.map((v, i) => v + Math.sign((i % 2 ? cy : cx) - v) * inset));
  }
  function road(r, ...points) {
    r -= inset;
    for (let i = 0; i < points.length; i += 2) {
      const [x, y] = [points[i], points[i + 1]];
      area(
        x - r,
        y - r * 0.45,
        x - r * 0.45,
        y - r,
        x + r * 0.45,
        y - r,
        x + r,
        y - r * 0.45,
        x + r,
        y + r * 0.45,
        x + r * 0.45,
        y + r,
        x - r * 0.45,
        y + r,
        x - r,
        y + r * 0.45,
      );
      if (!i) continue;
      const a = points[i - 2],
        b = points[i - 1],
        s = r / Math.hypot(x - a, y - b);
      const nx = (y - b) * s,
        ny = (a - x) * s;
      area(a + nx, b + ny, x + nx, y + ny, x - nx, y - ny, a - nx, b - ny);
    }
  }
  const hill = open('medicinal-valley', 'bamboo-woods', 'cliff-pavilion', 'old-shrine', 'herb-slope');
  const coast = open('moon-bridge', 'mist-cave', 'hidden-grotto');
  const outside =
    hill ||
    coast ||
    open('south-street', 'river-pier', 'ferry-deck', 'tea-house', 'craft-lane', 'academy-hall');
  const west = open('academy-hall', 'tea-house');
  if (open('family-hall')) {
    square(524, 188, 493, 151, 554, 151, 565, 211, 550, 228, 496, 230, 485, 196);
    road(14, 524, 208, 524, 322);
  }
  if (open('family-hall', 'courtyard')) {
    road(22, 524, 322, 524, 348);
  }
  if (outside) {
    if (open('courtyard', 'family-hall')) road(23, 524, 345, 524, 614);
    road(17, 262, 605, 518, 613, 740, 603);
    square(520, 601, 487, 570, 551, 570, 557, 639, 493, 644);
    if (west) {
      road(25, 272, 598, 283, 468, 290, 371);
      if (open('academy-hall')) road(16, 290, 376, 274, 343, 206, 291, 157, 225, 140, 202);
      if (open('tea-house')) road(10, 282, 426, 253, 426, 222, 411, 198, 410, 164, 424, 145, 427);
    }
    if (open('craft-lane', 'river-pier', 'moon-bridge', 'mist-cave', 'ferry-deck', 'hidden-grotto')) {
      road(23, 521, 617, 522, 728);
      road(14, 458, 741, 558, 741);
      if (open('craft-lane')) road(10, 110, 739, 465, 741);
      if (open('river-pier', 'ferry-deck')) {
        road(14, 492, 741, 479, 774, 453, 793);
        road(12, 472, 779, 448, 794, 426, 820);
        if (open('ferry-deck')) road(8, 433, 814, 399, 814, 354, 830, 343, 830);
      }
    }
    if (hill) {
      road(
        11,
        731,
        603,
        794,
        581,
        843,
        559,
        885,
        548,
        916,
        551,
        967,
        572,
        1018,
        576,
        1081,
        557,
        1140,
        555,
        1175,
        536,
        1228,
        518,
        1226,
        482,
        1250,
        456,
        1292,
        446,
        1280,
        405,
      );
      square(
        1110,
        495,
        1012,
        511,
        1048,
        462,
        1134,
        437,
        1211,
        443,
        1232,
        472,
        1213,
        502,
        1148,
        551,
        1080,
        558,
      );
      road(13, 1138, 530, 1135, 552);
      if (open('medicinal-valley')) {
        road(10, 1280, 405, 1190, 379, 1180, 345, 1111, 317, 1090, 281, 1045, 262, 1026, 231);
        road(8, 1052, 264, 1120, 251, 1131, 236, 1124, 218, 1098, 201);
      }
      if (open('bamboo-woods', 'cliff-pavilion')) {
        road(10, 1280, 405, 1359, 365, 1356, 339, 1375, 320, 1416, 301);
        if (open('cliff-pavilion'))
          road(10, 1416, 301, 1473, 282, 1484, 248, 1509, 219, 1540, 204, 1527, 186, 1494, 158, 1532, 121);
      }
    }
    if (open('old-shrine', 'hidden-grotto', 'mist-cave')) {
      if (hill) road(9, 1288, 445, 1328, 466, 1399, 494);
      if (open('old-shrine')) road(11, 1399, 494, 1444, 477, 1466, 447);
    }
    if (coast) {
      road(10, 548, 741, 730, 752, 815, 783, 940, 784, 965, 775);
      if (open('mist-cave', 'hidden-grotto', 'old-shrine')) {
        road(
          9,
          962,
          775,
          1005,
          741,
          1049,
          722,
          1089,
          718,
          1138,
          735,
          1199,
          779,
          1230,
          793,
          1291,
          792,
          1399,
          792,
          1508,
          783,
          1581,
          749,
          1610,
          729,
          1616,
          698,
          1607,
          670,
          1615,
          645,
          1581,
          622,
        );
        road(9, 1581, 622, 1520, 600, 1475, 574, 1478, 552, 1419, 519, 1399, 494);
        if (open('mist-cave')) road(8, 1284, 791, 1300, 767, 1364, 736, 1393, 702);
        if (open('hidden-grotto')) road(8, 1575, 621, 1610, 607);
      }
    }
  }
  return { walkable };
}

export function createRegionNav(access) {
  // Leave a two-pixel shoulder for the actual feet. Otherwise a smoothed
  // path may graze a concave bend between samples and stall at high refresh.
  const floor = createNavigator(makeRoads(access));
  const path = createNavigator(makeRoads(access, 2.7), 4);
  return { ...floor, findPath: path.findPath, nearestWalkable: path.nearestWalkable };
}
