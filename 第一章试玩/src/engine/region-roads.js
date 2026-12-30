// Surveyed on the 1672 × 941 painting. Coordinates in the public interface
// are always the existing 1280 × 720 stage coordinates, including footfalls.
import { createNavigator } from './navigation.js';
import { SCENES, STAGE_WIDTH } from './scenes.js';

export const SCALE = STAGE_WIDTH / 1672;
export const INNER_SCALE = 2 * SCALE;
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
// A few roof/sign rectangles extend over another doorstep. Return those
// small pieces of floor to walking, keeping each lamp and gate clickable.
const floorBelowSigns = {
  'west-tea': [54, 409, 70, 431],
  'tea-house': [54, 409, 119, 431],
  'south-street': [589, 582, 686, 599],
  'west-quay': [48, 728, 65, 746],
  'craft-lane': [147, 721, 174, 738],
  'river-pier': [466, 718, 485, 734],
  'ferry-deck': [372, 761, 402, 795],
  'inner-north-herb': [1314, 130, 1339, 148],
  'inner-east-tea': [1590, 356, 1616, 379],
  'inner-east-quay': [1594, 599, 1621, 612],
};
export function hitPlace(x, y, places = PLACES) {
  return places.find((p) => {
    const inside = Math.abs(x - p.lamp.x) < p.width / 2 && Math.abs(y - p.lamp.y) < p.height / 2;
    if (!inside) return false;
    const floor = floorBelowSigns[p.id];
    if (!floor) return true;
    const scale = p.id.startsWith('inner-') ? INNER_SCALE : SCALE;
    return x < floor[0] * scale || y < floor[1] * scale || x > floor[2] * scale || y > floor[3] * scale;
  });
}

// A ribbon follows the centre of each street, flight of stairs and stepping stone.
// Rounded joints close the inside corners without extending across the bank.
export function roadBuilder(inset = 0, scale = SCALE) {
  const walkable = [];
  function area(...xy) {
    walkable.push(xy.map((v) => v * scale));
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
  return { walkable, square, road };
}

export function makeRoads(access, inset = 0) {
  const { walkable, square, road } = roadBuilder(inset);
  const open = (...ids) => ids.some((id) => access[id].kind !== 'closed');
  const hill = open('medicinal-valley', 'bamboo-woods', 'cliff-pavilion', 'old-shrine', 'herb-slope');
  const coast = open('moon-bridge', 'mist-cave', 'hidden-grotto');
  const outside =
    hill ||
    coast ||
    open('south-street', 'river-pier', 'ferry-deck', 'tea-house', 'craft-lane', 'academy-hall');
  const homeLane = access['city-north-home']?.kind === 'cross';
  const west = homeLane || open('academy-hall', 'tea-house');
  if (open('family-hall')) {
    square(524, 188, 493, 151, 554, 151, 565, 211, 550, 228, 496, 230, 485, 196);
    road(14, 524, 149, 524, 175);
    road(12, 524, 208, 524, 322);
    // The household garden is behind the wall. Neither its pond nor its
    // two walks can be reached from the public lane outside the west wing.
    road(9, 451, 241, 524, 239, 596, 240, 658, 239);
    road(8, 452, 242, 468, 219, 469, 184, 491, 181);
  }
  if (open('family-hall', 'courtyard')) {
    road(19, 524, 325, 524, 348);
  }
  if (outside) {
    if (open('courtyard', 'family-hall')) {
      // Both housing blocks face south. Keep the sides of the street
      // clear of the courtyard walls, even at breaks in the tree cover.
      road(23, 524, 345, 524, 614);
    }
    // The shops face south across this street. Leave the next row's
    // upturned eaves below the actual walking line.
    road(10, 261, 604, 331, 596, 476, 596, 523, 609, 579, 596, 729, 594, 741, 604);
    road(8, 396, 590, 467, 590);
    road(8, 589, 589, 680, 589);
    // A continuous bank runs on the south side of the canal railing.
    // Turn north at its west end for the two doors beneath the maple.
    road(9, 270, 604, 218, 617, 135, 617, 91, 607, 86, 589);
    road(9, 86, 589, 19, 589);
    square(520, 601, 487, 570, 551, 570, 557, 639, 493, 644);
    if (west) {
      road(25, 272, 586, 283, 468, 290, 371);
      if (open('academy-hall')) {
        road(16, 290, 376, 274, 343, 206, 291, 157, 225, 140, 202);
        road(9, 104, 198, 154, 198);
        if (access['city-north-school']?.kind === 'cross') {
          road(10, 140, 202, 86, 201, 61, 188, 57, 163);
        }
        if (access['city-sluice']?.kind === 'cross') {
          // A second landing above the long stair, west of the public lane.
          road(10, 190, 268, 218, 268, 232, 252, 235, 234);
        }
      }
      // The public lane joins the foot of the academy stairs. Its entire
      // upper run stays west of the family wall, even with the house shut.
      if (homeLane) road(10, 290, 374, 269, 342, 269, 319, 277, 257, 287, 165, 289, 118);
      if (open('tea-house')) {
        road(10, 282, 426, 253, 426, 222, 411, 198, 410, 164, 424, 145, 427);
        road(10, 147, 427, 101, 427, 69, 420, 59, 416);
      }
      if (access['west-tea']?.kind === 'cross') road(10, 148, 428, 109, 430, 73, 426, 43, 424);
    }
    if (open('craft-lane', 'river-pier', 'moon-bridge', 'mist-cave', 'ferry-deck', 'hidden-grotto')) {
      road(23, 521, 617, 522, 728);
      road(14, 458, 741, 558, 741);
      if (open('craft-lane')) {
        road(10, 58, 738, 110, 739, 465, 741);
        road(8, 85, 737, 85, 728, 165, 728);
        road(9, 165, 739, 165, 729);
        road(9, 302, 741, 302, 721, 315, 721);
        road(10, 458, 740, 478, 725);
        // The short loading berths stop before the ship. Its boarding
        // ramp remains reachable only from the eastern pier.
        road(8, 143, 739, 141, 766, 126, 781);
        road(8, 396, 742, 389, 771, 383, 785);
      }
      road(9, 543, 741, 615, 739, 683, 744, 728, 746);
      road(9, 620, 740, 625, 724, 646, 724);
      if (access['west-quay']?.kind === 'cross') road(10, 110, 739, 34, 735);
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
        road(9, 1026, 231, 1018, 216);
        road(8, 1045, 262, 990, 257, 970, 251);
        road(8, 1052, 264, 1120, 251, 1131, 236, 1124, 218, 1098, 201);
      }
      if (open('bamboo-woods', 'cliff-pavilion')) {
        road(10, 1280, 405, 1359, 365, 1356, 339, 1375, 320, 1416, 301);
        if (open('cliff-pavilion'))
          road(10, 1416, 301, 1473, 282, 1484, 248, 1509, 219, 1540, 204, 1527, 186, 1494, 158, 1532, 121, 1552, 113);
      }
    }
    if (open('old-shrine', 'hidden-grotto', 'mist-cave')) {
      if (hill) road(9, 1288, 445, 1328, 466, 1399, 494);
      if (open('old-shrine')) road(10, 1399, 494, 1444, 477, 1466, 447, 1478, 433);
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

export function createRegionNav(access, build = makeRoads) {
  // Leave a two-pixel shoulder for the actual feet. Otherwise a smoothed
  // path may graze a concave bend between samples and stall at high refresh.
  const floor = createNavigator(build(access));
  const path = createNavigator(build(access, 2.7), 4);
  return { ...floor, findPath: path.findPath, nearestWalkable: path.nearestWalkable };
}
