// 纯逻辑时间与存档快照内核。依据《模拟仙府》时间与存档技术附录：
// 1 tick = 1/60 秒；1 刻（15 分钟）= 900 秒 = 54000 ticks。
// 所有大整数时间与寿元分量均以 BigInt 运算、十进制字符串序列化，避免浮点精度丢失。

export const TICKS_PER_SECOND = 60n;
export const TICKS_PER_KE = 900n * TICKS_PER_SECOND;
export const TICKS_PER_DAY = 96n * TICKS_PER_KE;
export const TICKS_PER_YEAR = 360n * TICKS_PER_DAY;
export const LIFE_UNITS_PER_TICK_IDLE = 24n;
export const LIFE_UNITS_PER_TICK_CULTIVATING = 1n;
export const SCHEMA_VERSION = 1;

const MODES = new Set([
  'observe',
  'act',
  'hazard_brief',
  'hazard_live',
  'paused',
]);

function stableStringify(value) {
  if (typeof value === 'bigint') return JSON.stringify(value.toString());
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return '[' + value.map(stableStringify).join(',') + ']';
  }
  const keys = Object.keys(value).sort();
  return (
    '{' +
    keys.map((k) => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') +
    '}'
  );
}

// FNV-1a 32-bit 校验和，只用于存档完整性检查。
function checksumOf(payload) {
  const text = stableStringify(payload);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function toBigInt(value, label) {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number' && Number.isInteger(value)) return BigInt(value);
  if (typeof value === 'string' && /^-?\d+$/.test(value)) return BigInt(value);
  throw new TypeError(`Invalid ${label}: ${String(value)}`);
}

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

export function createVoyageClock({
  seed = 1,
  initialTicks = 0n,
  cultivating = false,
} = {}) {
  let state = {
    schemaVersion: SCHEMA_VERSION,
    seed: Number(seed) >>> 0,
    rngStep: 0,
    mode: 'observe',
    resumeMode: null,
    worldTicks: toBigInt(initialTicks, 'initialTicks'),
    elapsedLifeTicks: 0n,
    lifeUnits: 0n,
    cultivating: !!cultivating,
    version: 0,
    processedRequests: {},
    onceKeys: {},
  };

  function advanceLife(ticks) {
    if (ticks <= 0n) return;
    state.elapsedLifeTicks += ticks;
    const rate = state.cultivating
      ? LIFE_UNITS_PER_TICK_CULTIVATING
      : LIFE_UNITS_PER_TICK_IDLE;
    state.lifeUnits += ticks * rate;
  }

  function advanceWorld(ticks) {
    const dt = toBigInt(ticks, 'costTicks');
    if (dt < 0n) throw new RangeError('costTicks must be non-negative');
    if (dt === 0n) return;
    state.worldTicks += dt;
    advanceLife(dt);
  }

  function inspect() {
    return {
      mode: state.mode,
      worldTicks: state.worldTicks.toString(),
      elapsedLifeTicks: state.elapsedLifeTicks.toString(),
      lifeUnits: state.lifeUnits.toString(),
      naturalLifeSpent: (state.lifeUnits / LIFE_UNITS_PER_TICK_IDLE).toString(),
      naturalLifeRemainder: (
        state.lifeUnits % LIFE_UNITS_PER_TICK_IDLE
      ).toString(),
      cultivating: state.cultivating,
      version: state.version,
      rngStep: state.rngStep,
    };
  }

  // 只读预计，不修改状态、不推进随机数序号。
  function estimate(costTicks) {
    const dt = toBigInt(costTicks, 'costTicks');
    if (dt < 0n) throw new RangeError('costTicks must be non-negative');
    const rate = state.cultivating
      ? LIFE_UNITS_PER_TICK_CULTIVATING
      : LIFE_UNITS_PER_TICK_IDLE;
    return {
      costTicks: dt.toString(),
      projectedWorldTicks: (state.worldTicks + dt).toString(),
      projectedLifeUnits: (state.lifeUnits + dt * rate).toString(),
      canExecute: state.mode === 'observe' || state.mode === 'act',
      mode: state.mode,
    };
  }

  // 幂等执行请求。重复 requestId 返回原结果；同一 onceKey 只扣一次时间。
  function execute(requestId, costTicks, effectFn, { onceKey = null } = {}) {
    if (!requestId || typeof requestId !== 'string') {
      throw new TypeError('requestId must be a non-empty string');
    }
    if (Object.hasOwn(state.processedRequests, requestId)) {
      return {
        ...cloneJson(state.processedRequests[requestId]),
        replayed: true,
      };
    }
    if (state.mode !== 'observe' && state.mode !== 'act') {
      return {
        accepted: false,
        reason: `mode:${state.mode}`,
        worldTicks: state.worldTicks.toString(),
        version: state.version,
      };
    }
    const alreadyCharged = !!(onceKey && state.onceKeys[onceKey]);
    const dt = alreadyCharged ? 0n : toBigInt(costTicks, 'costTicks');
    if (dt < 0n) throw new RangeError('costTicks must be non-negative');
    const prevMode = state.mode;
    if (dt > 0n) state.mode = 'act';
    const effect = effectFn ? effectFn({ worldTicks: state.worldTicks, dt }) : null;
    if (effect && effect.accepted === false) {
      state.mode = prevMode;
      const rejected = {
        accepted: false,
        reason: effect.reason || 'rejected',
        worldTicks: state.worldTicks.toString(),
        version: state.version,
      };
      state.processedRequests[requestId] = rejected;
      return rejected;
    }
    advanceWorld(dt);
    if (onceKey) state.onceKeys[onceKey] = true;
    state.mode = prevMode === 'act' ? 'observe' : prevMode;
    state.version += 1;
    const outcome = {
      accepted: true,
      chargedTicks: dt.toString(),
      worldTicks: state.worldTicks.toString(),
      version: state.version,
      effect: effect ?? null,
    };
    state.processedRequests[requestId] = cloneJson(outcome);
    return outcome;
  }

  // 停表读信、看景、翻账：不扣时间，不推进 rngStep。
  function observe(readFn) {
    if (state.mode === 'paused') {
      throw new Error('Cannot execute new observations while paused');
    }
    return readFn ? readFn(inspect()) : inspect();
  }

  function setCultivating(active) {
    if (state.mode === 'paused') {
      return { accepted: false, reason: 'mode:paused' };
    }
    state.cultivating = !!active;
    state.version += 1;
    return { accepted: true, cultivating: state.cultivating };
  }

  function enterHazardBrief() {
    if (state.mode === 'hazard_live') {
      return { accepted: false, reason: 'already_live' };
    }
    if (state.mode === 'paused') {
      return { accepted: false, reason: 'mode:paused' };
    }
    state.mode = 'hazard_brief';
    state.version += 1;
    return { accepted: true, mode: state.mode };
  }

  function beginHazard() {
    if (state.mode !== 'hazard_brief') {
      return { accepted: false, reason: `mode:${state.mode}` };
    }
    state.mode = 'hazard_live';
    state.version += 1;
    return { accepted: true, mode: state.mode };
  }

  function stepHazard(steps, stepFn) {
    if (state.mode !== 'hazard_live') {
      return { accepted: false, reason: `mode:${state.mode}` };
    }
    const count = Number(steps);
    if (!Number.isInteger(count) || count <= 0) {
      throw new RangeError('steps must be a positive integer');
    }
    for (let i = 0; i < count; i++) {
      advanceWorld(1n);
      if (stepFn) stepFn(i, state.worldTicks);
    }
    state.version += 1;
    return {
      accepted: true,
      steps: count,
      worldTicks: state.worldTicks.toString(),
      version: state.version,
    };
  }

  function finishHazard() {
    if (state.mode !== 'hazard_live' && state.mode !== 'hazard_brief') {
      return { accepted: false, reason: `mode:${state.mode}` };
    }
    state.mode = 'observe';
    state.version += 1;
    return { accepted: true, mode: state.mode };
  }

  function pause() {
    if (state.mode === 'paused') return { accepted: true, mode: 'paused' };
    state.resumeMode = state.mode;
    state.mode = 'paused';
    return { accepted: true, mode: 'paused', resumeMode: state.resumeMode };
  }

  function resume() {
    if (state.mode !== 'paused') return { accepted: true, mode: state.mode };
    state.mode = state.resumeMode || 'observe';
    state.resumeMode = null;
    return { accepted: true, mode: state.mode };
  }

  function snapshot() {
    const data = {
      schemaVersion: SCHEMA_VERSION,
      seed: state.seed,
      rngStep: state.rngStep,
      mode: state.mode,
      resumeMode: state.resumeMode,
      worldTicks: state.worldTicks.toString(),
      elapsedLifeTicks: state.elapsedLifeTicks.toString(),
      lifeUnits: state.lifeUnits.toString(),
      cultivating: state.cultivating,
      version: state.version,
      processedRequests: cloneJson(state.processedRequests),
      onceKeys: cloneJson(state.onceKeys),
    };
    return {
      data,
      checksum: checksumOf(data),
    };
  }

  function restore(snap) {
    if (!snap || typeof snap !== 'object' || !snap.data || !snap.checksum) {
      throw new Error('Invalid clock snapshot envelope');
    }
    const d = snap.data;
    if (d.schemaVersion !== SCHEMA_VERSION) {
      throw new Error(`Unsupported schemaVersion: ${String(d.schemaVersion)}`);
    }
    if (checksumOf(d) !== snap.checksum) {
      throw new Error('Clock snapshot checksum mismatch');
    }
    if (!MODES.has(d.mode)) {
      throw new Error(`Invalid clock mode: ${String(d.mode)}`);
    }
    state = {
      schemaVersion: d.schemaVersion,
      seed: Number(d.seed) >>> 0,
      rngStep: Number(d.rngStep),
      mode: d.mode,
      resumeMode: d.resumeMode ?? null,
      worldTicks: toBigInt(d.worldTicks, 'worldTicks'),
      elapsedLifeTicks: toBigInt(d.elapsedLifeTicks, 'elapsedLifeTicks'),
      lifeUnits: toBigInt(d.lifeUnits, 'lifeUnits'),
      cultivating: !!d.cultivating,
      version: Number(d.version),
      processedRequests: cloneJson(d.processedRequests || {}),
      onceKeys: cloneJson(d.onceKeys || {}),
    };
    return inspect();
  }

  return {
    inspect,
    estimate,
    execute,
    observe,
    setCultivating,
    enterHazardBrief,
    beginHazard,
    stepHazard,
    finishHazard,
    pause,
    resume,
    snapshot,
    restore,
  };
}
