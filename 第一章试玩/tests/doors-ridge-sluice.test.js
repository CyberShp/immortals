import test from 'node:test';
import assert from 'node:assert/strict';
import { townNav, neighbourhoods } from '../src/engine/town.js';
import { INNER_SCALE as S } from '../src/engine/region-roads.js';

// Native survey positions. A threshold means an approach on the street,
// not permission to enter a private home or an invented interior.
const stops = {
  ridge: [
    ['巡卫营东门',868,638],['石狮南门',550,784],['北阶侧门',384,565],['正厅前阶',547,585],
    ['西塔拱口',297,668],['石廊东接',926,849],['后坡檐廊',184,223],['棚左小铺',229,323],
    ['驮骡草棚',376,316],['拴骡栏',547,327],['棚后布庄',421,190],['棚后花铺',348,190],
    ['棚后蓝布铺',467,190],['坡上窄屋',514,93],['山巷晾衣户',550,70],['东侧黄篷铺',603,249],
    ['坡东小院',748,156],['上街白布铺',762,105],['后街大宅外',797,87],
    ['金瓦院正门',1208,307],['别院正厅',1286,182],['西厢',1001,149],['西回廊',1108,165],
    ['别院东高巷',1590,80],['客舍西铺',1067,520],['客舍茶棚',1140,535],
    ['散修客舍',1207,501],['东马棚',1311,574],['坡上白墙小院',1516,480],
    ['巷中茶屋',1526,592],['车棚旁',1514,630],['石坡红篷',1062,735],
    ['石坡散摊',1189,742],['石坡黄篷',1271,751],['石坡蓝篷',1346,744],
    ['小园月门',1381,636],['车摊',1581,714],['下阶红棚',1185,921],['下阶蓝棚',1292,917],
    ['下阶白棚',1355,901],['下街黄棚',1534,838],['下街白棚',1616,837],
  ],
  sluice: [
    ['分脉总闸',801,276],['世家侧门',130,218],['红枫院内',253,218],['院内正厅',327,180],
    ['院内东厢',483,218],['世家暗涵观口',524,455],['候闸契墙',363,556],['契墙东灯柱',429,563],
    ['契墙石阶',363,590],['市西角棚',186,668],['红盖棚',292,672],
    ['蓝盖棚',418,672],['金盖棚',503,671],['田西巷口',179,780],
    ['田西晾衣户',101,861],['田边小院',239,831],['南檐人家',308,931],
    ['租坊正门',1191,390],['租坊食摊',1271,389],['租坊侧门',1332,390],
    ['租坊东铺',1428,366],['竹后高院',1255,104],['竹下人家',1330,180],
    ['晾衣台后宅',1515,98],['东山道布铺',1610,246],['竹巷入口',1541,376],
    ['中街后屋',1338,559],['中街竹棚',1519,555],['中街连檐铺',1577,555],
    ['中街晾衣铺',1642,555],['桥头棕棚',1010,665],['南街药摊',1260,690],
    ['南街门面',1396,680],['南街巷尾',1632,690],['渠东晾衣户',1387,834],
    ['渠东小院',1604,865],['上桥',801,476],['南桥',805,671],
  ],
};
for (const [area, list] of Object.entries(stops)) {
  test(area+' '+list.length+' approaches lead back to the main street',()=>{
    const nav=townNav(area);
    const start=neighbourhoods[area].sites.find(s=>s.link);
    const failures=[];
    for (const [name,x,y] of list){
      if(!nav.isWalkable(x*S,y*S)) {failures.push(name+' blocked');continue;}
      for (const [a,b,c,d] of [[x,y,start.x,start.y],[start.x,start.y,x,y]]) {
        const path=nav.findPath(a*S,b*S,c*S,d*S);
        let foot={x:a*S,y:b*S};
        for(let i=0;path.length && i<2500;i++){
          foot=nav.stepPath(foot.x,foot.y,path,232,1/60);
          assert.ok(nav.isWalkable(foot.x,foot.y),name+' left the street');
        }
        if(path.length || Math.hypot(foot.x-c*S,foot.y-d*S)>1)failures.push(name+' '+[c,d]+' missed');
      }
    }
    assert.deepEqual(failures,[]);
  });
}
test('east muster lane and southern gallery lead directly to the street',()=>{
  const nav=townNav('ridge');
  for(const [x0,x1,y] of [[549,938,638],[550,977,849]]) {
    for(let x=x0;x<=x1;x++)assert.ok(nav.isWalkable(x*S,y*S),x+','+y);
  }
  for(const [x,y] of [[678,701],[711,702],[737,702],[864,596],[865,702],[919,779],[597,866]])
    assert.equal(nav.isWalkable(x*S,y*S),false,x+','+y);
});
