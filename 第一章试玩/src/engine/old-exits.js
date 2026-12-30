import { INNER_SCALE, SCALE } from './region-roads.js';

// The sign can stand beside a stair or a landing. Crossing always uses
// the foot position, measured on the same painting as the road polygons.
function exit(id, name, x, y, u, v, width, height, verb, detail, link) {
  const scale = id.startsWith('inner-') ? INNER_SCALE : SCALE;
  return {
    id, name, x: x * scale, y: y * scale,
    lamp: { x: u * scale, y: v * scale },
    width: width * scale, height: height * scale,
    verb, detail, link,
  };
}

export const OLD_EXITS = {
  city: [
    exit('city-north-school', '书院背坡', 57, 159, 36, 190, 48, 76,
      '去北郭', '绕过书院，沿坡上北街。', 'north-city-school'),
    exit('city-north-home', '宅外巷', 289, 115, 293, 115, 56, 64,
      '去北郭', '沿院墙外的石巷去北街。', 'north-city-home'),
    exit('city-sluice', '分水坡', 235, 231, 324, 243, 64, 56,
      '去分水坊', '走书院外坡，顺水声去分水坊。', 'sluice-city'),
  ],
  inner: [
    exit('inner-north-tower', '塔西门', 511, 144, 546, 138, 88, 60,
      '去北郭', '穿过旧城门，去北街看戏。', 'north-inner-tower'),
    exit('inner-north-herb', '药田阶道', 1387, 151, 1346, 151, 90, 53,
      '去北郭', '从药田东边拾级去收药院。', 'north-inner-herb'),
  ],
  west: [
    exit('west-port-road', '关厢驮道', 647, 55, 568, 124, 98, 104,
      '去关厢', '出西门，沿驮队走的山道去关厢。', 'port-west-road'),
    exit('west-port-dock', '关厢仓埠', 470, 791, 417, 760, 92, 76,
      '去关厢', '从木埠搭船，沿江到关厢的仓场。', 'port-west-dock'),
    exit('west-ridge', '西岭道', 703, 56, 710, 109, 86, 116,
      '去西岭', '穿过门洞，向右转上西岭。', 'ridge-west'),
  ],
};
