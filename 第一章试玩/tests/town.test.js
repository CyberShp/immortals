import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialStory } from '../src/core/index.js';
import { addedSites, firstGate, takePassage, townNav, neighbourhoods } from '../src/engine/town.js';
import { CITY_EXITS, INNER_SITES, WEST_SITES, districtAccess, CROSSINGS } from '../src/engine/west.js';
import { PLACES, INNER_SCALE as S, hitPlace } from '../src/engine/region-roads.js';
import { bounds, follow, project } from '../src/engine/region-camera.js';

const areas = {
  ...addedSites,
  city: [...CITY_EXITS,...addedSites.city,...PLACES],
  inner: [...INNER_SITES,...addedSites.inner],
  west: [...WEST_SITES,...addedSites.west],
};
const access=districtAccess(null,true);
const pairs=Object.entries(areas).flatMap(([area, sites])=>sites.filter(p=>p.link).map(p=>[area,p]));

test('eight districts, 18 reversible crossings and no repeated keys',()=>{
  assert.equal(Object.keys(areas).length,8);
  assert.equal(pairs.length,36);
  const all=Object.values(areas).flat();
  assert.equal(new Set(all.map(p=>p.id)).size,all.length);
  for (const [area,p] of pairs) {
    const other=CROSSINGS[p.link];
    assert.equal(other.link,p.id);
    assert.equal(access[p.id].kind,'cross');
    assert.ok(!areas[area].includes(other));
    const state={district:area,hero:{x:p.x+1,y:p.y-1,facing:-1},entries:[]};
    const next=Object.keys(areas).find(k=>areas[k].includes(other));
    const arrival=takePassage(state,p,other,next);
    assert.equal(arrival.id,other.id);
    Object.assign(state,{hero:arrival,district:next});
    const back=takePassage(state,other,p,area);
    assert.deepEqual([back.x,back.y,back.facing],[p.x+1,p.y-1,-1]);
  }
});

for(const area of Object.keys(neighbourhoods)){
  test(area+' all landmarks reachable by foot in both directions, markers project inside overview',()=>{
    const nav=townNav(area);
    const places=areas[area];
    for(const from of places) {
      assert.ok(nav.isWalkable(from.x,from.y),from.id);
      assert.equal(hitPlace(from.lamp.x,from.lamp.y,places)?.id,from.id);
      assert.ok(from.name.length<=6 && from.detail.length<=25);
      const pin=project(follow(area,from,true),from.lamp);
      assert.ok(pin.x>=10 && pin.x<=1270 && pin.y>=10 && pin.y<=710);
      for(const to of places){
        if(from===to)continue;
        const path=nav.findPath(from.x,from.y,to.x,to.y);
        const end=path.at(-1);
        assert.ok(end && Math.hypot(end.x-to.x,end.y-to.y)<1,from.id+' → '+to.id);
        let last=from;
        for(const pt of path) {
          const n=Math.ceil(Math.hypot(pt.x-last.x,pt.y-last.y)/3);
          for(let i=1;i<=n;i++) {
            const x=last.x+(pt.x-last.x)*i/n,y=last.y+(pt.y-last.y)*i/n;
            assert.ok(nav.isWalkable(x,y),from.id+' → '+to.id+' at '+[x/S,y/S]);
          }
          last=pt;
        }
      }
    }
    assert.equal(bounds[area].w,2560);
  });
}

test('the atlas guides to a real gate, respects the first lesson and cannot bypass individual visits',()=>{
  for(const from of Object.keys(areas))for(const to of Object.keys(areas)){
    if(from===to)continue;
    const gate=firstGate(areas,access,from,to,areas[from][0]);
    assert.ok(areas[from].includes(gate));
    assert.ok(gate.link);
  }
  const story=createInitialStory();
  const st={screen:'play',hero:{},story:{...story,scene:'courtyard'}};
  assert.equal(firstGate(areas,districtAccess(st,false),'city','north',PLACES[0]),null);
  for(const school of [false,true]){
    const visitedScenes=school?['south-street','academy-hall']:['south-street'];
    const state={...st,story:{...story,scene:'south-street',visitedScenes,
      lesson:{...story.lesson,farewellDone:true},unlockedScenes:[...story.unlockedScenes,'south-street','academy-hall']}};
    const before=structuredClone(state);
    const a=districtAccess(state,false);
    assert.equal(a['city-north-school'].kind,school?'cross':'closed');
    assert.equal(a['north-city-school'].kind,a['city-north-school'].kind);
    assert.equal(a['city-sluice'].kind,a['city-north-school'].kind);
    assert.equal(a['sluice-city'].kind,a['city-north-school'].kind);
    assert.equal(a['city-north-home'].kind,'cross');
    assert.equal(a['north-city-home'].kind,'cross');
    assert.equal(a['west-tea'].kind,'closed');
    assert.equal(a['west-quay'].kind,'closed');
    assert.deepEqual(state,before);
  }
});

test('both bridges cross at their own level and both banks continue past the junctions',()=>{
  const nav = townNav('sluice');
  // Check the route stays local. A broken road on the east bank must
  // not pass this test just because one can go round on the other bank.
  function local([x,y],[u,v],inside) {
    assert.ok(nav.isWalkable(S*x,S*y) && nav.isWalkable(S*u,S*v));
    const route=nav.findPath(S*x,S*y,S*u,S*v);
    assert.ok(route.length && Math.hypot(route.at(-1).x-u*S, route.at(-1).y-v*S) < 1);
    for(const p of route) assert.ok(inside(p.x/S,p.y/S),[x,y,u,v,p.x/S,p.y/S].join(','));
  }
  const links=[
    [[585,490],[1054,504],(x,y)=>y>440&&y<540],
    [[556,693],[1165,693],(x,y)=>y>636&&y<730],
    [[606,402],[458,688],x=>x<682],
    [[992,398],[1230,806],x=>x>936],
    [[1162,488],[1234,390],(x,y)=>x>1100&&x<1290&&y<510],
  ];
  for (const [a,b,within] of links) { local(a,b,within);local(b,a,within); }
  for (const [x,y] of [[803,426],[802,574],[785,809],[851,532],[1237,423]]) {
    assert.equal(nav.isWalkable(x*S,y*S),false);
  }
});

test('the new mountain roads connect opposite ends without entering the old city or a private villa',()=>{
  const route = ['port','ridge','heights','sluice','city'];
  for(const path of [route,[...route].reverse()]) {
    for(let i=1;i<path.length;i++){
      const src=path[i-1], dst=path[i], id=src+'-'+dst;
      assert.equal(firstGate(areas,access,src,dst,areas[src][0]).id,id);
      assert.equal(CROSSINGS[id].link,dst+'-'+src);
    }
  }
  const nav=townNav('ridge');
  const p=CROSSINGS['ridge-port'],q=CROSSINGS['ridge-heights'];
  const lane=nav.findPath(p.x,p.y,q.x,q.y);
  assert.ok(lane.length && Math.hypot(lane.at(-1).x-q.x,lane.at(-1).y-q.y)<1);
  for (const pt of lane) if (pt.x/S>795 && pt.x/S<1590) assert.ok(pt.y/S>317);
});

test('day, night and fog keep hill and waterway residents on land',()=>{
  for(const area of ['ridge','sluice']) {
    const nav=townNav(area);
    const person=(role,x,y)=>assert.ok(nav.isWalkable(x*S,y*S),[area,role,x,y].join(' '));
    for(const slot of ['morning','night']) for(const fog of [false,true])
      for(let frame=0;frame<168;frame++) neighbourhoods[area].populate(person,frame/5,slot,fog);
  }
});
