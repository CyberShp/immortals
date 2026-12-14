/* Portrait atlas, fixed frontal camera. Coordinates reference the uncut master sheets.
 * All transforms and clipping operate on layers, never on individual facial features.
 * The same six calls are used for desktop, browser and Godot baking. */
function portraitEngine(images, rects) {
  const eyeLine = 422,
    cx = 360;
  const eyes = [
    [
      [225, 189],
      [668, 189],
      [1112, 197],
      [1556, 190],
    ],
    [
      [226, 648],
      [670, 648],
      [1114, 662],
      [1556, 651],
    ],
  ];
  // origin of eye line in the hair socket, horizontal and vertical scale.
  const hairFit = [
    [
      [225, 243, 1.55, 1.46],
      [636, 252, 1.52, 1.48],
      [1053, 255, 1.5, 1.47],
      [245, 881, 1.54, 1.45],
      [643, 875, 1.53, 1.49],
      [1060, 871, 1.47, 1.46],
    ],
    [
      [224, 247, 1.47, 1.46],
      [622, 259, 1.46, 1.43],
      [1052, 261, 1.45, 1.44],
      [230, 863, 1.46, 1.45],
      [632, 855, 1.44, 1.49],
      [1054, 837, 1.41, 1.49],
    ],
  ];
  // bottom of the V, scale, target Y, contour of the open neckline from left to right
  const collars = [
    [
      [
        275,
        171,
        1.59,
        704,
        [
          [218, 81],
          [228, 101],
          [248, 133],
          [275, 171],
          [306, 129],
          [327, 99],
          [334, 81],
        ],
      ],
      [
        795,
        158,
        1.59,
        696,
        [
          [738, 79],
          [752, 101],
          [775, 132],
          [795, 158],
          [824, 121],
          [849, 87],
          [851, 76],
        ],
      ],
      [
        1317,
        157,
        1.53,
        692,
        [
          [1254, 74],
          [1267, 91],
          [1296, 128],
          [1317, 157],
          [1340, 124],
          [1370, 87],
          [1381, 73],
        ],
      ],
      [
        283,
        610,
        1.57,
        692,
        [
          [216, 520],
          [236, 546],
          [255, 575],
          [283, 610],
          [311, 569],
          [325, 544],
          [344, 521],
        ],
      ],
      [
        797,
        612,
        1.58,
        702,
        [
          [744, 540],
          [759, 564],
          [777, 588],
          [797, 612],
          [818, 586],
          [842, 556],
          [853, 539],
        ],
      ],
      [
        1315,
        613,
        1.6,
        697,
        [
          [1263, 536],
          [1274, 557],
          [1296, 588],
          [1315, 613],
          [1336, 586],
          [1359, 556],
          [1369, 538],
        ],
      ],
    ],
    [
      [
        272,
        166,
        1.39,
        719,
        [
          [213, 79],
          [225, 101],
          [249, 137],
          [272, 166],
          [297, 135],
          [318, 105],
          [332, 79],
        ],
      ],
      [
        792,
        154,
        1.4,
        715,
        [
          [737, 78],
          [749, 99],
          [772, 130],
          [792, 154],
          [819, 121],
          [843, 89],
          [848, 76],
        ],
      ],
      [
        1314,
        155,
        1.38,
        709,
        [
          [1254, 76],
          [1269, 100],
          [1291, 127],
          [1314, 155],
          [1339, 122],
          [1367, 88],
          [1372, 75],
        ],
      ],
      [
        277,
        607,
        1.41,
        705,
        [
          [217, 521],
          [233, 545],
          [252, 575],
          [277, 607],
          [301, 574],
          [320, 541],
          [331, 522],
        ],
      ],
      [
        795,
        611,
        1.42,
        722,
        [
          [740, 540],
          [756, 562],
          [779, 592],
          [795, 611],
          [815, 586],
          [834, 559],
          [845, 539],
        ],
      ],
      [
        1316,
        613,
        1.41,
        712,
        [
          [1262, 536],
          [1274, 561],
          [1292, 585],
          [1316, 613],
          [1337, 587],
          [1360, 555],
          [1369, 534],
        ],
      ],
    ],
  ];
  const preset = (person, stage) => ({
    person,
    stage,
    face: [0, 1, 1, 2, 1, 3][stage],
    robe: stage,
    hair: stage,
    bg: true,
  });
  const order = ['bg', 'back', 'neck', 'robe', 'face', 'hair'];
  function layer(g, s, part) {
    const { person: p, stage: i, face: f, hair: h, robe: r } = s;
    const prefix = 'p' + p + '_';
    g.save();
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    if (part === 'bg') {
      if (s.bg) {
        const b = images['bg_' + i];
        g.drawImage(
          b,
          0,
          -[33, 36, 32, 9, 7, 44][i],
          720,
          (720 * b.height) / b.width,
        );
        const shade = g.createRadialGradient(355, 392, 204, 360, 410, 670);
        shade.addColorStop(0, 'rgba(21,25,32,0)');
        shade.addColorStop(1, 'rgba(18,18,32,0.42)');
        g.fillStyle = shade;
        g.fillRect(0, 0, 720, 960);
      }
    } else if (part === 'back' || part === 'hair') {
      const name = prefix + 'hair_' + h,
        [ax, ay, sx, sy] = hairFit[p][h];
      const [x, y] = rects[name];
      g.translate(cx, eyeLine);
      if (part === 'hair') {
        // Remove the central tail from the front plane below cheek height.
        g.beginPath();
        g.moveTo(-420, -480);
        g.lineTo(420, -480);
        g.lineTo(420, 620);
        const d = p
          ? [64, 69, 65, 64, 66, 71][h]
          : [119, 120, 133, 124, 119, 120][h];
        g.lineTo(d + 52, 620);
        g.bezierCurveTo(d + 53, 423, d + 25, 316, d, 196);
        g.bezierCurveTo(d - 6, 155, 94, 118, 91, 66);
        g.lineTo(-91, 66);
        g.bezierCurveTo(-96, 113, -d + 6, 152, -d, 196);
        g.bezierCurveTo(-d - 26, 338, -d - 35, 439, -d - 57, 620);
        g.lineTo(-420, 620);
        g.closePath();
        g.clip();
      } else {
        // Under the ears, close the socket using the shaded, inner mass of hair.
        const gray = h === 5,
          side = gray ? '#a39692' : h === 3 ? '#34202b' : '#34272b',
          middle = gray ? '#615967' : '#140f18';
        const shade = g.createLinearGradient(-169, 0, 169, 0);
        shade.addColorStop(0, side);
        shade.addColorStop(0.32, middle);
        shade.addColorStop(0.64, middle);
        shade.addColorStop(1, side);
        g.beginPath();
        g.moveTo(-156, -40);
        g.bezierCurveTo(-162, 60, -142, 107, -113, 180);
        g.lineTo(-92, 230);
        g.lineTo(90, 230);
        g.bezierCurveTo(146, 130, 161, 55, 155, -45);
        g.closePath();
        g.fillStyle = shade;
        g.fill();
        g.beginPath();
        g.rect(-390, 85, 780, 530);
        g.clip();
      }
      g.scale(sx, sy);
      g.drawImage(images[name], x - ax, y - ay);
    } else if (part === 'neck' || part === 'face') {
      const name = prefix + 'face_' + f,
        [x, y] = rects[name],
        [ex, ey] = eyes[p][f],
        a = images[name];
      g.translate(cx, eyeLine);
      if (part === 'neck') {
        // Finish the natural jaw shadow before continuing the skin under the V.
        // Reflect a short strip rather than enlarging rows of pixels vertically.
        // An opaque underpainting prevents hairline alpha gaps at fractional UI scales.
        // Its whole area is inside the neck and behind the robe.
        const base = g.createLinearGradient(-52, 0, 52, 0);
        base.addColorStop(0, '#d59776');
        base.addColorStop(0.5, '#b98065');
        base.addColorStop(1, '#895748');
        g.fillStyle = base;
        g.fillRect(-56, 142, 112, 132);
        const agedMan = !p && f === 3;
        const seam = p ? (f === 2 ? 199 : 212) : 222;
        g.beginPath();
        g.rect(-113, 80, 226, seam - 79);
        g.clip();
        g.drawImage(a, x - ex, y - ey);
        g.restore();
        g.save();
        g.translate(cx, eyeLine);
        const depth = p ? 26 : 29;
        const strip = (y0, flip) => {
          g.save();
          g.translate(0, y0 + (flip ? depth : 0));
          if (flip) g.scale(1, -1);
          if (agedMan) {
            // A narrow piece from each cheek side avoids echoing the tip of the beard.
            g.drawImage(
              a,
              ex - x - 70,
              ey - y + seam - depth,
              49,
              depth,
              -57,
              0,
              57,
              depth,
            );
            g.drawImage(
              a,
              ex - x + 21,
              ey - y + seam - depth,
              49,
              depth,
              0,
              0,
              57,
              depth,
            );
          } else {
            g.drawImage(
              a,
              ex - x - 55,
              ey - y + seam - depth,
              110,
              depth,
              -55,
              0,
              110,
              depth,
            );
          }
          g.restore();
        };
        strip(seam, true);
        strip(seam + depth, false);
        strip(seam + depth * 2, true);
        g.beginPath();
        g.rect(-47, seam, 94, 72);
        g.clip();
        const falloff = g.createLinearGradient(0, seam, 0, 267);
        falloff.addColorStop(0, 'rgba(66,32,32,0)');
        falloff.addColorStop(1, 'rgba(65,31,30,.31)');
        g.fillStyle = falloff;
        g.fillRect(-55, seam, 110, 88);
      } else {
        g.beginPath();
        g.moveTo(-149, 91);
        g.lineTo(-149, -2);
        g.lineTo(-122, -18);
        g.lineTo(-123, -62);
        g.quadraticCurveTo(-91, -167, 0, -166);
        g.quadraticCurveTo(98, -166, 123, -62);
        g.lineTo(125, -17);
        g.lineTo(149, -2);
        g.lineTo(149, 91);
        g.lineTo(99, 92);
        g.lineTo(90, 119);
        g.lineTo(40, 178);
        g.lineTo(0, 185);
        g.lineTo(-40, 178);
        g.lineTo(-90, 119);
        g.lineTo(-99, 92);
        g.closePath();
        if (!p && f === 3) {
          g.moveTo(29, 167);
          g.lineTo(38, 184);
          g.lineTo(19, 211);
          g.lineTo(1, 236);
          g.lineTo(-12, 217);
          g.lineTo(-38, 186);
          g.lineTo(-37, 168);
          g.closePath();
        }
        g.clip();
        g.drawImage(a, x - ex, y - ey);
      }
    } else if (part === 'robe') {
      const name = prefix + 'robe_' + r,
        [x, y] = rects[name],
        [ax, ay, scale, top, path] = collars[p][r];
      g.translate(cx, top - (p ? 47 : 30));
      g.scale(scale, scale);
      g.translate(-ax, -ay);
      g.beginPath();
      g.moveTo(path[0][0], ay - 213);
      path.forEach(([a, b]) => g.lineTo(a, b));
      g.lineTo(path[path.length - 1][0], ay - 213);
      g.lineTo(ax + 300, ay - 213);
      g.lineTo(ax + 300, ay + 360);
      g.lineTo(ax - 300, ay + 360);
      g.lineTo(ax - 300, ay - 213);
      g.closePath();
      g.clip();
      g.drawImage(images[name], x, y);
    }
    g.restore();
  }
  function draw(c, s, parts = order) {
    const g = c.getContext('2d');
    g.save();
    g.setTransform(c.width / 720, 0, 0, c.height / 960, 0, 0);
    g.clearRect(0, 0, 720, 960);
    for (const part of parts) layer(g, s, part);
    g.restore();
    return c;
  }
  return { draw, order, preset };
}
if (typeof module !== 'undefined' && module.exports)
  module.exports = portraitEngine;
