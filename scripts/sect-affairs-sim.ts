import assert from 'node:assert/strict';
import { CONFIG } from '../src/sim/config';
import { loadData } from '../src/sim/data';
import {
  mountainAidView,
  redeemMountainVisit,
  startMountainAid,
} from '../src/sim/mountain-aid';
import { applyOffline, computeOffline } from '../src/sim/offline';
import {
  advance,
  createWorld,
  setPillPolicy,
  step,
  type PillPolicy,
  type World,
} from '../src/sim/world';

const data = loadData();
const sixSeasons = 6 * CONFIG.stepsPerRound;
const policies: PillPolicy[] = ['usual', 'elder', 'foundation'];

function policyRun(seed: number) {
  const start = createWorld(seed, data);
  while (start.flags['done:EV_B1'] === undefined && start.tick < sixSeasons)
    step(start);
  assert.notEqual(start.flags['done:EV_B1'], undefined);
  const elderId = start.flags['cast:B:A'];
  return policies.map((policy) => {
    const w = structuredClone(start);
    setPillPolicy(w, policy);
    advance(w, sixSeasons - w.tick);
    const elder = w.disciples.find((d) => d.id === elderId)!;
    const newFoundations = w.disciples.filter(
      (d) =>
        d.id !== elderId && d.remainingSeasons > 0 && d.realm.major === '筑基',
    ).length;
    return { policy, elderAlive: elder.remainingSeasons > 0, newFoundations };
  });
}

function startFirstOrder(w: World, until: number) {
  while (w.tick < until && mountainAidView(w).startBlockers.length) step(w);
  return startMountainAid(w) === null;
}

function aidRun(seed: number) {
  const w = createWorld(seed, data);
  const end = 12 * CONFIG.stepsPerRound;
  if (!startFirstOrder(w, end))
    return { seed, outcome: 'unavailable', treated: false };
  while (w.tick < end) {
    step(w);
    const view = mountainAidView(w);
    if (view.visitAvailable && view.eligiblePatients.length) {
      assert.equal(redeemMountainVisit(w, view.eligiblePatients[0].id), null);
      return { seed, outcome: view.lastReceipt!.outcome, treated: true };
    }
    if (view.lastReceipt?.outcome === 'expired') break;
  }
  return {
    seed,
    outcome: mountainAidView(w).lastReceipt?.outcome ?? 'active',
    treated: false,
  };
}

function overnight(seed: number) {
  const start = createWorld(seed, data);
  assert.ok(startFirstOrder(start, 12 * CONFIG.stepsPerRound));
  const online = structuredClone(start);
  const offline = structuredClone(start);
  const elapsed = 8 * 60 * 60 * 1000;
  const departure = Date.UTC(2026, 10, 29, 16);
  const time = computeOffline(departure, departure + elapsed);
  advance(online, elapsed / CONFIG.stepMs);
  applyOffline(offline, time.rounds, departure, time);
  function result(w: World) {
    const aid = mountainAidView(w);
    assert.ok(aid.lastReceipt && !aid.active);
    return {
      elapsedSteps: w.tick - start.tick,
      outcome: aid.lastReceipt.outcome,
      delivered: aid.lastReceipt.delivered,
      visitAvailable: aid.visitAvailable,
    };
  }
  return {
    seed,
    startTick: start.tick,
    online: result(online),
    offline: result(offline),
  };
}

const seeds = Array.from({ length: 100 }, (_, i) => i);
const branches = seeds.flatMap(policyRun);
const orders = seeds.map(aidRun);
console.log(
  JSON.stringify(
    {
      seeds: seeds.length,
      policyAtSixSeasons: policies.map((policy) => {
        const runs = branches.filter((r) => r.policy === policy);
        return {
          policy,
          elderAlive: runs.filter((r) => r.elderAlive).length,
          anyNewFoundation: runs.filter((r) => r.newFoundations > 0).length,
          totalNewFoundations: runs.reduce(
            (sum, r) => sum + r.newFoundations,
            0,
          ),
        };
      }),
      firstOrderByTwelveSeasons: {
        completed: orders.filter((r) => r.outcome === 'completed').length,
        expired: orders.filter((r) => r.outcome === 'expired').length,
        active: orders.filter((r) => r.outcome === 'active').length,
        unavailable: orders.filter((r) => r.outcome === 'unavailable').length,
        treated: orders.filter((r) => r.treated).length,
      },
      eightSimulatedHours: [0, 7, 42].map(overnight),
    },
    null,
    2,
  ),
);
