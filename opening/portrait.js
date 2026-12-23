// Character art is drawn once per appearance on a small, integer texel grid.
// Origin for the bust is the centre of the lower edge, for world sprites the feet.
const INK = '#211723',
  RED = '#b5292d',
  VERMILION = '#f3542f';
const GOLD = '#f1ae53',
  IVORY = '#fff0c6',
  LACQUER = '#732032';
export const skinTones = [
  ['#ffefd4', '#ffe1c3', '#f7ba96', '#d57e68', '#863f41'],
  ['#ffe3b6', '#ffcf9f', '#ea9c73', '#c26554', '#834242'],
  ['#ffcf94', '#ebb17c', '#d47c58', '#a84e41', '#673039'],
  ['#efa56b', '#bc704d', '#9f503c', '#74332f', '#4e2330'],
];
const hairTones = [
  ['#161320', '#242131', '#393444', '#534b5a', '#807078'],
  ['#22141e', '#33212c', '#4a333b', '#704d48', '#a3725a'],
  ['#311a25', '#522a31', '#754133', '#9c5541', '#d78150'],
];
// Lit side, base, shade and occluded fabric.
const clothTones = [
  ['#629e94', '#2f7174', '#204558', '#1e2c42'],
  ['#8492b4', '#505e8c', '#303e63', '#20243e'],
  ['#78b5c8', '#467e9b', '#2d5071', '#21324d'],
];
const muslin = ['#ffedc3', '#e7cfad', '#b49c92', '#73626a'];
function paint(ctx, look) {
  const {
    sex = 0,
    skin = 1,
    hair = 0,
    region = 0,
    color = 0,
    face = 0,
    eyes = 0,
    mark = 0,
    trim = 0,
  } = look;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  function path(d, fill, edge, width = 1.4) {
    const p = new Path2D(d);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(p);
    }
    if (edge) {
      ctx.strokeStyle = edge;
      ctx.lineWidth = width;
      ctx.stroke(p);
    }
    return p;
  }
  function oval(x, y, w, h, fill, edge, width = 1) {
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (edge) {
      ctx.lineWidth = width;
      ctx.strokeStyle = edge;
      ctx.stroke();
    }
  }
  function at(x, y, sx, sy, fn, rotation = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.scale(sx, sy);
    fn();
    ctx.restore();
  }
  function inside(p, fn) {
    ctx.save();
    ctx.clip(p);
    fn();
    ctx.restore();
  }
  return {
    path,
    at,
    oval,
    inside,
    line: (d, c, w = 1) => path(d, null, c, w),
    girl: !!sex,
    hair,
    face,
    mark,
    eyes,
    region,
    trim,
    h: hairTones[color],
    s: skinTones[skin],
    f: clothTones[region] || muslin,
  };
}

function bun({ path, oval, line, h }) {
  oval(0, 0, 18, 18, h[1], INK, 2);
  path('M-14 -10Q4 -24 15 -6Q9 -12 3 -12Q-8 -11 -16 6Q-18 -4 -14 -10', h[2]);
  line('M-16 3Q-10 -15 5 -13M-8 13Q-2 1 15 -2M-6 15Q10 11 15 2', h[0], 1.35);
  line('M-9 -11L-5 -14M-2 -14Q5 -16 9 -11M-13 -3L-9 -7', h[4], 1.5);
  path('M-5 -4Q-2 7 13 1Q11 12 -4 11Q-11 6 -5 -4', h[2]);
  line('M-1 -3Q1 3 8 2M-5 4Q0 10 11 5', h[3]);
}
function tassel({ oval, path, line }) {
  path('M-2 9L-4 19L-2 17L0 21L1 17L4 18L2 9', RED, LACQUER, 0.8);
  line('M0 4V11M-1 10L-2 16', GOLD, 1.4);
  oval(0, 0, 4, 4, GOLD, LACQUER);
  oval(0, 0, 2.5, 2.5, IVORY);
  oval(0, 8, 1.8, 1.8, IVORY, '#783331');
}
// Ribbons and tails have their own silhouette behind the neck.
function backHair(p) {
  const { hair, path, line, h, at } = p;
  if (hair === 0) {
    path(
      'M71 46Q41 57 40 93C40 131 8 135 16 166Q2 152 14 131Q2 146 6 161C-3 136 24 119 24 95C24 65 11 29 55 15Q71 13 84 29L89 45',
      h[1],
      INK,
      2,
    );
    path(
      'M68 24Q32 26 34 65Q38 96 22 119C32 100 21 61 27 47Q37 18 65 19',
      h[2],
    );
    line(
      'M25 60Q25 30 50 21M31 62Q32 44 40 37M25 85Q32 114 12 132M17 135Q41 100 37 72',
      h[3],
      1.2,
    );
    line('M27 48L27 44L31 42L30 39L37 33M41 29L47 26M35 44L38 39', h[4], 1.6);
    path(
      'M45 117Q32 132 37 151Q18 140 41 101Q25 113 21 125Q39 81 38 56Q49 35 72 35L81 110',
      h[0],
      INK,
    );
    path(
      'M57 40Q18 66 12 99Q31 76 53 67Q20 88 8 126L21 116Q22 127 19 133Q34 89 76 72L77 41Z',
      RED,
      LACQUER,
    );
    path(
      'M7 126Q15 96 36 80Q17 106 16 119M12 99Q18 72 44 54Q16 84 12 99',
      VERMILION,
    );
    at(68, 23, 1.17, 1, () => bun(p));
    path('M48 42Q51 20 81 19L89 28Q66 32 62 52Z', RED, LACQUER);
    line('M51 39Q56 24 81 22', VERMILION, 3);
    line('M58 44Q62 28 86 25', GOLD);
  } else if (hair === 1 || hair === 2) {
    if (hair === 2) {
      path('M49 67Q45 104 40 131T23 182L139 182Q157 159 145 85Z', h[1], INK, 2);
      line(
        'M63 111Q39 140 45 164M53 95Q57 118 39 144M134 105L141 157',
        h[2],
        3,
      );
      at(86, 23, 1.18, 0.88, () => bun(p));
      path('M60 30Q87 15 111 26L100 36L65 39Z', RED, LACQUER);
      line('M64 30Q89 20 108 24', GOLD, 2);
      line('M51 34L120 16', INK, 4);
      line('M51 33L120 15', GOLD, 2);
      at(53, 33, 1, 1, () => tassel(p));
    } else {
      path(
        'M65 106C78 123 14 148 32 196Q16 167 25 153Q10 163 4 180Q2 158 23 137Q45 118 52 96Z',
        h[1],
        INK,
        2,
      );
      path('M53 117Q14 145 8 164Q17 143 26 140L23 144Q32 134 53 117', h[3]);
      line('M23 153Q27 141 60 116M12 155Q29 129 42 126', h[2], 2);
      path('M55 111Q25 109 17 134L33 124L25 143Q48 139 62 115Z', RED, LACQUER);
      line('M24 126Q39 111 57 114L32 140', VERMILION, 2);
    }
  } else if (hair === 3) {
    for (const [x, y, scale] of [
      [143, 44, 0.92],
      [53, 39, 1.2],
    ]) {
      at(x, y, scale, scale, () => {
        bun(p);
        path(
          'M-16 4Q-16 -13 4 -17Q-10 -17 -15 -9L-19 -9Q-23 -6 -16 4',
          RED,
          LACQUER,
        );
        line('M-16 5Q-18 -10 0 -17', GOLD, 2);
        path(
          'M-16 0Q-6 15 14 7Q8 23 -17 15L-13 22L-29 17Q-16 12 -16 0',
          RED,
          LACQUER,
        );
        at(-16, 10, 1, 1, () => tassel(p));
      });
    }
  } else if (hair === 5) {
    path('M58 93Q44 127 70 138L83 118Z', h[0], INK, 2);
    path('M48 99Q41 110 52 124L66 121L62 100Z', RED, LACQUER);
    line('M51 104L52 119', GOLD, 2);
  }
}
function braid({ path, line, h, at }) {
  for (let i = 0; i < 6; i++) {
    at(
      59 + Math.round(Math.sin(i * 0.74) * 4),
      117 + 12 * i,
      1 - 0.075 * i,
      1,
      () => {
        path('M-12 -7Q-5 -7 8 10L0 15Q-14 8 -12 -7', h[1], INK, 1.6);
        path('M10 -5Q17 7 -5 15L-7 9Q-4 4 10 -5', h[2], INK, 1.6);
        line('M-9 -2L-7 2L-3 5M9 1L3 7', h[3], 1.5);
        line('M-7 2L-5 4M6 3L3 5', h[4]);
      },
    );
  }
  path('M52 184Q40 194 39 200H66L59 184Z', h[1], INK);
  path('M48 181L60 178L63 187L50 190Z', RED, LACQUER);
  line('M49 185L61 182', GOLD, 2);
}

function collarMotif({ path, line, oval, region }) {
  if (region === 0) {
    line('M-4 -7V6M-6 -3H-2M-3 6L2 1', GOLD);
    path('M-3 5Q6 2 5 -6Q-3 -1 -3 5M-4 -2Q-1 -8 5 -8Q2 -3 -4 -2', GOLD);
  } else if (region === 1) {
    line('M-5 -8H4V3H-2V-4H1V0M5 8H-5V-5', GOLD, 1.45);
  } else if (region === 2) {
    line('M0 -9L5 -4L-4 4L0 8L4 4L-5 -4Z', GOLD, 1.35);
    oval(0, 0, 1.5, 1.5, IVORY);
  }
}
function vest(p) {
  const { path, f, at, line, s, trim, girl } = p;
  path(
    'M82 105L119 113Q113 137 127 145L103 185L70 141Q89 128 82 105Z',
    s[1],
    INK,
    2,
  );
  path('M85 110L117 123L117 142L99 155L85 146L79 137L85 125Z', s[2]);
  path('M85 116L117 132L116 140Q101 140 94 147L81 138Z', s[3]);
  path('M114 140Q108 148 111 150L115 144Z', s[1]);
  path('M78 139Q87 152 106 150L102 165Z', s[2]);
  line('M93 151L101 153M113 151L118 146', s[3], 1.2);
  // Undershirt, lit sleeve crease and wrap.
  path(
    'M12 202Q16 182 24 165Q30 155 75 144L101 164L129 140L160 151Q175 156 182 172L192 202',
    muslin[1],
    INK,
    2,
  );
  path(
    'M17 200Q24 171 33 161Q47 166 56 190L58 200ZM152 150Q178 158 184 186Q176 174 153 170',
    muslin[0],
  );
  path(
    'M20 200Q34 193 36 182L31 192L40 185L51 200M156 199Q169 180 181 181Q167 186 167 200',
    muslin[2],
  );
  line('M25 189L31 182M23 182L25 177M177 173L185 187', IVORY, 2);
  path(
    'M69 143L97 177L135 144L165 152Q157 162 157 202H42Q52 170 35 157Z',
    f[1],
    INK,
    1.8,
  );
  path(
    'M58 150Q52 164 74 194L53 177L63 200H44Q51 172 38 157M72 153L112 187L104 199L79 181M138 156L116 200H97Z',
    f[2],
  );
  path(
    'M116 200L139 148L164 153Q153 165 154 201L148 178Q143 190 136 200L141 169Z',
    f[0],
  );
  path('M81 122Q76 131 82 137L107 165L99 187L67 141Z', muslin[0], INK, 1.3);
  line('M80 146L102 173M79 129L76 136', muslin[2], 2);
  path(
    'M119 131Q125 133 130 142L97 201H78L111 153Q120 143 119 131',
    muslin[0],
    INK,
    1.4,
  );
  line('M123 136Q127 144 95 190', muslin[2], 1.5);
  path('M68 133L101 178L92 192L51 149Z', f[3], INK, 1.4);
  path('M126 135Q142 146 146 146L106 202H82Q116 162 126 135Z', f[3], INK, 1.7);
  line(
    'M68 136L99 178M56 148L91 188M127 139Q112 168 86 199M143 146L104 200',
    trim ? GOLD : f[0],
    1.7,
  );
  if (trim) {
    for (let i = 0; i < 3; i++)
      at(132 - i * 11, 150 + i * 17, 1, 1, () => collarMotif(p), 0.6);
    for (let i = 0; i < 2; i++)
      at(71 + i * 12, 150 + i * 15, 0.92, 0.92, () => collarMotif(p), -0.7);
  }
  line('M151 153Q146 158 142 165M47 153Q52 155 52 162', f[0], 1.4);
  line('M40 158Q49 176 45 199M162 154Q152 173 156 199', f[3], 1.6);
  path('M52 180L54 191L58 199H60L55 188ZM151 175L149 200H153Z', f[2]);
  path('M69 170L58 168L66 175L65 171L83 188ZM78 195L70 191L75 199Z', f[0]);
  path(
    'M164 173L169 163Q169 168 179 169Q170 170 164 173ZM17 196L23 177L22 193L30 190L18 200Z',
    muslin[2],
  );
  line(
    'M32 165L34 169M33 160L35 162M167 159L174 164M174 172L179 176',
    IVORY,
    1.6,
  );
  if (girl && p.region !== -1) {
    path('M121 186Q132 190 139 183L136 191Q128 195 121 191Z', RED, LACQUER);
    at(123, 186, 0.85, 0.85, () => tassel(p));
  } else if (p.region !== -1) {
    path('M117 184L133 184L130 188L113 188Z', RED, LACQUER);
    p.oval(122, 186, 3.4, 3, GOLD, LACQUER, 1);
    p.oval(123, 185, 1.5, 1.3, IVORY);
  }
}

function eye(p, far, young) {
  const { path, oval, inside, line, eyes, s, girl } = p;
  const arch = [0, 0, 4, 5, 3, 2][eyes],
    slope = [-1, -1, -1, -2, 3, -5][eyes];
  const lid =
    [1, 0.74, 0.9, 0.61, 0.96, 0.82][eyes] *
    (young ? 1.14 : 1) *
    (girl ? 1 : 0.9);
  const height = girl ? 2.1 : 3.7,
    rim = girl ? '#331721' : '#2a1a23';
  const y = (girl ? -14 : -13) + (young ? 1 : 0);
  const thick = height + (eyes === 5 ? 1.65 : 0);
  path(
    `M-12 ${y - slope}Q-6 ${y - arch - slope - thick} 2 ${y - arch - thick + 1} L10 ${y + 1}L9 ${y + 3}Q-4 ${y - arch - 1} -12 ${y - slope}`,
    rim,
  );
  // Both eyes use local coordinates from the temple towards the nose.
  p.at(0, 0, 1, lid, () => {
    const outer = [0, -2, -2, -4, -4, 3][eyes];
    line(`M-10 ${outer - 6}Q-1 -14 9 -4`, s[3], 0.8);
    const shape = path(
      `M-11 ${outer}Q-3 -12 8 -4L11 0Q9 7 1 7Q-10 7 -11 ${outer}Z`,
      '#fff3d9',
    );
    inside(shape, () => {
      let k = far ? -1 : 1;
      oval(k, -0.5, 6.9, 8, '#361e26');
      oval(k, 2, 5.5, 5, '#954827');
      oval(k, 4, 4.8, 2.35, '#ee9140');
      oval(k, -1.3, 4.25, 6, '#21151d');
      path('M-14 -8L12 -11L12 -2Q1 -6 -13 -1', '#35203577');
      oval(k + (far ? -2.6 : 2.6), -2, 1.9, 1.95, '#fffbe2');
      oval(k + (far ? 3.5 : -3.5), 2, 1, 1, IVORY);
    });
    line(`M-11 ${outer}Q-5 -10 4 -6L10 -1`, rim, girl ? 2.7 : 2);
    path(`M-6 -6L-14 ${outer - (girl ? 3 : 1.5)}L-10 ${outer + 2}Z`, rim);
    if (girl) line(`M-9 ${outer + 1}L-13 ${outer}`, rim);
    line('M-9 4L-5 6M-1 7L4 7', '#9e5343', 0.95);
  });
}

function faceDetail(p, young) {
  const { path, s, oval, at, mark, face, girl, line, inside } = p;
  const cheeks = [
    'Q146 125 121 135Q114 138 106 135Q79 127 70 105',
    'Q144 121 119 138Q115 140 109 138Q80 126 70 105',
    'L141 115Q130 130 115 139Q100 135 83 121L70 105',
  ];
  const outline = path(
    'M66 91Q67 34 110 42Q157 40 147 101' + cheeks[face] + 'Z',
    s[1],
    INK,
    1.8,
  );
  inside(outline, () => {
    path(
      'M65 67L139 48L145 83L128 69L121 77L119 69L110 77L111 73L89 86L86 81L80 96L82 117L111 139L77 135L60 100Z',
      s[2],
    );
    path('M68 82L77 77L74 94L82 117L67 101', s[3]);
    path(
      'M127 98Q144 70 145 83L146 105Q143 116 134 119Q135 104 127 98',
      s[0] + '7c',
    );
    path(
      'M108 100Q110 93 117 92L119 98L116 109L101 115L91 111Q105 110 108 100',
      s[0] + '9c',
    );
    for (const x of [93, 138]) {
      oval(x, 104, x > 120 ? 7 : 11, 5.25, '#f2665024');
      line(`M${x - 3} 104l2 -2M${x} 105l2 -3M${x + 3} 105l1 -2`, s[3] + '80');
      line(`M${x - 3} 102h2`, s[0], 1.5);
    }
    line('M131 122Q139 115 144 107', s[0], 1.5);
    line('M80 113Q90 128 110 133', s[2], 1.8);
    const iy = young ? 96 : 93;
    at(95, iy, young ? 1.08 : 1, 1, () => eye(p, false, young));
    at(135, iy - 0.65, young ? -0.89 : -0.82, 1, () => eye(p, true, young));
    path(
      'M118 96Q119 103 124 105L119 109L115 109L120 105Q118 100 118 96',
      s[2],
    );
    line('M120 108L123 106', s[4], 1);
    line('M120 103L121 104', s[0], 2);
    if (mark === 1) oval(90, 102.5, 1.35, 1.35, '#4a2727');
    if (mark === 2)
      for (const [x, y] of [
        [98, 104],
        [104, 103],
        [101, 107],
        [111, 103],
        [115, 105],
        [124, 102],
        [130, 104],
        [133, 103],
        [128, 106],
      ])
        oval(x, y, 0.94, 0.9, s[4]);
    const mouth = girl ? '#b64540' : s[4];
    path(
      'M108 117Q112 118 115 117L117 118L120 117L124 116Q120 123 112 121Z',
      girl ? '#e47866' : s[2],
    );
    line('M107 117Q115 120 124 116', mouth, 1.5);
    line('M113 123L118 123', s[2], 1.1);
    line('M115 120L118 120', s[0], 1.4);
  });
  path('M72 94C62 84 53 91 61 102Q64 111 76 110L77 105', s[2], INK, 1.6);
  path('M63 99Q59 91 67 94L72 100Q69 104 72 106L67 104Q68 95 63 99', s[3]);
  line('M62 93L65 92', s[0], 1.6);
  if (girl) {
    oval(68, 109, 2.3, 2.3, GOLD, s[4]);
    oval(68.5, 108, 1.1, 1.1, IVORY);
  }
}

function bangs(p) {
  const { path, h, line, hair, girl, inside } = p;
  const short = hair === 4;
  const fringe = short
    ? 'L162 67L153 65L159 82L149 77L148 93L142 68L138 78L131 69L121 82L117 70L100 75L103 65L83 80L79 75L75 104L69 93L60 90L54 100L51 91L40 93Q46 81 48 71'
    : girl
      ? 'Q154 75 148 89Q149 65 131 57Q129 68 121 73L124 61Q109 79 101 79L105 70Q98 74 88 76Q94 73 95 68Q74 81 80 111L74 105Q72 120 61 121L65 110L60 94L54 87L48 86L48 67'
      : 'Q158 85 148 95Q153 70 133 59Q134 67 126 72L126 64Q118 75 112 76L114 66Q101 76 95 75L100 68L83 75Q73 81 78 106L73 102L67 93L56 105L48 93L49 69';
  const cap = path(
    'M48 69Q48 39 71 31Q98 15 129 30Q146 33 155 59' + fringe + 'Z',
    h[1],
    INK,
    2,
  );
  inside(cap, () => {
    path(
      'M51 93C57 70 71 34 111 31L76 30L67 39L73 33L120 10L167 38L170 96Q133 26 105 37Q75 45 66 70L77 62L64 80L72 75L68 97Z',
      h[2],
    );
    path(
      'M51 88Q54 47 89 36L73 48L90 37Q70 56 65 65L74 60L61 87L68 91L49 100Z',
      h[0],
    );
    path(
      'M149 81L151 62L145 66L137 54Q132 41 117 37Q143 41 149 55L147 47L160 56L160 75Z',
      h[3],
    );
    path(
      'M57 51Q72 29 98 29L90 32L107 27L102 31L124 30Q95 35 82 41L89 36Z',
      h[3],
    );
    path(
      'M94 68Q112 46 126 49Q105 44 82 61L88 59L85 64L98 60L89 70L101 67L112 61Z',
      h[2],
    );
    path(
      'M68 65L73 56L78 55Q89 41 116 39L104 42L112 43L99 48L89 53L93 49Z',
      h[3],
    );
    line(
      'M51 68Q57 39 89 29M55 75Q58 51 75 44M86 42Q94 33 111 33M72 74Q85 54 109 48M95 71Q113 53 123 52M145 80Q141 59 129 57M142 56Q139 48 131 44',
      h[0],
      1.2,
    );
    line(
      'M57 50Q64 36 76 33M79 31L87 29M49 77L50 69M146 71L146 67M103 49L111 47',
      h[3],
      1.25,
    );
    line(
      'M75 55L80 51M81 53L86 48M86 50L88 48M94 46L97 44M138 40L144 45M133 36L135 38M106 26L116 28',
      h[4],
      2.2,
    );
    line(
      'M67 43L72 40M62 59L65 56M91 50L88 53M114 45L118 45M147 48L149 52M155 60L155 64M122 34L128 37',
      '#f0bc83',
      0.85,
    );
  });
  // Crown part and stray hair along the temples.
  path(
    'M81 71Q90 42 127 40Q147 42 155 69Q140 49 125 53Q111 62 103 65L111 58Q99 65 96 65L102 57Z',
    h[1],
  );
  path('M87 57Q107 36 129 43L124 45L134 47Q113 44 99 55L103 50Z', h[3]);
  line('M66 81Q89 50 103 50M80 69Q98 48 117 48M128 46Q146 50 151 70', h[0]);
  line('M141 44Q157 50 158 65M84 64Q96 56 108 52', h[3]);
  line(
    'M107 31Q127 26 136 41M114 33Q124 27 138 33M56 52Q60 32 82 26M63 34Q72 23 84 23',
    h[0],
  );
  line(
    'M85 69Q74 85 82 104M72 87Q73 98 71 108M155 72Q161 60 151 49M97 27Q115 17 128 26',
    h[0],
    1.2,
  );
  if (girl) {
    path('M62 88Q45 100 59 119T51 148Q65 129 51 115T56 82', h[1], INK);
    line('M59 89Q48 103 55 113M62 132L60 139', h[3]);
    line('M145 74Q154 101 146 117M69 112Q65 117 67 123', h[1], 1.6);
  } else if (!short) {
    path('M57 88Q52 103 67 114Q50 111 47 96L44 99L47 81Z', h[1], INK);
    line('M56 101L50 91M54 108L49 102', h[3], 1.4);
  }
  if (girl && hair !== 3 && hair !== 4) {
    // Two silk ribbon knots, a pearl and the short end of a lacquer pin.
    line('M45 61L65 76', INK, 3);
    line('M45 60L65 75', GOLD, 1.6);
    p.at(54, 66, 0.8, 0.8, () => {
      path(
        'M0 0Q-12 -1 -7 -7Q-4 -9 0 -3Q3 -11 7 -8Q11 -4 4 0Q12 4 6 8Q1 9 0 3Q-4 11 -8 7Q-10 2 0 0',
        VERMILION,
        LACQUER,
        1,
      );
      p.oval(0, 0, 3, 3, GOLD);
      p.oval(1, -1, 1.6, 1.6, IVORY);
    });
  }
  if (hair === 4) {
    path('M107 32Q122 26 116 12L124 24L133 19L126 35', h[2], INK, 1.45);
    line('M118 33Q123 26 120 22', h[4]);
  }
  if (hair === 5) braid(p);
}

function portrait(p, young) {
  p.at(
    young ? -6 : 0,
    young ? 3 : 0,
    young ? 1.055 : 1,
    young ? 1.06 : 1,
    () => {
      backHair(p);
      const fit = young ? 0.78 : p.girl ? 0.93 : 1;
      p.at(100 * (1 - fit), young ? -3 : 0, fit, 1, () => vest(p));
      p.at(
        young ? -3 : 0,
        young ? 10 : 0,
        young ? 1.025 : 1,
        young ? 0.9 : 1,
        () => faceDetail(p, young),
      );
      bangs(p);
    },
  );
}
function sprite(w, height) {
  const surface = document.createElement('canvas');
  surface.width = w;
  surface.height = height;
  return surface;
}
// Tint the upper hair and clothing only. The face keeps its original palette
// and every skin and eye detail stays on the artist's native 200 × 200 grid.
const MOOD_TINT = {
  river: [5, 3, -3],
  port: [6, 1, -4],
  island: [-3, 3, 6],
  dawn: [7, 4, -2],
  water: [-2, 3, 4],
};

const QUANTIZE = Uint8Array.from(
  { length: 256 },
  (_, v) => Math.round(v / 9) * 9,
);
const lookKey = (l) =>
  `${l.sex ?? ''}|${l.region ?? ''}|${l.skin ?? ''}|${l.face ?? ''}|${l.eyes ?? ''}|${l.hair ?? ''}|${l.color ?? ''}|${l.mark ?? ''}|${l.trim ?? ''}`;

function pixelGrid(ctx, mood = null) {
  const { width, height } = ctx.canvas;
  const image = ctx.getImageData(0, 0, width, height);
  const { data } = image;
  const tint = MOOD_TINT[mood];
  for (let y = 0; y < height; y++) {
    const light = tint
      ? Math.min(1, Math.max(0, (Math.abs(y - 94) - 46) / 24))
      : 0;
    const tr = tint ? tint[0] * light : 0;
    const tg = tint ? tint[1] * light : 0;
    const tb = tint ? tint[2] * light : 0;
    const row = y * width * 4;
    for (let x = 0; x < width; x++) {
      const i = row + x * 4;
      if (data[i + 3] < 112) {
        data[i + 3] = 0;
        continue;
      }
      data[i + 3] = 255;
      data[i] = QUANTIZE[data[i]] + tr;
      data[i + 1] = QUANTIZE[data[i + 1]] + tg;
      data[i + 2] = QUANTIZE[data[i + 2]] + tb;
    }
  }
  ctx.putImageData(image, 0, 0);
}
const portraits = new Map();
function collect(cache, key, limit, draw) {
  if (!cache.has(key)) {
    if (cache.size >= limit) cache.delete(cache.keys().next().value);
    cache.set(key, draw());
  }
  return cache.get(key);
}
function show(ctx, image, x, y, height) {
  const width = (height * image.width) / image.height;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    image,
    Math.round(x - width / 2),
    Math.round(y - height),
    Math.round(width),
    Math.round(height),
  );
  ctx.restore();
}

export function getPortraitSprite(look, young = false, mood = null) {
  const key = `${lookKey(look)}|${young ? 1 : 0}|${mood || ''}`;
  return collect(portraits, key, 20, () => {
    const canvas = sprite(200, 200);
    const brush = canvas.getContext('2d', { willReadFrequently: true });
    portrait(paint(brush, look), young);
    pixelGrid(brush, mood);
    return canvas;
  });
}

export function drawPortrait(
  ctx,
  look,
  x,
  y,
  height,
  young = false,
  mood = null,
) {
  const image = getPortraitSprite(look, young, mood);
  show(ctx, image, x, y, height);
}

// 140-pixel travel sprite. Every leg pivots opposite its arm. In side view the
// near arm covers the waist, while the far hand may only peek past the chest.
function leg(p, reach, lift, dark, side, back) {
  const { path, line, at } = p;
  const knee = side ? reach * 0.63 + lift * 0.8 : reach * 0.86;
  const hip = side ? 0 : reach * 0.7;
  const foot = side ? reach - lift * 0.5 : reach;
  const cloth = dark ? '#302234' : '#503844';
  const leather = dark ? '#352338' : '#603b34';
  const glint = dark ? '#684646' : '#b47047';
  const shinTilt = Math.atan2(knee - foot, 21);
  const topTilt = Math.atan2(hip - knee, 29 - lift);
  at(foot, 139 - lift, 1, 1, () => {
    at(
      0,
      -5,
      1,
      1,
      () => {
        path('M-7 -25H7L6 0H-6Z', leather, INK, 1.7);
        path('M-7 -17L6 -22L7 -17L-7 -12Z', glint);
        line('M-6 -12L5 -16M-6 -8L5 -12', glint);
      },
      shinTilt,
    );
    at(
      0,
      0,
      side ? 1 : back ? 0.69 : 0.79,
      1,
      () => {
        path('M-6 -11L5 -10Q7 -7 12 -7L14 -2L11 0H-8Z', leather, INK, 1.85);
        path('M-7 -5L-3 -7L0 -2L-7 -2Z', dark ? '#482331' : '#744133');
        line('M6 -7L10 -5M-6 -2H11', glint, 1.5);
      },
      side ? lift * 0.035 : 0,
    );
  });
  at(
    knee,
    115 - lift,
    1,
    1,
    () => {
      path(
        'M-10 -29L10 -29L9 -14L10 -4L7 3Q1 6 -8 3L-10 -5L-8 -11Z',
        cloth,
        INK,
        1.9,
      );
      path('M-6 -19L8 -12L-1 -13L6 -6L-6 -9Z', '#190e1c66');
      line(
        'M-5 1L6 1M-4 -4L3 -2M5 -11L7 -6',
        dark ? '#67424a' : '#87605a',
        1.4,
      );
    },
    topTilt,
  );
}
function sleeve(p, swing, side, back) {
  const { path, line, s, oval, f, at, girl, trim } = p;
  at(
    0,
    0,
    1,
    1,
    () => {
      oval(0, 34, 5.35, 6.6, s[2], INK, 1.8);
      oval(1, 35, 3.7, 4, s[1]);
      if (!back) line('M-4 33L-1 36', s[3], 1.2);
      path(
        girl
          ? 'M-8 2Q-8 -5 0 -6Q10 -5 10 8L12 23L8 27H-9Q-12 20 -8 2'
          : 'M-8 2Q-8 -6 0 -7Q9 -5 9 8L8 17L10 21L6 27H-8L-10 21L-8 18Z',
        side ? muslin[1] : muslin[0],
        INK,
        1.7,
      );
      path(
        'M-7 1Q-6 10 1 17L-4 15L1 20L-6 24L-9 22Z',
        side ? muslin[2] : muslin[1],
      );
      path('M-8 24L6 22L7 29L-6 31Z', f[2], INK, 1.5);
      line('M-5 25L4 24', trim ? GOLD : f[0], 1.4);
      line('M-4 8L-2 13L-4 12L-2 17M4 18L6 15', muslin[2] + '88', 1.1);
      line('M5 1L7 10', IVORY, 2);
    },
    -swing,
  );
}
function robe(p, side, back, stride) {
  const { path, line, f, trim, at, girl } = p;
  const sway = Math.round(stride * 3);
  at(0, 0, side ? 0.78 : 1, 1, () => {
    path('M-12 73Q-20 88 -22 103Q-8 110 18 105L13 72Z', f[2], INK, 2);
    path('M-13 74Q-12 86 -18 104L9 109L17 104L11 78Z', muslin[1], INK);
    path('M-4 77L-5 104L7 106Z', IVORY);
    path(`M-14 76Q-19 92 ${-26 + sway} 100L-11 106Q-6 94 -5 76Z`, f[1], INK, 2);
    path(`M13 73Q14 87 ${22 + sway} 104L9 107L4 77Z`, f[1], INK, 1.8);
    path(
      `M-12 81L${-22 + sway} 100L-15 102M9 80L13 104L${19 + sway} 102Z`,
      f[0],
    );
    if (back) {
      path('M-10 76L-16 105Q-2 111 13 105L9 76Z', f[1], INK, 1.4);
      path(
        'M-8 78L-13 104L-8 103L-6 94L-5 103L-2 100L-5 80M4 80L6 105L10 103Z',
        f[2],
      );
      line('M-12 104Q0 108 11 104', trim ? GOLD : f[0], 1);
    }
    path('M-12 75Q-18 65 -18 49Q-15 42 0 41Q16 41 18 50L13 75Z', f[1], INK, 2);
    path('M-16 51L-4 69L12 70L13 74L-11 73ZM-14 47L-7 51L9 47L-4 44Z', f[2]);
    path('M-14 56L-4 66L11 68L-10 68ZM-9 55L-2 59L11 50L10 57L1 62Z', f[2]);
    line('M14 49L12 62M-15 49L-10 47M6 63L11 60', f[0], 1.65);
    if (!back) {
      at(side ? 8 : 0, 0, side ? 0.65 : 1, 1, () => {
        path(
          'M-10 44L4 60L12 45ZM-8 71L6 52L12 45L12 50L0 71Z',
          IVORY,
          INK,
          1.6,
        );
        path('M-13 48L-9 44L1 57L-3 62Z', f[3], INK);
        line('M-12 47L0 59M13 53L4 68', trim ? GOLD : f[0], 1.4);
      });
    }
    path('M-14 69Q-4 72 14 69L14 76Q1 79 -15 76Z', RED, INK, 1.7);
    line('M-11 71Q-2 73 13 71', VERMILION, 2);
    line('M7 73L12 72', GOLD, 1.5);
  });
}
function sash(p, side, stride) {
  const { path, line, oval, at } = p;
  at(
    side ? -7 : -11,
    73,
    1,
    1,
    () => {
      path(
        'M1 0Q-7 18 -21 25L-30 38Q-29 23 -22 20Q-12 14 -10 6Q-25 7 -35 29Q-33 11 -24 9Q-11 7 -8 -3Z',
        RED,
        INK,
        1.4,
      );
      line('M-4 1Q-13 21 -22 23L-28 32M-10 2Q-22 6 -31 18', VERMILION, 1.8);
      oval(-2, 0, 5, 4, VERMILION, LACQUER);
      oval(-1, -1, 2, 2, GOLD);
    },
    Math.abs(stride) * 0.35 - (side ? 0 : 0.2),
  );
}
function spriteHead(p, side, back, quarter) {
  const { at, oval, h, path, s, line, girl, hair } = p;
  at(-34, -1, 0.34, 0.34, () => {
    if (back) {
      oval(103, 81, 57, 58, h[0], INK, 5);
      oval(100, 71, 55, 54, h[1]);
      path(
        'M50 88Q36 11 130 25Q164 37 151 78L133 51L142 69L117 45L67 59Z',
        h[2],
      );
      line('M54 72Q63 44 81 41M79 50L94 44M115 42Q143 50 151 84', h[3], 7);
      line('M49 83Q61 116 99 123M134 59Q156 87 133 105', h[2], 5);
      if (side) {
        path('M153 78Q168 84 159 99L152 111L143 96Z', s[2], INK, 4);
        line('M149 88L155 90', s[3], 3);
      }
      if (hair === 0 || hair === 1) at(19, 4, 1, 1, () => backHair(p));
      if (hair === 3 || hair === 2) backHair(p);

      if (hair === 5) at(37, -4, 1, 1, () => braid(p));
    } else {
      if (side && !quarter) {
        path(
          'M70 74L152 53L157 92L164 104L158 107L155 123L139 135L105 132L72 122Z',
          s[1],
          INK,
          5,
        );
        path('M146 95L152 119L127 126L122 117Z', s[0]);
        path('M78 96L105 118L135 131L94 122Z', s[2]);
        path('M104 106L140 117L132 123Z', s[2]);
        path('M118 77L143 73L148 69L152 90L135 81L124 98Z', s[2]);
        line('M132 104L137 106M135 105L142 107', s[3], 2.8);
        oval(95, 102, 12, 14, s[2], INK, 4);
        oval(138, 95, 8, 12, INK);
        oval(142, 91, 3, 3, IVORY);
        line('M126 77L143 78M132 88L143 87M146 114L154 113', INK, 4);
        line('M110 129L123 132M154 108L157 105', s[3], 3.5);
        at(-6, 0, 1.05, 1, () => bangs(p));
        path(
          'M56 56Q69 39 106 63L114 108L99 93L84 96L90 133Q44 121 49 92Z',
          h[1],
          INK,
          3,
        );
        path('M64 77Q67 62 85 62L80 67L89 64L84 74L75 74L75 77L65 86Z', h[2]);
        path('M57 93L60 112L79 123L76 113L86 121L79 89L75 107Z', h[0]);
        line('M59 84Q60 64 93 59M73 79L94 68M66 104L73 117', h[3], 5);
        line('M65 65L75 58', h[4], 5);
      } else {
        faceDetail(p, false);
        bangs(p);
        oval(95, 93, 5, 8, INK);
        oval(135, 92, 5, 8, INK);
        oval(97, 90, 2.6, 2.6, IVORY);
        oval(137, 90, 2.6, 2.6, IVORY);
        line('M73 111Q80 127 110 138L119 137Q141 126 146 108', INK, 4);
      }
      if (girl) oval(side && !quarter ? 94 : 68, 111, 4, 4, GOLD);
    }
  });
}
function walkFrame(p, stride, swing, side, back, quarter) {
  const { at } = p;
  const bob = Math.round(2 * swing * swing);
  const far = side ? stride * (quarter ? 13 : 19) : 9 + stride;
  // One planted sole in every frame. The other heel clears the ground as
  // the knee passes the supporting leg.
  const lift = side ? swing * 10 : swing * 7 + stride * (back ? 6 : -6);
  leg(p, far, Math.max(0, lift), true, side, back);
  at(0, 0, side ? 1 : -1, 1, () =>
    leg(p, side ? -far : far, Math.max(0, -lift), false, side, back),
  );
  at(0, -bob, 1, 1, () => {
    if (!back)
      at(-34, -1, 0.34, 0.34, () => backHair(p), Math.abs(stride) * 0.065);
    if (side) at(9, 53, 0.94, 1, () => sleeve(p, -stride * 0.7, true, back));
    if (!back) sash(p, side, stride);
    robe(p, side, back, stride);
    if (back) sash(p, side, stride);
    if (!side)
      at(15, 53, 1, 0.99 - 0.11 * stride, () =>
        sleeve(p, 0.15 - stride * 0.24, false, back),
      );
    at(side ? -4 : -15, 54, 1, side ? 1 : 0.99 + 0.11 * stride, () =>
      sleeve(p, side ? stride * 0.72 : -0.15 - stride * 0.24, false, back),
    );
    spriteHead(p, side, back, quarter);
  });
}
const frames = new Map();
export function drawWalker(
  ctx,
  look,
  x,
  y,
  height,
  phase = 0,
  facing = 'down',
) {
  const left = facing.includes('left'),
    side = left || facing.includes('right');
  const back = facing.includes('up');
  const quarter = side && facing.includes('down');
  const frame =
    phase === 0 ? -1 : ((Math.round((phase * 8) / Math.PI) % 16) + 16) % 16;
  const key = `${lookKey(look)}|${side ? 1 : 0}|${back ? 1 : 0}|${quarter ? 1 : 0}|${frame}`;
  const image = collect(frames, key, 110, () => {
    const canvas = sprite(124, 140);
    const brush = canvas.getContext('2d', { willReadFrequently: true });
    brush.translate(62, 0);
    const stride = frame < 0 ? 0 : Math.sin((frame * Math.PI) / 8);
    const swing = frame < 0 ? 0 : Math.cos((frame * Math.PI) / 8);
    walkFrame(paint(brush, look), stride, swing, side, back, quarter);
    pixelGrid(brush);
    return canvas;
  });
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (left) ctx.scale(-1, 1);
  show(ctx, image, 0, 0, height);
  ctx.restore();
}
