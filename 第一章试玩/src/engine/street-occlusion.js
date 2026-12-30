import { STAGE_WIDTH } from './scenes.js';

// The roof, posts and maple meet the path at the front edge of the gate plinths.
// Trace street-reed.png at its native resolution, then use the backdrop's exact scale.
const layers = new WeakMap();
const TOP = 490;
const FRONT = 814;

// Preserve the gaps between individual leaves. Only sample the two crowns, once
// when the scene is loaded. The opaque eaves and trunk are restored afterwards.
function leaves(ctx, image, x, y, width, height, red) {
  ctx.drawImage(image, x, y, width, height, x, y - TOP, width, height);
  const pixels = ctx.getImageData(x, y - TOP, width, height);
  const rgba = pixels.data;
  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    const contrast = red ? Math.min(r - 1.48 * g, r - 1.38 * b) : g - b - 48;
    rgba[i + 3] = Math.max(0, Math.min(255, contrast * 20));
  }
  ctx.putImageData(pixels, x, y - TOP);
}

export function streetForeground(image) {
  // Don't mask the temporary loading canvas or other versions of the backdrop.
  if (image.width !== 1672 || image.height !== 941) return null;
  if (layers.has(image)) return layers.get(image);

  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = FRONT - TOP + 2;
  const ctx = canvas.getContext('2d');
  leaves(ctx, image, 0, 494, 104, 130, false);
  leaves(ctx, image, 938, 510, 340, 244, true);
  // The mooring post's brown rope also picks up the maple's reds. It sits behind
  // anyone descending the steps, so keep it entirely on the background plane.
  ctx.clearRect(1232, 534 - TOP, 48, 94);

  const roof = new Path2D(
    // Western warehouse roof.
    'M0 623 L83 580 85 548 96 548 96 536 116 536 116 549 125 549 125 565 ' +
    'L643 565 645 546 667 546 668 559 677 559 689 683 688 694 91 694 0 742 Z ' +
    // Gate tiles, crossbeam and both pillars. Keep the opening below y=482 clear
    // for the moving bells and the rope, including when the gate is open.
    'M660 600 L681 571 691 551 692 533 698 533 698 520 715 520 718 531 ' +
    'L912 531 913 520 930 520 931 533 939 533 939 552 960 582 972 588 ' +
    'L973 603 962 606 962 614 954 614 954 632 945 632 945 759 ' +
    'L950 761 950 788 955 790 955 814 892 814 892 790 898 789 898 760 ' +
    'L904 758 904 651 890 639 887 629 755 629 748 640 730 654 730 759 ' +
    'L736 760 736 789 741 790 741 814 680 814 680 790 685 789 685 760 ' +
    'L691 759 691 652 679 652 679 630 667 630 Z ' +
    // Dark branches crossing the masonry behind the red canopy.
    'M952 789 Q974 764 985 737 L1007 708 984 682 962 673 969 661 ' +
    'L1009 681 998 638 1012 631 1027 668 1050 621 1062 629 1037 698 ' +
    'Q1077 679 1132 674 L1140 695 Q1046 695 1006 751 L1004 775 1017 814 ' +
    'L994 814 980 790 960 803 Z',
  );
  ctx.translate(0, -TOP);
  ctx.clip(roof);
  ctx.drawImage(image, 0, 0);

  const s = STAGE_WIDTH / image.width;
  const layer = {
    img: canvas, u: 0, v: 0, w: canvas.width, h: canvas.height,
    x: 0, y: TOP * s, s, footY: FRONT * s, crisp: false,
  };
  layers.set(image, layer);
  return layer;
}
