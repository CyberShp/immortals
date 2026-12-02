// Distances are square world units after compilation. The thresholds follow the
// foot of each solid object: a sloping bridge changes depth along its length.
function depthAt(line, x) {
  if (typeof line === 'number') return line;
  if (x <= line[0][0]) return line[0][1];
  for (let i = 1; i < line.length; i++) {
    const [bx, by] = line[i];
    if (x <= bx) {
      const [ax, ay] = line[i - 1];
      return ay + ((by - ay) * (x - ax)) / (bx - ax);
    }
  }
  return line[line.length - 1][1];
}

// Rails use separate bands and pickets. The scenery and figures remain visible
// through their openings. Baselines below are traced on the 960×540 panorama.
function stoneRail(line, postXs, height = 6, width = 1.8) {
  const band = (top, bottom) => [
    ...line.map(([x, y]) => [x, y - top]),
    ...line.map(([x, y]) => [x, y - bottom]).reverse(),
  ];
  const pieces = [
    [line, band(1.6, 0)],
    [line, band(height - 1.6, height - 2.6)],
  ];
  for (const x of postXs) {
    const y = depthAt(line, x);
    pieces.push([
      y,
      [
        [x - width / 2, y],
        [x - width / 2, y - height + 0.5],
        [x - width / 3, y - height],
        [x + width / 3, y - height],
        [x + width / 2, y - height + 0.5],
        [x + width / 2, y],
      ],
    ]);
  }
  return pieces;
}

const outsideRails = [
  // Danfeng forecourt: the southern rail breaks at the stairs on the right.
  ...stoneRail(
    [
      [350, 342.7],
      [378, 346],
      [406, 348],
      [438, 350],
      [456, 354],
      [466, 357],
    ],
    [350, 358, 366, 379, 394, 408, 427, 440, 458],
    6.2,
    2,
  ),
  ...stoneRail(
    [
      [509, 355],
      [529, 351.5],
      [549, 347.5],
      [573, 342.5],
    ],
    [509, 526, 541, 555, 568],
    7,
    2.2,
  ),
  // Parapets along the two switchbacks below the maple. The inside of the
  // bend is open; none of these bands cuts across the stair landing.
  ...stoneRail(
    [
      [363, 397],
      [391, 403.4],
      [422, 410.5],
      [442, 415.5],
    ],
    [363, 381, 396, 408, 419, 433],
    6.6,
    2,
  ),
  ...stoneRail(
    [
      [416, 392.8],
      [446, 384.9],
      [476, 377.4],
      [503, 371.2],
      [520, 368.2],
    ],
    [418, 439, 451, 467, 490, 501, 519],
    5.6,
    1.8,
  ),
  ...stoneRail(
    [
      [421, 391.5],
      [440, 395],
      [463, 400.2],
      [483, 405.1],
      [504, 409.5],
    ],
    [421, 440, 455, 474, 491],
    5.2,
    1.6,
  ),
  // West arched bridge: the near rim and its posts follow the arch.
  ...stoneRail(
    [
      [246, 330],
      [253, 329],
      [264, 325],
      [278, 321.9],
      [290, 320.9],
      [300, 321.8],
      [310, 325],
      [322, 330],
      [335, 335],
      [346, 337.5],
    ],
    [251, 258, 275, 291, 303, 318, 332, 345],
    6.8,
    1.65,
  ),
  // Morning court's front and east rails. Leave the south stair opening.
  ...stoneRail(
    [
      [450, 232.8],
      [468, 238.5],
      [489, 243.5],
      [497, 245.4],
    ],
    [450, 462, 475, 487, 496],
    6.2,
    2,
  ),
  ...stoneRail(
    [
      [539, 247.5],
      [563, 250],
      [605, 253.3],
      [636, 255.6],
      [664, 257.7],
    ],
    [540, 557, 570, 585, 596, 610, 623, 640, 657, 664],
    6.6,
    2,
  ),
  ...stoneRail(
    [
      [664, 257.7],
      [680, 252.0],
      [697, 245],
      [706, 240.2],
      [713, 226.8],
      [724, 218.1],
      [735, 207],
    ],
    [664, 679, 687, 696, 706, 712, 718, 727, 735],
    6.3,
    1.8,
  ),
  // Curved open bridge beyond the east loggia.
  ...stoneRail(
    [
      [685, 347.6],
      [701, 343.4],
      [716, 340.0],
      [730, 339.2],
      [743, 341.0],
      [761, 346.2],
    ],
    [686, 696, 706, 718, 732, 746, 759],
    7,
    1.65,
  ),
  // Trial court parapet and the entrance terrace; both have real breaks at stairs.
  ...stoneRail(
    [
      [248, 514.4],
      [269, 514.4],
      [282, 515.5],
      [296, 519],
    ],
    [248, 263, 276, 289],
    6.8,
    2,
  ),
  ...stoneRail(
    [
      [321, 521],
      [399, 521],
    ],
    [322, 347, 365, 380, 399],
    6.3,
    2,
  ),
  ...stoneRail(
    [
      [455, 521.5],
      [479, 521.5],
      [511, 521.8],
      [529, 521.2],
      [547, 518.5],
      [578, 507.6],
    ],
    [456, 477, 496, 517, 529, 545, 558, 578],
    7,
    2.2,
  ),
  ...stoneRail(
    [
      [578, 507.6],
      [620, 507.8],
      [644, 507.8],
    ],
    [579, 600, 619, 642],
    6.5,
    2,
  ),
];

const loggiaFront = [
  // Painted wooden rail and roof trim run at different depths. In particular
  // the east end rests about nine pixels lower than the west end.
  [
    [
      [581, 343],
      [660, 346],
      [685, 351],
    ],
    [
      [572, 319.5],
      [578, 316],
      [583, 313.8],
      [592, 310.2],
      [600, 303.6],
      [604, 301.7],
      [604, 304.6],
      [662.5, 306.7],
      [664.5, 304.1],
      [667.4, 304.8],
      [664.6, 308.2],
      [665.1, 310],
      [675, 314.5],
      [685.7, 316.2],
      [691.1, 315.5],
      [693.3, 313.9],
      [693.7, 316.1],
      [690.8, 320.1],
      [684.5, 322.0],
      [683, 325.4],
      [668.3, 321.7],
      [659.7, 319.2],
      [603, 317.7],
      [597.4, 319.2],
      [583, 321],
      [574.2, 321.9],
    ],
  ],
  ...stoneRail(
    [
      [581, 342.6],
      [601, 341.7],
      [620, 342],
      [645, 343.3],
      [660.5, 344.4],
      [684.7, 349.9],
    ],
    [581, 599, 616, 632, 648, 664, 684],
    8,
    1.45,
  ),
  // The close posts reach the near sill; the set of thinner posts on the far
  // side is already behind people walking through the covered bridge.
  ...[
    [582.2, 321, 342.7],
    [599, 318.2, 342.1],
    [615.4, 318.2, 341.5],
    [632.2, 318.5, 342.2],
    [648.7, 318.8, 343],
    [665.1, 320.1, 345],
    [684.4, 323, 349.6],
  ].map(([x, top, y]) => [
    y + 0.6,
    [
      [x - 0.85, top],
      [x + 0.85, top],
      [x + 0.9, y],
      [x - 0.9, y],
    ],
  ]),
];

// Each near edge changes depth at its front corner; the irregular top follows
// the leaves and blossoms that protrude above the raised brick bed.
const herbBeds = [
  // Western broad-leaf bed.
  [
    [
      [296.2, 227.2],
      [312.5, 228.8],
      [334.0, 224.0],
    ],
    [
      [333.5, 220.6],
      [331.9, 219.9],
      [331.5, 217.9],
      [327.8, 216.5],
      [325.4, 216.5],
      [325.0, 215.1],
      [319.5, 214.9],
      [310.9, 216.8],
      [309.5, 216.2],
      [309.4, 217.0],
      [301.4, 218.4],
      [299.8, 220.2],
      [300.5, 221.4],
      [299.1, 222.2],
      [297.0, 226.1],
      [313.0, 228.1],
      [331.8, 224.2],
      [333.6, 222.8],
    ],
  ],
  // Marigolds beside the inspection path.
  [
    [
      [314.4, 239.8],
      [336.6, 241.6],
      [353.9, 230.6],
    ],
    [
      [353.9, 228.4],
      [349.9, 227.2],
      [349.5, 226.1],
      [346.0, 225.8],
      [338.4, 226.1],
      [336.8, 225.2],
      [331.5, 225.5],
      [329.6, 226.2],
      [328.0, 225.8],
      [326.9, 226.2],
      [326.8, 227.2],
      [322.5, 227.9],
      [320.0, 231.2],
      [317.2, 232.5],
      [316.2, 233.8],
      [316.4, 235.0],
      [314.4, 237.2],
      [314.5, 239.1],
      [318.8, 240.1],
      [321.1, 239.1],
      [324.9, 240.1],
      [326.4, 239.6],
      [336.5, 240.6],
      [343.8, 237.0],
      [353.9, 229.6],
    ],
  ],
  // Southern broad-leaf bed.
  [
    [
      [355.4, 241.1],
      [379.4, 243.1],
      [393.8, 235.2],
    ],
    [
      [355.5, 239.6],
      [355.6, 240.2],
      [379.6, 242.2],
      [385.1, 239.9],
      [386.8, 240.2],
      [390.9, 238.2],
      [391.5, 235.2],
      [393.4, 234.2],
      [392.6, 231.8],
      [393.1, 231.1],
      [392.5, 229.9],
      [389.8, 228.6],
      [390.1, 228.0],
      [388.4, 228.6],
      [386.9, 227.5],
      [374.4, 226.1],
      [368.8, 226.6],
      [367.5, 228.0],
      [366.4, 227.4],
      [364.9, 228.9],
      [362.5, 228.9],
      [362.4, 229.8],
      [360.6, 230.5],
      [356.4, 235.4],
      [357.2, 236.6],
    ],
  ],
  // Pink blossoms at the central crossing.
  [
    [
      [341.5, 225.5],
      [362.8, 227.2],
      [372.9, 223.1],
    ],
    [
      [341.8, 224.9],
      [344.1, 225.0],
      [344.8, 225.8],
      [363.6, 227.1],
      [369.6, 224.6],
      [372.2, 221.9],
      [369.8, 218.1],
      [361.1, 217.4],
      [358.8, 217.8],
      [358.6, 217.1],
      [356.2, 217.9],
      [352.8, 216.8],
      [350.9, 218.5],
      [347.0, 218.4],
      [346.2, 219.9],
      [343.9, 220.0],
      [343.8, 221.6],
    ],
  ],
  // Purple flower spikes.
  [
    [
      [341.8, 219.6],
      [352.1, 220.5],
      [360.1, 218.1],
    ],
    [
      [357.9, 205.0],
      [355.4, 204.9],
      [355.5, 207.8],
      [353.4, 206.5],
      [351.8, 207.5],
      [351.6, 208.2],
      [350.9, 208.4],
      [351.0, 210.0],
      [348.2, 211.4],
      [347.2, 213.6],
      [344.1, 212.8],
      [343.8, 214.9],
      [343.0, 215.5],
      [343.2, 217.4],
      [341.9, 218.2],
      [342.0, 219.5],
      [349.5, 220.2],
      [351.9, 219.2],
      [354.0, 220.4],
      [360.0, 218.0],
      [359.6, 215.5],
      [360.5, 214.4],
      [360.0, 208.4],
      [358.2, 207.4],
    ],
  ],
  // Silver-leaf herbs.
  [
    [
      [359.9, 219.5],
      [376.5, 220.8],
      [384.6, 217.4],
    ],
    [
      [360.1, 215.6],
      [360.4, 217.5],
      [361.1, 217.2],
      [361.4, 218.5],
      [362.9, 219.2],
      [364.2, 218.9],
      [366.8, 219.9],
      [377.2, 220.6],
      [383.1, 218.0],
      [383.4, 217.1],
      [382.6, 214.6],
      [379.9, 212.1],
      [380.0, 210.4],
      [374.6, 210.2],
      [369.9, 208.9],
      [368.1, 209.1],
      [367.1, 210.4],
      [364.5, 209.8],
      [364.0, 211.2],
      [362.8, 211.6],
      [361.4, 213.5],
      [362.0, 214.6],
    ],
  ],
  // Eastern marigolds.
  [
    [
      [376.4, 226.9],
      [399.9, 228.1],
      [406.1, 225.5],
    ],
    [
      [406.0, 223.8],
      [404.6, 223.4],
      [404.6, 222.4],
      [403.8, 222.2],
      [403.0, 220.8],
      [395.5, 220.4],
      [394.6, 219.2],
      [392.6, 218.5],
      [391.1, 219.6],
      [390.8, 218.9],
      [388.9, 218.8],
      [388.4, 219.4],
      [387.4, 218.8],
      [384.8, 220.2],
      [382.5, 220.0],
      [377.6, 224.8],
      [376.6, 224.6],
      [376.5, 226.5],
      [400.0, 228.0],
      [405.6, 225.6],
    ],
  ],
];

// The four legs cast separate silhouettes, leaving the space under the table open.
function diningTable(top, legs) {
  const [west, , near, east] = legs;
  const baseline = [west, near, east].map(([x, , y]) => [x, y]);
  return [
    [baseline, top],
    ...legs.map(([x, topY, footY, halfWidth]) => [
      footY,
      [
        [x - halfWidth, topY],
        [x + halfWidth, topY],
        [x + halfWidth, footY],
        [x - halfWidth, footY],
      ],
    ]),
  ];
}
const diningTables = [
  ...diningTable(
    [
      [462.9, 312.7],
      [471.1, 310.1],
      [484.4, 311.8],
      [485.0, 312.6],
      [484.0, 313.7],
      [477.7, 315.9],
      [463.0, 314.0],
    ],
    [
      [464.2, 314.0, 318.7, 0.55],
      [468.3, 314.7, 317.4, 0.6],
      [477.5, 315.4, 319.7, 0.65],
      [483.4, 313.3, 318.1, 0.6],
    ],
  ),
  ...diningTable(
    [
      [503.7, 315.4],
      [511.2, 313.0],
      [525.8, 314.3],
      [526.3, 315.3],
      [525.5, 316.4],
      [519.1, 318.9],
      [503.9, 316.9],
    ],
    [
      [505.3, 316.7, 321.3, 0.55],
      [509.7, 317.3, 320.2, 0.6],
      [518.6, 318.6, 322.4, 0.7],
      [524.8, 316.4, 320.6, 0.6],
    ],
  ),
];

export function clipSceneActors(scene, aspect) {
  const shapes = (scene.occluders || []).map(
    ({ frontY, depth, points, openings }) => ({
      points: points.map(([x, y]) => [x, y * aspect]),
      openings: openings?.map((hole) => hole.map(([x, y]) => [x, y * aspect])),
      depth: depth ? depth.map(([x, y]) => [x, y * aspect]) : frontY * aspect,
    }),
  );
  if (scene.id === 'outside') {
    const factor = 1000 / 960;
    const scaled = (points) => points.map(([x, y]) => [x * factor, y * factor]);
    function addShapes(items, belowTools) {
      for (const [depth, points] of items) {
        shapes.push({
          points: scaled(points),
          depth: typeof depth === 'number' ? depth * factor : scaled(depth),
          belowTools,
        });
      }
    }
    addShapes([...outsideRails, ...loggiaFront], false);
    addShapes([...herbBeds, ...diningTables], true);
  }
  const masks = shapes.map(({ points, depth, openings, belowTools }) => {
    const path = new Path2D();
    path.rect(-2000, -2000, 5000, 5000);
    for (const polygon of [points, ...(openings || [])]) {
      polygon.forEach(([x, y], i) =>
        i ? path.lineTo(x, y) : path.moveTo(x, y),
      );
      path.closePath();
    }
    const xs = points.map(([x]) => x),
      ys = points.map(([, y]) => y);
    return {
      path,
      depth,
      belowTools,
      left: Math.min(...xs),
      right: Math.max(...xs),
      top: Math.min(...ys),
      bottom: Math.max(...ys),
    };
  });
  // The caller has already saved the canvas and positioned it on this plate.
  // Cut the sprite itself. Repainting the background over a figure would also
  // erase another disciple standing in front of the same post.
  // Tools and cups extend above their working surface and still pass behind railings.
  return function clipActor(
    ctx,
    x,
    y,
    height,
    plateWidth,
    elevatedProp = false,
  ) {
    const toWorld = 1000 / plateWidth,
      h = height * toWorld;
    x *= toWorld;
    y *= toWorld;
    let scaled = false;
    for (const mask of masks) {
      if (
        (elevatedProp && mask.belowTools) ||
        x + h < mask.left ||
        x - h > mask.right ||
        y + h * 0.27 < mask.top ||
        y - h * 1.5 > mask.bottom ||
        y > depthAt(mask.depth, x) + 0.12
      )
        continue;
      if (!scaled) {
        ctx.scale(1 / toWorld, 1 / toWorld);
        scaled = true;
      }
      ctx.clip(mask.path, 'evenodd');
    }
    if (scaled) ctx.scale(toWorld, toWorld);
  };
}
