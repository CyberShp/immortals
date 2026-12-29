// 旧渡《最后一桌》首航可玩实机幕。
// 串联申初灶口八刻抉择 -> 船头/留岸二十秒断瀑实时救险 -> 水落尾声与三十年重访。
import { Ground } from '../ground.js';
import maps from '../play/paths.json';
import { createStage, decodePlayAssets } from '../play/stage.js';
import { createLastTableSession } from './last-table.js';

export const VOYAGE_UI_LABELS = {
  buttons: [
    '查船期',
    '问满仓',
    '帮送面',
    '定送面',
    '去退票',
    '定退票',
    '登跳板',
    '定登船',
    '守夜灶',
    '目送船',
    '开始应对',
    '接手灯',
    '举高灯',
    '交船伙',
    '拾布鞋',
    '先交锅',
    '请挪车',
    '亲挪车',
    '收险情',
    '编草蛟',
    '问夜渡',
    '认石阶',
    '听旧事',
    '看重访',
    '回清晨',
    '暂停',
    '继续',
    '取消',
  ],
  notes: [
    '申初收板，看景问话不扣刻。',
    '满仓守锅，短工账记在白印上。',
    '撤两桌送面耗四刻，仍赶得上船。',
    '往返退票耗两刻，延期也不复原。',
    '走去跳板登船耗一刻。',
    '断瀑浪急见落水鞋，开始后计时二十秒。',
    '江水托舟板车堵路，开始后计时二十秒。',
    '水下浮起气泡回应灯影。',
    '船伙接灯，你腾出了双手。',
    '手里还举着灯，先交船伙。',
    '帮工接勺看火，你能离灶了。',
    '板车挪开，灶上无人，面糊了。',
    '板车挪开，栈桥通畅面未糊。',
    '编成草蛟，错话与编法同源。',
    '记下水下石阶，重访可指泊位。',
    '听阿澜讲那晚，记听说非亲历。',
  ],
};

const moveKeys = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowDown: [0, 1],
  ArrowUp: [0, -1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  KeyS: [0, 1],
  KeyW: [0, -1],
};

function makeLayer(w, h, x, y, order, drawFn) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  drawFn(canvas.getContext('2d'));
  return { canvas, x, y, order };
}

function buildPortLayers(st) {
  if (st.tablesCleared >= 2) return [];
  return [
    makeLayer(112, 48, 728, 434, 520, (c) => {
      for (const bx of [22, 68]) {
        c.fillStyle = '#efe2c0';
        c.fillRect(bx, 18, 28, 16);
        c.fillStyle = '#281628';
        c.strokeStyle = '#281628';
        c.strokeRect(bx, 18, 28, 16);
        c.fillStyle = '#ffc766';
        c.fillRect(bx + 4, 21, 20, 4);
      }
    }),
  ];
}

function buildHazardLayers(st) {
  if (st.boarded) {
    const items = [];
    if (!st.hazard.shoePicked) {
      items.push(
        makeLayer(64, 42, 610, 290, 340, (c) => {
          c.fillStyle = '#4a302d';
          c.fillRect(16, 16, 28, 12);
          c.fillStyle = '#e5b76b';
          c.fillRect(18, 14, 18, 5);
          c.strokeStyle = '#a6dce3';
          c.lineWidth = 2;
          c.strokeRect(10, 26, 40, 4);
        }),
      );
    }
    if (st.hazard.lampHolder !== 'none') {
      const lx = st.hazard.lampHolder === 'crew' ? 1040 : 880;
      const ly = st.hazard.lampRaised ? 340 : 410;
      items.push(
        makeLayer(54, 62, lx, ly, 490, (c) => {
          c.fillStyle = '#ffc76655';
          c.beginPath();
          c.arc(27, 30, 22, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = '#ffdc8a';
          c.fillRect(17, 16, 20, 26);
          c.strokeStyle = '#6b3b28';
          c.lineWidth = 3;
          c.strokeRect(17, 16, 20, 26);
        }),
      );
    }
    return items;
  }
  // 留岸堵路木板车与面糊焦烟
  const cx = st.hazard.cartCleared ? 655 : 815;
  const cy = st.hazard.cartCleared ? 555 : 520;
  const items = [
    makeLayer(118, 72, cx, cy, cy + 72, (c) => {
      c.fillStyle = '#2d1a2460';
      c.beginPath();
      c.ellipse(59, 60, 48, 8, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#8f5934';
      c.fillRect(16, 18, 82, 32);
      c.strokeStyle = '#281628';
      c.lineWidth = 2;
      c.strokeRect(16, 18, 82, 32);
      c.fillStyle = '#4f3526';
      c.fillRect(28, 46, 14, 16);
      c.fillRect(72, 46, 14, 16);
    }),
  ];
  if (st.hazard.noodlesBurned) {
    items.push(
      makeLayer(76, 86, 1340, 390, 490, (c) => {
        c.fillStyle = '#332f38aa';
        c.beginPath();
        c.arc(38, 48, 22, 0, Math.PI * 2);
        c.arc(46, 28, 18, 0, Math.PI * 2);
        c.fill();
      }),
    );
  }
  return items;
}

export async function mountLastTablePlay(
  el,
  save,
  {
    persist = () => true,
    home = () => {},
    sound = () => {},
    settings = {},
    onReturnMorning = () => {},
  } = {},
) {
  await decodePlayAssets([
    'port',
    'deck-rescue',
    'shore-rescue',
    'counter-cast',
    'pier-cast',
    'crossing-cast',
    'river-cast',
    'village-cast',
  ]);

  const session = createLastTableSession(save.seed || 49, {
    hazardSteps: 1200,
  });
  let phase = 'port';
  let confirmAction = null;
  if (save.state?.voyage?.session) {
    try {
      session.restore(save.state.voyage.session);
      phase = save.state.voyage.phase || 'port';
      if (phase === 'hazard' && session.clock.inspect().mode !== 'hazard_live') {
        phase = session.getState().hazard.resolved ? 'epilogue' : 'brief';
      }
    } catch {
      phase = 'port';
    }
  }

  const host = document.createElement('div');
  host.className =
    'morning' +
    (settings.large ? ' day-large' : '') +
    (settings.contrast ? ' day-contrast' : '');
  host.dataset.mode = 'voyage';
  host.innerHTML = `
    <canvas class="day-canvas" aria-label="旧渡最后一桌场景"></canvas>
    <div class="day-location"></div>
    <div class="day-tools">
      <button type="button" class="day-save">存档</button>
      <button type="button" class="day-home">主菜单</button>
    </div>
    <div class="day-bottom">
      <div class="day-say" role="status"></div>
      <div class="day-controls"></div>
    </div>`;
  el.replaceChildren(host);

  const screen = host.querySelector('.day-canvas');
  const locEl = host.querySelector('.day-location');
  const sayEl = host.querySelector('.day-say');
  const controls = host.querySelector('.day-controls');
  const stage = createStage(screen, save);
  const listeners = new AbortController();
  const keys = new Set();
  const on = (target, type, fn) =>
    target.addEventListener(type, fn, { signal: listeners.signal });

  let ground = new Ground(maps.port.zones);
  let p = { x: 830, y: 635 };
  let facing = 'down';
  let foot = 0;
  let goal = [];
  let closed = false;
  let frameId = 0;
  let acc = 0;
  let paused = false;

  function syncSave(active = true) {
    save.state.voyage = {
      active,
      phase,
      session: session.snapshot(),
    };
    return persist();
  }

  function say(line) {
    sayEl.textContent = line || '';
    sayEl.hidden = !line;
  }

  function setButtons(items) {
    controls.replaceChildren(
      ...items.map(([css, label, handler]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'day-' + css;
        b.textContent = label;
        b.onclick = () => {
          sound('click');
          handler();
        };
        return b;
      }),
    );
  }

  function updateHeader() {
    const st = session.getState();
    if (phase === 'port') {
      locEl.textContent = `申初灶口 · 余${st.remainingKe}刻`;
    } else if (phase === 'brief') {
      locEl.textContent = st.boarded ? '船头 · 险情将至' : '卸货口 · 险情将至';
    } else if (phase === 'hazard') {
      const secs = Math.ceil(st.hazard.remainingSteps / 60);
      locEl.textContent = (st.boarded ? '船头救险' : '留岸救险') + ` · ${secs}秒`;
    } else {
      locEl.textContent = st.boarded ? '归鸿甲板 · 水落' : '旧渡岸上 · 水落';
    }
  }

  function applyScene(keepPos = false) {
    const st = session.getState();
    if (phase === 'port') {
      ground = new Ground(maps.port.zones);
      if (!keepPos) p = { x: 830, y: 635 };
      stage.set(
        {
          map: 'port',
          x: p.x,
          y: p.y,
          npc: [590, 560, 0],
          exit: [1220, 515],
        },
        true,
      );
      stage.setCustomLayers(buildPortLayers(st));
    } else if (st.boarded) {
      ground = new Ground(maps['deck-rescue'].zones);
      if (!keepPos) p = { x: 830, y: 590 };
      stage.set(
        {
          map: 'deck-rescue',
          x: p.x,
          y: p.y,
          npc: [1010, 520, 6],
          exit: [835, 360],
        },
        true,
      );
      stage.setCustomLayers(buildHazardLayers(st));
    } else {
      ground = new Ground(maps['shore-rescue'].zones);
      if (!keepPos) p = { x: 830, y: 685 };
      stage.set(
        {
          map: 'shore-rescue',
          x: p.x,
          y: p.y,
          npc: [580, 640, 22],
          exit: [835, 550],
        },
        true,
      );
      stage.setCustomLayers(buildHazardLayers(st));
    }
    updateHeader();
  }

  function renderControls() {
    const st = session.getState();
    updateHeader();

    if (confirmAction) {
      say(confirmAction.note);
      setButtons([
        ['try', confirmAction.label, confirmAction.run],
        [
          'back',
          '取消',
          () => {
            confirmAction = null;
            renderControls();
          },
        ],
      ]);
      return;
    }

    if (phase === 'port') {
      const btns = [
        [
          'tab',
          '查船期',
          () => {
            session.readNotice();
            say('申初收板，看景问话不扣刻。');
          },
        ],
        [
          'tab',
          '问满仓',
          () => {
            session.askMancang();
            say('满仓守锅，短工账记在白印上。');
          },
        ],
      ];
      if (st.ticket && st.tablesCleared < 2) {
        btns.push([
          'interact',
          '帮送面',
          () => {
            confirmAction = {
              label: '定送面',
              note: '撤两桌送面耗四刻，仍赶得上船。',
              run: () => {
                confirmAction = null;
                session.helpRound();
                stage.setCustomLayers(buildPortLayers(session.getState()));
                say('撤完两桌，尚余四刻。');
                syncSave();
                renderControls();
              },
            };
            renderControls();
          },
        ]);
      }
      if (st.ticket) {
        btns.push([
          'path',
          '去退票',
          () => {
            confirmAction = {
              label: '定退票',
              note: '往返退票耗两刻，延期也不复原。',
              run: () => {
                confirmAction = null;
                session.refundTicket();
                say('票已退掉，余六刻在手。');
                syncSave();
                renderControls();
              },
            };
            renderControls();
          },
        ]);
        if (st.remainingKe >= 1) {
          btns.push([
            'try',
            '登跳板',
            () => {
              confirmAction = {
                label: '定登船',
                note: '走去跳板登船耗一刻。',
                run: () => {
                  confirmAction = null;
                  session.walkGangplank();
                  phase = 'brief';
                  applyScene(false);
                  syncSave();
                  renderControls();
                },
              };
              renderControls();
            },
          ]);
        }
      } else {
        btns.push(
          [
            'interact',
            '守夜灶',
            () => {
              session.tendStoveUntilDusk();
              phase = 'brief';
              applyScene(false);
              syncSave();
              renderControls();
            },
          ],
          [
            'path',
            '目送船',
            () => {
              session.watchDeparture();
              phase = 'brief';
              applyScene(false);
              syncSave();
              renderControls();
            },
          ],
        );
      }
      if (!sayEl.textContent) say('申初收板，余八刻可先查再定。');
      setButtons(btns);
      return;
    }

    if (phase === 'brief') {
      say(
        st.boarded
          ? '断瀑浪急见落水鞋，开始后计时二十秒。'
          : '江水托舟板车堵路，开始后计时二十秒。',
      );
      setButtons([
        [
          'try',
          '开始应对',
          () => {
            session.enterHazardBrief();
            session.beginHazard();
            phase = 'hazard';
            paused = false;
            syncSave();
            renderControls();
          },
        ],
      ]);
      return;
    }

    if (phase === 'hazard') {
      const btns = [];
      if (st.boarded) {
        if (st.hazard.lampHolder === 'none') {
          btns.push([
            'interact',
            '接手灯',
            () => {
              session.takeLamp();
              stage.setCustomLayers(buildHazardLayers(session.getState()));
              renderControls();
            },
          ]);
        } else if (st.hazard.lampHolder === 'player') {
          if (!st.hazard.lampRaised) {
            btns.push([
              'interact',
              '举高灯',
              () => {
                session.raiseLamp();
                stage.setCustomLayers(buildHazardLayers(session.getState()));
                say('水下浮起气泡回应灯影。');
                renderControls();
              },
            ]);
          }
          btns.push([
            'try',
            '交船伙',
            () => {
              session.handLampToCrew();
              stage.setCustomLayers(buildHazardLayers(session.getState()));
              say('船伙接灯，你腾出了双手。');
              renderControls();
            },
          ]);
        }
        if (!st.hazard.shoePicked) {
          btns.push([
            'path',
            '拾布鞋',
            () => {
              const res = session.pickShoe();
              if (!res.accepted) {
                say('手里还举着灯，先交船伙。');
              } else {
                stage.setCustomLayers(buildHazardLayers(session.getState()));
                say('捞起落水布鞋。');
              }
              renderControls();
            },
          ]);
        }
      } else {
        if (st.stoveKeeper === 'player') {
          btns.push([
            'tab',
            '先交锅',
            () => {
              session.handoverStove('helper');
              say('帮工接勺看火，你能离灶了。');
              renderControls();
            },
          ]);
        }
        if (!st.hazard.cartCleared) {
          btns.push(
            [
              'interact',
              '请挪车',
              () => {
                session.askWorkerMoveCart();
                stage.setCustomLayers(buildHazardLayers(session.getState()));
                say('短工挪开板车，栈桥通畅。');
                renderControls();
              },
            ],
            [
              'try',
              '亲挪车',
              () => {
                const res = session.playerMoveCart();
                stage.setCustomLayers(buildHazardLayers(session.getState()));
                say(
                  res.noodlesBurned
                    ? '板车挪开，灶上无人，面糊了。'
                    : '板车挪开，栈桥通畅面未糊。',
                );
                renderControls();
              },
            ],
          );
        }
      }
      btns.push(
        [
          'tab',
          paused ? '继续' : '暂停',
          () => {
            if (paused) {
              session.clock.resume();
              paused = false;
            } else {
              session.clock.pause();
              paused = true;
            }
            renderControls();
          },
        ],
        [
          'back',
          '收险情',
          () => {
            session.finishHazard();
            phase = 'epilogue';
            paused = false;
            syncSave();
            renderControls();
          },
        ],
      );
      setButtons(btns);
      return;
    }

    // phase === 'epilogue'
    const btns = [];
    if (st.boarded && st.hazard.shoePicked && !st.records.grassDragonOrigin) {
      btns.push([
        'interact',
        '编草蛟',
        () => {
          session.weaveGrassDragon();
          say('编成草蛟，错话与编法同源。');
          syncSave();
          renderControls();
        },
      ]);
    }
    if (!st.boarded) {
      if (!st.records.nightFerryQuote) {
        btns.push([
          'tab',
          '问夜渡',
          () => {
            session.takeNightFerryQuote();
            say('记下夜渡报价，备后续航程。');
            syncSave();
            renderControls();
          },
        ]);
      }
      if (!st.records.learnedSubmergedSteps) {
        btns.push([
          'interact',
          '认石阶',
          () => {
            session.learnSubmergedSteps();
            say('记下水下石阶，重访可指泊位。');
            syncSave();
            renderControls();
          },
        ]);
      }
      if (!st.records.heardFromAlan) {
        btns.push([
          'tab',
          '听旧事',
          () => {
            session.hearAlanStory();
            say('听阿澜讲那晚，记听说非亲历。');
            syncSave();
            renderControls();
          },
        ]);
      }
    }
    btns.push(
      [
        'try',
        '看重访',
        () => {
          const rev = session.projectRevisit();
          const line = rev.canJokeAboutGrassDragon
            ? '三十年后：草蛟认人，仅计一证。'
            : rev.canPointSubmergedBerth
              ? '三十年后：可凭石阶指认泊位。'
              : rev.heardFromAlanOnly
                ? '三十年后：只知听说，非亲历。'
                : '三十年后：各走一路，旧事渐远。';
          say(line);
        },
      ],
      [
        'back',
        '回清晨',
        () => {
          syncSave(false);
          cleanup();
          onReturnMorning();
        },
      ],
    );
    if (!sayEl.textContent) say('水落风平，可记尾声或看重访。');
    setButtons(btns);
  }

  let prev = performance.now();
  function tick(now) {
    if (closed) return;
    const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000));
    prev = now;

    if (phase === 'hazard' && !paused) {
      acc += dt;
      const steps = Math.floor(acc * 60);
      if (steps > 0) {
        acc -= steps / 60;
        session.advanceHazard(steps);
        updateHeader();
        if (session.getState().hazard.resolved) {
          session.finishHazard();
          phase = 'epilogue';
          stage.setCustomLayers(buildHazardLayers(session.getState()));
          syncSave();
          renderControls();
        }
      }
    }

    let vx = 0,
      vy = 0;
    for (const k of keys) {
      vx += moveKeys[k][0];
      vy += moveKeys[k][1];
    }
    if (vx || vy) {
      goal = [];
    } else if (goal.length) {
      vx = goal[0].x - p.x;
      vy = goal[0].y - p.y;
    }
    const dist = Math.hypot(vx, vy);
    let moving = false;
    if (dist > 0) {
      const pace = 260 * dt;
      const next =
        goal.length && dist <= pace
          ? goal.shift()
          : { x: p.x + (vx * pace) / dist, y: p.y + (vy * pace) / dist };
      if (ground.at(next)) {
        p = next;
        moving = true;
        facing =
          Math.abs(vx) > Math.abs(vy) * 1.5
            ? vx > 0
              ? 'right'
              : 'left'
            : vy > 0
              ? 'down'
              : 'up';
        foot = (foot + (Math.min(dist, pace) / 115) * Math.PI * 2) % (Math.PI * 2);
      }
    }
    stage.render(p, moving ? foot : 0, facing, 0);
    frameId = requestAnimationFrame(tick);
  }

  on(screen, 'pointerdown', (e) => {
    if (e.button !== 0 || !e.isPrimary) return;
    const r = screen.getBoundingClientRect();
    const [x, y] = stage.unproject(e.clientX - r.left, e.clientY - r.top);
    goal = ground.route(p, { x, y });
  });
  on(window, 'keydown', (e) => {
    if (moveKeys[e.code]) {
      keys.add(e.code);
      e.preventDefault();
    } else if (e.code === 'Escape' && confirmAction) {
      confirmAction = null;
      renderControls();
    }
  });
  on(window, 'keyup', (e) => keys.delete(e.code));
  on(window, 'blur', () => {
    keys.clear();
    if (phase === 'hazard' && !paused) {
      session.clock.pause();
      paused = true;
      renderControls();
    }
  });
  on(host.querySelector('.day-save'), 'click', () => {
    if (syncSave(true)) say('存好了。');
  });
  on(host.querySelector('.day-home'), 'click', () => {
    if (syncSave(true)) {
      cleanup();
      home();
    }
  });

  applyScene(false);
  renderControls();
  syncSave(true);
  frameId = requestAnimationFrame(tick);

  function cleanup() {
    closed = true;
    cancelAnimationFrame(frameId);
    listeners.abort();
    stage.destroy();
    host.remove();
  }
  return cleanup;
}
