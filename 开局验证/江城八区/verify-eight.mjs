// node 开局验证/江城八区/verify-eight.mjs --live [--canvas|--both]
// --tour-only / --story-only for focused reruns.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const tour = !args.includes('--story-only'), story = !args.includes('--tour-only');
const modes = args.includes('--both') ? ['webgl2', 'canvas2d'] : [args.includes('--canvas') ? 'canvas2d' : 'webgl2'];
const names = { city:'东城', inner:'内城', west:'西郭', north:'北郭', heights:'上坊', port:'关厢', sluice:'分水坊', ridge:'西岭' };
const fresh = ['sluice', 'ridge'];
// Each row exercises both directions. "+" continues into the next district.
// "M" selects the destination in the atlas. Other rows use the actual pins.
const route = [
  ['city','sluice','+M'], ['sluice','north'], ['sluice','heights','+'],
  ['heights','north','','heights-north-west'], ['heights','north','','heights-north-east'],
  ['heights','ridge','+M'], ['ridge','port','+'],
  ['port','west','','port-west-road'], ['port','west','+','port-west-dock'],
  ['west','ridge'], ['west','inner','','east-tea'], ['west','inner','+','east-quay'],
  ['inner','city','','inner-east-quay'], ['inner','city','','inner-east-tea'],
  ['inner','north','','inner-north-herb'], ['inner','north','+','inner-north-tower'],
  ['north','city','','north-city-school'], ['north','city','+','north-city-home'],
];
if (!args.includes('--live')) {
  console.log('No browser started. Use --live [--canvas|--both] after rebuilding the two offline documents.');
  process.exit(0);
}
assert.ok(tour || story);
const engine = '../../第一章试玩/src/engine/';
const { addedSites } = await import(engine + 'town.js');
const { CITY_EXITS, INNER_SITES, WEST_SITES } = await import(engine + 'west.js');
const { PLACES } = await import(engine + 'region-roads.js');
const sites = { ...addedSites, city:[...CITY_EXITS, ...addedSites.city, ...PLACES],
  inner:[...INNER_SITES, ...addedSites.inner], west:[...WEST_SITES, ...addedSites.west] };
const sorted = xs => [...xs].sort();
assert.deepEqual(sorted(Object.keys(sites)), sorted(Object.keys(names)), 'expected all eight districts');
const points = new Map();
for (const [area, list] of Object.entries(sites)) for (const p of list) {
  assert.ok(!points.has(p.id), 'duplicate pin ' + p.id);
  points.set(p.id, { ...p, area });
}
const gates = [...points.values()].filter(p => p.link);
assert.equal(gates.length, 36);
for (const p of gates) assert.equal(points.get(p.link)?.link, p.id, 'reciprocal gate ' + p.id);
assert.ok(sites.sluice.some(p=>p.id==='sluice-gate'&&!p.link),'missing sluice gate view');
const expected = new Set();
let area = 'city';
for (const [from, to, how = '', id] of route) {
  assert.equal(from, area);
  const match = gates.filter(p => p.area === from && points.get(p.link).area === to && (!id || id === p.id));
  assert.equal(match.length, 1, from + ' → ' + to);
  if (!id) {
    assert.equal(match[0].id,from+'-'+to);
    assert.equal(match[0].link,to+'-'+from);
  }
  expected.add(match[0].id);
  expected.add(match[0].link);
  if (how.includes('+')) area = to;
}
assert.deepEqual(expected, new Set(gates.map(p => p.id)));
assert.equal(area, 'city');

const { launchBrowser } = await import('../../第一章试玩/tests/e2e/cdp.mjs');
// EIGHT_BUILD can point to a separate directory of packaged documents.
const base = new URL((process.env.EIGHT_BUILD || '../../第一章试玩/output') + '/', import.meta.url);
const docs = { tour:new URL('江城漫游.html',base), story:new URL('第一章试玩.html',base) };
const hash = value => createHash('sha256').update(value).digest('hex');
const packages = () => Object.fromEntries(Object.entries(docs)
  .filter(([kind]) => kind === 'tour' ? tour : story).map(([kind,url]) => [kind, hash(readFileSync(url))]));
const sha = packages();
for (const kind of Object.keys(sha)) {
  const required = process.env['EXPECT_' + kind.toUpperCase() + '_SHA'];
  if (required) assert.equal(sha[kind], required, kind + ' build changed');
}
const fixture = new URL('./fixtures/bothStreet.json',import.meta.url);
const run = new Date().toISOString().replace(/[-:.]/g,'').slice(0,17) + '-' + process.pid;
const root = join(fileURLToPath(new URL('../../第一章试玩/artifacts/eight/',import.meta.url)),run);
const read = () => window.__CHAPTER1_DEBUG__.getRegion();
const foot = r => [r.x,r.y];
const byId = id => 'region-place-' + id;
const snapshot = () => {
  const s = window.__CHAPTER1_DEBUG__.getState();
  const fields = ['screen','hero','story','clock','inventory','journal','loadout','cultivation','stats','seals',
    'activeSlotId','activeDialog','openPanel','combat','settings','dayTransition'];
  return {
    state:Object.fromEntries(fields.map(k=>[k,s[k]])),
    storage:Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]),
    network:performance.getEntriesByType('resource').filter(r=>/^https?:/.test(r.name)).length,
  };
};

async function check(mode) {
  const dir = join(root,mode);
  mkdirSync(dir,{ recursive:true });
  const log = { mode,sha,started:new Date().toISOString(),districts:{},pairs:[],views:[],atlas:[],story:[],saves:[],shots:[],passed:false };
  let b, step = 'boot', preview = true, before;
  function note(...args) {
    const line = new Date().toISOString() + ' ' + mode + ' ' + args.join(' ');
    console.log(line);
    appendFileSync(join(dir,'验收.log'),line+'\n');
    writeFileSync(join(dir,'验收.json'),JSON.stringify(log,null,2)+'\n');
  }
  const key = code => b.pressKey(code);
  async function shot(name, delay = 350) {
    await b.sleep(delay);
    const file = name.replaceAll('/','-') + '.png';
    await b.screenshot(join(dir,file));
    log.shots.push(file);
  }
  async function intact(label) {
    const now = await b.evaluate(snapshot);
    assert.equal(now.network,0,'external resources');
    assert.deepEqual(b.getErrors(),{consoleErrors:[],pageErrors:[],networkFailures:[]});
    for (const field of Object.keys(before.state)) {
      assert.deepEqual(now.state[field],before.state[field],label+' changed '+field);
    }
    const saved = hash(JSON.stringify(now.storage)), initial = hash(JSON.stringify(before.storage));
    assert.equal(saved,initial,label+' storage changed');
    log.saves.push({label,saved,initial,keys:now.storage.length,scene:now.state.story?.scene,clock:now.state.clock});
  }
  async function ready(area,id,wide=true,activity=null) {
    const r = await b.waitForFn(([area,id,wide,preview,activity])=>{
      const r = window.__CHAPTER1_DEBUG__?.getRegion();
      return r && !r.loading && !r.local && !r.moving && !r.atlas && r.preview===preview &&
        r.district===area && r.activity===activity && r.overview===wide && (!id||r.near===id) && r;
    },{ timeout:80000,label:step+' '+[area,id,wide,activity].join('/') },[area,id,wide,preview,activity]);
    assert.ok(foot(r).every(Number.isFinite));
    return r;
  }
  async function boot(kind) {
    step = 'boot '+kind;
    preview = kind === 'tour';
    if (!preview) {
      // Seed only the separate test profile before the chapter sees its first frame.
      const pairs = JSON.parse(readFileSync(fixture,'utf8'));
      await b.send('Page.addScriptToEvaluateOnNewDocument',{
        source:'if(location.protocol==="file:"){for(const [k,v] of '+JSON.stringify(pairs)+') localStorage.setItem(k,v)}',
      });
    }
    await b.goto((preview ? new URL('#tour',docs.tour) : docs.story).href,{waitUntilLoadMs:60000});
    await b.waitForFn(()=>window.__CHAPTER1_DEBUG__?.isBooted(),{timeout:60000,label:step});
    assert.equal(await b.evaluate(()=>window.__OFFLINE_MODE__),true);
    assert.equal(await b.evaluate(()=>window.__CHAPTER1_DEBUG__.getRendererMode()),mode);
    if (!preview) {
      await b.clickTestId('menu-continue');
      await b.waitForFn(()=>{
        const s=window.__CHAPTER1_DEBUG__.getState();
        return s.screen==='play'&&s.story.scene==='south-street'&&!!s.hero;
      },{timeout:30000,label:'old save'});
      before = await b.evaluate(snapshot);
      assert.deepEqual(before.storage,JSON.parse(readFileSync(fixture,'utf8')),'fixture no longer loaded');
      await key('KeyG');
    }
    await ready('city',null,false);
    if (preview) before = await b.evaluate(snapshot);
    await key('KeyV');
    await ready('city');
    await intact(step);
    note('PASS',step,sha[kind]);
  }
  async function toggle(flag,on) {
    await key(flag==='clean'?'KeyH':'KeyN');
    await b.waitForFn(([field,value])=>document.querySelector('[data-testid="region"]').dataset[field]===String(value),
      {timeout:4000,label:flag+'='+on},[flag,on]);
  }
  async function arrive(area,id) {
    await b.keyDown('ShiftLeft');
    try {
      await b.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:4,y:84,button:'none'});
      const r = await ready(area,id);
      assert.equal(r.target,id,'wrong marker selected');
      return r;
    } finally { await b.keyUp('ShiftLeft'); }
  }
  async function walk(area,id) {
    step = 'walk '+id;
    await ready(area);
    await b.clickTestId(byId(id));
    return arrive(area,id);
  }
  async function enter(area,id) {
    if (!preview) await b.waitForTestId('region-enter',{timeout:7500});
    await key('KeyE');
    return ready(area,id);
  }
  async function view(area,p) {
    const start = await walk(area,p.id);
    step = 'view '+p.id;
    if (!preview) await b.waitForTestId('region-enter',{timeout:7500});
    await key('KeyE');
    const close = await ready(area,null,true,p.id);
    assert.ok(close.camera.zoom>start.camera.zoom,'no close-up '+p.id);
    assert.deepEqual(foot(close),foot(start));
    if (preview) {
      await toggle('clean',true);
      await shot(names[area]+'-近景-'+p.name+'-'+p.id,1050);
      await toggle('clean',false);
    }
    await key('Escape');
    assert.deepEqual(foot(await ready(area,p.id)),foot(start));
    log.views.push({area,id:p.id,name:p.name,preview,foot:foot(start),zoom:close.camera.zoom});
    note('PASS',step);
  }
  async function survey(area) {
    step = 'survey '+area;
    await ready(area);
    const visible = await b.evaluate(()=>[...document.querySelectorAll('button[data-testid^="region-place-"]')]
      .filter(el=>!el.hidden&&!el.disabled&&el.getBoundingClientRect().width>0)
      .map(el=>({id:el.dataset.testid.slice('region-place-'.length),passage:el.classList.contains('passage')})));
    assert.deepEqual(sorted(visible.map(p=>p.id)),sorted(sites[area].map(p=>p.id)),area+' visible pins');
    assert.deepEqual(sorted(visible.filter(p=>p.passage).map(p=>p.id)),sorted(sites[area].filter(p=>p.link).map(p=>p.id)));
    log.districts[area]=visible;
    await toggle('labels',true);
    await shot(names[area]+'-总览地名');
    await toggle('labels',false);
    if (fresh.includes(area)) {
      await toggle('clean',true);
      await shot(names[area]+'-总览净景');
      for (const slot of ['noon','dusk','night','morning']) {
        await key('KeyT');
        assert.equal((await b.evaluate(read)).slot,slot);
        if (slot==='night') await shot(names[area]+'-夜景');
      }
      await toggle('clean',false);
      const sights=sites[area].filter(p=>!p.link);
      assert.ok(sights.length);
      for (const p of sights) await view(area,p);
      await key('KeyV');
      await ready(area,null,false);
      await shot(names[area]+'-街景');
      await toggle('clean',true);
      await shot(names[area]+'-街景净景');
      await toggle('clean',false);
      await key('KeyV');
      await ready(area);
    }
    await intact(step);
    note('PASS','survey',area,visible.length);
  }
  async function atlas(area,to) {
    step = 'M '+area+' → '+to;
    const from = await ready(area);
    await key('KeyM');
    await b.waitForTestId('atlas-'+to);
    const pins = await b.evaluate(()=>[...document.querySelectorAll('.town-atlas button.atlas-pin')]
      .filter(el=>el.getBoundingClientRect().width>0).map(el=>({area:el.dataset.testid.slice(6),here:el.hasAttribute('aria-current')})));
    assert.deepEqual(sorted(pins.map(p=>p.area)),sorted(Object.keys(names)));
    assert.deepEqual(pins.filter(p=>p.here).map(p=>p.area),[area]);
    const r = await b.evaluate(read);
    assert.ok(r.atlas);
    assert.deepEqual(foot(r),foot(from));
    if (preview) await shot('舆图-'+names[area]+'去'+names[to]);
    await b.clickTestId('atlas-'+to);
    const selected=await b.evaluate(read);
    assert.equal(selected.district,area,'atlas teleported');
    assert.equal(selected.atlas,false);
    const p=points.get(selected.target);
    assert.ok(p?.link && p.area===area,'atlas selected no local gate');
    await arrive(area,p.id);
    log.atlas.push({preview,area,to,gate:p.id});
    return p;
  }
  async function excursions() {
    await boot('tour');
    const checked = new Set();
    for (const [from,to,how='',id] of route) {
      if (!log.districts[from]) await survey(from);
      const p = gates.find(p=>p.area===from&&points.get(p.link).area===to&&(!id||p.id===id));
      if (how.includes('M')) assert.equal((await atlas(from,to)).id,p.id);
      else await walk(from,p.id);
      step = p.id+' ↔ '+p.link;
      const start = foot(await ready(from,p.id));
      const end = foot(await enter(to,p.link));
      assert.deepEqual(foot(await enter(from,p.id)),start,'reverse landing');
      if (how.includes('+')) assert.deepEqual(foot(await enter(to,p.link)),end,'repeated landing');
      log.pairs.push({from,to,id:p.id,other:p.link,start,end});
      checked.add(p.id); checked.add(p.link);
      await intact(step);
      note('PASS',step);
    }
    assert.deepEqual(checked,expected);
    assert.equal(log.pairs.length,18);
    assert.equal(Object.keys(log.districts).length,8);
    await key('Escape');
    await b.waitForTestId('menu-new-game');
    await intact('tour closed');
  }
  async function oldSave() {
    await boot('story');
    let area='city';
    for (const to of fresh) {
      const seen=new Set();
      while (area!==to) {
        assert.ok(!seen.has(area),'atlas loop at '+area);
        seen.add(area);
        const p=await atlas(area,to);
        const next=points.get(p.link).area;
        step='story '+p.id+' → '+p.link;
        await enter(next,p.link);
        log.story.push({from:area,gate:p.id,to:next});
        await intact(step);
        note('PASS',step);
        area=next;
      }
      const p=sites[to].find(p=>!p.link&&p.shot);
      assert.ok(p,'no close-up '+to);
      await view(to,p);
      await shot('旧档-'+names[to]);
      await intact('story '+to);
    }
    for (let n=0;n<=8 && await b.evaluate(read);n++) await key('Escape');
    assert.equal(await b.evaluate(read),null,'Esc did not return to play');
    await intact('story closed');
    note('PASS','old save intact',log.saves.at(-1).saved);
  }
  try {
    note('START',dir);
    b=await launchBrowser({ width:1440,height:810,disableWebGL:mode==='canvas2d',extraArgs:['--enable-unsafe-swiftshader'] });
    await b.send('Network.disable'); // Inline assets exceed the socket frame limit.
    if (tour) await excursions();
    if (story) await oldSave();
    assert.deepEqual(packages(),sha,'package changed while testing');
    log.passed=true;
  } catch (err) {
    log.failure={step,error:err.stack?.slice(0,2200),state:b&&await b.evaluate(read).catch(()=>null),errors:b?.getErrors()};
    if (b) await shot('失败现场',0).catch(()=>{});
    note('FAIL',JSON.stringify(log.failure).slice(0,2600));
    process.exitCode=1;
  } finally {
    if (b) await b.close();
    log.finished=new Date().toISOString();
    note(log.passed?'PASS':'FAIL',log.pairs.length+' pairs',log.views.length+' visits',log.shots.length+' shots');
  }
}
for (const mode of modes) await check(mode);
