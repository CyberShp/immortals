import { resolveDiscipleStory } from '../sim/disciple-stories';
import { chooseSectTale, getSectTales, talesForDisciple } from '../sim/sect-tales';
import { taleAftermath } from '../display/tale-aftermath';
import { getSwordBookClosure, settleSwordBook } from '../sim/sword-book';
import { getDiscipleRecoveryOptions } from '../sim/disciple-recovery';
import { useApprenticeBreathing } from '../sim/apprenticeship';
import {
  journey,
  decisionChanges,
  storyTracks,
} from '../display/journey';
import {
  cultivationAffordHint,
  cultivationBlockedReason,
  cultivationEntryLabel,
  cultivationPanelLines,
  defaultStartPolicy,
  policyBlurbs,
  techniqueBlurbs,
  usableTechniques,
} from '../display/cultivation';
import {
  assignGuestTutee,
  guestTuteeCandidates,
  cultivationEnrollmentProblem,
  followupChronicle,
  midSeasonChronicle,
  resolveFollowup,
  resolveGuestEvent,
  resolveMidSeasonEcho,
  startSeasonCultivation,
  type CultivationPolicy,
  type TechniqueId,
} from '../sim/cultivation';
import {
  resourceChanges,
  observeWork,
} from '../display/activity';
import { lifeLine } from '../display/lifeline';
import {
  extensionCost,
  mountainAidSummary,
  pillPolicyDetails,
  pillPolicyNames,
  returnNotes,
} from '../display/sect-affairs';
import {
  cancelMountainVisitReservation,
  mountainAidView,
  redeemMountainVisit,
  reserveMountainVisit,
  startMountainAid,
} from '../sim/mountain-aid';
import {
  cancelFoundationPreparation,
  getFoundationPreparation,
  getFoundationPreparationReceipt,
  getFoundationWait,
  startFoundationPreparation,
} from '../sim/foundation-preparation';
import {
  assignFurnaceDuty,
  cancelFurnaceDuty,
  getFurnaceDuty,
  getFurnaceStockPolicy,
  setFurnaceStockPolicy,
} from '../sim/furnace-duty';
import {
  accessories,
  artImage,
  portraitFile,
  icon,
  eventIcon,
  installArtFallback,
} from './art';
import { rosterRows, relatedEvents, type RosterFilter } from './ui-model';
import {
  formatAge,
  formatResource,
  formatResourceChange,
  formatLog,
} from '../display/format';
import { CONFIG as C } from '../sim/config';
import { loadData, storageCapacity, traitName } from '../sim/data';
import {
  createWorld,
  resolveEvent,
  step,
  advance,
  setPolicy,
  costText,
  optionCost,
  optionAvailable,
  defaultOption,
  getPillPolicy,
  setPillPolicy,
  type PillPolicy,
  relationTier,
} from '../sim/world';
import { traitDefinitions } from '../sim/catalog';
import type { Disciple } from '../sim/data';
import {
  applyOffline,
  computeOffline,
  mergeUnreadReturns,
  type OfflineSummary,
} from '../sim/offline';
import {
  decodeText,
  encodeText,
  IndexedStorage,
  SaveManager,
  StaleSaveSessionError,
  snapshot,
  migrate,
  type Save,
} from '../save';
import { activityPlace, cliffScene } from './sect-cliff';
import {
  apprenticeshipLineage,
  apprenticeshipReturnNote,
  hasApprenticeshipPage,
  openApprenticeshipPanel,
} from './apprenticeship-panel';
import { FixedLoop } from './loop';
import { markReturnRead, rememberShownStory, restoreStoryRead, unreadReturn } from './return-receipt';
import { loadSettings, storeSettings } from './settings';
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!,
  );
const fmt = (n: number) => Math.floor(n).toLocaleString('zh-CN');
export async function start() {
  const manager = new SaveManager(new IndexedStorage());
  const saveScope = () => ({ generation: manager.generation, revision: manager.revision });
  const loaded = await manager.load();
  let world = loaded.save?.world ?? createWorld(42, loadData());
  if (loaded.recovered) {
    markReturnRead(world.rng.seed, null, manager);
    rememberShownStory(null, manager);
  } else {
    restoreStoryRead(world, manager);
  }
  let lastSeen = loaded.save?.lastSeen ?? Date.now();
  const settings = loadSettings();
  const urlSpeed = Number(new URLSearchParams(location.search).get('speed'));
  if (urlSpeed >= 1 && urlSpeed <= 300) settings.speed = urlSpeed;
  let hidden = false;
  let child: Window | null = null;
  let offline: OfflineSummary | null = unreadReturn(
    world.rng.seed,
    loaded.save?.offlineReport,
    manager,
  );
  let background = false;
  let staleSave = false;
  let debugLastSeen = false;
  let debugFrozen = false;
  let progressRevision = 0;
  let lastTalesHtml = '';
  const loop = new FixedLoop();
  let previous = performance.now();
  const workNarration: string[] = [];
  const root = document.querySelector<HTMLDivElement>('#app')!;
  root.innerHTML = `<div id="game">
    <div id="map"><iframe id="sect-cliff-frame" title="听磬崖山图"></iframe></div>
    <div id="scene-fallback" hidden><p>山图未能展开。</p><button id="retry-scene">重试山图</button><button id="fallback-menu">宗门</button></div>
    <div id="panel-store" hidden>
      <section id="sect-management" aria-label="宗门">
        <h2>宗门</h2>
        <header id="sect-ledger"><section id="resources" aria-label="宗门资源"></section><span id="season"></span></header>
        <button id="compact-event" class="event-hint" hidden aria-haspopup="dialog"></button>
        <nav class="sect-menu" aria-label="宗门簿册">
          <button id="roster-open">门人</button><button id="journal-open">纪事</button><button id="legacy-open">传承录</button>
          <button id="affairs-open">宗门事务</button><button id="cultivation-open" aria-label="一季培养">一季培养</button>
          <button id="settings-open">设置/存档</button><button id="small">小窗</button>
        </nav><aside id="journey-hint"><div class="journey-row"><button id="journey-open" aria-label="修行手札"></button><button id="journey-next">查看</button></div></aside>
        <div id="scene-feedback" role="status"></div><div id="scene-narration"></div>
      </section>
      <div id="disciples"></div><section id="legacy-panel"><h2>传承录</h2><div id="legacy"></div><section id="apprenticeship-lineage" aria-label="守窍诀师承"></section></section>
      <section id="journal-panel"><h2>山门纪事</h2><div class="actions"><button id="journal-affairs">宗门事务</button><button id="journal-tales" aria-label="山门长卷">山门长卷</button></div><div id="events"></div><ol id="logs"></ol></section>
      <div id="settings-links"><button id="save-open">导出/导入存档</button><button id="story-open">本局故事回顾</button><button id="offline-open">离线纪事</button></div>
    </div></div><div id="cover" tabindex="-1" hidden><header><h1>季度工作台账</h1><span>内部资料 · 工作底稿</span></header><table><thead><tr><th>事项</th><th>负责人</th><th>进度</th><th>备注</th></tr></thead><tbody><tr><td>资料整理</td><td>项目组</td><td>已完成</td><td>归档备查</td></tr><tr><td>季度复核</td><td>综合组</td><td>进行中</td><td>等待反馈</td></tr></tbody></table></div><p id="notice" role="status"></p><dialog id="modal"><button id="close" class="close" aria-label="关闭">×</button><div id="modal-body"></div></dialog>`;
  const el = <T extends HTMLElement = HTMLElement>(id: string) =>
    root.querySelector(`#${id}`) as T;
  const dialog = el<HTMLDialogElement>('modal');
  const frame = el<HTMLIFrameElement>('sect-cliff-frame');
  const sceneUrl = new URL(
    import.meta.env.BASE_URL + 'sect-cliff/index.html?embedded' +
      (import.meta.env.VITE_CLIFF_REV ? '&v=' + import.meta.env.VITE_CLIFF_REV : ''),
    document.baseURI,
  ).href;
  function syncScene() {
    const scene = cliffScene(frame);
    if (hidden || dialog.open || root.ownerDocument.hidden) scene?.pause();
    else scene?.resume();
  }
  const notice = (text: string) => {
    el('notice').textContent = text;
  };
  const parkPanel = () => {
    for (const node of el('modal-body').querySelectorAll(
      ':scope > [data-park]',
    ))
      el('panel-store').append(node);
  };
  const show = (html: string) => {
    parkPanel();
    el('modal-body').dataset.view = '';
    el('modal-body').innerHTML = html;
    if (!hidden && !dialog.open) {
      dialog.showModal();
      syncScene();
    }
  };
  el('close').onclick = () => {
    dialog.close();
  };
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      )
        dialog.close();
    }
  });
  dialog.addEventListener('close', () => {
    if (!dialog.open) {
      parkPanel();
      syncScene();
      if (!hidden) frame.focus();
    }
  });
  const openPanel = (id: string) => {
    show('');
    const node = el(id);
    node.dataset.park = 'true';
    el('modal-body').append(node);
  };
  let detailId: string | undefined;
  const filters: RosterFilter = {
    realm: '',
    eventsOnly: false,
    sort: 'energy',
    descending: false,
  };
  function closeAll() {
    dialog.close();
    syncScene();
  }
  function followControl(d: Disciple) {
    const place = activityPlace(d);
    return place.id
      ? `<button data-follow="${escape(d.id)}">去${escape(place.message)}</button>`
      : `<span class="activity-location">${escape(place.message)}</span>`;
  }
  installArtFallback(document.body);
  const portrait = (d: Disciple, size = 64) =>
    `<span class="art-portrait" style="--art-size:${size}px;--root-color:${C.elements[d.root.elements[0]].color}"><span class="art-fallback">${escape(d.name.slice(0, 1))}</span>${artImage(portraitFile(d, size), size)}</span>`;
  const needs = (d: Disciple) =>
    (['energy', 'mood'] as const)
      .map(
        (k, i) =>
          `<label>${['精力', '心境'][i]} <meter min="0" max="100" value="${d.needs[k]}"></meter> ${fmt(d.needs[k])}</label>`,
      )
      .join('');
  function bindDiscipleActions(container: HTMLElement) {
    container.querySelectorAll<HTMLElement>('[data-follow]').forEach(
      (b) =>
        (b.onclick = async () => {
          const d = world.disciples.find((d) => d.id === b.dataset.follow);
          if (!d) return;
          const place = activityPlace(d);
          if (!place.id) {
            openDetail(d.id);
            return;
          }
          closeAll();
          const scene = cliffScene(frame);
          if (!scene || !(await scene.focusPlace(place.id).catch(() => false)))
            notice('未能前往' + place.message + '，请在山图的「去处」中重试。');
        }),
    );
    container
      .querySelectorAll<HTMLElement>('[data-detail]')
      .forEach((b) => (b.onclick = () => openDetail(b.dataset.detail!)));
    container
      .querySelectorAll<HTMLElement>('[data-event]')
      .forEach((b) => (b.onclick = () => eventModal(b.dataset.event!)));
    container.querySelectorAll<HTMLSelectElement>('[data-policy]').forEach(
      (b) =>
        (b.onchange = () => {
          setPolicy(world, b.dataset.policy!, b.value as Disciple['policy']);
          render();
          void persist();
        }),
    );
  }
  function openDetail(id: string, fromReturn = false) {
    detailId = id;
    const d = world.disciples.find((d) => d.id === id);
    if (!d) return;
    const article = Array.from(el('disciples').children).find(
      (n) => (n as HTMLElement).dataset.id === id,
    );
    const taleLinks = talesForDisciple(world, id).map(
      (tale) => `<button data-tale-open="${escape(tale.id)}">查看《${escape(tale.title)}》</button>`,
    );
    const studyLink = hasApprenticeshipPage(world, id)
      ? '<button id="disciple-apprenticeship">师徒同修</button>'
      : '';
    const recovery = getDiscipleRecoveryOptions(world, id);
    const remaining = Math.max(0, d.state.injuredUntil - world.tick);
    const name = escape(d.name);
    const treatments = [];
    if (recovery?.breathing) {
      const { teacherName, availableSteps } = recovery.breathing;
      treatments.push(
        `<p id="personal-breathing-cost">${escape(teacherName)}亲授，本次可缩短 ${availableSteps} 步。用去${name}本人一生一次的机会。</p>
        <button id="personal-breathing" aria-describedby="personal-breathing-cost">让${name}使用守窍诀</button>`,
      );
    }
    if (recovery?.visit) {
      treatments.push(
        `<p id="personal-visit-cost">本次可缩短 ${recovery.visit.availableSteps} 步。用去全宗共用的一次药约回诊。</p>
        <button id="personal-visit" aria-describedby="personal-visit-cost">请医者为${name}回诊</button>`,
      );
    }
    const waitingVisit = world.mountainAid?.reservation;
    if (waitingVisit && waitingVisit.discipleId !== id && remaining > 0)
      treatments.push(`<p>门中这次回诊已留给${escape(waitingVisit.name)}。掌门可在宗门事务中撤回候诊。</p>`);
    let care = '';
    if (waitingVisit?.discipleId === id)
      care = `<p>医者正为${name}候诊。下次在山带伤时会自动回诊，最多缩短 ${C.stepsPerRound} 步。</p>`;
    else if (d.remainingSeasons > 0 && !d.state.awayUntil && remaining > 0)
      care = `<section aria-label="养伤"><h3>养伤</h3><p>${name}余伤 ${remaining} 步。</p>${treatments.join('')}</section>`;
    show(
      `<h2>门人详情</h2>${fromReturn && offline ? '<button id="return-to-report">返回离线纪事</button>' : ''}${article?.outerHTML ?? ''}<div class="actions">${followControl(d)}${studyLink}${taleLinks.join('')}</div>${care}${foundationSection(id)}<h3>相关纪事</h3><ol>${
        world.logs
          .filter((l) => l.includes(d.name) || l.includes(d.id))
          .slice(-20)
          .reverse()
          .map((l) => `<li>${escape(formatLog(l))}</li>`)
          .join('') || '<li>暂无纪事</li>'
      }</ol>`,
    );
    const placeholder = el('modal-body').querySelector('.portrait');
    if (placeholder) placeholder.outerHTML = portrait(d, 128);
    el('modal-body').dataset.view = 'detail';
    el('modal-body').dataset.fromReturn = fromReturn ? 'yes' : '';
    el('modal-body').querySelector('#return-to-report')?.addEventListener('click', showOffline);
    bindDiscipleActions(el('modal-body'));
    bindTaleLinks(el('modal-body'));
    bindFoundationActions(el('modal-body'));
    el('modal-body')
      .querySelector<HTMLButtonElement>('#disciple-apprenticeship')
      ?.addEventListener('click', () => showApprenticeship(id));
    const treat = (action: typeof redeemMountainVisit) => {
      const error = action(world, id);
      if (error) {
        notice(error);
        return render();
      }
      el('modal-body')
        .querySelectorAll<HTMLButtonElement>('[aria-label="养伤"] button')
        .forEach((button) => { button.disabled = true; });
      const left = Math.max(0, d.state.injuredUntil - world.tick);
      void publishProgress().then(() => {
        const body = el('modal-body');
        if (!dialog.open || body.dataset.view !== 'detail' || detailId !== id)
          return;
        const receipt = document.createElement('p');
        receipt.setAttribute('role', 'status');
        receipt.textContent = left
          ? `${d.name}余伤 ${left} 步。`
          : `${d.name}已痊愈。`;
        body.querySelector('h2')?.after(receipt);
      });
    };
    el('modal-body')
      .querySelector('#personal-breathing')
      ?.addEventListener('click', () => treat(useApprenticeBreathing));
    el('modal-body')
      .querySelector('#personal-visit')
      ?.addEventListener('click', () => treat(redeemMountainVisit));
  }
  function openRoster() {
    show(
      `<h2>山中门人</h2><p class="policy-guide">均衡按当前需要选择；勤工更倾向劳作，专修更倾向修炼。方针不会跳过休息，也不保证下一步必做某件事。</p><div class="roster-filters"><label>境界 <select id="realm-filter"><option value="">全部</option>${Array.from(
        new Set(world.disciples.map((d) => d.realm.major)),
      )
        .map(
          (r) =>
            `<option ${filters.realm === r ? 'selected' : ''}>${r}</option>`,
        )
        .join(
          '',
        )}</select></label><label><input id="event-filter" type="checkbox" ${filters.eventsOnly ? 'checked' : ''}>有事件</label><label>排序 <select id="sort-filter"><option value="energy" ${filters.sort === 'energy' ? 'selected' : ''}>精力</option><option value="realm" ${filters.sort === 'realm' ? 'selected' : ''}>境界</option></select><select id="direction-filter"><option value="asc">升序</option><option value="desc" ${filters.descending ? 'selected' : ''}>降序</option></select></label></div><div class="roster">${rosterRows(
        world,
        filters,
      )
        .map(
          (d) =>
            `<article class="roster-row">${portrait(d, 32)}<button data-detail="${d.id}">${escape(d.name)}</button><span>${d.realm.major}${d.realm.layer}层</span><span>${d.state.behavior}</span><div>${needs(d)}</div><span class="roster-status"><span>${d.state.behavior.includes('突破') ? icon('event-breakthrough') : relatedEvents(world, d.id)[0] ? icon(eventIcon(relatedEvents(world, d.id)[0].kind)) : ''}</span><span>${relatedEvents(world, d.id).length ? '有事件 ' : ''}${d.state.injuredUntil > world.tick ? '受伤 ' : ''}${d.state.behavior.includes('突破') ? '突破中' : ''}</span></span><select data-policy="${d.id}" aria-label="${escape(d.name)}的方针">${['均衡', '专修', '勤工'].map((p) => `<option ${d.policy === p ? 'selected' : ''}>${p}</option>`).join('')}</select>${followControl(d)}<div class="roster-events">${relatedEvents(
              world,
              d.id,
            )
              .map((e) => `<button data-event="${e.id}">待办事件</button>`)
              .join('')}</div></article>`,
        )
        .join('')}</div>`,
    );
    el('modal-body').dataset.view = 'roster';
    el<HTMLSelectElement>('realm-filter').onchange = (e) => {
      filters.realm = (e.target as HTMLSelectElement).value;
      openRoster();
    };
    el<HTMLInputElement>('event-filter').onchange = (e) => {
      filters.eventsOnly = (e.target as HTMLInputElement).checked;
      openRoster();
    };
    el<HTMLSelectElement>('sort-filter').onchange = (e) => {
      filters.sort = (e.target as HTMLSelectElement).value as
        'energy' | 'realm';
      openRoster();
    };
    el<HTMLSelectElement>('direction-filter').onchange = (e) => {
      filters.descending = (e.target as HTMLSelectElement).value === 'desc';
      openRoster();
    };
    bindDiscipleActions(el('modal-body'));
  }
  el('roster-open').onclick = openRoster;
  const openManagement = () => {
    if (!hidden) openPanel('sect-management');
  };
  el('fallback-menu').onclick = openManagement;
  el('affairs-open').onclick = showSectAffairs;
  el('journal-open').onclick = () => openPanel('journal-panel');
  el('journal-affairs').onclick = showSectAffairs;
  el('journal-tales').onclick = () => showSectTales();
  el('legacy-open').onclick = openLegacy;
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAll();
  });
  if (new URLSearchParams(location.search).get('debug') === '1')
    Object.assign(window, { __ui: { openDetail, openRoster, closeAll } });
  function sceneMessage(event: MessageEvent) {
    if (
      event.origin !== location.origin ||
      event.source !== frame.contentWindow
    )
      return;
    switch (event.data?.type) {
      case 'sect-cliff:ready':
        el('scene-fallback').hidden = true;
        syncScene();
        break;
      case 'sect-cliff:menu':
        openManagement();
        break;
      case 'sect-cliff:escape':
        if (dialog.open) closeAll();
        break;
    }
  }
  window.addEventListener('message', sceneMessage);
  frame.addEventListener('load', async () => {
    const api = cliffScene(frame);
    try {
      const ready = !!api && (await api.ready);
      if (cliffScene(frame) !== api) return;
      el('scene-fallback').hidden = ready;
      if (ready) {
        syncScene();
        // Capture the configured key before it can start walking in the child.
        frame.contentWindow?.addEventListener(
          'keydown',
          (event) => {
            if (!event.repeat && event.key === settings.bossKey) {
              event.preventDefault();
              event.stopImmediatePropagation();
              disguise(!hidden);
            }
          },
          true,
        );
      }
    } catch {
      el('scene-fallback').hidden = false;
    }
  });
  frame.onerror = () => {
    el('scene-fallback').hidden = false;
  };
  el('retry-scene').onclick = () => {
    el('scene-fallback').hidden = true;
    frame.src = sceneUrl;
  };
  frame.src = sceneUrl;
  const faviconUrl = (cover: boolean) =>
    `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="${cover ? '#527b5b' : '#a74432'}"/><text x="7" y="29" font-size="27" fill="white">${cover ? '表' : '仙'}</text></svg>`)}`;
  function title() {
    document.title = hidden
      ? '季度工作台账'
      : `${world.events.length ? `(${world.events.length}) ` : ''}${settings.title}`;
    document.querySelector<HTMLLinkElement>('link[rel=icon]')!.href =
      faviconUrl(hidden);
  }
  function disguise(value: boolean) {
    hidden = value;
    el('game').hidden = value;
    el('cover').hidden = !value;
    el('notice').hidden = value;
    if (value) closeAll();
    title();
    renderChild();
    syncScene();
    if (value) el('cover').focus();
    else frame.focus();
  }
  function renderChild() {
    if (!child || child.closed) return;
    const doc = child.document;
    doc.title = hidden
      ? '季度工作台账'
      : `${world.events.length ? `(${world.events.length}) ` : ''}${settings.title}`;
    let favicon = doc.querySelector<HTMLLinkElement>('link[rel=icon]');
    if (!favicon) {
      favicon = doc.createElement('link');
      favicon.rel = 'icon';
      doc.head.append(favicon);
    }
    favicon.href = faviconUrl(hidden);
  }
  function traitBadge(id: string) {
    const name = traitDefinitions.find((t) => t.id === id)?.accessory ?? id;
    const art = accessories[name];
    return `<span title="${escape(name)}">${art ? `<img class="accessory" src="${import.meta.env.BASE_URL}assets/accessory/${art}-48@2x.webp" alt="${escape(name)}" width="24" height="24">` : '◇'} ${escape(traitName(id))}</span>`;
  }
  function showJourney() {
    const goals = journey(world);
    const closure = getSwordBookClosure(world);
    const stories = storyTracks.map((track) => {
      const chapters = Array.from(
        { length: track.steps },
        (_, i) => world.flags[`done:EV_${track.id}${i + 1}`] !== undefined,
      ).filter(Boolean).length;
      if (track.id !== 'A' || !closure)
        return `<p>${escape(track.title)} · 已发生 ${chapters}/${track.steps} 章</p>`;
      const settled = closure.settledTick !== null;
      return `<article aria-label="剑与书"><h3>剑与书 · ${settled ? '就此揭过' : escape(closure.firstName) + '与' + escape(closure.secondName)}</h3>
        <p>${escape(closure.summary)}</p>
        ${settled ? '' : '<button id="sword-book-review">查看缘由</button>'}</article>`;
    });
    show(
      `<p class="eyebrow">修行手札</p><h2>山门近况</h2><p><button id="journey-affairs">宗门事务</button></p><ol class="journey-goals">${goals.map((g) => `<li class="${g.done ? 'complete' : ''}"><strong>${g.done ? '✓ ' : ''}${escape(g.title)}</strong><p>${escape(g.why)}</p><small>${g.done ? '已达成' : escape(g.hint)}</small>${g.done ? '' : `<button data-journey="${g.action}">${g.action === 'roster' ? '安排方针' : '查看纪事'}</button>`}</li>`).join('')}</ol><h3>人物故事</h3>${stories.join('')}<p><button id="open-cultivation">打开一季培养</button></p>`,
    );
    el('open-cultivation').onclick = showCultivation;
    el('journey-affairs').onclick = showSectAffairs;
    el('modal-body').dataset.view = 'journey';
    if (closure)
      el('modal-body')
        .querySelector<HTMLButtonElement>('#sword-book-review')
        ?.addEventListener('click', () =>
          showSwordBook(closure.firstId, closure.secondId),
        );
    el('modal-body')
      .querySelectorAll<HTMLElement>('[data-journey]')
      .forEach((b) => (b.onclick = () => journeyAction(b.dataset.journey!)));
  }
  function showSwordBook(firstId: string, secondId: string) {
    const closure = getSwordBookClosure(world);
    if (
      !closure ||
      closure.firstId !== firstId ||
      closure.secondId !== secondId ||
      closure.settledTick !== null
    ) {
      showJourney();
      return;
    }
    show(`<h2>剑与书</h2><h3>${escape(closure.firstName)}与${escape(closure.secondName)}</h3><p>${escape(closure.summary)}</p>
      <p>掌门若落款，这场争执就此揭过，两人以后不会再为此事下战书。</p>
      ${closure.blocked && closure.blocked !== closure.summary ? `<p>${escape(closure.blocked)}</p>` : ''}
      <div class="actions"><button id="sword-book-wait">返回，继续等候</button><button id="sword-book-confirm" ${closure.blocked ? 'disabled' : ''}>确认就此揭过</button></div>`);
    const body = el('modal-body');
    body.dataset.view = 'sword-book';
    body.dataset.first = firstId;
    body.dataset.second = secondId;
    el('sword-book-wait').onclick = showJourney;
    el('sword-book-confirm').onclick = () =>
      finishAffair(settleSwordBook(world, firstId, secondId));
  }
  function journeyAction(action: string) {
    if (action === 'roster') openRoster();
    else openPanel('journal-panel');
  }
  function foundationSection(discipleId?: string) {
    const preparation = getFoundationPreparation(world);
    const matches = (id: string) => !discipleId || id === discipleId;
    const active = preparation.active;
    const last = discipleId
      ? getFoundationPreparationReceipt(world, discipleId)
      : preparation.last;
    const rows: string[] = [];
    if (active && matches(active.discipleId)) {
      rows.push(`<p><strong>${escape(active.name)}正在备筑基</strong> · 修为 ${fmt(active.xp)}/${active.targetXp}，
        已静修 ${active.practiceSteps} 步，余期 ${Math.max(0, active.endTick - world.tick)} 步。</p>
        <button data-cancel-foundation="${escape(active.discipleId)}">撤回${escape(active.name)}的静修</button>`);
    }
    for (const candidate of preparation.candidates) {
      if (
        !matches(candidate.discipleId) ||
        candidate.discipleId === active?.discipleId
      )
        continue;
      const name = escape(candidate.name);
      rows.push(`<p>${name} · 修为 ${fmt(candidate.xp)}/${candidate.targetXp}${candidate.blocked ? ` · ${escape(candidate.blocked)}` : ''}</p>
        <button data-start-foundation="${escape(candidate.discipleId)}" ${candidate.blocked ? 'disabled' : ''}>安排${name}备筑基</button>`);
    }
    if (last && matches(last.discipleId)) {
      const wait = getFoundationWait(world, last.discipleId);
      const related = wait && !wait.petitionId ? wait.involved : null;
      rows.push(`<p><strong>上次静修 · ${escape(last.name)}</strong></p>
        <p>${escape(last.result ?? '')} 实修 ${last.practiceSteps} 步，修为 ${fmt(last.startXp)} → ${fmt(last.xp)}。</p>
        ${related ? `<p>${escape(last.name)}还有一件请示待办。</p><button data-preparation-petition="${escape(related.id)}">查看「${escape(formatLog(related.hint))}」</button>` : ''}
        ${wait?.otherName ? `<p>眼下是${escape(wait.otherName)}的筑基请示在等掌门决定。</p>` : ''}
        ${wait?.petitionId ? `<button data-preparation-petition="${escape(wait.petitionId)}">查看${escape(last.name)}的冲关请示</button>` : ''}`);
    }
    if (!rows.length) {
      if (discipleId) return '';
      rows.push('<p>当前没有炼气三层的在世门人。</p>');
    }
    const heading = discipleId ? '<h3>备筑基</h3>' : '<h2>备筑基</h2>';
    return `<section aria-label="备筑基">${heading}
      <p>可让一名炼气三层门人停下日常差事，最多静修 ${C.stepsPerRound} 步。精力不足先休息，受伤先养伤。安排时无需付丹，修为足够后另候冲关请示。</p>
      ${rows.join('')}</section>`;
  }
  function bindFoundationActions(container: HTMLElement) {
    container
      .querySelectorAll<HTMLButtonElement>('[data-start-foundation]')
      .forEach((button) => {
        button.onclick = () =>
          finishAffair(
            startFoundationPreparation(world, button.dataset.startFoundation!),
          );
      });
    container
      .querySelectorAll<HTMLButtonElement>('[data-cancel-foundation]')
      .forEach((button) => {
        button.onclick = () =>
          finishAffair(
            cancelFoundationPreparation(
              world,
              button.dataset.cancelFoundation!,
            ),
          );
      });
    container
      .querySelectorAll<HTMLButtonElement>('[data-preparation-petition]')
      .forEach((button) => {
        button.onclick = () => {
          const fromReturn = container.dataset.view === 'detail' && container.dataset.fromReturn === 'yes';
          eventModal(button.dataset.preparationPetition!, undefined, fromReturn ? detailId ?? undefined : undefined);
        };
      });
  }
  function foundationReturnNote() {
    const { active, last } = getFoundationPreparation(world);
    if (active)
      return `<p>${escape(active.name)}正在备筑基，实修 ${active.practiceSteps} 步，修为 ${fmt(active.xp)}/${active.targetXp}。</p>`;
    return last
      ? `<p>上次静修 · ${escape(last.name)}：${escape(last.result ?? '')} 实修 ${last.practiceSteps} 步。</p>`
      : '';
  }
  function showFoundation() {
    show(
      `${foundationSection()}<button id="foundation-back">返回宗门事务</button>`,
    );
    el('modal-body').dataset.view = 'foundation';
    bindFoundationActions(el('modal-body'));
    el('foundation-back').onclick = showSectAffairs;
  }
  function renderApprenticeshipLineage() {
    const panel = el('apprenticeship-lineage');
    panel.innerHTML = apprenticeshipLineage(world, escape);
    panel
      .querySelectorAll<HTMLButtonElement>('[data-lineage-teacher]')
      .forEach((button) => {
        button.onclick = () =>
          showApprenticeship(button.dataset.lineageTeacher, true);
      });
  }
  function openLegacy() {
    openPanel('legacy-panel');
    el('modal-body').dataset.view = 'legacy';
    renderApprenticeshipLineage();
  }
  function showApprenticeship(discipleId?: string, fromLegacy = false) {
    openApprenticeshipPanel(
      {
        world,
        body: el('modal-body'),
        escape,
        show,
        finish: finishAffair,
        back: () =>
          fromLegacy
            ? openLegacy()
            : discipleId
              ? openDetail(discipleId)
              : showSectAffairs(),
        backLabel: fromLegacy ? '传承录' : discipleId ? '门人详情' : '宗门事务',
      },
      discipleId,
    );
    el('modal-body').dataset.fromLegacy = fromLegacy ? 'yes' : '';
  }
  function teachingReturnNote() {
    const note = apprenticeshipReturnNote(world);
    return note ? `<p>${escape(note)}</p>` : '';
  }
  function furnaceWorkRecord(
    helper: ReturnType<typeof getFurnaceDuty>['helpers'][number],
  ) {
    return `${helper.name}实际做工 ${helper.workSteps} 步，收炉 ${helper.batches} 次，成丹 ${helper.pills} 枚`;
  }
  function furnaceReturnNote() {
    const duty = getFurnaceDuty(world);
    const current = duty.open && duty.helpers.length > 0;
    const helpers = current
      ? duty.helpers
      : mountainAidView(world).lastReceipt?.duty?.helpers;
    return helpers?.length
      ? `<p>${current ? '本次' : '上次'}药约值炉 · ${escape(helpers.map(furnaceWorkRecord).join('。'))}。</p>`
      : '';
  }
  function showFurnaceDuty() {
    const duty = getFurnaceDuty(world);
    const assigned =
      duty.attendantId &&
      world.disciples.find((d) => d.id === duty.attendantId);
    const cancel = assigned
      ? `<button data-cancel-furnace="${escape(assigned.id)}">撤下${escape(assigned.name)}</button>`
      : '';
    const candidates =
      duty.open && !duty.attendantId
        ? duty.candidates.map((candidate) => {
            const id = escape(candidate.id);
            const name = escape(candidate.name);
            const disciple = world.disciples.find((d) => d.id === candidate.id);
            const place = disciple && activityPlace(disciple);
            const location = place?.id ? place.message : candidate.location;
            return `<article data-furnace-candidate="${id}"><p><strong>${name}</strong>${candidate.blocked ? ` · ${escape(candidate.blocked)}` : ''}</p>
        <p>${escape(location)} · ${escape(candidate.currentWork)}，手上差事余 ${candidate.stepsLeft} 步。此人收炉时约 ${Math.round(candidate.successChance * 100)}% 成丹。</p>
        <button data-assign-furnace="${id}" ${candidate.blocked ? 'disabled' : ''}>安排${name}值炉</button></article>`;
          })
        : [];
    const work = duty.helpers.map(
      (helper) => `<li>${escape(furnaceWorkRecord(helper))}。</li>`,
    );
    show(`<h2>药约值炉</h2>${duty.status ? `<p>${escape(duty.status)}</p>` : ''}${cancel}${candidates.join('')}
      ${work.length ? `<h3>值炉记录</h3><ul>${work.join('')}</ul>` : ''}
      <button id="furnace-back">返回宗门事务</button>`);
    const body = el('modal-body');
    body.dataset.view = 'furnace-duty';
    body
      .querySelectorAll<HTMLButtonElement>('[data-assign-furnace]')
      .forEach((button) => {
        button.onclick = () =>
          finishAffair(assignFurnaceDuty(world, button.dataset.assignFurnace!));
      });
    body
      .querySelectorAll<HTMLButtonElement>('[data-cancel-furnace]')
      .forEach((button) => {
        button.onclick = () =>
          finishAffair(cancelFurnaceDuty(world, button.dataset.cancelFurnace!));
      });
    el('furnace-back').onclick = showSectAffairs;
  }
  function showVisitReservation() {
    const aid = mountainAidView(world);
    if (!aid.visitAvailable || aid.reservation) return showSectAffairs();
    const choices = aid.reservationCandidates.map((d) =>
      `<button data-reserve-visit="${escape(d.id)}">为${escape(d.name)}留回诊</button>`);
    show(`<h2>点名候诊</h2><p>选一位在山且无伤的门人，把这次药约回诊留给他。下次他在山带伤时，医者自动为他缩短最多 ${aid.durationSteps} 步伤期，掌门离山时也照办。</p>
      <p>门人外出时医者等他回山。候诊期间其他门人不能用这次回诊；用掉前可以撤回。</p>
      <div class="actions">${choices.join('') || '<p>当前没有在山且无伤的门人。</p>'}</div><button id="visit-reservation-back">返回宗门事务</button>`);
    const body = el('modal-body');
    body.dataset.view = 'reserve-visit';
    body.querySelectorAll<HTMLButtonElement>('[data-reserve-visit]').forEach((button) => {
      button.onclick = () =>
        finishAffair(reserveMountainVisit(world, button.dataset.reserveVisit!));
    });
    el('visit-reservation-back').onclick = showSectAffairs;
  }
  function showFurnaceStock() {
    const policy = getFurnaceStockPolicy(world);
    const notes = [];
    if (policy.stopStepsLeft > 0)
      notes.push(`丹房尚需停火 ${policy.stopStepsLeft} 步。`);
    if (policy.batchStepsLeft > 0)
      notes.push(`眼下这炉还差 ${policy.batchStepsLeft} 步炉工，已下的药材会继续炼完。`);
    if (policy.orderActive)
      notes.push('山下药约正等新丹，丹房照常为医馆排炉。');
    if (policy.resting)
      notes.push('丹仓已满，下一班门人另领差事。');
    show(`<h2>丹房开炉</h2>
      <p>仓中丹药 ${formatResource(policy.stock, 'pill')} / ${formatResource(policy.capacity, 'pill')} 枚。当前按「${policy.restWhenFull ? '满仓歇炉' : '照常开炉'}」排班。</p>
      ${notes.map((note) => `<p>${note}</p>`).join('')}
      <p>满仓歇炉时免开下一炉，省下人手、灵草和灵石。仓里用掉丹药，或宗门承接山下药约，门人便可再接炉。</p>
      <div class="actions"><button id="furnace-stock-toggle">${policy.restWhenFull ? '恢复照常开炉' : '满仓后歇炉'}</button>
      <button id="furnace-stock-back">返回宗门事务</button></div>`);
    el('modal-body').dataset.view = 'furnace-stock';
    el('furnace-stock-toggle').onclick = () => {
      setFurnaceStockPolicy(world, !policy.restWhenFull);
      void publishProgress();
    };
    el('furnace-stock-back').onclick = showSectAffairs;
  }
  function showSectAffairs() {
    const aid = mountainAidView(world);
    const duty = getFurnaceDuty(world);
    const policy = getPillPolicy(world);
    const policyButtons = (Object.keys(pillPolicyNames) as PillPolicy[])
      .map((id) => `<button data-pill-policy="${id}" aria-pressed="${policy === id}">${pillPolicyNames[id]}</button>`)
      .join('');
    const lines = [mountainAidSummary(aid)];
    let orderActions = '';
    if (!aid.unlocked) {
      lines.push('问衡堂掌理与山下医馆的药约。');
    } else if (aid.reservation) {
      const name = escape(aid.reservation.name);
      lines.push('门人在山带伤时自动回诊，外出则等他回来。');
      orderActions = `<button data-cancel-visit="${escape(aid.reservation.discipleId)}">撤回${name}的候诊</button>`;
    } else if (aid.visitAvailable) {
      if (aid.eligiblePatients.length) {
        lines.push(`医者可为一名在山门人缩短最多 ${aid.durationSteps} 步伤期。`);
        orderActions = aid.eligiblePatients
          .map((patient) => `<button data-mountain-patient="${escape(patient.id)}">为${escape(patient.name)}回诊（余伤 ${patient.injurySteps} 步）</button>`)
          .join('');
      } else {
        lines.push('当前在山门人无人带伤，本次回诊留待日后使用。');
      }
      if (aid.reservationCandidates.length)
        orderActions += '<button id="reserve-visit">为门人预留回诊</button>';
    } else if (!aid.active) {
      lines.push(
        `先付灵草 ${aid.costs.herb}、灵石 ${aid.costs.stone}、存丹 ${aid.costs.pill} 枚。在 ${aid.durationSteps} 步内，丹房新炼的前 ${aid.requiredPills} 枚直接交给医馆。`,
        '如约交付可换一次回诊。到期未足，已经付出的药资与丹药归医馆。',
        ...aid.startBlockers,
      );
      orderActions = `<button id="start-mountain-aid" ${aid.startBlockers.length ? 'disabled' : ''}>承接山下药约</button>`;
    }
    if (aid.unlocked && !aid.visitAvailable) lines.push(aid.productionHint);
    show(`<h2>宗门事务</h2><div class="actions"><button id="affairs-foundation">备筑基</button><button id="affairs-apprenticeship">师徒同修</button></div>${foundationReturnNote()}<h3>宗门用丹方针</h3>
      <p>当前方针 · ${pillPolicyNames[policy]}。突破与长老传承交由托管时依此办理。掌门可以在纪事里亲自选择其他可行办法。</p>
      <div class="actions" role="group" aria-label="宗门用丹方针">${policyButtons}</div>
      <p>${pillPolicyDetails[policy]}</p><button id="affairs-furnace-stock">丹房开炉</button>
      <h3>山下药约</h3>${lines.filter(Boolean).map((line) => `<p>${escape(line)}</p>`).join('')}
      <div class="actions">${orderActions}${duty.open || duty.helpers.length ? `<button id="affairs-furnace">${duty.open ? '安排药约值炉' : '查看值炉记录'}</button>` : ''}</div><div class="actions"><button id="affairs-cultivation">打开一季培养</button><button id="affairs-tales" aria-label="山门长卷">山门长卷</button></div>`);
    const body = el('modal-body');
    body.dataset.view = 'affairs';
    el('affairs-foundation').onclick = showFoundation;
    el('affairs-apprenticeship').onclick = () => showApprenticeship();
    el('affairs-furnace-stock').onclick = showFurnaceStock;
    body
      .querySelector<HTMLButtonElement>('#affairs-furnace')
      ?.addEventListener('click', showFurnaceDuty);
    body
      .querySelectorAll<HTMLButtonElement>('[data-pill-policy]')
      .forEach((button) => {
        button.onclick = () => {
          setPillPolicy(world, button.dataset.pillPolicy as PillPolicy);
          void publishProgress();
        };
      });
    const start = body.querySelector<HTMLButtonElement>('#start-mountain-aid');
    if (start) start.onclick = () => finishAffair(startMountainAid(world));
    body.querySelector('#reserve-visit')?.addEventListener('click', showVisitReservation);
    const cancelVisit = body.querySelector<HTMLButtonElement>('[data-cancel-visit]');
    if (cancelVisit) cancelVisit.onclick = () =>
      finishAffair(cancelMountainVisitReservation(world, cancelVisit.dataset.cancelVisit!));
    body.querySelectorAll<HTMLButtonElement>('[data-mountain-patient]').forEach((button) => {
      button.onclick = () => {
        const patient = aid.eligiblePatients.find((p) => p.id === button.dataset.mountainPatient);
        if (patient) finishAffair(redeemMountainVisit(world, patient.id));
      };
    });
    el('affairs-cultivation').onclick = showCultivation;
    el('affairs-tales').onclick = () => showSectTales();
  }
  function bindTaleLinks(container: HTMLElement) {
    container.querySelectorAll<HTMLButtonElement>('[data-tale-open]').forEach((button) => {
      button.onclick = () => showSectTales(button.dataset.taleOpen);
    });
  }
  function showSectTales(taleId?: string, tales = getSectTales(world)) {
    const body = el('modal-body');
    const tale = tales.find((entry) => entry.id === taleId);
    const samePage = dialog.open && body.dataset.view === 'tales' &&
      body.dataset.tale === (tale?.id ?? '');
    let html;
    if (!tale) {
      const status = { locked: '尚未开篇', ready: '可选下一步', waiting: '等待后续', ended: '已完卷' };
      const cards = tales.map((entry) => `<article>
        <h3><button data-tale-open="${escape(entry.id)}">${escape(entry.title)}</button></h3>
        <p>${escape(entry.premise)}</p><small>${status[entry.status]}${entry.chapter ? ` · ${escape(entry.chapter)}` : ''}</small>
      </article>`);
      html = `<h2>山门长卷</h2>${cards.join('')}`;
    } else {
      const paragraphs = (tale.text ?? '').split(/\n+/).filter(Boolean)
        .map((line) => `<p>${escape(line)}</p>`).join('');
      const options = tale.choices.map((choice) => `<button
        data-tale-choice="${escape(choice.id)}" ${choice.blocked ? 'disabled' : ''}>
        ${escape(choice.label)}<small>${escape(choice.consequence)}</small>
        ${choice.blocked ? `<small>${escape(choice.blocked)}</small>` : ''}
      </button>`);
      const history = tale.history.map((item) => {
        const season = Math.floor(item.tick / C.stepsPerRound) + 1;
        return `<li><strong>${escape(item.chapter)}</strong> · 第 ${season} 季
          <p>${escape(item.label)}</p><p>${escape(item.receipt)}</p></li>`;
      });
      const aftermath = tale.ending ? taleAftermath(world, tale.id) : null;
      const revisit = aftermath
        ? `<section aria-label="${escape(aftermath.title)}"><h3>${escape(aftermath.title)}</h3>${aftermath.lines.map((line) => `<p>${escape(line)}</p>`).join('')}</section>`
        : '';
      const travellers = tale.travel ?? [];
      const travel = travellers.map((person) => {
        const name = escape(person.name);
        const label =
          person.petitionKind === 'return' ? '回山纪事' : '下山请示';
        let status = '人在宗门，已请命下山。';
        if (person.outside) {
          const wait = person.stepsUntilReturnEligible ?? 0;
          status =
            person.petitionKind === 'return'
              ? '回山纪事已经到了。'
              : wait > 0
                ? `正在山外历练，最早再过 ${wait} 步可排回山纪事。`
                : '仍在山外，正等宗门排出回山纪事。';
        }
        const petition = person.petitionId
          ? `<button data-tale-petition="${escape(person.petitionId)}">查看${name}的${label}</button>`
          : '';
        return `<li><p><strong>${name}</strong> · ${status}</p>${petition}</li>`;
      });
      const travelExplainsWait = travellers.some(
        (p) => p.outside && tale.hint === `等${p.name}回山再叙。`,
      );
      const hint =
        tale.status === 'ready' ||
        travelExplainsWait ||
        tale.hint === tale.history.at(-1)?.receipt
          ? ''
          : tale.hint;
      html = `<button id="all-sect-tales">返回长卷目录</button><h2>${escape(tale.title)}</h2>
        ${tale.history.length === 0 ? `<p>${escape(tale.premise)}</p>` : ''}
        ${tale.chapter ? `<h3>${escape(tale.chapter)}</h3>` : ''}
        ${paragraphs}
        ${hint ? `<p>${escape(hint)}</p>` : ''}
        ${travel.length ? `<section aria-label="门人行踪"><h3>门人行踪</h3><ul>${travel.join('')}</ul></section>` : ''}
        ${options.length ? `<div class="actions" role="group" aria-label="本章抉择">${options.join('')}</div>` : ''}
        ${tale.ending ? `<h3>${escape(tale.ending)}</h3>` : ''}
        ${revisit}
        ${history.length ? `<h3>已办回顾</h3><ol aria-label="已办回顾">${history.join('')}</ol>` : ''}`;
    }
    if (samePage && lastTalesHtml === html) return;
    const scroll = samePage ? dialog.scrollTop : 0;
    show(html);
    lastTalesHtml = html;
    body.dataset.view = 'tales';
    body.dataset.tale = tale?.id ?? '';
    dialog.scrollTop = scroll;
    bindTaleLinks(body);
    if (tale) {
      el('all-sect-tales').onclick = () => showSectTales();
      body
        .querySelectorAll<HTMLButtonElement>('[data-tale-petition]')
        .forEach((button) => {
          button.onclick = () =>
            eventModal(button.dataset.talePetition!, tale.id);
        });
      const node = tale.nodeId;
      if (node) body.querySelectorAll<HTMLButtonElement>('[data-tale-choice]').forEach((button) => {
        button.onclick = () => {
          const choice = button.dataset.taleChoice;
          if (choice) finishAffair(chooseSectTale(world, tale.id, node, choice));
        };
      });
    }
  }
  function finishAffair(error: string | null) {
    if (error) {
      notice(error);
      return;
    }
    void publishProgress();
  }
  function showCultivation() {
    renderCultivation(false);
  }
  function renderCultivation(keepDraft: boolean) {
    const body = el('modal-body');
    const previousForm = keepDraft && body.querySelector<HTMLFormElement>('#cultivation-start');
    const draft = previousForm && previousForm.dataset.edited ? {
      disciple: el<HTMLSelectElement>('cultivation-disciple').value,
      policy: el<HTMLSelectElement>('cultivation-policy').value,
      technique: el<HTMLSelectElement>('cultivation-technique').value,
    } : undefined;
    const focusId = previousForm && previousForm.contains(body.ownerDocument.activeElement)
      ? body.ownerDocument.activeElement?.id : undefined;
    const blocked = cultivationBlockedReason(world);
    const followup = followupChronicle(world);
    const active = world.cultivation?.active;
    const known = usableTechniques(world);
    const startPolicy = defaultStartPolicy(world);
    const living = world.disciples.filter((d) => d.remainingSeasons > 0);
    const tutees = world.cultivation?.guest.needsTuteePick
      ? guestTuteeCandidates(world)
      : [];
    const uniqueStatus = cultivationPanelLines(world);
    const guestEv =
      world.cultivation?.guestEvent ?? world.discipleStories?.pending;
    const guestEventHtml = guestEv
      ? `<div class="cultivation-followup"><p class="eyebrow">${escape(guestEv.hint)}</p><h3>${escape(guestEv.text)}</h3><div class="actions">${guestEv.options
          .map((o, i) => {
            const hint =
              'hint' in o && o.hint ? `<small>${escape(o.hint)}</small>` : '';
            return `<button data-guest-choice="${i}">${escape(o.label)}${o.default ? ' · ★默认' : ''}${hint}</button>`;
          })
          .join('')}</div></div>`
      : '';
    const mid = midSeasonChronicle(world);
    const midHtml = mid
      ? `<div class="cultivation-followup"><p class="eyebrow">${escape(mid.hint)}</p><h3>${escape(mid.text)}</h3><div class="actions">${mid.options
          .map((o) => {
            const hint = o.hint ? `<small>${escape(o.hint)}</small>` : '';
            return `<button data-mid-echo="${o.id}">${escape(o.label)}${o.default ? ' · ★默认' : ''}${hint}</button>`;
          })
          .join('')}</div></div>`
      : '';
    const followupHtml = followup
      ? `<div class="cultivation-followup"><p class="eyebrow">${escape(followup.hint)}</p><h3>${escape(followup.text)}</h3><p>${escape(followup.resultText)}</p><div class="actions">${followup.options
          .map((o) => {
            const policy =
              'policy' in o && o.policy
                ? ` data-policy="${escape(o.policy)}"`
                : '';
            const technique =
              'technique' in o && o.technique
                ? ` data-technique="${escape(o.technique)}"`
                : '';
            return `<button data-followup="${o.id}"${policy}${technique} ${o.disabled ? 'disabled' : ''}>${escape(o.label)}${o.default ? ' · ★默认' : ''}<small>${escape(o.hint)}</small></button>`;
          })
          .join(
            '',
          )}</div>${followup.archivedOnly ? '' : '<p>离线不会代为选择。弟子的日常修行和炼丹照常进行。</p>'}</div>`
      : '';
    const pickHtml = world.cultivation?.guest.needsTuteePick
      ? `<div class="cultivation-pick"><p>${tutees.length ? '请指定一名在山弟子记下。' : '暂无在山弟子，待归山后再选。'}</p><div class="actions">${tutees
          .map((d) => `<button data-tutee="${d.id}">${escape(d.name)}</button>`)
          .join('')}</div></div>`
      : '';
    const startHtml =
      !blocked && !active && !followup
        ? `<form id="cultivation-start"><label>弟子 <select id="cultivation-disciple">${living
            .map((d) => `<option value="${d.id}">${escape(d.name)}</option>`)
            .join(
              '',
            )}</select></label><label>方针 <select id="cultivation-policy"><option value="精修"${startPolicy === '精修' ? ' selected' : ''}>精修</option><option value="温养"${startPolicy === '温养' ? ' selected' : ''}>温养</option></select></label><p id="cultivation-policy-blurb">${escape(policyBlurbs[startPolicy])}</p><label>功法 <select id="cultivation-technique">${known
            .map((id) => `<option value="${id}">《${id}》</option>`)
            .join(
              '',
            )}</select></label><p id="cultivation-technique-blurb">${known[0] ? escape(techniqueBlurbs[known[0]]) : '功法由客修线点拨或送出，开局不人手一部。'}</p><p id="cultivation-afford">${escape(cultivationAffordHint(world, startPolicy))}</p><button type="button" id="cultivation-submit">开始本季培养</button></form>`
        : blocked && blocked !== cultivationEntryLabel(world)
          ? `<p>${escape(blocked)}</p>`
          : '';
    const statusHtml = uniqueStatus
      .map((line) => `<p>${escape(line)}</p>`)
      .join('');
    const activeExtra =
      active &&
      !uniqueStatus.some((line) => line.includes(`正在培养${active.name}`))
        ? `<p>正在培养${escape(active.name)} · 本季剩余 ${Math.max(0, active.endTick - world.tick)} 步${active.technique ? ` · 《${escape(active.technique)}》` : ''}</p>`
        : active?.technique &&
            uniqueStatus.some((line) =>
              line.includes(`正在培养${active.name}`),
            ) &&
            !uniqueStatus.some((line) =>
              line.includes(`《${active.technique}》`),
            )
          ? `<p>《${escape(active.technique)}》</p>`
          : '';
    show(
      `<p class="eyebrow">一季培养</p><h2>亲自扶持一名本命弟子</h2>${statusHtml}${activeExtra}${midHtml}${followupHtml}${guestEventHtml}${pickHtml}${startHtml}`,
    );
    el('modal-body').dataset.view = 'cultivation';
    el('modal-body')
      .querySelectorAll<HTMLButtonElement>('[data-guest-choice]')
      .forEach((b) => {
        b.onclick = () => {
          const ev = world.cultivation?.guestEvent;
          const story = world.discipleStories?.pending;
          if (ev)
            resolveGuestEvent(
              world,
              ev.definitionId,
              Number(b.dataset.guestChoice),
            );
          else if (
            story &&
            !resolveDiscipleStory(
              world,
              story.id,
              Number(b.dataset.guestChoice),
            )
          )
            notice('请先处理相关弟子的原纪事或季末后续；离山时稍候。');
          void publishProgress();
        };
      });
    el('modal-body')
      .querySelectorAll<HTMLButtonElement>('[data-followup]')
      .forEach((b) => {
        b.onclick = () => {
          if (!followup) return;
          const id = b.dataset.followup;
          const error =
            id === 'adviseEcho' || id === 'declineEcho'
              ? resolveFollowup(world, id, undefined, undefined, followup)
              : id === 'return' || id === 'continue' || id === 'switch'
                ? resolveFollowup(
                    world,
                    id === 'return' ? 'return' : 'continue',
                    id === 'switch'
                      ? (b.dataset.policy as CultivationPolicy)
                      : undefined,
                    id === 'switch'
                      ? (b.dataset.technique as TechniqueId | undefined)
                      : undefined,
                    followup,
                  )
                : '此项已不可用';
          finishAffair(error);
        };
      });
    el('modal-body')
      .querySelectorAll<HTMLButtonElement>('[data-mid-echo]')
      .forEach((b) => {
        b.onclick = () => {
          const id = b.dataset.midEcho;
          const error =
            id === 'kettleEcho' || id === 'routeEcho' || id === 'inkEcho' || id === 'paceEcho' || id === 'gardenEcho' || id === 'meditEcho' || id === 'artEcho' || id === 'noteEcho' || id === 'skip'
              ? resolveMidSeasonEcho(world, id)
              : '此项已不可用';
          finishAffair(error);
        };
      });
    el('modal-body')
      .querySelectorAll<HTMLButtonElement>('[data-tutee]')
      .forEach((b) => {
        b.onclick = () => {
          const error = assignGuestTutee(world, b.dataset.tutee!);
          finishAffair(error);
        };
      });
    const policy = el('modal-body').querySelector<HTMLSelectElement>(
      '#cultivation-policy',
    );
    const tech = el('modal-body').querySelector<HTMLSelectElement>(
      '#cultivation-technique',
    );
    const afford = el('modal-body').querySelector('#cultivation-afford');
    const policyBlurb = el('modal-body').querySelector(
      '#cultivation-policy-blurb',
    );
    const techBlurb = el('modal-body').querySelector(
      '#cultivation-technique-blurb',
    );
    const submit = el('modal-body').querySelector<HTMLButtonElement>(
      '#cultivation-submit',
    );
    const disciple = body.querySelector<HTMLSelectElement>('#cultivation-disciple');
    const form = body.querySelector<HTMLFormElement>('#cultivation-start');
    if (form) form.onchange = () => { form.dataset.edited = 'true'; };
    if (draft && form && disciple && policy && tech) {
      form.dataset.edited = 'true';
      disciple.value = draft.disciple;
      policy.value = draft.policy;
      tech.value = draft.technique;
      if (!disciple.value)
        disciple.insertAdjacentHTML('afterbegin', '<option value="" selected>请重新选择在册弟子</option>');
      if (known.length && !tech.value)
        tech.insertAdjacentHTML('afterbegin', '<option value="" selected>请选功法，温养可留空</option>');
    }
    if (focusId) el(focusId)?.focus({ preventScroll: true });
    const refreshForm = () => {
      if (!policy || !afford || !policyBlurb || !submit) return;
      const value = policy.value as CultivationPolicy;
      const problem = disciple?.value
        ? cultivationEnrollmentProblem(world, disciple.value, value)
        : '请先选择在册弟子。';
      policyBlurb.textContent = policyBlurbs[value];
      afford.textContent = problem ?? cultivationAffordHint(world, value);
      submit.disabled = !!problem || (value === '精修' && !tech?.value);
      if (tech && techBlurb) {
        if (tech.value) techBlurb.textContent = techniqueBlurbs[tech.value as TechniqueId] ?? '';
        else if (known.length) techBlurb.textContent = '精修须选一部功法，温养可留空。';
      }
    };
    disciple?.addEventListener('change', refreshForm);
    policy?.addEventListener('change', refreshForm);
    tech?.addEventListener('change', refreshForm);
    refreshForm();
    submit?.addEventListener('click', () => {
      const discipleId = disciple?.value;
      const chosen = policy?.value as CultivationPolicy;
      const art = tech?.value as TechniqueId | undefined;
      if (!discipleId || !chosen) return;
      const error = startSeasonCultivation(
        world,
        discipleId,
        chosen,
        chosen === '精修' || art ? art : undefined,
      );
      finishAffair(error);
    });
  }
  el('journey-open').onclick = showJourney;
  el('cultivation-open').onclick = showCultivation;
  el('journey-next').onclick = () => {
    const next = journey(world).find((g) => !g.done);
    if (next) journeyAction(next.action);
    else showJourney();
  };
  function render() {
    if (staleSave) return;
    const goals = journey(world),
      nextGoal = goals.find((g) => !g.done);
    el('journey-open').textContent =
      `修行手札 ${goals.filter((g) => g.done).length}/${goals.length} · ${nextGoal?.title ?? '故事继续'}`;
    el('journey-open').title = nextGoal?.hint ?? '查看已完成的里程碑';
    el('cultivation-open').textContent = cultivationEntryLabel(world);
    el('cultivation-open').title = '一季培养';

    el('season').textContent =
      `第 ${world.round + 1} 季 · ${world.season} / ${(world.tick % C.stepsPerRound) + 1} 步${settings.speed > 1 ? ` · 调试 ×${settings.speed}` : ''}`;
    el('resources').innerHTML = (
      ['stone', 'herb', 'pill', 'reputation'] as const
    )
      .map(
        (key, i) =>
          `<div title="${['灵石', '灵草', '丹药', '声望'][i]}">${icon(`resource-${key === 'reputation' ? 'fame' : key}`, 32, false)}<span class="resource-name">${['灵石', '灵草', '丹药', '声望'][i]}</span><strong>${formatResource(world.resources[key], key)}</strong><small>${` / ${key === 'reputation' ? '∞' : formatResource(storageCapacity(world, key), key)}`}</small></div>`,
      )
      .join('');
    el('disciples').innerHTML = world.disciples
      .map(
        (d) =>
          `<article class="disciple" data-id="${d.id}"><div class="portrait" style="border:2px solid ${C.elements[d.root.elements[0]].color}">${escape(d.name.slice(0, 1))}</div><div class="disciple-body"><div class="name-line"><h3>${escape(d.name)}</h3><span>${formatAge(d.ageSeasons)} · ${d.stage} · ${d.realm.major}${d.realm.layer}层</span></div><p class="life-line">${escape(lifeLine(world, d.id))}</p><p class="detail">${d.root.grade} · ${d.root.elements.join('')} <span>${d.stage === '坐化' ? '已坐化' : d.state.behavior + ' · ' + d.state.location}</span></p><div class="needs">${(['energy', 'mood', 'drive'] as const).map((k, i) => `<label>${['精力', '心境', '道心'][i]} <meter min="0" max="100" value="${d.needs[k]}">${fmt(d.needs[k])}</meter> ${fmt(d.needs[k])}</label>`).join('')}</div><div class="traits">${d.traits.map((t) => traitBadge(t)).join('')}<small>修为 ${fmt(d.realm.xp)} · 余寿 ${d.remainingSeasons} 季</small></div><label class="policy">方针 <select data-policy="${d.id}" aria-label="${escape(d.name)}的方针">${['均衡', '专修', '勤工'].map((p) => `<option ${p === d.policy ? 'selected' : ''}>${p}</option>`).join('')}</select></label><p class="relations">${Object.entries(
            d.relations,
          )
            .slice(0, 6)
            .map(
              ([id, r]) =>
                `${escape(world.disciples.find((x) => x.id === id)?.name ?? id)} ${r.value} ${relationTier(r.value)} ${r.tags.map(escape).join('·')}`,
            )
            .join(' / ')}</p></div></article>`,
      )
      .join('');
    el('disciples')
      .querySelectorAll<HTMLImageElement>('img.accessory')
      .forEach((img) => {
        const fallback = () => img.replaceWith(document.createTextNode('◇'));
        img.onerror = fallback;
        if (img.complete && !img.naturalWidth) fallback();
      });
    el('legacy').innerHTML =
      world.disciples
        .filter((d) => d.stage === '坐化')
        .map(
          (d) =>
            `<p>${escape(d.name)} · ${d.realm.major} · ${d.flags.薪火 ? '薪火' : '山门留名'}</p><p class="life-line">${escape(lifeLine(world, d.id))}</p>`,
        )
        .join('') || '<p>青山仍在，故人未远。</p>';
    el('story-open').hidden = !world.flags.storyReport;
    el('offline-open').hidden = !offline;
    root.querySelectorAll<HTMLSelectElement>('[data-policy]').forEach(
      (select) =>
        (select.onchange = () => {
          setPolicy(
            world,
            select.dataset.policy!,
            select.value as Disciple['policy'],
          );
          render();
          void persist();
        }),
    );
    const followup = followupChronicle(world);
    const guestEvent =
      world.cultivation?.guestEvent ?? world.discipleStories?.pending;
    const tales = getSectTales(world);
    const readyTales = tales.filter((tale) => tale.status === 'ready');
    const continuedTales = readyTales.filter((tale) => tale.history.length);
    el('journal-tales').textContent = readyTales.length
      ? `山门长卷 · ${readyTales.length} 卷待决` : '山门长卷';
    el('events').innerHTML =
      world.events
        .map(
          (e) =>
            `<button data-event="${escape(e.id)}" class="event-hint"><i></i>${escape(formatLog(e.hint))} <span>展开 →</span></button>`,
        )
        .join('') +
      (guestEvent
        ? `<button id="guest-event-hint" class="event-hint"><i></i>${escape(guestEvent.hint)} <span>展开 →</span></button>`
        : '') +
      (followup
        ? `<button id="cultivation-followup-hint" class="event-hint"><i></i>${escape(followup.hint)} <span>展开 →</span></button>`
        : '') +
      (offline
        ? '<button id="offline-hint" class="event-hint"><i></i>离线纪事待阅 →</button>'
        : '');
    const latest = [...world.events].sort(
      (a, b) => b.createdTick - a.createdTick,
    )[0];
    const urgent = world.events.find((e) => e.kind === '突破');
    const unread =
      world.events.length +
      Number(!!offline) +
      Number(!!followup) +
      Number(!!guestEvent) +
      continuedTales.length;
    const compact = el<HTMLButtonElement>('compact-event');
    compact.hidden = unread === 0;
    const nextTale = continuedTales[0];
    compact.innerHTML = `<i aria-hidden="true"></i><b>${escape(formatLog(urgent?.hint ?? followup?.hint ?? guestEvent?.hint ?? latest?.hint ?? nextTale?.chapter ?? nextTale?.title ?? '离线纪事待阅'))}</b><span>未读 ${unread} · 展开 →</span>`;
    compact.onclick = () =>
      urgent
        ? eventModal(urgent.id)
        : followup
          ? showCultivation()
          : guestEvent
            ? showCultivation()
            : latest
              ? eventModal(latest.id)
              : nextTale ? showSectTales(nextTale.id) : showOffline();
    el('logs').innerHTML = world.logs
      .slice()
      .reverse()
      .map((t) => `<li>${escape(formatLog(t))}</li>`)
      .join('');
    el('events')
      .querySelectorAll<HTMLButtonElement>('[data-event]')
      .forEach((b) => (b.onclick = () => eventModal(b.dataset.event!)));
    root.querySelector('#offline-hint')?.addEventListener('click', showOffline);
    root
      .querySelector('#cultivation-followup-hint')
      ?.addEventListener('click', showCultivation);
    root
      .querySelector('#guest-event-hint')
      ?.addEventListener('click', showCultivation);
    if (dialog.open && el('modal-body').dataset.view === 'journey')
      showJourney();
    if (dialog.open && el('modal-body').dataset.view === 'sword-book') {
      const ids = el('modal-body').dataset;
      showSwordBook(ids.first!, ids.second!);
    }
    if (dialog.open && el('modal-body').dataset.view === 'affairs')
      showSectAffairs();
    if (dialog.open && el('modal-body').dataset.view === 'foundation')
      showFoundation();
    if (dialog.open && el('modal-body').dataset.view === 'apprenticeship')
      showApprenticeship(
        el('modal-body').dataset.disciple,
        el('modal-body').dataset.fromLegacy === 'yes',
      );
    if (dialog.open && el('modal-body').dataset.view === 'legacy')
      renderApprenticeshipLineage();
    if (dialog.open && el('modal-body').dataset.view === 'furnace-duty')
      showFurnaceDuty();
    if (dialog.open && el('modal-body').dataset.view === 'furnace-stock')
      showFurnaceStock();
    if (dialog.open && el('modal-body').dataset.view === 'offline' && offline)
      renderCurrentReturnAffairs();
    if (dialog.open && el('modal-body').dataset.view === 'reserve-visit')
      showVisitReservation();
    if (dialog.open && el('modal-body').dataset.view === 'tales')
      showSectTales(el('modal-body').dataset.tale, tales);
    if (dialog.open && el('modal-body').dataset.view === 'event')
      eventModal(
        el('modal-body').dataset.openEvent!,
        el('modal-body').dataset.returnTale || undefined,
        el('modal-body').dataset.returnDisciple || undefined,
        el('modal-body').dataset.fromShortReturn === 'yes',
      );
    if (dialog.open && el('modal-body').dataset.view === 'cultivation')
      renderCultivation(true);
    if (dialog.open && el('modal-body').dataset.view === 'roster') openRoster();
    if (dialog.open && el('modal-body').dataset.view === 'detail' && detailId)
      openDetail(detailId, el('modal-body').dataset.fromReturn === 'yes');
    title();
    renderChild();
    if (
      world.flags.storyReport &&
      !world.flags.reportRead &&
      !offline &&
      !dialog.open &&
      innerWidth > 600 &&
      !hidden
    )
      showStory();
  }
  function eventModal(id: string, returnTale?: string, returnDisciple?: string, fromShortReturn = false) {
    const back = fromShortReturn
      ? { label: '返回离线纪事', open: showOffline }
      : returnTale
      ? { label: '返回本卷', open: () => showSectTales(returnTale) }
      : returnDisciple
        ? { label: '返回门人详情', open: () => openDetail(returnDisciple, !!offline) }
        : null;
    const event = world.events.find((e) => e.id === id);
    if (!event) {
      if (back) {
        back.open();
        notice(fromShortReturn ? '这份请示已办。' : returnTale ? '这份请示已办，门人行踪已更新。' : '这份请示已办，门人近况已更新。');
        return;
      }
      if (dialog.open && el('modal-body').dataset.view === 'event') {
        show('<h2>此事已有结果</h2><button id="view-event-journal">查看山门纪事</button>');
        el('view-event-journal').onclick = () => openPanel('journal-panel');
      }
      return;
    }
    const actor = world.disciples.find((d) =>
      Object.values(event.roles).includes(d.id),
    );
    const automatic = defaultOption(world, event);
    let waitHint = '';
    if (automatic < 0) {
      waitHint = '待掌门决定。';
      if (getPillPolicy(world) === 'elder' && event.definitionId === 'EV_B2') {
        const shortages = (['pill', 'stone'] as const).flatMap((key) => {
          const missing = (extensionCost[key] ?? 0) - world.resources[key];
          return missing > 0 ? [`${key === 'pill' ? '丹药' : '灵石'} ${formatResource(missing, key)}`] : [];
        });
        if (shortages.length)
          waitHint += `延寿还缺${shortages.join('、')}。长老余寿照常减少，前台筹足后可交由托管办理。`;
      }
    }
    show(
      `${actor ? `${portrait(actor, 32)}<strong>${escape(actor.name)}</strong><p>${escape(lifeLine(world, actor.id))}</p>` : ''}<p class="eyebrow">${escape(event.kind)}</p><h2 class="event-title">${icon(eventIcon(event.kind), 64)}${escape(formatLog(event.hint))}</h2><p>${escape(event.text)}</p>${waitHint ? `<p>${escape(waitHint)}</p>` : ''}<div class="actions">${event.options.map((o, i) => `<button data-choice="${i}" ${optionAvailable(world, event, i) ? '' : 'disabled'}>${escape(o)}${i === automatic ? ' · ★默认' : ''}<small>${formatLog(costText(event.choices[i] ? optionCost(event.choices[i]) : {}))}${optionAvailable(world, event, i) ? '' : ' · 条件或资源不足'}</small></button>`).join('')}</div>`,
    );
    el('modal-body').dataset.view = 'event';
    el('modal-body').dataset.openEvent = id;
    el('modal-body').dataset.returnTale = returnTale ?? '';
    el('modal-body').dataset.returnDisciple = returnDisciple ?? '';
    el('modal-body').dataset.fromShortReturn = fromShortReturn ? 'yes' : '';
    if (back) {
      const button = document.createElement('button');
      button.textContent = back.label;
      button.onclick = back.open;
      el('modal-body').append(button);
    }
    el('modal-body')
      .querySelectorAll<HTMLButtonElement>('[data-choice]')
      .forEach(
        (b) =>
          (b.onclick = () => {
            const before = structuredClone(world),
              choice = Number(b.dataset.choice);
            const result = resolveEvent(world, id, choice);
            if (!result) {
              if (back) back.open();
              else dialog.close();
              render();
              notice('这条纪事已变化，请查看最新状态。');
              return;
            }
            dialog.close();
            show(
              `<p class="eyebrow">${escape(formatLog(event.hint))}</p><h2>${escape(event.options[choice])}</h2><ul>${decisionChanges(
                before,
                world,
              )
                .map((line) => `<li>${escape(line)}</li>`)
                .join(
                  '',
                )}</ul><p>选择与后续记录可在山门纪事查看。</p><button id="outcome-close">${back?.label ?? '继续山中生活'}</button>`,
            );
            el('outcome-close').onclick = () => {
              if (back) back.open();
              else dialog.close();
              render();
            };
            render();
            void persist();
          }),
      );
  }
  function showStory() {
    const closure = getSwordBookClosure(world);
    const lines = ['A', 'B', 'C', 'D'].map(
      (c, i) =>
        `${['剑与书', '薪火', '冰与酒', '摸鱼仙'][i]}：${c === 'A' && closure && closure.settledTick !== null ? '就此揭过' : world.flags[`done:EV_${c}${c === 'D' ? 2 : 3}`] !== undefined ? '已完成' : '未完成'}`,
    );
    const latest = world.cultivation?.active ??
      world.cultivation?.followup ?? world.cultivation?.history.at(-1);
    const favorite = latest
      ? world.disciples.find((d) => d.id === latest.discipleId)
      : [...world.disciples].sort(
          (a, b) =>
            Number(b.realm.major === '筑基') - Number(a.realm.major === '筑基') ||
            b.realm.layer - a.realm.layer ||
            b.realm.xp - a.realm.xp,
        )[0];
    show(
      `<p class="eyebrow">山门卷宗</p><h2>本局故事回顾</h2><ul>${lines.map((t) => `<li>${t}</li>`).join('')}</ul>
      <h3>${latest ? '最近扶持' : '本命弟子（按境界与修为推荐）'} · ${escape(latest?.name ?? favorite?.name ?? '尚无门人')}</h3>
      ${favorite ? `<p class="life-line">${escape(lifeLine(world, favorite.id))}</p><p>${escape(favorite.root.grade)} · ${escape(favorite.realm.major)}${favorite.realm.layer}层 · ${favorite.traits.map((t) => escape(traitName(t))).join('、')}</p>` : ''}
      ${teachingReturnNote()}${foundationReturnNote()}${furnaceReturnNote()}${returnNotes(
        world,
      )
        .map((note) => `<p>${escape(note)}</p>`)
        .join('')}<p>山门升格，故事继续。</p>`,
    );
    if (dialog.open && !hidden && !world.flags.reportRead) {
      world.flags.reportRead = true;
      const shownIn = saveScope();
      rememberShownStory(world, shownIn);
      void persist().then((stored) => {
        if (stored) rememberShownStory(null, shownIn);
      });
    }
  }
  el('story-open').onclick = showStory;
  el('offline-open').onclick = showOffline;
  function renderCurrentReturnAffairs() {
    const panel = el('return-current-affairs');
    const petitions = document.getElementById('return-live-petitions');
    if (petitions) {
      const buttons = world.events.map((event) =>
        `<button data-return-event="${escape(event.id)}">办理「${escape(formatLog(event.hint))}」</button>`);
      const html = buttons.length
        ? `<section aria-label="当前待办请示"><h3>当前待办请示</h3><div class="actions">${buttons.join('')}</div></section>`
        : '';
      if (petitions.innerHTML !== html) petitions.innerHTML = html;
    }
    const followups = getFoundationPreparation(world).receipts.filter(
      (receipt) => getFoundationWait(world, receipt.discipleId),
    );
    const clinic = mountainAidView(world);
    const actions = followups.map((r) =>
      `<button data-return-person="${escape(r.discipleId)}">查看${escape(r.name)}的修行</button>`);
    if (clinic.visitAvailable && !clinic.reservation)
      for (const patient of clinic.eligiblePatients)
        actions.push(`<button data-return-person="${escape(patient.id)}">查看${escape(patient.name)}的伤势</button>`);
    const html = teachingReturnNote() + foundationReturnNote() + furnaceReturnNote() +
      returnNotes(world).map((note) => `<p>${escape(note)}</p>`).join('') + actions.join('');
    if (panel.innerHTML !== html) panel.innerHTML = html;
  }
  function showOffline() {
    if (!offline) return;
    const s = offline;
    const period = s.visits ? `累计离开 ${s.visits} 次，共` : '离线';
    const older = s.omittedAssignments
      ? `<p>更早还有 ${s.omittedAssignments} 条委任回执。</p>`
      : '';
    const work = s.assignments?.length
      ? `<h3>离山前交代的事</h3>${older}<ul>${s.assignments.map((note) => `<li>${escape(note)}</li>`).join('')}</ul>`
      : '';
    const events = [...s.relations, ...s.hints].slice(0, 10);
    const list = events.length
      ? `<ul>${events.map((t) => `<li>${escape(formatLog(t))}</li>`).join('')}</ul>`
      : '';
    const current = '<h3>宗门当前安排</h3><div id="return-current-affairs"></div>';
    const other = list ? `<details><summary>其余山门纪事（${events.length} 条）</summary>${list}</details>` : '';
    const warning = [
      s.clockRollback ? '检测到时钟回拨或无效时间，已跳过相应补算。' : '',
      s.clamped === 'over7d' ? '每次离山最多结算七天，超出的时段已略过。' : '',
      s.warehouseFull ? '库房已满，溢出资源已舍弃。' : '',
    ].join('');
    const short = s.rounds === 0;
    const summary = short
      ? `<p>${(s.visits ?? 1) > 1 ? '这几次离开均' : '此次离开'}未推进一轮，没有离线收益。</p>`
      : `<p>灵石 ${formatResourceChange(s.resources.stone, 'stone')} · 灵草 ${formatResourceChange(s.resources.herb, 'herb')} · 丹药 ${formatResourceChange(s.resources.pill, 'pill')} · 声望 ${formatResourceChange(s.resources.reputation, 'reputation')}</p>`;
    const details = short
      ? `${list ? `<details><summary>回山时已有的请示</summary>${list}</details>` : ''}<div id="return-live-petitions"></div><details><summary>宗门当前安排</summary><div id="return-current-affairs"></div></details>`
      : (work ? work + current + other : list + current) +
        '<p>每次离山，门人的年龄最多增长八季。筑基与坐化留待掌门回山。</p>';
    show(
      `<p class="eyebrow">重返山门</p><h2>${short ? '短暂离山' : '离线期间发生的事'}</h2>
       <p>${period} ${(s.elapsedMs / 3600000).toFixed(2)} 小时，有效 ${(s.effectiveMs / 60000).toFixed(1)} 分钟，共 ${s.rounds} 轮。</p>
       ${summary}
       ${warning ? `<p>${warning}</p>` : ''}
       ${details}<button id="offline-ok">已阅，回山</button>`,
    );
    el('modal-body').dataset.view = 'offline';
    renderCurrentReturnAffairs();
    if (short) el('return-live-petitions').onclick = (event) => {
      const button = event.target instanceof Element && event.target.closest<HTMLButtonElement>('[data-return-event]');
      if (button && offline === s) eventModal(button.dataset.returnEvent!, undefined, undefined, true);
    };
    el('return-current-affairs').onclick = (event) => {
      const button = event.target instanceof Element && event.target.closest<HTMLButtonElement>('[data-return-person]');
      if (button && offline) openDetail(button.dataset.returnPerson!, true);
    };
    const acknowledge = el<HTMLButtonElement>('offline-ok');
    acknowledge.onclick = async () => {
      if (offline !== s) return showOffline();
      acknowledge.disabled = true;
      const seenIn = saveScope();
      const seed = world.rng.seed;
      markReturnRead(seed, s, seenIn);
      offline = null;
      if (await persist()) markReturnRead(seed, null, seenIn);
      if (acknowledge.isConnected) dialog.close();
      render();
    };
  }
  function downloadSave(save: Save) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = '模拟仙府存档.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function showChangedSave() {
    if (staleSave) return;
    staleSave = true;
    const local = snapshot(world, background ? lastSeen : Date.now(), offline);
    const conflict = document.createElement('dialog');
    conflict.setAttribute('aria-labelledby', 'save-conflict-heading');
    conflict.innerHTML = `<h2 id="save-conflict-heading">山门存档已有更新</h2>
      <p>另一个页面已有新进度。这页停在第 ${world.tick} 步，可以单独下载。</p>
      <div class="actions"><button data-download-old>下载本页存档</button><button data-load-current>读取当前山门</button></div>`;
    conflict.addEventListener('cancel', (event) => event.preventDefault());
    conflict.querySelector('[data-download-old]')?.addEventListener('click', () => downloadSave(local));
    conflict.querySelector('[data-load-current]')?.addEventListener('click', () => window.location.reload());
    document.body.append(conflict);
    conflict.showModal();
  }
  async function persist(backupOverride?: Save) {
    if (staleSave) return false;
    const generation = manager.generation;
    try {
      await manager.write(snapshot(world, lastSeen, offline), backupOverride);
      return true;
    } catch (error) {
      if (error instanceof StaleSaveSessionError) {
        // An autosave queued behind this tab's own import belongs to its previous world.
        if (manager.generation === generation) showChangedSave();
        return false;
      }
      notice(
        `存档失败：${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }
  async function publishProgress() {
    const revision = ++progressRevision;
    await persist();
    if (revision === progressRevision) render();
  }
  function catchUp(backupOverride?: Save) {
    if (staleSave) return;
    const now = Date.now();
    const time = computeOffline(lastSeen, now);
    const shortReportOpen = offline?.rounds === 0 && dialog.open &&
      el('modal-body').dataset.view === 'offline';
    if (time.elapsedMs >= C.stepMs || time.clamped !== 'none') {
      const report = applyOffline(world, time.rounds, lastSeen, time);
      offline = { ...mergeUnreadReturns(offline, report), returnedAt: now };
    }
    lastSeen = now;
    loop.reset();
    previous = performance.now();
    render();
    if (offline && (window.innerWidth > 600 || shortReportOpen)) showOffline();
    void persist(backupOverride);
  }
  const active = () =>
    !document.hidden || !!(child && !child.closed && !child.document.hidden);
  function visibility() {
    syncScene();
    const next = !active();
    if (next === background) return;
    background = next;
    if (next) {
      if (!debugLastSeen) lastSeen = Date.now();
      void persist();
    } else catchUp();
  }
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pagehide', () => {
    if (!background && !debugLastSeen) lastSeen = Date.now();
    void persist();
  });
  window.addEventListener('blur', () => {
    // Focusing the embedded map also blurs the host window.
    setTimeout(() => {
      if (settings.hideOnBlur && !root.ownerDocument.hasFocus()) disguise(true);
    }, 0);
  });
  const keyHandler = (e: KeyboardEvent) => {
    if (e.key === settings.bossKey && !e.repeat) {
      e.preventDefault();
      disguise(!hidden);
    }
  };
  window.addEventListener('keydown', keyHandler);
  el('settings-open').onclick = () => {
    show(
      `<h2>山门设置</h2><form id="settings-form"><label>老板键<input name="bossKey" maxlength="20" value="${escape(settings.bossKey)}" required></label><label>自定义标题<input name="title" maxlength="40" value="${escape(settings.title)}" required></label><label><input type="checkbox" name="hideOnBlur" ${settings.hideOnBlur ? 'checked' : ''}> 失焦自动隐藏</label><label><input type="checkbox" name="sound" ${settings.sound ? 'checked' : ''}> 声音（预留开关，当前无音频）</label><label>加速调试（默认一倍，仅前台）<input type="number" name="speed" min="1" max="300" value="${settings.speed}" required></label><button>保存设置</button></form>`,
    );
    const links = el('settings-links');
    links.dataset.park = 'true';
    el('modal-body').append(links);
    el<HTMLFormElement>('settings-form').onsubmit = (e) => {
      e.preventDefault();
      const form = new FormData(e.currentTarget as HTMLFormElement);
      settings.bossKey = String(form.get('bossKey'));
      settings.title = String(form.get('title'));
      settings.hideOnBlur = form.has('hideOnBlur');
      settings.sound = form.has('sound');
      void persist();
      settings.speed = Number(form.get('speed'));
      try {
        storeSettings(settings);
        dialog.close();
        render();
      } catch {
        notice('设置保存失败，请检查输入或浏览器存储权限。');
      }
    };
  };
  el('save-open').onclick = () => {
    show(
      '<h2>宗门底册</h2><p>导入会替换当前进度；替换前自动备份当前档。</p><div class="actions"><button id="download">下载存档</button><button id="copy">复制文本</button></div><label>选择 JSON 存档<input id="file" type="file" accept=".json,application/json"></label><label>粘贴存档文本<textarea id="save-text" rows="5" placeholder="支持 JSON 或压缩文本"></textarea></label><button id="import">校验并导入</button><p id="save-status" role="status"></p>',
    );
    const current = () =>
      snapshot(world, background ? lastSeen : Date.now(), offline);
    el('download').onclick = () => downloadSave(current());
    el('copy').onclick = () => {
      void (async () => {
        try {
          const text = await encodeText(current());
          el<HTMLTextAreaElement>('save-text').value = text;
          await navigator.clipboard.writeText(text);
          el('save-status').textContent = '已复制压缩存档。';
        } catch {
          el('save-status').textContent =
            '未能写入剪贴板，可手动复制文本框，或下载 JSON。';
        }
      })();
    };
    let importing = false;
    const importText = async (text: string) => {
      if (importing) return;
      importing = true;
      try {
        const previousSave = current();
        const previousScope = saveScope();
        const incoming = await manager.import(
          await decodeText(text),
          previousSave,
        );
        world = incoming.world;
        lastSeen = incoming.lastSeen;
        markReturnRead(previousSave.world.rng.seed, null, previousScope);
        rememberShownStory(null, previousScope);
        offline = incoming.offlineReport ?? null;
        dialog.close();
        catchUp(previousSave);
        notice('存档已导入，原进度已备份。');
      } catch (error) {
        if (error instanceof StaleSaveSessionError) return showChangedSave();
        el('save-status').textContent =
          error instanceof Error ? error.message : '导入失败，原存档保留。';
      } finally {
        importing = false;
      }
    };
    el('import').onclick = () => {
      void importText(el<HTMLTextAreaElement>('save-text').value);
    };
    el<HTMLInputElement>('file').onchange = () => {
      const file = el<HTMLInputElement>('file').files?.[0];
      if (file)
        void file
          .text()
          .then(importText)
          .catch(() => {
            el('save-status').textContent = '文件读取失败。';
          });
    };
  };
  el('small').onclick = () => {
    void (async () => {
      try {
        if (child && !child.closed) {
          child.focus();
          return;
        }
        const pip = (
          window as Window & {
            documentPictureInPicture?: {
              requestWindow: (options: {
                width: number;
                height: number;
              }) => Promise<Window>;
            };
          }
        ).documentPictureInPicture;
        if (pip) {
          try {
            child = await pip.requestWindow({ width: 480, height: 320 });
          } catch {
            child = window.open('', '仙府小窗', 'popup,width=480,height=320');
          }
        } else
          child = window.open('', '仙府小窗', 'popup,width=480,height=320');
        if (!child) {
          notice('小窗被浏览器拦截，请允许此站点弹窗。');
          return;
        }
        for (const style of document.querySelectorAll(
          'style,link[rel="stylesheet"]',
        ))
          child.document.head.append(style.cloneNode(true));
        closeAll();
        root.classList.add('pip-mode');
        child.document.body.append(root);
        child.addEventListener('message', sceneMessage);
        child.addEventListener('keydown', keyHandler);
        child.addEventListener('keydown', (e) => {
          if (e.key === 'Escape') closeAll();
        });
        child.document.addEventListener('visibilitychange', visibility);
        child.addEventListener('pagehide', () => {
          root.classList.remove('pip-mode');
          document.body.append(root);
          child = null;
          visibility();
        });
        renderChild();
        visibility();
      } catch {
        notice('无法打开小窗，请使用浏览器窗口缩放。');
      }
    })();
  };
  if (new URLSearchParams(location.search).get('debug') === '1') {
    const hook = {
      world: () => structuredClone(world),
      // Directed presentation fixtures are validated, never auto-saved by this hook.
      previewSave: (value: unknown) => {
        const incoming = migrate(value);
        world = incoming.world;
        offline = incoming.offlineReport ?? null;
        lastSeen = Date.now();
        debugFrozen = true;
        render();
      },
      freeze: (value: boolean) => {
        debugFrozen = value;
        loop.reset();
        previous = performance.now();
      },
      advance: (steps: number) => {
        advance(world, steps);
        render();
      },
      save: async () => {
        await manager.write(snapshot(world, lastSeen, offline));
      },
      setLastSeen: async (value: number) => {
        debugLastSeen = true;
        lastSeen = value;
        await manager.write(snapshot(world, lastSeen, offline));
      },
      export: () => JSON.stringify(snapshot(world, lastSeen, offline)),
      reset: () => {
        world = createWorld(42, loadData());
        lastSeen = Date.now();
        offline = null;
        render();
      },
    };
    Object.assign(window, { __xianfu: hook });
  }
  if (loaded.recovered) notice('主档损坏，已从备份恢复。请及时导出。');
  void navigator.storage?.persist?.().catch(() => false);
  catchUp();
  background = !active();
  let savingStep = false;
  setInterval(async () => {
    if (savingStep || staleSave) return;
    const now = performance.now();
    const elapsed = now - previous;
    previous = now;
    if (!background && !debugFrozen) {
      const before = world.tick;
      loop.advance(elapsed, settings.speed, () => {
        const resources = { ...world.resources };
        const beforeWork = structuredClone(world);
        step(world);
        const observations = observeWork(beforeWork, world);
        if (
          !hidden &&
          innerWidth > 600 &&
          !root.classList.contains('pip-mode')
        ) {
          for (const observation of observations) {
            const positive = Object.fromEntries(
              Object.entries(observation.delta).map(([k, v]) => [
                k,
                Math.max(0, v),
              ]),
            );
            const produced = resourceChanges(
              { stone: 0, herb: 0, pill: 0, reputation: 0 },
              positive,
            );
            if (!produced.length) continue;
            const d = world.disciples.find((d) => d.id === observation.actorId);
            workNarration.push(
              `${d?.name ?? ''}在${observation.location}产出 ${produced.join('、')}`,
            );
            if (workNarration.length > 3) workNarration.shift();
          }
        }
        const changes = resourceChanges(resources, world.resources);
        if (
          changes.length &&
          !hidden &&
          innerWidth > 600 &&
          !root.classList.contains('pip-mode')
        ) {
          el('scene-feedback').textContent =
            `宗门结算 · ${changes.join(' · ')}`;
          el('scene-feedback').title = workNarration.join('\n');
          el('scene-narration').textContent = workNarration.join(' · ');
          el('scene-narration').title = workNarration.join('\n');
          setTimeout(() => {
            if (el('scene-feedback').textContent?.startsWith('宗门结算'))
              el('scene-feedback').textContent = '';
          }, 3500);
        }
      });
      if (!debugLastSeen) lastSeen = Date.now();
      if (world.tick !== before) {
        // A player can reload as soon as the new season or event is visible.
        // Commit the entire elapsed batch before presenting its decisions.
        savingStep = true;
        try {
          await publishProgress();
        } finally {
          savingStep = false;
        }
      }
    }
  }, 250);
  setInterval(() => {
    void persist();
  }, C.autosaveMs);
}
