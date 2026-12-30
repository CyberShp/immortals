// Focused offline regression for the city atlas, weather and escape history.
import assert from 'node:assert/strict';
import { launchBrowser } from './cdp.mjs';
import { fileURLToPath } from 'node:url';

const url=new URL('../../output/江城漫游.html',import.meta.url);
const capture=process.env.TOWN_SHOTS;
const b=await launchBrowser({width:1440,height:810,disableWebGL:process.argv.includes('--canvas'),extraArgs:['--enable-unsafe-swiftshader']});
const read=()=>window.__CHAPTER1_DEBUG__.getRegion();
const progress=()=>JSON.stringify([window.__CHAPTER1_DEBUG__.getState(),localStorage]);
const snap=async name=>{
  if(!capture)return;
  await b.sleep(360);
  await b.screenshot(capture+'/'+name+'.png');
};
async function ready(district,near) {
  await b.waitForFn(([d,id])=>{
    const r=window.__CHAPTER1_DEBUG__?.getRegion();
    return r?.district===d && !r.loading && !r.moving && !r.activity && !r.atlas && (!id||r.near===id) && r.overview!==null;
  },{timeout:40000,label:district+'/'+near},[district,near]);
  return b.evaluate(read);
}
async function boot(hash) {
  await b.goto('about:blank');
  await b.goto(url.href+hash,{waitUntilLoadMs:50000});
  await b.waitForFn(()=>window.__CHAPTER1_DEBUG__?.isBooted(),{timeout:45000});
}
async function go(area,from,exit,to,entry) {
  await b.pressKey('KeyM');
  assert.equal((await b.evaluate(read)).atlas,true);
  await b.clickTestId('atlas-'+area);
  await b.keyDown('ShiftLeft');
  const at=await ready(from,exit);
  await b.keyUp('ShiftLeft');
  await b.pressKey('KeyE');
  await ready(to,entry);
  return at;
}
try {
  await b.send('Network.disable');
  await boot('');
  const init=await ready('sluice','sluice-gate');
  const before=await b.evaluate(progress);
  assert.ok(!init.fog && !init.released && init.preview);
  await snap('从闸前出发');
  await b.pressKey('KeyM');
  assert.equal(await b.evaluate(()=>document.querySelectorAll('.atlas-pin').length),8);
  await snap('八区舆图');
  await b.pressKey('KeyM');
  await b.pressKey('KeyF');
  assert.equal((await b.evaluate(read)).fog,true);
  await b.waitForFn(()=>document.querySelector('[data-testid=region-enter]')?.innerText.includes('开闸'));
  await snap('雾时闭闸');
  await b.pressKey('KeyE');
  const motion=await b.evaluate(read);
  assert.ok(motion.released && !motion.fog && motion.activity==='sluice-gate');
  await snap('铜闸起');
  await b.sleep(2220);
  await snap('三龙出水');
  await b.pressKey('Escape');
  await b.pressKey('KeyV');
  await ready('sluice');
  await b.pressKey('KeyH');await snap('分水坊');await b.pressKey('KeyH');
  await b.pressKey('KeyN');await snap('分水坊地名');
  await go('north','sluice','sluice-north','north','north-sluice');
  assert.equal((await b.evaluate(read)).released,true);
  await go('inner','north','north-inner-herb','inner','inner-north-herb');
  await b.pressKey('KeyH');await snap('内城双门');await b.pressKey('KeyH');
  await go('west','inner','inner-west-tea','west','east-tea');
  assert.equal((await b.evaluate(read)).released,true);
  await b.clickTestId('region-place-west-lamps');
  await b.keyDown('ShiftLeft');await ready('west','west-lamps');await b.keyUp('ShiftLeft');
  await b.pressKey('KeyE');await b.sleep(1700);await snap('三灯复航');await b.pressKey('Escape');
  await b.pressKey('KeyF');
  const again=await b.evaluate(read);
  assert.ok(again.fog && !again.released);
  await b.pressKey('KeyH');await snap('西郭重新停航');
  assert.equal(await b.evaluate(progress),before);
  await boot('#ridge');await ready('ridge','ridge-camp');
  await b.pressKey('KeyV');await ready('ridge');
  await b.pressKey('KeyH');await snap('西岭');await b.pressKey('KeyH');
  await b.pressKey('KeyN');await snap('西岭地名');
  await b.pressKey('Escape');await ready('west','west-ridge');
  assert.deepEqual(b.getErrors(),{consoleErrors:[],pageErrors:[],networkFailures:[]});
  console.log('PASS gate release, dual bridges, atlas, transit, three beacons, fog reset, untouched save, ridge exit',
    fileURLToPath(url),await b.evaluate(()=>window.__CHAPTER1_DEBUG__.getRendererMode()));
} finally {
  await b.close();
}
