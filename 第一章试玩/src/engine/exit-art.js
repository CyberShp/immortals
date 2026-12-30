// Composited once on the 1672 × 941 background, before the actors and light.
// Follow the masonry already on either side of each opening.
const stone = ['#594239', '#846454', '#b49380', '#dec0a5', '#f5d9bd', '#fff0dc'];
const marble = ['#42364a', '#72606a', '#ae9692', '#d4bdaf', '#f7e7d6', '#fff6e8'];

function line(ctx, width, color, ...points) {
  ctx.beginPath();
  for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function flight(ctx, palette, x, y, w, endX, endY, endW) {
  const [ink, dark, shadow, base, face, glint] = palette;
  const steps = Math.round((endY - y) / 4);
  for (let i = 0; i < steps; i++) {
    const k = i / steps;
    const left = Math.round(x + (endX - x) * k - (w + (endW - w) * k) / 2);
    const width = Math.round(w + (endW - w) * k);
    const top = Math.round(y + (endY - y) * k);
    const h = Math.round(y + (endY - y) * (i + 1) / steps) - top;
    const block = (color, u, v, a, b) => {
      ctx.fillStyle = color;
      ctx.fillRect(left + u, top + v, a, b);
    };
    // Mortar, shaded riser and the sunlit lip of each tread.
    block('#39263066', -6, 0, width + 12, h);
    block(ink, -4, 0, width + 8, h);
    block(shadow, 0, 0, width, h);
    block(i % 3 ? face : base, 0, 0, width, h - 2);
    block(glint, 1, h - 2, width - 3, 1);
    block(base, (i * 7) % width, 0, 1, h - 1);
    block('#61433344', 0, 0, Math.round(width * (0.24 + 0.1 * Math.sin(i))), h);
    block('#4f2e2928', width - 3, 0, 3, h);
    if (!i || i % 6 === 1) block('#52312b33', 0, 0, width, h);
    for (const side of [-3, width]) {
      block(i % 5 ? base : shadow, side, 0, 3, h);
      block(glint, side, 0, 1, h);
      block(dark, side + 2, 0, 1, h);
      if (i && i % 6 === 0) {
        block(ink, side - 1, -6, 5, 8);
        block(shadow, side, -5, 3, 6);
        block(face, side, -5, 1, 6);
        block(glint, side, -6, 3, 2);
        block(base, side + 1, -7, 1, 1);
      }
    }
  }
}

function arch(ctx, palette, x, y, size, roof = true) {
  const [ink, dark, shadow, base, face, glint] = palette;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.fillStyle = ink;
  ctx.fillRect(-14, -26, 28, 27);
  ctx.fillStyle = base;
  ctx.fillRect(-13, -25, 26, 25);
  for (let j = -22; j < 0; j += 4) {
    ctx.fillStyle = shadow;
    ctx.fillRect(-13, j, 26, 1);
  }
  ctx.beginPath();
  ctx.moveTo(-9, 0);
  ctx.arc(0, -12, 9, Math.PI, 2 * Math.PI);
  ctx.lineTo(9, 0);
  ctx.strokeStyle = dark;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = face;
  ctx.lineWidth = 1;
  ctx.stroke();
  const passage = ctx.createLinearGradient(0, -16, 0, 0);
  passage.addColorStop(0, '#211b2a');
  passage.addColorStop(0.67, '#654438');
  passage.addColorStop(1, shadow);
  ctx.fillStyle = passage;
  ctx.fill();
  for (let i = 1; i < 8; i++) {
    const angle = Math.PI * i / 8;
    const c = Math.cos(angle), s = Math.sin(angle);
    line(ctx, 1, dark, 9*c, -12-9*s, 11*c, -12-11*s);
  }
  ctx.fillStyle = glint;
  ctx.fillRect(-2, -23, 4, 3);
  for (const s of [-1, 1]) {
    ctx.fillStyle = dark;
    ctx.fillRect(s * 12 - 3, -4, 6, 5);
    ctx.fillStyle = face;
    ctx.fillRect(s * 12 - 3, -4, 6, 1);
    ctx.fillStyle = base;
    ctx.fillRect(s * 12 - 2, -3, 3, 3);
  }
  // The western wicket sits directly beneath an existing tiled roof.
  if (roof) {
    line(ctx, 6, '#252134', -17, -29, -13, -26, 13, -26, 17, -29);
    line(ctx, 3, '#525379', -17, -30, -13, -27, 13, -27, 17, -30);
    for (let i = -12; i <= 12; i += 3) {
      line(ctx, 1, '#bab4bb', i * 0.87, -28, i, -25);
    }
    line(ctx, 1, '#ffc475', -19, -32, -13, -29, 13, -29, 19, -32);
    for (const side of [-16, 16]) {
      ctx.fillStyle = '#562222';
      ctx.fillRect(side - 1, -26, 2, 11);
      ctx.fillRect(side - 2, -23, 4, 6);
      ctx.fillStyle = '#e7511b';
      ctx.fillRect(side - 2, -22, 4, 4);
      ctx.fillStyle = '#ffd674';
      ctx.fillRect(side - 1, -22, 2, 3);
    }
  }
  ctx.restore();
}

// Both ends of each passage share the vermilion gallery and gold tile caps.
// Clearance is 35 painting pixels for a 19-pixel-tall traveller.
function wallTower(ctx,x,y) {
  arch(ctx,marble,x,y,1.74);
  ctx.save();
  ctx.translate(x,y-46);
  const box=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h);};
  box(-27,-22,54,21,'#442136');
  box(-25,-20,50,18,'#9c3027');
  for(let i=-2;i<=2;i++) {
    box(i*10-4,-17,8,10,'#45192b');
    box(i*10-3,-16,6,8,'#ffc275');
    box(i*10-1,-16,2,8,'#7b281b');
    box(i*10-3,-13,6,1,'#864420');
  }
  for (const offset of [-20,-3]) {
    line(ctx,5,'#251c30',-34,offset-6,-27,offset,27,offset,34,offset-6);
    line(ctx,2,'#f1a536',-34,offset-7,-27,offset-1,27,offset-1,34,offset-7);
    box(-24,offset+1,48,1,'#fff0bc');
  }
  for(let i=-27;i<=27;i+=3) {
    line(ctx,3,'#232342',i*.7,-34,i,-22);
    line(ctx,1,'#737999',i*.7,-34,i,-23);
  }
  line(ctx,3,'#402033',-23,-37,-19,-34,19,-34,23,-37);
  line(ctx,1.5,'#ffcb62',-23,-38,-19,-35,19,-35,23,-38);
  for (const i of [-28,28]) {
    box(i-1,-21,2,16,'#592626');
    box(i-3,-17,6,9,'#a21921');
    box(i-2,-15,4,5,'#ff5834');
    box(i-1,-15,2,5,'#ffd772');
  }
  ctx.restore();
}

// The small carved boards stand on the verge. A blue inset follows the
// water, while a copper inset marks the uphill path.
function waypost(ctx, x, y, direction, water = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(direction, 1);
  const box = (u, v, w, h, colour) => {
    ctx.fillStyle = colour;
    ctx.fillRect(u, v, w, h);
  };
  box(-5,-2,11,3,'#493733');
  box(-4,-4,8,3,'#b5977d');
  box(-3,-4,4,2,'#ffdfa9');
  box(-2,-24,4,21,'#422322');
  box(-1,-23,1,19,'#c67940');
  box(-2,-25,4,3,'#ffbe51');
  box(-6,-21,12,9,'#402325');
  box(-5,-20,11,7,'#ffce79');
  box(-4,-19,10,5,water ? '#176060' : '#823918');
  for (let i = 0; i < 4; i++) box(6+i,-20+i,1,7-i*2,'#3e2224');
  line(ctx,1.4,'#fff1ae',-2,-16.5,5,-16.5,2,-18.5);
  line(ctx,1.4,'#fff1ae',2,-14.5,5,-16.5);
  ctx.restore();
}

function paving(ctx, ...points) {
  ctx.save();
  ctx.lineJoin = 'round';
  for (const [width, colour] of [[24,stone[0]],[22,stone[3]],[19,stone[1]],[17,stone[4]]]) {
    line(ctx,width,colour,...points);
  }
  ctx.setLineDash([1,8]);
  line(ctx,17,'#82655363',...points);
  ctx.restore();
}

export function drawExits(ctx, area, clock, access) {
  ctx.save();
  if (area === 'city') {
    if (access?.['city-north-school']?.kind === 'cross') {
      // The stone landing turns west around the academy, then north.
      ctx.beginPath();
      ctx.moveTo(49, 187);
      ctx.lineTo(72, 182);
      ctx.lineTo(92, 191);
      ctx.lineTo(137, 191);
      ctx.lineTo(137, 210);
      ctx.lineTo(81, 213);
      ctx.lineTo(49, 199);
      ctx.closePath();
      const landing = ctx.createLinearGradient(77, 182, 89, 210);
      landing.addColorStop(0, stone[2]);
      landing.addColorStop(0.4, stone[3]);
      landing.addColorStop(1, stone[5]);
      ctx.fillStyle = landing;
      ctx.fill();
      ctx.fillStyle = '#916b594d';
      ctx.fillRect(87, 200, 49, 1);
      for (let x = 87; x < 137; x += 12) ctx.fillRect(x, 192, 1, 19);
      line(ctx, 5, stone[0], 48, 198, 81, 213, 123, 212);
      line(ctx, 3, stone[2], 48, 198, 81, 213, 123, 212);
      line(ctx, 2, stone[5], 48, 196, 81, 211, 123, 210);
      for (const [x, y] of [[50,198], [65,206], [82,213], [102,213], [122,212]]) {
        line(ctx, 5, stone[1], x, y, x, y - 8);
        line(ctx, 2, stone[4], x - 1, y, x - 1, y - 8);
        line(ctx, 2, stone[5], x - 2, y - 8, x + 2, y - 8);
      }
      flight(ctx, stone, 57, 155, 20, 61, 190, 23);
      arch(ctx, stone, 57, 153, 1.12);
    }
    if (access?.['city-north-home']?.kind === 'cross') {
      flight(ctx, stone, 289, 108, 19, 287, 165, 20);
      flight(ctx, stone, 287, 165, 20, 277, 257, 22);
      flight(ctx, stone, 277, 257, 22, 269, 322, 26);
      arch(ctx, stone, 289, 108, 1.06);
    }
    if (access?.['city-sluice']?.kind === 'cross') {
      // Cross the low rail at a new landing, leaving the house lane intact.
      paving(ctx,192,268,218,268,232,252,235,230);
      for (const [width, colour] of [[7,'#594334'],[5,'#e3bb86'],[3,'#238e9e'],[1,'#89e4e4']]) {
        line(ctx,width,colour,250,226,247,255,230,276);
      }
      arch(ctx,stone,235,224,1.03);
    }
  } else if (area === 'port') {
    paving(ctx,1097,311,1127,324,1153,323);
    flight(ctx,stone,1067,277,19,1099,315,24);
    waypost(ctx,1111,334,-1);
    waypost(ctx,1074,189,-1);
  } else if (area === 'heights') {
    waypost(ctx,143,67,-1);
    waypost(ctx,1614,586,1,true);
  } else if (area === 'north') {
    waypost(ctx,1638,419,1,true);
  } else if (area === 'west' && access?.['west-ridge']?.kind !== 'closed') {
    flight(ctx,marble,687,0,21,703,52,31);
    waypost(ctx,681,48,1);
  } else if (area === 'inner') {
    if (access?.['inner-north-tower']?.kind !== 'closed') wallTower(ctx,511,139);
    if (access?.['inner-north-herb']?.kind !== 'closed') {
      flight(ctx, marble, 1387, 144, 16, 1388, 196, 19);
      for(const [w,c] of [[14,'#3d3547'],[12,'#cdad84'],[8,'#155257'],[6,'#21acb3'],[2,'#86ffed']])
        line(ctx,w,c,1360,130,1360,153,1357,176,1347,189,1322,190,1307,185);
      arch(ctx,marble,1359,140,.59,false);
      wallTower(ctx,1387,144);
    }
  }
  ctx.restore();
}
