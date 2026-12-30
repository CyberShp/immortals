// 3-Day x 4-Time-Slot Chapter 1 calendar with zero-softlock overtime cycle.
// Zero DOM, zero external dependencies.

import { deepFreeze } from './rules.js';

export const DAY_NAMES = Object.freeze(['初一', '初二', '初三']);
export const TIME_SLOTS = Object.freeze(['morning', 'noon', 'dusk', 'night']);
export const SLOT_NAMES = Object.freeze({
  morning: '晨',
  noon: '午',
  dusk: '暮',
  night: '夜',
});

export const SLOT_LIGHTING = deepFreeze({
  morning: {
    tint: '#fff1cf',
    ambient: 0.96,
    shadowAlpha: 0.28,
    lanternGlow: 0.12,
    tag: '晨光',
  },
  noon: {
    tint: '#ffffff',
    ambient: 1.0,
    shadowAlpha: 0.32,
    lanternGlow: 0.0,
    tag: '午晴',
  },
  dusk: {
    tint: '#f3b680',
    ambient: 0.85,
    shadowAlpha: 0.36,
    lanternGlow: 0.65,
    tag: '暮霞',
  },
  night: {
    tint: '#7187bc',
    ambient: 0.66,
    shadowAlpha: 0.42,
    lanternGlow: 1.0,
    tag: '夜月',
  },
});

export function createInitialClock() {
  return deepFreeze({
    day: 1,
    slot: 'morning',
    slotIndex: 0,
    totalTurns: 0,
    departureReady: false,
    overtime: false,
  });
}

export function advanceTime(clock, slots = 1) {
  if (!validateClock(clock)) {
    throw new TypeError('无效的历法状态');
  }
  const steps = Number.isInteger(slots) ? slots : 0;
  if (steps <= 0) return clock;

  let { day, slotIndex, totalTurns, departureReady, overtime } = clock;

  for (let i = 0; i < steps; i += 1) {
    totalTurns += 1;
    slotIndex = (slotIndex + 1) % TIME_SLOTS.length;
    if (slotIndex === 0) {
      if (day < 3) {
        day += 1;
      } else {
        // Past 初三·夜: day remains 3 with overtime=true and slots keep cycling forever (zero softlock!)
        day = 3;
        overtime = true;
      }
    }
    if ((day === 3 && slotIndex >= 2) || overtime) {
      departureReady = true;
    }
  }

  return deepFreeze({
    day,
    slot: TIME_SLOTS[slotIndex],
    slotIndex,
    totalTurns,
    departureReady,
    overtime,
  });
}

export function markDepartureReady(clock) {
  if (!validateClock(clock)) return createInitialClock();
  if (clock.departureReady) return clock;
  return deepFreeze({ ...clock, departureReady: true });
}

export function formatClockLabel(clock) {
  const safe = validateClock(clock) ? clock : createInitialClock();
  const dayLabel = DAY_NAMES[safe.day - 1] || DAY_NAMES[0];
  const slotLabel = SLOT_NAMES[safe.slot] || SLOT_NAMES.morning;
  return `${dayLabel}·${slotLabel}`;
}

export function isNpcActiveAt(schedule, clock) {
  if (!Array.isArray(schedule) || schedule.length === 0) return true;
  const slot = clock?.slot || 'morning';
  return schedule.includes(slot);
}

export function buildDayTransition(prevClock, nextClock, seq = 1) {
  if (!prevClock || !nextClock) return null;
  if (!Number.isInteger(prevClock.day) || !Number.isInteger(nextClock.day)) return null;
  if (nextClock.day <= prevClock.day) return null;
  const label = nextClock.day === 2 ? '初二 · 晨' : '初三 · 晨';
  const line =
    nextClock.day === 2
      ? '宿雾初散，长街早炊起，问途又启新晨。'
      : '江潮将满，渡舟整帆待发，三日之期已近。';
  return Object.freeze({
    day: nextClock.day,
    label,
    line,
    seq,
  });
}

export function validateClock(clock) {
  if (!clock || typeof clock !== 'object') return false;
  if (!Number.isInteger(clock.day) || clock.day < 1 || clock.day > 3) return false;
  if (!Number.isInteger(clock.slotIndex) || clock.slotIndex < 0 || clock.slotIndex > 3) return false;
  if (clock.slot !== TIME_SLOTS[clock.slotIndex]) return false;
  if (!Number.isSafeInteger(clock.totalTurns) || clock.totalTurns < 0) return false;
  if (typeof clock.departureReady !== 'boolean' || typeof clock.overtime !== 'boolean') return false;
  return true;
}
