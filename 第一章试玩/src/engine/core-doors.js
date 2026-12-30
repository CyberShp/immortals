// Work at the native 1672 × 941 scale, after the street gates have been
// composited. Preserve all residential walls, trees and street-facing doors.
function cityDoors(ctx) {
  // Break the low shore railing only at the two loading platforms.
  for (const [x, y] of [[141,757],[393,757]]) {
    ctx.drawImage(ctx.canvas,465,771,23,18,x-10,y-4,21,20);
    for (const u of [x-12,x+11]) {
      ctx.fillStyle='#513328';
      ctx.fillRect(u-2,y-7,5,16);
      ctx.fillStyle='#d58c51';
      ctx.fillRect(u-1,y-7,2,15);
      ctx.fillStyle='#ffdfaa';
      ctx.fillRect(u-2,y-8,5,2);
    }
  }
}

function innerDoors(ctx) {
  // Keep the near roof tips and the forge chimney above the rear walks.
  // Reuse the uncut pixels, including antialiasing around the ridge tiles.
  const old = document.createElement('canvas');
  old.width = ctx.canvas.width;
  old.height = ctx.canvas.height;
  old.getContext('2d').drawImage(ctx.canvas,0,0);
  // Perspective in this painting is frontal. Keep steps level on the
  // diagonal flights and keep joints vertical on the transverse walks.
  function terrace(ctx, width, points) {
    for (let i=2; i<points.length; i+=2) {
      const x=points[i-2], y=points[i-1];
      const dx=points[i]-x, dy=points[i+1]-y;
      ctx.save();
      if (Math.abs(dy)>Math.abs(dx)) {
        ctx.transform(1,0,dx/dy,1,x,y);
        const top=Math.min(0,dy)-3;
        ctx.drawImage(old,1378,256,59,90,-12,top,24,Math.abs(dy)+7);
        for (const side of [-12,10]) {
          ctx.fillStyle='#68504a';
          ctx.fillRect(side,top,3,Math.abs(dy)+6);
          ctx.fillStyle='#f7e1bc';
          ctx.fillRect(side,top,2,Math.abs(dy)+6);
        }
      } else {
        ctx.transform(1,dy/dx,0,1,x,y);
        const left=Math.min(0,dx)-2, len=Math.abs(dx)+4;
        ctx.drawImage(old,294,364,Math.max(28,len),13,left,-8,len,width+2);
        ctx.fillStyle='#674c592b';
        ctx.fillRect(left,-8,len,width+2);
        ctx.drawImage(old,304,347,65,11,left,width-9,len,8);
        for (let j=left+9;j<left+len-4;j+=42) {
          ctx.drawImage(old,372,338,15,20,j,width-12,8,11);
        }
      }
      ctx.restore();
    }
  }
  terrace(ctx,13,[520,146,587,145,651,145,697,151,738,150]);
  terrace(ctx,13,[1147,151,1090,149,1038,149,981,151,952,151]);
  terrace(ctx,13,[1184,222,1196,206,1218,154,1235,140,1264,138,1339,139]);
  terrace(ctx,14,[1556,206,1582,205,1593,175,1600,148,1643,144]);
  terrace(ctx,14,[143,433,204,434,225,444,240,445]);
  terrace(ctx,14,[402,466,441,460,491,460,524,464]);
  terrace(ctx,14,[522,457,572,454,611,446,636,441]);
  // Interrupt the parapet at the head of each stair. The two rear
  // thresholds also need a few treads up through the low shrubs.
  for (const [x,y,w,h] of [[525,464,18,17],[592,137,27,10],[1043,143,29,9],
    [1266,133,23,9],[1640,139,18,9],[403,461,27,8],[635,436,23,8]]) {
    ctx.drawImage(old,815,273,49,27,x-w/2,y-h/2,w,h);
  }
  // Only the forge has a side approach. The eastern shop and its
  // rear hall share their existing south entrance across the courtyard.
  for (let i=0; i<4; i++) {
    ctx.fillStyle='#95786d';
    ctx.fillRect(222+i*4,438,4,14);
    ctx.fillStyle='#fff0df';
    ctx.fillRect(222+i*4,438,3,13);
  }
  const preserved = new Path2D(
    'M162 447L163 399H174L178 444Z M413 469L428 450 451 469Z ' +
    'M545 433L552 408 578 392 610 405 602 434 569 445Z'
  );
  ctx.save();
  ctx.clip(preserved);
  ctx.drawImage(old,0,0);
  ctx.restore();
}

export function drawCoreDoors(ctx, area) {
  ctx.save();
  if (area === 'city') cityDoors(ctx);
  if (area === 'inner') innerDoors(ctx);
  ctx.restore();
}
