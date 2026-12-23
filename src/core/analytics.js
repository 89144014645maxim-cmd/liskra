// Anonymous play statistics: where players stop, which levels they lose, what they use.
// Nothing personal is collected. Everything is counted on the device, and also sent to
// Yandex Metrica when the page sets window.LISKRA_METRICA to a counter number.
const KEY = 'liskra-stats-v1';
const today = () => new Date().toLocaleDateString('en-CA');
const fresh = () => ({ first: today(), days: [], sessions: 0, seconds: 0, steps: {}, levels: {}, events: {}, open: null });

let data = fresh();
let counter = 0, run = null, lost = null, unsaved = 0;

function write() {
  unsaved = 0;
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* private mode */ }
}

function loadMetrica(id) {
  window.ym = window.ym || function ym(...args) { (window.ym.a = window.ym.a || []).push(args); };
  window.ym.l = Date.now();
  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://mc.yandex.ru/metrika/tag.js';
  document.head.appendChild(script);
  // No session replay or click maps: only the goals sent below.
  window.ym(id, 'init', { clickmap: false, trackLinks: false, webvisor: false, accurateTrackBounce: true });
}

const level = (id) => (data.levels[id] ||= { starts: 0, wins: 0, loses: 0, quits: 0, closed: 0 });

export const analytics = {
  init() {
    try { Object.assign(data, JSON.parse(localStorage.getItem(KEY))); } catch { /* start clean */ }
    counter = Number(window.LISKRA_METRICA) || 0;
    if (counter) loadMetrica(counter);
    data.sessions++;
    const day = today();
    if (!data.days.includes(day)) data.days = [...data.days, day].slice(-60);
    // The game was closed in the middle of a level last time.
    if (data.open) {
      level(data.open.level).closed++;
      this.track('closed_in_battle', data.open);
      data.open = null;
    }
    const age = Math.round((Date.parse(day) - Date.parse(data.first)) / 864e5);
    this.track('session', { day: age });
    this.step('loaded');
    if (age === 1) this.step('day1');
    if (age >= 7) this.step('day7');
    write();
  },

  track(name, params = {}) {
    data.events[name] = (data.events[name] || 0) + 1;
    if (counter) window.ym(counter, 'reachGoal', name, params);
    write();
  },

  // A funnel step, counted once per player with the playtime at which it was reached.
  step(name) {
    if (name in data.steps) return;
    data.steps[name] = Math.round(data.seconds);
    if (counter) window.ym(counter, 'reachGoal', `step_${name}`);
    write();
  },

  levelStart(id, number) {
    run = { level: id, number, wave: 1 };
    lost = null;
    data.open = { level: id, wave: 1 };
    level(id).starts++;
    this.track('level_start', { level: id });
  },

  wave(n) {
    if (!run) return;
    run.wave = n;
    data.open = { level: run.level, wave: n };
    write();
  },

  _end(field, event, params) {
    if (!run) return null;
    const ended = run;
    run = null;
    data.open = null;
    level(ended.level)[field]++;
    this.track(event, { level: ended.level, wave: ended.wave, ...params });
    return ended;
  },

  levelWin(stars) {
    const ended = this._end('wins', 'level_win', { stars });
    if (ended?.number) this.step(`win_${String(ended.number).padStart(2, '0')}`);
  },
  levelLose() { lost = this._end('loses', 'level_lose') || lost; },
  levelQuit() { this._end('quits', 'level_quit'); },

  // The player paid with an ad to keep going after a defeat.
  levelResume() {
    if (!lost) return;
    run = lost;
    data.open = { level: run.level, wave: run.wave };
    this.track('revive', { level: run.level });
  },

  hide(screen) { this.track('hide', { screen, level: run?.level || '' }); },

  // Playtime, saved every few seconds.
  tick(dt) {
    data.seconds += dt;
    unsaved += dt;
    if (unsaved > 5) write();
  },

  report: () => data,

  reset() {
    data = fresh();
    run = lost = null;
    write();
  },
};
