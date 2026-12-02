import {
  cancelApprenticeship,
  getApprenticeship,
  startApprenticeship,
  useApprenticeBreathing,
} from '../sim/apprenticeship';
import type { World } from '../sim/world';
import { CONFIG } from '../sim/config';

type Apprenticeship = ReturnType<typeof getApprenticeship>;
type Candidate = Apprenticeship['teachers'][number];
type Escape = (text: string) => string;

export function apprenticeshipLineage(world: World, escape: Escape) {
  const { lineage, teachers, pupils } = getApprenticeship(world);
  if (!lineage.length) return '<h3>守窍诀师承</h3><p>尚无人修满六课。</p>';
  const byGraduate = new Map(lineage.map((entry) => [entry.pupilId, entry]));
  const predecessor = (entry: Apprenticeship['lineage'][number]) => {
    const earlier = byGraduate.get(entry.teacherId);
    return earlier && earlier.learnedTick < entry.learnedTick
      ? earlier
      : undefined;
  };
  const taughtAgain = new Set(
    lineage.map((entry) => predecessor(entry)?.pupilId),
  );
  const name = (id: string, recorded: string) => {
    const person = world.disciples.find((d) => d.id === id);
    return (
      escape(recorded) +
      (person && person.remainingSeasons === 0 ? '（已故）' : '')
    );
  };
  const lines = lineage
    .filter((entry) => !taughtAgain.has(entry.pupilId))
    .map((tip) => {
      const chain = [tip];
      let earlier = predecessor(tip);
      while (earlier) {
        chain.unshift(earlier);
        earlier = predecessor(earlier);
      }
      const root = chain[0];
      const graduates = chain.map((entry) => {
        const season = Math.max(
          1,
          Math.ceil(entry.learnedTick / CONFIG.stepsPerRound),
        );
        return `${name(entry.pupilId, entry.pupilName)}（第 ${season} 季出师）`;
      });
      return `<li>${[name(root.teacherId, root.teacherName), ...graduates].join(' → ')}</li>`;
    });
  const actions = pupils.some((person) => !person.blocked)
    ? teachers
        .filter((person) => !person.blocked && byGraduate.has(person.id))
        .map(
          (person) =>
            `<button data-lineage-teacher="${escape(person.id)}">由${escape(person.name)}择徒</button>`,
        )
    : [];
  return `<h3>守窍诀师承</h3><ul>${lines.join('')}</ul>${actions.length ? '<div class="actions">' + actions.join('') + '</div>' : ''}`;
}

export function hasApprenticeshipPage(world: World, id: string) {
  const view = getApprenticeship(world);
  return (
    [...view.teachers, ...view.pupils].some((person) => person.id === id) ||
    [view.active, view.last, ...view.lineage].some(
      (entry) => entry && (entry.teacherId === id || entry.pupilId === id),
    )
  );
}

export function apprenticeshipReturnNote(world: World) {
  const { active, last, lineage } = getApprenticeship(world);
  const notes: string[] = [];
  if (active)
    notes.push(
      `师徒同修 · ${active.teacherName}授${active.pupilName}，已同修 ${active.lessons}/${active.required} 课。${active.status}`,
    );
  else if (last)
    notes.push(
      `上次同修 · ${last.teacherName}授${last.pupilName}，实修 ${last.lessons}/${last.required} 次。${last.result ?? ''}`,
    );
  const used = lineage
    .filter((entry) => entry.usedTick !== null)
    .sort((a, b) => (b.usedTick ?? 0) - (a.usedTick ?? 0))[0];
  if (used)
    notes.push(
      `${used.pupilName}用${used.teacherName}所授守窍诀，伤期缩短 ${used.shortenedSteps} 步。`,
    );
  return notes.join(' ');
}

function roleOptions(
  people: Candidate[],
  selection: string | undefined,
  role: string,
  escape: Escape,
) {
  const valid =
    selection !== undefined && people.some((person) => person.id === selection);
  const fallback =
    selection === undefined
      ? (people.find((person) => !person.blocked) ?? people[0])?.id
      : undefined;
  const picked = valid ? selection : fallback;
  const placeholder = picked
    ? ''
    : `<option value="" selected>请选择${role}</option>`;
  return (
    placeholder +
    people
      .map(
        (person) =>
          `<option value="${escape(person.id)}" ${person.id === picked ? 'selected' : ''} ${person.blocked ? 'disabled' : ''}>${escape(person.name)}${person.blocked ? ' · ' + escape(person.blocked) : ''}</option>`,
      )
      .join('')
  );
}

interface PanelContext {
  world: World;
  body: HTMLElement;
  escape: Escape;
  show: (html: string) => void;
  finish: (error: string | null) => void;
  back: () => void;
  backLabel: string;
}

export function openApprenticeshipPanel(
  { world, body, escape, show, finish, back, backLabel }: PanelContext,
  discipleId = '',
) {
  const { teachers, pupils, active, last, lineage } = getApprenticeship(world);
  const dialog = body.closest('dialog');
  const same =
    !!dialog?.open &&
    body.dataset.view === 'apprenticeship' &&
    body.dataset.disciple === discipleId;
  const select = (role: string) =>
    body.querySelector<HTMLSelectElement>('#apprenticeship-' + role);
  const focusId =
    same && body.contains(body.ownerDocument.activeElement)
      ? body.ownerDocument.activeElement?.id
      : undefined;
  const scroll = same ? dialog.scrollTop : 0;
  const initialIn = (people: Candidate[]) =>
    people.some((person) => person.id === discipleId) ? discipleId : undefined;
  const teacher =
    (same ? select('teacher')?.value : undefined) ?? initialIn(teachers);
  const pupil =
    (same ? select('pupil')?.value : undefined) ?? initialIn(pupils);
  const session = active
    ? `<h3>${escape(active.teacherName)}授${escape(active.pupilName)}</h3>
       <p>已同修 ${active.lessons}/${active.required} 课，余期 ${Math.max(0, active.endTick - world.tick)} 步。</p>
       <p>${escape(active.status)}</p><button id="apprenticeship-cancel">撤回本次同修</button>`
    : `<form id="apprenticeship-form"><label>师父 <select id="apprenticeship-teacher">${roleOptions(teachers, teacher, '师父', escape)}</select></label>
       <label>徒弟 <select id="apprenticeship-pupil">${roleOptions(pupils, pupil, '徒弟', escape)}</select></label>
       <p id="apprenticeship-reason" role="status"></p><button id="apprenticeship-start">安排同修</button></form>`;
  const history = last
    ? `<h3>上次同修</h3><p>${escape(last.teacherName)}授${escape(last.pupilName)}，实修 ${last.lessons}/${last.required} 次。${escape(last.result ?? '')}</p>`
    : '';
  const relevant = discipleId
    ? lineage.filter(
        (entry) =>
          entry.teacherId === discipleId || entry.pupilId === discipleId,
      )
    : lineage;
  const graduates = relevant.map((entry) => {
    const outcome =
      entry.usedTick !== null
        ? `已用守窍诀，伤期缩短 ${entry.shortenedSteps} 步。`
        : (entry.recoveryBlocked ??
          `可用于本次冲关受伤，当前能缩短 ${entry.availableSteps} 步。`);
    const action =
      entry.usedTick !== null
        ? ''
        : `<button data-use-breathing="${escape(entry.pupilId)}" ${entry.recoveryBlocked ? 'disabled' : ''}>让${escape(entry.pupilName)}使用守窍诀</button>`;
    return `<li>${escape(entry.teacherName)}传${escape(entry.pupilName)}守窍诀。<p>${escape(outcome)}</p>${action}</li>`;
  });
  const records = graduates.length
    ? '<h3>师承记录</h3><ul>' + graduates.join('') + '</ul>'
    : '';
  show(`<h2>师徒同修</h2><p>请一位筑基门人带一位炼气弟子到共修崖台。两人先做完手头差事，同席修炼才记一课。一季内修满六课，徒弟便学会守窍诀，可在本人冲关失败后用一次，最多缩短十步伤期。</p>
    ${discipleId ? records : ''}${session}${history}${discipleId ? '' : records}
    <button id="apprenticeship-back">返回${escape(backLabel)}</button>`);
  body.dataset.view = 'apprenticeship';
  body.dataset.disciple = discipleId;
  body.querySelector<HTMLButtonElement>('#apprenticeship-back')!.onclick = back;
  if (active) {
    body.querySelector<HTMLButtonElement>('#apprenticeship-cancel')!.onclick =
      () =>
        finish(cancelApprenticeship(world, active.teacherId, active.pupilId));
  } else {
    const form = body.querySelector<HTMLFormElement>('#apprenticeship-form')!;
    const teacherField = select('teacher')!;
    const pupilField = select('pupil')!;
    const start = form.querySelector<HTMLButtonElement>(
      '#apprenticeship-start',
    )!;
    const reason = form.querySelector<HTMLElement>('#apprenticeship-reason')!;
    const update = () => {
      const chosenTeacher = teachers.find(
        (person) => person.id === teacherField.value,
      );
      const chosenPupil = pupils.find(
        (person) => person.id === pupilField.value,
      );
      const block =
        chosenTeacher?.blocked ??
        chosenPupil?.blocked ??
        (!chosenTeacher
          ? '请选可授课的筑基门人。'
          : !chosenPupil
            ? '请选可受教的炼气门人。'
            : '');
      reason.textContent = block;
      start.disabled = !!block;
    };
    form.onchange = update;
    update();
    form.onsubmit = (event) => {
      event.preventDefault();
      finish(startApprenticeship(world, teacherField.value, pupilField.value));
    };
  }
  body
    .querySelectorAll<HTMLButtonElement>('[data-use-breathing]')
    .forEach((button) => {
      button.onclick = () =>
        finish(useApprenticeBreathing(world, button.dataset.useBreathing!));
    });
  if (dialog) dialog.scrollTop = scroll;
  if (focusId)
    body
      .querySelector<HTMLElement>('#' + CSS.escape(focusId))
      ?.focus({ preventScroll: true });
}
