import { createRegionNav, roadBuilder } from './region-roads.js';

// Foot coordinates on the 1672 × 941 painting. Adjacent landings overlap
// so the narrower pathfinding surface stays connected at every turn.
export function makeWestRoads(access, inset = 0) {
  const { walkable, square } = roadBuilder(inset);
  const teaEnd = access?.['east-tea']?.kind === 'closed' ? 1558 : 1644;
  const quayEnd = access?.['east-quay']?.kind === 'closed' ? 1558 : 1644;
  function apron(left, top, right, bottom) {
    square((left + right) / 2, (top + bottom) / 2,
      left, top, right, top, right, bottom, left, bottom);
  }

  // The cloud road passes behind the gatehouse, then through the open arch.
  // Keep the far end at y=50 for headroom, including on the route grid.
  const roadTop = access?.['west-port-road']?.kind === 'closed' ? 83 : 50;
  square(645, roadTop, 625, roadTop, 667, roadTop, 686, 238, 619, 238);
  // Outside the arch the pack road continues straight. The ridge stair
  // branches to the right, still beneath the lifted span of the gate.
  if (access?.['west-ridge']?.kind !== 'closed') {
    apron(638, 76, 715, 98);
    apron(690, 50, 715, 95);
  }
  square(659, 269, 621, 212, 687, 212, 697, 325, 617, 325);
  square(659, 342, 616, 308, 696, 308, 730, 332, 730, 361, 590, 361, 590, 332);
  apron(549, 337, 758, 387);

  // The gate avenue and the two uninterrupted eastbound streets.
  apron(464, 374, teaEnd, 402);
  apron(471, 390, 619, 415);
  apron(349, 651, quayEnd, 674);
  square(668, 505, 612, 351, 715, 351, 740, 656, 740, 678, 610, 678, 617, 554);
  apron(587, 381, 738, 438);
  apron(608, 416, 645, 473);
  apron(601, 463, 637, 605);
  apron(711, 391, 753, 431);
  apron(1426, 361, 1455, 393);

  // Sword landing. Skirt the pavilion posts, the three sword plinths,
  // the hanging flags at the cliff edge and the flowering rock gardens.
  apron(463, 377, 481, 455);
  apron(343, 420, 478, 438);
  apron(344, 378, 365, 433);
  apron(397, 412, 434, 436);
  square(354, 505, 205, 463, 260, 438, 318, 424, 421, 424, 481, 440,
    521, 475, 531, 496, 524, 533, 490, 572, 428, 589, 307, 589,
    225, 565, 194, 546, 184, 517, 146, 506, 159, 489, 181, 478);
  apron(503, 495, 637, 529);
  apron(591, 467, 637, 562);
  apron(345, 570, 407, 667);

  // Below the ward's raised basin, skirt the stone dragons. The rear
  // terrace ends at the rim, while the front stairs rise to the lotus.
  apron(938, 388, 1204, 423);
  square(1080, 578, 1037, 562, 1120, 562, 1137, 608, 1023, 608);
  apron(912, 594, 1252, 667);
  apron(860, 511, 874, 558);
  square(921, 572, 860, 544, 870, 544, 917, 558, 961, 558,
    965, 609, 916, 609, 884, 570, 860, 560);
  apron(1273, 510, 1297, 550);
  square(1232, 568, 1196, 559, 1241, 556, 1279, 541, 1297, 541, 1297, 550, 1250, 610, 1196, 610);

  // Both wings share the main gate. The trees and rocks on either side
  // belong to the garden, beyond the edges of the stair and paving.
  const courtEnd = Math.min(1577, quayEnd);
  apron(1489, 537, 1530, 595);
  square(1523, 615, 1471, 582, 1552, 582, courtEnd, 644, courtEnd, 665, 1491, 665, 1483, 630);

  // A single stair cuts the waterfront rail. The timber landing continues
  // out to the short boarding pier alongside the red sail.
  apron(528, 661, 562, 712);
  apron(529, 695, 557, 768);
  apron(416, 757, 556, 771);
  if (access?.['west-port-dock']?.kind !== 'closed') apron(446, 760, 495, 799);

  // Descend between the stone rails and stay clear of the three lamp bases.
  apron(1110, 662, 1241, 759);
  apron(1091, 663, 1260, 691);
  square(1190, 755, 1093, 738, 1267, 738, 1344, 753, 1307, 773,
    1075, 773, 1042, 754);
  apron(1116, 764, 1271, 806);
  apron(1120, 800, 1172, 816);
  apron(1233, 800, 1266, 816);
  return { walkable };
}

export function createWestNav(access) {
  return createRegionNav(access, makeWestRoads);
}
