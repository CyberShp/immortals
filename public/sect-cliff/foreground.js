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
    for (const [depth, points] of [...outsideRails, ...loggiaFront]) {
      shapes.push({
        points: scaled(points),
        depth: typeof depth === 'number' ? depth * factor : scaled(depth),
      });
    }
  }
  const masks = shapes.map(({ points, depth, openings }) => {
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
      left: Math.min(...xs),
      right: Math.max(...xs),
      top: Math.min(...ys),
      bottom: Math.max(...ys),
    };
  });
  // The caller has already saved the canvas and positioned it on this plate.
  // Cut the sprite itself. Repainting the background over a figure would also
  // erase another disciple standing in front of the same post.
  return function clipActor(ctx, x, y, height, plateWidth) {
    const toWorld = 1000 / plateWidth,
      h = height * toWorld;
    x *= toWorld;
    y *= toWorld;
    let scaled = false;
    for (const mask of masks) {
      if (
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
