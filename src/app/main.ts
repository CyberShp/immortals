import { resolveDiscipleStory } from '../sim/disciple-stories';
import { chooseSectTale, getSectTales, talesForDisciple } from '../sim/sect-tales';
import {
  journey,
  buildingHint,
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
  canAffordPolicy,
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
  activityReason,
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
  mountainAidView,
  redeemMountainVisit,
  startMountainAid,
} from '../sim/mountain-aid';
import {
  artImage,
  portraitFile,
  icon,
  eventIcon,
  installArtFallback,
} from './art';
import {
  cardPosition,
  rosterRows,
  relatedEvents,
  type RosterFilter,
} from './ui-model';
import { accessories } from '../render/layout';
import { formatAge } from '../display/format';
import { formatResource, formatLog } from '../display/format';
import { CONFIG as C } from '../sim/config';
import { loadData, traitName } from '../sim/data';
import {
  createWorld,
  resolveEvent,
  step,
  advance,
  setPolicy,
  build,
  buildingOrder,
  costText,
  optionCost,
  optionAvailable,
  defaultOption,
  getPillPolicy,
  setPillPolicy,
  type PillPolicy,
  relationTier,
} from '../sim/world';
import { buildingDefinitions, traitDefinitions } from '../sim/catalog';
import type { Disciple } from '../sim/data';
import {
  applyOffline,
  computeOffline,
  type OfflineSummary,
} from '../sim/offline';
import {
  decodeText,
  encodeText,
  IndexedStorage,
  SaveManager,
  snapshot,
  migrate,
  type Save,
} from '../save';
import { createMap } from '../render/map';
import { coolEnabled } from '../render/cool-config';
import { applyCoolSkin } from './cool-skin';
import { FixedLoop } from './loop';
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
  const loaded = await manager.load();
  let world = loaded.save?.world ?? createWorld(42, loadData());
  let lastSeen = loaded.save?.lastSeen ?? Date.now();
  const settings = loadSettings();
  const urlSpeed = Number(new URLSearchParams(location.search).get('speed'));
  if (urlSpeed >= 1 && urlSpeed <= 300) settings.speed = urlSpeed;
  let hidden = false;
  let child: Window | null = null;
  let offline: OfflineSummary | null = null;
  let background = false;
  let debugLastSeen = false;
  let debugFrozen = false;
  let progressRevision = 0;
  let lastTalesHtml = '';
  const loop = new FixedLoop();
  let previous = performance.now();
  const workNarration: string[] = [];
  const root = document.querySelector<HTMLDivElement>('#app')!;
  if (coolEnabled(location.search))
    applyCoolSkin(document.documentElement, import.meta.env.BASE_URL);
  root.innerHTML = `<div id="game"><div id="map"></div><header class="topbar"><section id="resources" aria-label="宗门资源"></section><span id="season"></span></header><button id="compact-event" class="event-hint" hidden aria-haspopup="dialog"></button><nav class="corner bottom-left"><button id="roster-open" aria-label="门人"><span class="desktop-label">门人</span><span class="compact-label">人</span></button><button id="build-open" aria-label="建造"><span class="desktop-label">建造</span><span class="compact-label">建</span></button></nav><nav class="corner bottom-right"><button id="journal-open" aria-label="纪事"><span class="desktop-label">纪事</span><span class="compact-label">记</span></button><button id="legacy-open" aria-label="传承录"><span class="desktop-label">传承录</span><span class="compact-label">传</span></button></nav><nav class="corner top-right"><button id="small" aria-label="小窗"><span class="desktop-label">小窗</span><span class="compact-label">窗</span></button><button id="settings-open" aria-label="设置/存档"><span class="desktop-label">设置/存档</span><span class="compact-label">设</span></button></nav><aside id="journey-hint"><div class="journey-row"><button id="journey-open" aria-label="营造手札"></button><button id="journey-next">查看</button></div><button id="cultivation-open" aria-label="一季培养"></button></aside><div id="scene-feedback" role="status"></div><div id="scene-narration"></div><div id="disciple-card" data-testid="disciple-card" hidden></div><div id="panel-store" hidden><div id="disciples"></div><section id="build-panel"><h2>山场营造</h2><span id="reputation"></span><div id="buildings"></div></section><section id="legacy-panel"><h2>传承录</h2><div id="legacy"></div></section><section id="journal-panel"><h2>山门纪事</h2><div class="actions"><button id="journal-affairs">宗门事务</button><button id="journal-tales" aria-label="山门长卷">山门长卷</button></div><div id="events"></div><ol id="logs"></ol></section><div id="settings-links"><button id="save-open">导出/导入存档</button><button id="story-open">本局故事回顾</button><button id="offline-open">离线纪事</button></div></div></div><div id="cover" hidden><header><h1>季度工作台账</h1><span>内部资料 · 工作底稿</span></header><table><thead><tr><th>事项</th><th>负责人</th><th>进度</th><th>备注</th></tr></thead><tbody><tr><td>资料整理</td><td>项目组</td><td>已完成</td><td>归档备查</td></tr><tr><td>季度复核</td><td>综合组</td><td>进行中</td><td>等待反馈</td></tr></tbody></table></div><p id="notice" role="status"></p><dialog id="modal"><button id="close" class="close" aria-label="关闭">×</button><div id="modal-body"></div></dialog>`;
  const el = <T extends HTMLElement = HTMLElement>(id: string) =>
    root.querySelector(`#${id}`) as T;
  const dialog = el<HTMLDialogElement>('modal');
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
    closeCard();
    parkPanel();
    el('modal-body').dataset.view = '';
    el('modal-body').innerHTML = html;
    if (!hidden && !dialog.open) dialog.showModal();
  };
  el('close').onclick = () => {
    eventPreviewToken++;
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
    if (!dialog.open) parkPanel();
  });
  const openPanel = (id: string) => {
    show('');
    const node = el(id);
    node.dataset.park = 'true';
    el('modal-body').append(node);
  };
  let cardId: string | undefined;
  let detailId: string | undefined;
  const filters: RosterFilter = {
    realm: '',
    eventsOnly: false,
    sort: 'energy',
    descending: false,
  };
  function closeCard() {
    cardId = undefined;
    map?.select();
    el('disciple-card').hidden = true;
  }
  function closeAll() {
    eventPreviewToken++;
    el('scene-feedback').textContent = '';
    closeCard();
    dialog.close();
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
  function positionCard() {
    if (!cardId) return;
    const p = map?.position(cardId);
    const card = el('disciple-card');
    if (!p) {
      closeCard();
      return;
    }
    const pos = cardPosition(
      p.x,
      p.y,
      card.offsetWidth,
      card.offsetHeight,
      p.viewport,
      map?.labels(),
    );
    card.style.left = `${pos.x}px`;
    card.style.top = `${pos.y}px`;
  }
  function bindDiscipleActions(container: HTMLElement) {
    container.querySelectorAll<HTMLElement>('[data-follow]').forEach(
      (b) =>
        (b.onclick = () => {
          closeAll();
          map?.follow(b.dataset.follow!);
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
  function openCard(id: string) {
    const d = world.disciples.find((d) => d.id === id);
    if (!d) return;
    dialog.close();
    cardId = id;
    map?.select(id);
    const card = el('disciple-card');
    card.hidden = false;
    const activity = map?.activity(id);
    const activityText = activity
      ? `${activity.location} · ${activity.waiting ? '等待岗位' : activity.moving ? '前往岗位' : activity.behavior}${activity.behavior !== d.state.behavior || activity.location !== d.state.location ? `；随后安排：${d.state.location} ${d.state.behavior}` : ''}`
      : activityReason(d);
    card.innerHTML = `${portrait(d)}<strong>${escape(d.name)}</strong><p class="life-line">${escape(lifeLine(world, d.id))}</p><p>${d.realm.major}${d.realm.layer}层 · ${escape(activityText)}</p><div class="card-needs">${needs(d)}</div><button data-detail="${id}">详情</button><button data-follow="${id}">定位</button>`;
    bindDiscipleActions(card);
    positionCard();
  }
  function openDetail(id: string) {
    detailId = id;
    const d = world.disciples.find((d) => d.id === id);
    if (!d) return;
    const article = Array.from(el('disciples').children).find(
      (n) => (n as HTMLElement).dataset.id === id,
    );
    const taleLinks = talesForDisciple(world, id).map(
      (tale) => `<button data-tale-open="${escape(tale.id)}">查看《${escape(tale.title)}》</button>`,
    );
    show(
      `<h2>门人详情</h2>${article?.outerHTML ?? ''}<div class="actions"><button data-follow="${id}">定位</button>${taleLinks.join('')}</div><h3>相关纪事</h3><ol>${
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
    bindDiscipleActions(el('modal-body'));
    bindTaleLinks(el('modal-body'));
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
            `<article class="roster-row">${portrait(d, 32)}<button data-detail="${d.id}">${escape(d.name)}</button><span>${d.realm.major}${d.realm.layer}层</span><span>${d.state.behavior}</span><div>${needs(d)}</div><span class="roster-status"><span>${d.state.behavior.includes('突破') ? icon('event-breakthrough') : relatedEvents(world, d.id)[0] ? icon(eventIcon(relatedEvents(world, d.id)[0].kind)) : ''}</span><span>${relatedEvents(world, d.id).length ? '有事件 ' : ''}${d.state.injuredUntil > world.tick ? '受伤 ' : ''}${d.state.behavior.includes('突破') ? '突破中' : ''}</span></span><select data-policy="${d.id}" aria-label="${escape(d.name)}的方针">${['均衡', '专修', '勤工'].map((p) => `<option ${d.policy === p ? 'selected' : ''}>${p}</option>`).join('')}</select><button data-follow="${d.id}">定位</button><div class="roster-events">${relatedEvents(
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
  el('build-open').onclick = () => openPanel('build-panel');
  el('journal-open').onclick = () => openPanel('journal-panel');
  el('journal-affairs').onclick = showSectAffairs;
  el('journal-tales').onclick = () => showSectTales();
  el('legacy-open').onclick = () => openPanel('legacy-panel');
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAll();
  });
  if (new URLSearchParams(location.search).get('debug') === '1')
    Object.assign(window, { __ui: { openCard, openRoster, closeAll } });
  let map: Awaited<ReturnType<typeof createMap>> | undefined;
  try {
    map = await createMap(el('map'), {
      card: openCard,
      event: eventModal,
      blank: closeCard,
      frame: positionCard,
    });
  } catch {
    el('map').textContent =
      '地图暂不可用：浏览器未提供可用的图形环境。宗门簿册仍可使用。';
  }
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
    if (value) {
      closeAll();
      map?.pause();
    }
    title();
    renderChild();
    if (!value) map?.draw(world);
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
    show(
      `<p class="eyebrow">营造手札</p><h2>让山门运转起来</h2><p>方针影响弟子的选择，精力不足时会休息。营造、生产与人物故事共同推进，进度会随存档保留。</p><p>自动掌门：${world.flags.autoMaster !== false ? '开启，按既有节奏营造' : '关闭，营造由你决定'} <button id="journey-settings">调整</button></p><p class="actions"><button id="journey-affairs">宗门事务</button><a class="sect-scene-link" href="${import.meta.env.BASE_URL}tingqing-cliff/index.html" target="_blank" rel="noopener">游览听磬崖<span aria-hidden="true"> ↗</span></a></p><ol class="journey-goals">${goals.map((g) => `<li class="${g.done ? 'complete' : ''}"><strong>${g.done ? '✓ ' : ''}${escape(g.title)}</strong><p>${escape(g.why)}</p><small>${g.done ? '已达成' : escape(g.hint)}</small>${g.done ? '' : `<button data-journey="${g.action}">${g.action === 'build' ? '查看营造' : g.action === 'roster' ? '安排方针' : '查看纪事'}</button>`}</li>`).join('')}</ol><h3>人物故事</h3>${storyTracks.map((t) => `<p>${t.title} · 已发生 ${Array.from({ length: t.steps }, (_, i) => world.flags[`done:EV_${t.id}${i + 1}`] !== undefined).filter(Boolean).length}/${t.steps} 章</p>`).join('')}<p><button id="open-cultivation">打开一季培养</button></p>`,
    );
    el('open-cultivation').onclick = showCultivation;
    el('journey-affairs').onclick = showSectAffairs;
    el('modal-body').dataset.view = 'journey';
    el('journey-settings').onclick = () => el('settings-open').click();
    el('modal-body')
      .querySelectorAll<HTMLElement>('[data-journey]')
      .forEach((b) => (b.onclick = () => journeyAction(b.dataset.journey!)));
  }
  function journeyAction(action: string) {
    if (action === 'build') openPanel('build-panel');
    else if (action === 'roster') openRoster();
    else openPanel('journal-panel');
  }
  function showSectAffairs() {
    const aid = mountainAidView(world);
    const policy = getPillPolicy(world);
    const policyButtons = (Object.keys(pillPolicyNames) as PillPolicy[])
      .map((id) => `<button data-pill-policy="${id}" aria-pressed="${policy === id}">${pillPolicyNames[id]}</button>`)
      .join('');
    const lines = [mountainAidSummary(aid)];
    let orderActions = '';
    if (!aid.unlocked) {
      lines.push('主殿升到二级，可与山下医馆订立药约。');
    } else if (aid.visitAvailable) {
      if (aid.eligiblePatients.length) {
        lines.push(`医者可为一名在山门人缩短最多 ${aid.durationSteps} 步伤期。`);
        orderActions = aid.eligiblePatients
          .map((patient) => `<button data-mountain-patient="${escape(patient.id)}">为${escape(patient.name)}回诊（余伤 ${patient.injurySteps} 步）</button>`)
          .join('');
      } else {
        lines.push('当前在山门人无人带伤，本次回诊留待日后使用。');
      }
    } else if (!aid.active) {
      lines.push(
        `先付灵草 ${aid.costs.herb}、灵石 ${aid.costs.stone}、存丹 ${aid.costs.pill} 枚。在 ${aid.durationSteps} 步内，丹房新炼的前 ${aid.requiredPills} 枚直接交给医馆。`,
        '如约交付可换一次回诊。到期未足，已经付出的药资与丹药归医馆。',
        ...aid.startBlockers,
      );
      orderActions = `<button id="start-mountain-aid" ${aid.startBlockers.length ? 'disabled' : ''}>承接山下药约</button>`;
    }
    if (aid.unlocked && !aid.visitAvailable) lines.push(aid.productionHint);
    show(`<h2>宗门事务</h2><h3>宗门用丹方针</h3>
      <p>当前方针 · ${pillPolicyNames[policy]}。突破与长老传承交由托管时依此办理。掌门可以在纪事里亲自选择其他可行办法。</p>
      <div class="actions" role="group" aria-label="宗门用丹方针">${policyButtons}</div>
      <p>${pillPolicyDetails[policy]}</p>
      <h3>山下药约</h3>${lines.filter(Boolean).map((line) => `<p>${escape(line)}</p>`).join('')}
      <div class="actions">${orderActions}</div><div class="actions"><button id="affairs-cultivation">打开一季培养</button><button id="affairs-tales" aria-label="山门长卷">山门长卷</button></div>`);
    const body = el('modal-body');
    body.dataset.view = 'affairs';
    body.querySelectorAll<HTMLButtonElement>('[data-pill-policy]').forEach((button) => {
      button.onclick = () => {
        setPillPolicy(world, button.dataset.pillPolicy as PillPolicy);
        void publishProgress();
      };
    });
    const start = body.querySelector<HTMLButtonElement>('#start-mountain-aid');
    if (start) start.onclick = () => finishAffair(startMountainAid(world));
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
      const hint = tale.status === 'ready' || tale.hint === tale.history.at(-1)?.receipt ? '' : tale.hint;
      html = `<button id="all-sect-tales">返回长卷目录</button><h2>${escape(tale.title)}</h2>
        ${tale.history.length === 0 ? `<p>${escape(tale.premise)}</p>` : ''}
        ${tale.chapter ? `<h3>${escape(tale.chapter)}</h3>` : ''}
        ${paragraphs}
        ${hint ? `<p>${escape(hint)}</p>` : ''}
        ${options.length ? `<div class="actions" role="group" aria-label="本章抉择">${options.join('')}</div>` : ''}
        ${tale.ending ? `<h3>${escape(tale.ending)}</h3>` : ''}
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
          )}</div><p>离线不会代为选择。日常、炼丹、营造手札照常进行。</p></div>`
      : '';
    const pickHtml = world.cultivation?.guest.needsTuteePick
      ? `<div class="cultivation-pick"><p>请指定一名在山弟子记下。</p><div class="actions">${living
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
          const id = b.dataset.followup;
          const error =
            id === 'adviseEcho' || id === 'declineEcho'
              ? resolveFollowup(world, id)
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
      policyBlurb.textContent = policyBlurbs[value];
      afford.textContent = cultivationAffordHint(world, value);
      submit.disabled =
        !disciple?.value ||
        !canAffordPolicy(world, value) ||
        (value === '精修' && !tech?.value);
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
    const goals = journey(world),
      nextGoal = goals.find((g) => !g.done);
    el('journey-open').textContent =
      `营造手札 ${goals.filter((g) => g.done).length}/${goals.length} · ${nextGoal?.title ?? '故事继续'}`;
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
          `<div title="${['灵石', '灵草', '丹药', '声望'][i]}">${icon(`resource-${key === 'reputation' ? 'fame' : key}`, 32, false)}<span class="resource-name">${['灵石', '灵草', '丹药', '声望'][i]}</span><strong>${formatResource(world.resources[key], key)}</strong><small>${` / ${key === 'reputation' ? '∞' : formatResource(world.capacity[key] * (world.buildings.find((b) => b.id === 'B_HALL')?.level ?? 1), key)}`}</small></div>`,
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
    el('reputation').textContent =
      `声望 ${formatResource(world.resources.reputation, 'reputation')}`;
    el('buildings').innerHTML = buildingDefinitions
      .map((def) => {
        const b = world.buildings.find((b) => b.id === def.id),
          order = buildingOrder(world, def.id);
        return `<article><h3>${def.name} <small>${b?.level ? `Lv${b.level}` : '预留位'}</small></h3><p>${formatLog(costText(order.cost))} · ${def.duration} 步</p><p class="build-hint">${escape(buildingHint(world, def.id))}</p>${b?.targetLevel ? `<progress value="${b.progress}" max="${def.duration}"></progress><small>建造 ${Math.floor((b.progress / def.duration) * 100)}%</small>` : `<button data-build="${def.id}" ${order.available ? '' : 'disabled'} title="${order.reason}">${order.reason || (b?.level ? '升级' : '建造')}</button>`}</article>`;
      })
      .join('');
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
    root.querySelectorAll<HTMLButtonElement>('[data-build]').forEach(
      (button) =>
        (button.onclick = () => {
          build(world, button.dataset.build!);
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
            `<button data-event="${escape(e.id)}" class="event-hint"><i></i>${escape(e.hint)} <span>展开 →</span></button>`,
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
    compact.innerHTML = `<i aria-hidden="true"></i><b>${escape(urgent?.hint ?? followup?.hint ?? guestEvent?.hint ?? latest?.hint ?? nextTale?.chapter ?? nextTale?.title ?? '离线纪事待阅')}</b><span>未读 ${unread} · 展开 →</span>`;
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
    if (!hidden) map?.draw(world);
    if (cardId) openCard(cardId);
    if (dialog.open && el('modal-body').dataset.view === 'journey')
      showJourney();
    if (dialog.open && el('modal-body').dataset.view === 'affairs')
      showSectAffairs();
    if (dialog.open && el('modal-body').dataset.view === 'tales')
      showSectTales(el('modal-body').dataset.tale, tales);
    if (dialog.open && el('modal-body').dataset.view === 'event')
      eventModal(el('modal-body').dataset.openEvent!, true);
    if (dialog.open && el('modal-body').dataset.view === 'cultivation')
      renderCultivation(true);
    if (dialog.open && el('modal-body').dataset.view === 'roster') openRoster();
    if (dialog.open && el('modal-body').dataset.view === 'detail' && detailId)
      openDetail(detailId);
    title();
    renderChild();
    if (
      world.flags.storyReport &&
      !world.flags.reportRead &&
      !dialog.open &&
      innerWidth > 600 &&
      !hidden
    )
      showStory();
  }
  let eventPreviewToken = 0;
  function eventModal(id: string, ready = false) {
    if (
      !ready &&
      innerWidth > 600 &&
      !hidden &&
      world.events.some((e) => e.id === id)
    ) {
      closeAll();
      const token = ++eventPreviewToken;
      const event = world.events.find((e) => e.id === id)!;
      const actor = world.disciples.find((d) =>
        Object.values(event.roles).includes(d.id),
      );
      el('scene-feedback').textContent =
        `${actor?.name ?? '山中'} · ${event.hint}`;
      map?.cueEvent(Object.values(event.roles));
      if (actor) map?.follow(actor.id);
      setTimeout(() => {
        if (token === eventPreviewToken && !hidden) {
          el('scene-feedback').textContent = '';
          eventModal(id, true);
        }
      }, 2200);
      return;
    }

    const event = world.events.find((e) => e.id === id);
    if (!event) {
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
      `${actor ? `${portrait(actor, 32)}<strong>${escape(actor.name)}</strong><p>${escape(lifeLine(world, actor.id))}</p>` : ''}<p class="eyebrow">${escape(event.kind)}</p><h2 class="event-title">${icon(eventIcon(event.kind), 64)}${escape(event.hint)}</h2><p>${escape(event.text)}</p>${waitHint ? `<p>${escape(waitHint)}</p>` : ''}<div class="actions">${event.options.map((o, i) => `<button data-choice="${i}" ${optionAvailable(world, event, i) ? '' : 'disabled'}>${escape(o)}${i === automatic ? ' · ★默认' : ''}<small>${formatLog(costText(event.choices[i] ? optionCost(event.choices[i]) : {}))}${optionAvailable(world, event, i) ? '' : ' · 条件或资源不足'}</small></button>`).join('')}</div>`,
    );
    el('modal-body').dataset.view = 'event';
    el('modal-body').dataset.openEvent = id;
    el('modal-body')
      .querySelectorAll<HTMLButtonElement>('[data-choice]')
      .forEach(
        (b) =>
          (b.onclick = () => {
            const before = structuredClone(world),
              choice = Number(b.dataset.choice);
            const result = resolveEvent(world, id, choice);
            if (!result) {
              dialog.close();
              render();
              notice('这条纪事已变化，请查看最新状态。');
              return;
            }
            dialog.close();
            show(
              `<p class="eyebrow">${escape(event.hint)}</p><h2>${escape(event.options[choice])}</h2><ul>${decisionChanges(
                before,
                world,
              )
                .map((line) => `<li>${escape(line)}</li>`)
                .join(
                  '',
                )}</ul><p>选择与后续记录可在山门纪事查看。</p><button id="outcome-close">继续山中生活</button>`,
            );
            el('outcome-close').onclick = () => {
              dialog.close();
              render();
            };
            render();
            void persist();
          }),
      );
  }
  function showStory() {
    world.flags.reportRead = true;
    const lines = ['A', 'B', 'C', 'D'].map(
      (c, i) =>
        `${['剑与书', '薪火', '冰与酒', '摸鱼仙'][i]}：${world.flags[`done:EV_${c}${c === 'D' ? 2 : 3}`] !== undefined ? '已完成' : '未完成'}`,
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
      ${returnNotes(world).map((note) => `<p>${escape(note)}</p>`).join('')}<p>山门升格，故事继续。</p>`,
    );
  }
  el('story-open').onclick = showStory;
  el('offline-open').onclick = showOffline;
  function showOffline() {
    if (!offline) return;
    const s = offline;
    show(
      `<p class="eyebrow">重返山门</p><h2>离线期间发生的事</h2><p>离线 ${(s.elapsedMs / 3600000).toFixed(2)} 小时，有效 ${(s.effectiveMs / 60000).toFixed(1)} 分钟，共 ${s.rounds} 轮。</p><p>灵石 +${formatResource(s.resources.stone, 'stone')} · 灵草 +${formatResource(s.resources.herb, 'herb')} · 丹药 ${formatResource(s.resources.pill, 'pill')} · 声望 +${formatResource(s.resources.reputation, 'reputation')}</p><p>${s.clockRollback ? '检测到时钟回拨或无效时间，本次未补算。' : ''}${s.clamped === 'over7d' ? '已按七天上限结算。' : ''}${s.warehouseFull ? '库房已满，溢出资源已舍弃。' : ''}</p><ul>${[
        ...s.relations,
        ...s.hints,
      ]
        .slice(0, 10)
        .map((t) => `<li>${escape(formatLog(t))}</li>`)
        .join(
          '',
        )}</ul>${returnNotes(world).map((note) => `<p>${escape(note)}</p>`).join('')}<p>离线不筑基、不坐化；年龄最多推进八季。</p><button id="offline-ok">已阅，回山</button>`,
    );
    el('offline-ok').onclick = () => {
      offline = null;
      dialog.close();
      render();
    };
  }
  async function persist(backupOverride?: Save) {
    try {
      await manager.write(snapshot(world, lastSeen), backupOverride);
    } catch (error) {
      notice(
        `存档失败：${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  async function publishProgress() {
    const revision = ++progressRevision;
    await persist();
    if (revision === progressRevision) render();
  }
  function catchUp(backupOverride?: Save) {
    const now = Date.now();
    const time = computeOffline(lastSeen, now);
    if (time.elapsedMs >= C.stepMs || time.clamped !== 'none') {
      offline = applyOffline(world, time.rounds, lastSeen, time);
    }
    lastSeen = now;
    loop.reset();
    previous = performance.now();
    render();
    if (offline && window.innerWidth > 600) showOffline();
    void persist(backupOverride);
  }
  const active = () =>
    !document.hidden || !!(child && !child.closed && !child.document.hidden);
  function visibility() {
    if (root.ownerDocument.hidden) map?.pause();
    else if (!hidden) map?.draw(world);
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
    if (settings.hideOnBlur) disguise(true);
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
      `<h2>山门设置</h2><form id="settings-form"><label>老板键<input name="bossKey" maxlength="20" value="${escape(settings.bossKey)}" required></label><label>自定义标题<input name="title" maxlength="40" value="${escape(settings.title)}" required></label><label><input type="checkbox" name="hideOnBlur" ${settings.hideOnBlur ? 'checked' : ''}> 失焦自动隐藏</label><label><input type="checkbox" name="autoMaster" ${world.flags.autoMaster !== false ? 'checked' : ''}> 自动掌门（按节奏排建造）</label><label><input type="checkbox" name="sound" ${settings.sound ? 'checked' : ''}> 声音（预留开关，当前无音频）</label><label>加速调试（默认一倍，仅前台）<input type="number" name="speed" min="1" max="300" value="${settings.speed}" required></label><button>保存设置</button></form>`,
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
      world.flags.autoMaster = form.has('autoMaster');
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
    const current = () => snapshot(world, background ? lastSeen : Date.now());
    el('download').onclick = () => {
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(current(), null, 2)], {
          type: 'application/json',
        }),
      );
      const a = document.createElement('a');
      a.href = url;
      a.download = '模拟仙府存档.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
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
    const importText = async (text: string) => {
      try {
        const previousSave = current();
        const incoming = await manager.import(
          await decodeText(text),
          previousSave,
        );
        world = incoming.world;
        lastSeen = incoming.lastSeen;
        dialog.close();
        catchUp(previousSave);
        notice('存档已导入，原进度已备份。');
      } catch (error) {
        el('save-status').textContent =
          error instanceof Error ? error.message : '导入失败，原存档保留。';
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
        root.classList.add('pip-mode');
        child.document.body.append(root);
        child.addEventListener('keydown', keyHandler);
        child.addEventListener('keydown', (e) => {
          if (e.key === 'Escape') closeAll();
        });
        child.document.addEventListener('visibilitychange', visibility);
        child.addEventListener('pagehide', () => {
          root.classList.remove('pip-mode');
          document.body.append(root);
          child = null;
          map?.draw(world);
          visibility();
        });
        map?.draw(world);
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
        map?.reset();
        world = incoming.world;
        lastSeen = Date.now();
        debugFrozen = true;
        render();
      },
      freeze: (value: boolean) => {
        debugFrozen = value;
        loop.reset();
        previous = performance.now();
      },
      settleArt: () => {
        map?.reset();
        render();
      },
      artAllBuilt: (tier?: 1 | 2) => {
        world.buildings = buildingDefinitions.map((def) => ({
          id: def.id,
          name: def.name,
          level: tier ?? (def.maxLevel >= 2 ? 2 : 1),
          progress: 0,
          targetLevel: 0,
          builtTick: world.tick,
          x: def.slot[0],
          y: def.slot[1],
        }));
        render();
      },
      advance: (steps: number) => {
        advance(world, steps);
        render();
      },
      save: async () => {
        await manager.write(snapshot(world, lastSeen));
      },
      setLastSeen: async (value: number) => {
        debugLastSeen = true;
        lastSeen = value;
        await manager.write(snapshot(world, lastSeen));
      },
      export: () => JSON.stringify(snapshot(world, lastSeen)),
      walkDormToHall: (id: string) => {
        loop.reset();
        previous = performance.now();
        return map?.walkDormToHall(id);
      },
      reset: () => {
        map?.reset();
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
    if (savingStep) return;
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
            const a = map?.activity(observation.actorId),
              p = map?.position(observation.actorId);
            if (
              p &&
              a?.location === observation.location &&
              !a.moving &&
              !a.waiting
            ) {
              const floating = document.createElement('span');
              floating.className = 'work-output';
              floating.textContent = produced.join(' ');
              floating.style.left = `${p.x}px`;
              floating.style.top = `${p.y}px`;
              el('game').append(floating);
              setTimeout(() => floating.remove(), 900);
            }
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
