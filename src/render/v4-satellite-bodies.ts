import type { BodyPoint } from './v4-body-geometry';
// Measured in the delivered platform image pixels. Entire painted silhouettes
// are reserved where the asset has no independently sortable foreground layer.
const south: Record<string, BodyPoint[]> = {
  arena_entry_right: [
    [847, 386],
    [1002, 315],
    [1010, 345],
    [849, 416],
  ],
  arena_entry_left: [
    [598, 501],
    [756, 433],
    [763, 462],
    [600, 540],
  ],
  arena_back: [
    [994, 314],
    [1417, 490],
    [1425, 530],
    [990, 350],
  ],
  arena_front: [
    [600, 510],
    [1015, 696],
    [1015, 739],
    [598, 546],
  ],
  arena_side: [
    [996, 695],
    [1420, 498],
    [1429, 544],
    [1004, 739],
  ],
  rack_left: [
    [614, 440],
    [684, 444],
    [709, 524],
    [630, 541],
  ],
  rack_right: [
    [1033, 311],
    [1101, 316],
    [1129, 404],
    [1054, 414],
  ],
  drum: [
    [1270, 407],
    [1312, 399],
    [1344, 428],
    [1348, 493],
    [1287, 511],
    [1258, 485],
  ],
  dummy_left: [
    [1042, 594],
    [1095, 584],
    [1116, 620],
    [1094, 681],
    [1060, 681],
  ],
  dummy_middle: [
    [1144, 550],
    [1205, 541],
    [1217, 574],
    [1198, 630],
    [1167, 631],
  ],
  dummy_right: [
    [1247, 504],
    [1298, 493],
    [1317, 529],
    [1297, 583],
    [1266, 585],
  ],
  tree_west: [
    [213, 274],
    [253, 238],
    [311, 238],
    [357, 279],
    [342, 367],
    [268, 372],
    [217, 325],
  ],
  tree_south: [
    [483, 406],
    [530, 375],
    [580, 377],
    [622, 427],
    [598, 500],
    [540, 500],
    [499, 458],
  ],
  lamp_south: [
    [402, 358],
    [437, 352],
    [463, 383],
    [450, 443],
    [421, 452],
    [399, 408],
  ],
  edge_front: [
    [29, 214],
    [603, 488],
    [607, 545],
    [32, 273],
  ],
  edge_back_left: [
    [430, 45],
    [653, 132],
    [660, 182],
    [428, 94],
  ],
  edge_back_right: [
    [907, 257],
    [1004, 303],
    [1008, 350],
    [906, 301],
  ],
};
const east: Record<string, BodyPoint[]> = {
  rack_west: [
    [259, 438],
    [337, 452],
    [334, 543],
    [261, 515],
  ],
  rack_front: [
    [348, 476],
    [424, 498],
    [432, 578],
    [350, 554],
  ],
  tree_front: [
    [523, 584],
    [584, 550],
    [654, 543],
    [714, 590],
    [683, 648],
    [628, 680],
    [563, 650],
  ],
  tree_east: [
    [1097, 297],
    [1170, 278],
    [1244, 316],
    [1253, 371],
    [1190, 426],
    [1109, 404],
  ],
  edge_front_west: [
    [28, 380],
    [622, 653],
    [627, 718],
    [25, 442],
  ],
  edge_front_east: [
    [615, 654],
    [1222, 390],
    [1233, 444],
    [622, 720],
  ],
  edge_back: [
    [764, 192],
    [1055, 307],
    [1055, 352],
    [763, 235],
  ],
  lamp_front: [
    [772, 514],
    [813, 524],
    [815, 589],
    [776, 599],
  ],
  lamp_west: [
    [525, 564],
    [560, 574],
    [561, 630],
    [527, 640],
  ],
};
export const v4SatelliteBodies = [
  ...Object.entries(south).map(([id, polygon]) => ({
    id: 'south_' + id,
    polygon: polygon.map(([x, y]): BodyPoint => [x + 188, y + 1302]),
  })),
  ...Object.entries(east).map(([id, polygon]) => ({
    id: 'east_' + id,
    polygon: polygon.map(([x, y]): BodyPoint => [x + 3580, y + 1203]),
  })),
];
// The former watch anchor was on the inner wooden railing.
export const v4SpotOverrides: Record<string, BodyPoint> = {
  S_WATCH_2: [1120, 1720],
  S_DOCK_VIEW: [465, 1510],
};
