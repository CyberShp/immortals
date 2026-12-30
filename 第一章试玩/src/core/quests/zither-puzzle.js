// Guqin 4-Beat Pentatonic Resonance Puzzle (古琴五音四拍共鸣谜题).
// 5 notes: 宫(0), 商(1), 角(2), 徵(3), 羽(4). 2 phases: [0,2,3,4] & [4,3,2,1].
// Pure ES module, zero DOM, zero Three.js. Strict UI char limits (<=6/4/8/25).

import { addCultivationXp } from '../cultivation.js';
import { addItem, countItem } from '../inventory.js';
import { addRecord, setTrackedAgreement, upsertAgreement } from '../journal.js';
import { deepFreeze } from '../rules.js';
import { bumpAffinity, ensureWave3Story, recordNpcMet } from './story-schema.js';

export const ZITHER_NOTES = Object.freeze(['宫', '商', '角', '徵', '羽']);

export const ZITHER_PHASES = deepFreeze([
  {
    phase: 1,
    pattern: [0, 2, 3, 4],
    cue: '第一段：请依次轻拨「宫 · 角 · 徵 · 羽」。',
  },
  {
    phase: 2,
    pattern: [4, 3, 2, 1],
    cue: '第二段：请回拨「羽 · 徵 · 角 · 商」。',
  },
]);

function labelsFor(indices) {
  return indices.map((i) => ZITHER_NOTES[i] || '宫');
}

export function createZitherSession(state) {
  const first = ZITHER_PHASES[0];
  return deepFreeze({
    active: true,
    phase: 1,
    maxPhases: ZITHER_PHASES.length,
    pattern: [...first.pattern],
    patternLabels: labelsFor(first.pattern),
    entered: [],
    enteredLabels: [],
    mistakeCount: 0,
    lastNoteIndex: null,
    lastNoteOk: null,
    cue: first.cue,
    finished: false,
    won: false,
    alreadyRewarded: Boolean(state?.story?.moonBridge?.zitherSolved),
  });
}

export function resolveZitherNote(state, noteIndex) {
  const idx = Number(noteIndex);
  if (!Number.isInteger(idx) || idx < 0 || idx >= ZITHER_NOTES.length) {
    return { ok: false, error: '无效的五音琴弦。' };
  }
  const current = state?.zither;
  if (!current || !current.active || current.finished) {
    return { ok: false, error: '当前未在古琴共鸣中。' };
  }

  const phaseIdx = Math.max(0, Math.min(ZITHER_PHASES.length - 1, current.phase - 1));
  const spec = ZITHER_PHASES[phaseIdx];
  const step = current.entered.length;
  const expected = spec.pattern[step];

  // Wrong note resets current phase only — zero soft-lock.
  if (idx !== expected) {
    const nextZither = deepFreeze({
      ...current,
      entered: [],
      enteredLabels: [],
      mistakeCount: (current.mistakeCount || 0) + 1,
      lastNoteIndex: idx,
      lastNoteOk: false,
      cue: spec.cue,
    });
    return {
      ok: true,
      noteOk: false,
      zither: nextZither,
      notice: { text: '琴音微乱，重拨本段四音即可。', tone: 'warn' },
    };
  }

  const nextEntered = [...current.entered, idx];
  const completedPhase = nextEntered.length >= spec.pattern.length;

  // Still inside current phase
  if (!completedPhase) {
    const nextZither = deepFreeze({
      ...current,
      entered: nextEntered,
      enteredLabels: labelsFor(nextEntered),
      lastNoteIndex: idx,
      lastNoteOk: true,
    });
    return {
      ok: true,
      noteOk: true,
      zither: nextZither,
    };
  }

  // Advance to Phase 2
  if (current.phase < ZITHER_PHASES.length) {
    const nextSpec = ZITHER_PHASES[current.phase];
    const nextZither = deepFreeze({
      ...current,
      phase: current.phase + 1,
      pattern: [...nextSpec.pattern],
      patternLabels: labelsFor(nextSpec.pattern),
      entered: [],
      enteredLabels: [],
      lastNoteIndex: idx,
      lastNoteOk: true,
      cue: nextSpec.cue,
    });
    return {
      ok: true,
      noteOk: true,
      phaseCleared: true,
      zither: nextZither,
      notice: { text: '首段四音清越合鸣！请续拨第二段。', tone: 'good' },
    };
  }

  // Completed both phases! Award star_pendant + 40 XP and reveal night shadow-assassin!
  const finalZither = deepFreeze({
    ...current,
    entered: nextEntered,
    enteredLabels: labelsFor(nextEntered),
    lastNoteIndex: idx,
    lastNoteOk: true,
    finished: true,
    won: true,
    cue: '两段五音共鸣余韵绕梁，星辉佩与夜影随之浮现！',
  });

  const story = ensureWave3Story(state.story);
  recordNpcMet(story, 'zitherCultivator');
  let inventory = state.inventory;
  let journal = state.journal;
  let cultivation = state.cultivation;
  let noticeText = '';

  const firstClear = !story.moonBridge.zitherSolved;
  story.moonBridge.metZither = true;
  story.moonBridge.zitherSolved = true;
  story.moonBridge.assassinUnlocked = true;
  story.sideQuests.moonZither.met = true;
  story.sideQuests.moonZither.zitherSolved = true;
  story.sideQuests.moonZither.stage = Math.max(story.sideQuests.moonZither.stage, 2);

  if (firstClear) {
    bumpAffinity(story, 'zitherCultivator', 2);
    if (countItem(inventory, 'star_pendant', 'all') === 0) {
      const added = addItem(inventory, 'star_pendant', 1, 'bag', '断桥琴修');
      if (added.ok) {
        inventory = added.inventory;
        story.sideQuests.moonZither.pendantAwarded = true;
      }
    }
    if (cultivation) {
      cultivation = addCultivationXp(cultivation, 40).cultivation;
    }
    journal = addRecord(journal, {
      id: 'moon-zither-solved',
      title: '古琴共鸣',
      tag: '得星辉佩',
      location: '断桥古渡',
      outcome: '断桥古琴两段共鸣圆满，获星辉佩与灵元。',
      summary: '暮夜在断桥古渡与断桥琴修合奏五音四拍共鸣，获赠星辉佩，桥畔夜影暗动。',
    });
    if (!story.moonBridge.assassinDefeated) {
      journal = upsertAgreement(journal, {
        id: 'moon-zither',
        title: '断桥听琴',
        tag: '夜影伏击',
        issuer: '断桥琴修',
        location: '断桥古渡',
        items: ['star_pendant'],
        nextStep: '子夜断桥击退幽影剑客。',
        summary: '五音共鸣既成，获赠星辉佩。琴修示警子夜将有幽影剑客窥桥，趁夜击退即可完结此托。',
      });
      journal = setTrackedAgreement(journal, 'moon-zither');
    }
    noticeText = '琴音合鸣得「星辉佩」与四十灵元！子夜防暗影！';
  } else {
    if (cultivation) {
      cultivation = addCultivationXp(cultivation, 10).cultivation;
    }
    noticeText = '再奏断桥五音，余韵静心，灵元增十。';
  }

  return {
    ok: true,
    noteOk: true,
    finished: true,
    zither: finalZither,
    story: deepFreeze(story),
    inventory,
    journal,
    cultivation,
    notice: { text: noticeText, tone: 'good' },
  };
}
