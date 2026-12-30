import test from 'node:test';
import assert from 'node:assert/strict';
import { townNav } from '../src/engine/town.js';
import { INNER_SCALE as S } from '../src/engine/region-roads.js';
import { waterActors, waterState } from '../src/engine/town-watch.js';
import { lines, consignmentsAt, facePrice } from '../src/engine/town-trade.js';
test('the gauge fills before the crowd leaves, then the posts clear',()=>{
  assert.deepEqual(waterState({fog:true,weatherAge:4}),{fill:0,gathered:1});
  assert.deepEqual(waterState({fog:false,releaseAge:2.1}),{fill:1,gathered:1});
  assert.deepEqual(waterState({fog:false,releaseAge:6}),{fill:1,gathered:0});
  const nav=townNav('sluice');
  for(let i=0;i<450;i++) for(const fog of [true,false]){
    const t=i/60;
    waterActors((role,x,y)=>assert.ok(nav.isWalkable(x*S,y*S),[role,x,y].join(',')),
      {clock:t,fog,weatherAge:t,releaseAge:t});
  }
});
test('quickly opening the gate or clearing fog does not move anyone instantly',()=>{
  const from=waterState({fog:true,weatherAge:.1});
  for(const releaseAge of [0,null])assert.deepEqual(waterState({
    fog:false,releaseAge,waterFrom:from,weatherAge:0
  }),from);
});
test('loads stay on the street, cross only at the paired exits and occur just once',()=>{
  const areas=['port','ridge','heights','north'];
  const navs=Object.fromEntries(areas.map(area=>[area,townNav(area)]));
  for(const route of lines)for(const leg of route.legs) {
    for(let i=0;i<=200;i++) {
      const x=leg.x+leg.dx*i/200,y=leg.y+leg.dy*i/200;
      assert.ok(navs[leg.area].isWalkable(x*S,y*S),[leg.area,x,y].join(','));
    }
  }
  const seen=new Map();
  for(let i=0;i<=700;i++){
    const all=[];
    for(const area of areas)for(const item of consignmentsAt(i/4,area)){
      assert.equal(item.vehicle,area==='ridge'?'wagon':'pole');
      const id=item.kind+item.number;
      all.push(id);
      if(!seen.has(id))seen.set(id,new Set());
      seen.get(id).add(area);
    }
    assert.equal(new Set(all).size,6);
    assert.equal(all.length,6);
  }
  for(const [id,where] of seen) assert.deepEqual(where,new Set(id.startsWith('ore')?areas.slice(0,3):areas.slice(2)));
  assert.equal(facePrice(true)-facePrice(false),1);
});
