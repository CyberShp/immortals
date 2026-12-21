import { Ground, clamp, smooth } from './ground.js';
import { Bridge } from './bridge.js';
import { Hud } from './hud.js';
import { locomotion } from './motion.js';

const pt = (x, y) => ({ x, y });
const distance = (p, q) => Math.hypot(q.x - p.x, q.y - p.y);
const locations = [
  'gate',
  'room',
  'rack',
  'stone',
  'river',
  'south',
  'view',
  'east',
];
const dirs = [
  'KeyA',
  'KeyW',
  'KeyD',
  'KeyS',
  'ArrowLeft',
  'ArrowUp',
  'ArrowRight',
  'ArrowDown',
];
const interactKeys = ['KeyE', 'Space', 'Enter', 'NumpadEnter'];

export class Game {
  constructor(data, sound) {
    Object.assign(this, {
      place: 'village',
      pos: pt(970, 628),
      cam: pt(0, 0),
      face: pt(1, 0),
      phase: 0,
      clock: 0,
      walking: false,
      porter_pos: pt(577, 578),
      porter_face: -1,
      porter_phase: 0.13,
      porter_walking: true,
      rest: 0.82,
      bridge_t: 0.06,
      bridge_face: 1,
      bridge_phase: 0,
      bridge_time: 0,
      bridge_goal: -1,
      task: 0,
      cue: '',
      cue_time: 0,
      dialog: '',
      line: '',
      panel: '',
      toast: '',
      toast_timeout: 0,
      hud_visible: true,
      sound_on: true,
      meal_left: true,
      packed_bag: false,
      rising: 0,
      RISE_SECONDS: 0.43,
      keys: new Set(),
      waypoints: [],
      arrival: null,
      meeting_porter: false,
      fade: 0,
      transition: 0.235,
      sound,
    });
    this.sites = Object.fromEntries(
      Object.entries({
        ...data.sites,
        portalIn: data.portalIn,
        portalBack: data.portalBack,
      }).map(([k, v]) => [k, pt(...v)]),
    );
    this.outside = new Ground(data.worldMap);
    this.inside = new Ground(data.roomMap);
    this.bridge = new Bridge();
    this.hud = new Hud();
  }
  nav() {
    return this.place === 'room' ? this.inside : this.outside;
  }
  ground_name() {
    if (this.place === 'bridge') return '悬桥';
    const type = this.nav().at(this.pos);
    const { x, y } = this.pos;
    return (
      ['', '', '门阶', '前院', '石桥', '山阶', '堂内'][type] ||
      (y < -430
        ? '山径'
        : y < -60
          ? '屋后'
          : x > 1580
            ? '东巷'
            : x < 401
              ? '枫下'
              : y > 880
                ? '村口'
                : y < 500 && x < 1044
                  ? '水车'
                  : '铺前')
    );
  }
  stairProgress(n) {
    const y = this.pos.y;
    return n === 2
      ? 5 * clamp((476 - y) / 94, 0, 1)
      : 14 * clamp((251 - (y * 0.532 + 368)) / 153, 0, 1);
  }
  tread(t) {
    return Math.floor(t) + smooth(((t % 1) - 0.31) * 2.6);
  }
  offset_y() {
    const n = this.nav().at(this.pos);
    if (n !== 2 && n !== 5) return 0;
    const t = this.stairProgress(n);
    return (n === 2 ? 9 : 10) * (t - this.tread(t));
  }
  elevation() {
    if (this.place === 'bridge') return 0;
    const n = this.nav().at(this.pos);
    if (n === 2 || n === 5)
      return (n === 2 ? 9 : 10) * this.tread(this.stairProgress(n));
    if (n === 3 || n === 6) return 45;
    if (n === 4) return 39 * clamp(1 - ((this.pos.x - 595) / 202) ** 2, 0, 1);
    return this.pos.y < -430 ? 140 : 0;
  }
  update_camera(dt, instant = false) {
    const dest =
      this.place !== 'village'
        ? pt(0, 0)
        : pt(
            clamp((this.pos.x - 970) * 1.145, -133, 1015),
            clamp((this.pos.y - 628) * 0.87, -692, 339),
          );
    const f = instant ? 1 : 1 - Math.exp(-7 * dt);
    this.cam.x += (dest.x - this.cam.x) * f;
    this.cam.y += (dest.y - this.cam.y) * f;
  }
  deck_y(x) {
    return 604 - 38 * Math.max(0, 1 - ((x - 596) / 199) ** 2);
  }
  draw_cursor(r) {
    if (
      !this.hud_visible ||
      !this.waypoints.length ||
      this.dialog ||
      this.panel
    )
      return;
    const p = this.waypoints.at(-1);
    const x = p.x,
      y = p.y - 3,
      pts = [
        [x, y - 11],
        [x + 20, y],
        [x, y + 11],
        [x - 20, y],
        [x, y - 11],
      ];
    for (const w of [6, 3])
      for (let i = 1; i < pts.length; i++)
        r.line(...pts[i - 1], ...pts[i], w === 6 ? '49301c' : 'fff0a5', w);
    r.rect(x - 4, y - 3, 8, 6, 'ffcf47');
  }
  notice(text) {
    this.toast = text;
    this.toast_timeout = this.clock + 2.35;
  }
  say(name, line, cue = '') {
    this.stop();
    this.keys.clear();
    Object.assign(this, { dialog: name, line, cue, cue_time: 0 });
    this.sound.trigger('chime', 0.34);
  }
  close_dialog() {
    if (this.cue === 'hero.leave') this.packed_bag = true;
    if (this.cue === 'hero.eat') {
      if (this.cue_time >= 0.48) this.rising = this.RISE_SECONDS;
      this.notice('出前门向阿婆辞行，或沿村南小路去悬桥');
    }
    this.dialog = this.line = this.cue = '';
    this.cue_time = 0;
  }
  open_panel(id) {
    this.panel = id;
    this.keys.clear();
  }
  toggle_sound() {
    this.sound_on = !this.sound_on;
    this.sound.enable(this.sound_on);
    this.notice(this.sound_on ? '声音开启' : '已静音');
  }
  stop() {
    this.waypoints = [];
    this.meeting_porter = false;
    this.walking = false;
    this.bridge_goal = -1;
    this.arrival = null;
  }
  finish_walk() {
    const done = this.arrival;
    this.stop();
    done?.();
  }
  walk_to(p, done = null) {
    this.stop();
    this.waypoints = this.nav().route(this.pos, p);
    if (!this.waypoints.length) {
      this.notice('沿石板路走吧');
      return;
    }
    this.arrival = done;
  }
  change_location(place, p, face) {
    this.stop();
    Object.assign(this, {
      place,
      pos: { ...p },
      face,
      rising: 0,
      fade: this.transition,
      toast: '',
    });
    if (place === 'bridge') {
      this.bridge.reset_traffic();
      Object.assign(this, {
        bridge_t: 0.06,
        bridge_time: 0,
        bridge_face: 1,
        bridge_phase: 0,
      });
      this.notice('沿吊桥走走，往左可回村');
    }
    this.update_camera(0, true);
  }
  enter(front, next = '') {
    this.change_location(
      'room',
      front ? pt(835, 832) : pt(845, 378),
      pt(0, front ? -1 : 1),
    );
    if (next) this.route(next);
  }
  leave(front, next = '') {
    this.change_location(
      'village',
      front ? this.sites.portalIn : this.sites.portalBack,
      pt(0, front ? 1 : -1),
    );
    if (next) this.route(next);
  }
  to_bridge() {
    this.change_location('bridge', pt(0, 0), pt(0, 1));
  }
  return_home(next = '') {
    this.change_location('village', pt(973, 1034), pt(0, -1));
    if (next && next !== 'return') this.route(next);
  }
  route(id) {
    if (this.panel) this.open_panel('');
    if (this.dialog) return;
    this.stop();
    const s = this.sites,
      p = this.pos;
    if (this.place === 'bridge') {
      if (id === 'south') return;
      const away = id === 'view';
      this.bridge_goal = away ? 1 : 0;
      this.arrival = away ? () => this.look_out() : () => this.return_home(id);
      return;
    }
    if (this.place === 'room') {
      if (id === 'entry' || id === 'room') return this.walk_to(s.room);
      if (id === 'counter') return this.walk_to(s.counter, () => this.look());
      if (id === 'lunch') return this.walk_to(s.lunch, () => this.meal());
      const back = ['back', 'rack', 'pick', 'view', 'east', 'rear'].includes(
        id,
      );
      const next = ['front', 'back'].includes(id) ? '' : id;
      return this.walk_to(back ? s.fromBack : s.fromFront, () =>
        this.leave(!back, next),
      );
    }
    if (['entry', 'room', 'lunch', 'counter'].includes(id)) {
      const back = p.y < -70 || (p.x > 1680 && p.y < 150);
      return this.walk_to(back ? s.rear : s.entry, () =>
        this.enter(!back, id === 'entry' ? '' : id),
      );
    }
    switch (id) {
      case 'front':
      case 'back':
        return this.walk_to(id === 'front' ? s.entry : s.rear, () =>
          this.enter(id === 'front'),
        );
      case 'porter': {
        if (distance(p, this.porter_pos) < 124) return this.talk_porter();
        const x = this.porter_pos.x + (p.x > this.porter_pos.x ? 89 : -89);
        this.walk_to(pt(x, this.deck_y(x)), () => this.talk_porter());
        this.meeting_porter = this.waypoints.length > 0;
        return;
      }
      case 'pick':
        return this.walk_to(s.rack, () => this.pick());
      case 'chef':
        return this.walk_to(s.chef, () => this.talk_granny());
      case 'south':
        return this.walk_to(s.south, () => this.to_bridge());
      default:
        if (s[id]) this.walk_to(s[id]);
    }
  }
  nearby() {
    const p = this.pos,
      { x, y } = p,
      s = this.sites;
    if (this.place === 'room') {
      if (y < 433 && Math.abs(x - 845) < 121) return 'back';
      if (y > 732 && Math.abs(x - 832) < 134) return 'front';
      return x > 1065 && y < 537 ? 'counter' : 'lunch';
    }
    if (this.place === 'bridge')
      return this.bridge_t > 0.89 ? 'view' : 'return';
    if (distance(p, s.rack) < 138) return 'pick';
    if (distance(p, s.rear) < 110) return 'back';
    if (distance(p, s.entry) < 84) return 'front';
    if (distance(p, pt(1297, 293)) < 169 && y < 441) return 'chef';
    if (distance(p, this.porter_pos) < 145) return 'porter';
    if (y > 912) return 'south';
    if (distance(p, s.river) < 104) return 'river';
    if (y < -413) return 'view';
    return this.task === 1 ? 'pick' : 'chef';
  }
  interact() {
    const id = this.nearby(),
      p = this.pos;
    if (id === 'view') return this.look_out();
    if (id === 'river')
      return this.say(
        '竹水车',
        '水从竹槽落下，推着木轮慢慢转。\n阿婆说，隔着两条巷子也能听出今天的水势。',
      );
    if (id === 'return' && this.bridge_t < 0.09) return this.return_home();
    if (id === 'pick' && this.task >= 2 && distance(p, this.sites.rack) < 110)
      return this.pick();
    if (id === 'chef' && distance(p, this.sites.chef) < 25)
      return this.talk_granny();
    if (id === 'lunch' && [690, 983].some((x) => distance(p, pt(x, 636)) < 45))
      return this.meal();
    this.route(id);
  }
  go_task() {
    if (this.place === 'bridge') this.route('return');
    else if (this.task === 4 && !this.packed_bag) this.route('chef');
    else this.route(['chef', 'pick', 'chef', 'lunch', 'south'][this.task]);
  }
  look_out() {
    if (this.place === 'bridge')
      this.say(
        '悬桥尽头',
        '山下雾还没散。旧渡在那片云海的另一头。\n这段路先走到这里，向左折返就能回面铺。',
      );
    else this.say('山上', '这里能听见山泉从竹林里流下来的声音。');
  }
  talk_granny() {
    this.face = pt(0.89, -0.57);
    switch (this.task) {
      case 2:
        this.task = 3;
        return this.say(
          '阿婆',
          '正好，汤滚了。坐里头去，第一碗给你。\n下山还得走两天，别饿着肚子赶路。',
          'hero.give',
        );
      case 3:
        return this.say('阿婆', '趁热吃。吃完再去过桥。', 'hero.bow');
      case 4:
        return !this.packed_bag
          ? this.say(
              '阿婆',
              '这六文钱揣好。过吊桥的时候扶紧绳子。\n到了旧渡，记得捎个口信回来。',
              'hero.leave',
            )
          : this.say('阿婆', '路上慢些，走累了就找个地方歇歇脚。', 'hero.bow');
      default:
        this.task = 1;
        this.say(
          '阿婆',
          '帮我去屋后收一把细面，好不好？\n从挂面下面的门进去，穿过堂屋就到了。',
          'granny.dough',
        );
    }
  }
  talk_porter() {
    const len = distance(this.pos, this.porter_pos) || 1;
    this.face = pt(
      (this.porter_pos.x - this.pos.x) / len,
      (this.porter_pos.y - this.pos.y) / len,
    );
    this.say(
      '脚夫',
      '要赶去旧渡？过了这座石桥，往南走。\n再往下就是悬桥了。',
      'porter.point',
    );
  }
  pick() {
    this.face = pt(0, -1);
    if (this.task < 2) {
      this.task = 2;
      this.say(
        '晒面架',
        '细面晒得正好。你取下一把，用棉线扎好。\n沿右边石路绕过院墙，就能回到灶前。',
        'hero.pick',
      );
    } else this.say('晒面架', '竹竿上还挂着两把细面，风一吹，沙沙作响。');
  }
  meal() {
    if (this.task < 4) this.meal_left = this.pos.x < 837;
    this.face = pt(this.pos.x < 837 ? -1 : 1, 0);
    if (this.task === 3) {
      this.task = 4;
      this.say(
        '一碗新麦面',
        '热汤烫得人直吸气。碗底画着一只小小的麦穗。',
        'hero.eat',
      );
    } else
      this.say(
        '八仙桌',
        this.task === 4
          ? '汤喝完了，碗底露出一只小麦穗。'
          : '筷子笼摆在桌边，汤里漂着几星葱花。',
      );
  }
  look() {
    this.face = pt(0, -1);
    this.say(
      '面案',
      '一团醒好的面，旁边搁着擀面杖。\n这块案板从你小时候就一直用到现在。',
    );
  }
  tick(dt) {
    this.clock += dt;
    this.fade = Math.max(0, this.fade - dt);
    if (this.toast_timeout <= this.clock) this.toast = '';
    if (this.place === 'bridge') {
      this.bridge_time += dt;
      this.bridge.traffic(this, dt);
    }
    if (!this.dialog && !this.panel) {
      locomotion(this, dt);
      this.rising = this.walking ? 0 : Math.max(0, this.rising - dt);
    } else {
      if (this.dialog) this.cue_time += dt;
      this.walking = this.porter_walking = false;
    }
    this.update_camera(dt);
    this.sound.mix_world(dt, this.place, this.pos);
  }
  click(point) {
    if (this.hud.clicked(this, point)) return;
    if (this.dialog) return this.close_dialog();
    if (this.panel) return this.open_panel('');
    const x = point.x + this.cam.x,
      y = point.y + this.cam.y;
    const hit = (a, b, w, h) => x >= a && x < a + w && y >= b && y < b + h;
    if (this.place === 'bridge') {
      this.stop();
      this.bridge_goal = this.bridge.aim(x);
      if (this.bridge_goal < 0.015) {
        this.bridge_goal = 0;
        this.arrival = () => this.return_home();
      }
    } else if (this.place === 'room') {
      if (hit(715, 0, 228, 347)) this.route('back');
      else if (hit(701, 799, 277, 142)) this.route('front');
      else if (x > 1060 && y < 412) this.route('counter');
      else if (hit(260, 471, 302, 146))
        this.walk_to(pt(690, 636), () => this.meal());
      else if (hit(1138, 471, 298, 146))
        this.walk_to(pt(983, 636), () => this.meal());
      else this.walk_to(pt(x, y));
    } else if (hit(1081, 118, 105, 177)) this.route('front');
    else if (hit(1230, 142, 183, 161)) this.route('chef');
    else if (hit(this.porter_pos.x - 51, this.porter_pos.y - 130, 102, 140))
      this.route('porter');
    else if (hit(1599, -348, 205, 196)) this.route('pick');
    else if (hit(1070, -109, 124, 83)) this.route('back');
    else if (y > 1090 && Math.abs(x - 970) < 160) this.route('south');
    else this.walk_to(pt(x, y));
  }
  key(code, pressed) {
    if (!pressed) {
      this.keys.delete(code);
      return;
    }
    if (code === 'KeyH') {
      this.hud_visible = !this.hud_visible;
      return;
    }
    if (this.dialog) {
      if (interactKeys.includes(code) || code === 'Escape') this.close_dialog();
      return;
    }
    const panel = { Tab: 'map', KeyM: 'map', KeyJ: 'book', KeyB: 'bag' }[code];
    if (panel) return this.open_panel(panel === this.panel ? '' : panel);
    if (code === 'Escape') {
      this.open_panel('');
      this.stop();
      return;
    }
    if (/^Digit[1-8]$/.test(code))
      return this.route(locations[Number(code.at(-1)) - 1]);
    if (code === 'KeyT') return this.toggle_sound();
    if (this.panel) return;
    if (interactKeys.includes(code)) this.interact();
    if (code.startsWith('Shift') || dirs.includes(code)) {
      this.keys.add(code);
      if (dirs.includes(code)) this.stop();
    }
  }
}
