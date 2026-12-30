// Journal state: 约定 (agreements), 经历 (records), and single active corner tracker.
// Strictly protagonist-known facts only — zero lore leaks.

import { cloneValue, deepFreeze } from './rules.js';

export function createInitialJournal() {
  return deepFreeze({
    trackedId: 'lesson-first',
    agreements: [
      {
        id: 'lesson-first',
        title: '入门首课',
        tag: '待请教',
        issuer: '银发老师',
        location: '城中庭院',
        items: [],
        nextStep: '前往庭院拜见老师，挑选首门术法。',
        summary: '家中请来一位炼气士在庭院授业。先去拜见银发老师，从八门中挑一门入门术法。',
      },
    ],
    records: [],
  });
}

export function upsertAgreement(journal, entry) {
  if (!entry || typeof entry.id !== 'string' || !entry.id) {
    throw new TypeError('约定条目须包含有效 id');
  }
  const draft = cloneValue(journal);
  const clean = {
    id: entry.id,
    title: String(entry.title),
    tag: String(entry.tag),
    issuer: String(entry.issuer),
    location: String(entry.location),
    items: Array.isArray(entry.items) ? [...entry.items] : [],
    nextStep: String(entry.nextStep),
    summary: String(entry.summary),
  };

  const idx = draft.agreements.findIndex((a) => a.id === clean.id);
  if (idx >= 0) {
    draft.agreements[idx] = clean;
  } else {
    draft.agreements.push(clean);
  }
  return deepFreeze(draft);
}

export function addRecord(journal, record) {
  if (!record || typeof record.id !== 'string' || !record.id) {
    throw new TypeError('经历条目须包含有效 id');
  }
  const draft = cloneValue(journal);
  const clean = {
    id: record.id,
    title: String(record.title),
    tag: String(record.tag),
    location: String(record.location),
    outcome: String(record.outcome),
    summary: String(record.summary),
  };

  const idx = draft.records.findIndex((r) => r.id === clean.id);
  if (idx >= 0) {
    draft.records[idx] = clean;
  } else {
    draft.records.push(clean);
  }
  return deepFreeze(draft);
}

export function completeAgreement(journal, agreementId, record) {
  const draft = cloneValue(journal);
  draft.agreements = draft.agreements.filter((a) => a.id !== agreementId);
  if (draft.trackedId === agreementId) {
    draft.trackedId = null;
  }
  if (record) {
    const clean = {
      id: record.id,
      title: String(record.title),
      tag: String(record.tag),
      location: String(record.location),
      outcome: String(record.outcome),
      summary: String(record.summary),
    };
    const idx = draft.records.findIndex((r) => r.id === clean.id);
    if (idx >= 0) {
      draft.records[idx] = clean;
    } else {
      draft.records.push(clean);
    }
  }
  return deepFreeze(draft);
}

export function setTrackedAgreement(journal, id) {
  if (id === null) {
    if (journal.trackedId === null) return journal;
    const draft = cloneValue(journal);
    draft.trackedId = null;
    return deepFreeze(draft);
  }
  const exists = journal.agreements.some((a) => a.id === id);
  if (!exists) return journal;
  if (journal.trackedId === id) return journal;
  const draft = cloneValue(journal);
  draft.trackedId = id;
  return deepFreeze(draft);
}

export function getTrackerDisplay(journal) {
  if (!journal || !journal.trackedId) return null;
  const found = journal.agreements.find((a) => a.id === journal.trackedId);
  if (!found) return null;
  return Object.freeze({
    id: found.id,
    title: found.title,
    nextStep: found.nextStep,
  });
}

export function validateJournal(journal) {
  if (!journal || typeof journal !== 'object') return false;
  if (journal.trackedId !== null && typeof journal.trackedId !== 'string') return false;
  if (!Array.isArray(journal.agreements) || !Array.isArray(journal.records)) return false;
  for (const a of journal.agreements) {
    if (!a || typeof a.id !== 'string' || typeof a.title !== 'string' || typeof a.nextStep !== 'string') {
      return false;
    }
  }
  for (const r of journal.records) {
    if (!r || typeof r.id !== 'string' || typeof r.title !== 'string' || typeof r.outcome !== 'string') {
      return false;
    }
  }
  return true;
}
