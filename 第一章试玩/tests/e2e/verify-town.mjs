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
  await boot('#north');
  const initial=await ready('north','north-stage');
  const before=await b.evaluate(progress);
  assert.equal(initial.fog,false);
  await snap('从戏坪出发');
  await b.pressKey('KeyM');
  await snap('江城舆图');
  assert.equal(await b.evaluate(()=>document.querySelectorAll('.atlas-pin').length),8);
  await b.pressKey('Escape');
  assert.equal((await ready('north')).x,initial.x);
  await b.pressKey('KeyE');
  await b.sleep(640);
  await b.pressKey('KeyH');
  await snap('戏坪开演');
  await b.pressKey('KeyF');
  assert.equal((await b.evaluate(read)).fog,true);
  await snap('戏坪添座');
  await b.pressKey('KeyH');
  await b.pressKey('Escape');
  const north=await go('port','north','north-inner-tower','inner','inner-north-tower');
  const inner=await go('port','inner','inner-west-tea','west','east-tea');
  const west=await go('port','west','west-port-road','port','port-west-road');
  await b.pressKey('KeyV');await ready('port');
  await b.pressKey('KeyH');
  await snap('关厢停航');
  await b.pressKey('KeyF');await snap('关厢开航');
  await b.pressKey('KeyH');
  for (const p of [west,inner,north]) {
    await b.pressKey('Escape');
    const now=await ready(p.district,p.near);
    assert.deepEqual([now.x,now.y],[p.x,p.y]);
  }
  assert.equal(await b.evaluate(progress),before);
  console.log('PASS atlas, three streets to port, fog and Escape without save changes');
  await boot('#tour');await ready('city','south-street');
  await b.pressKey('KeyF');await b.pressKey('KeyH');
  await snap('东城停航');
  await b.pressKey('KeyF');await snap('东城开航');
  assert.deepEqual(b.getErrors(),{consoleErrors:[],pageErrors:[],networkFailures:[]});
  console.log('PASS',fileURLToPath(url),await b.evaluate(()=>window.__CHAPTER1_DEBUG__.getRendererMode()));
} finally {
  await b.close();
}
