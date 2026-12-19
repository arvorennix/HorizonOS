import { icon, escapeHTML, pad2, uid } from '../shared.js';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const CITIES = [
  { name: 'Cupertino', zone: 'America/Los_Angeles' },
  { name: 'New York', zone: 'America/New_York' },
  { name: 'London', zone: 'Europe/London' },
  { name: 'Paris', zone: 'Europe/Paris' },
  { name: 'Tokyo', zone: 'Asia/Tokyo' },
  { name: 'Sydney', zone: 'Australia/Sydney' },
];
const LABELS = ['Wake up', 'Work', 'Medicine', 'Call', 'Workout', 'Read'];
const TIMER_PRESETS = [1, 3, 5, 10, 15, 30];

const TABS = [
  { id: 'clock', label: 'Clock', icon: 'clock' },
  { id: 'alarms', label: 'Alarms', icon: 'bell' },
  { id: 'timer', label: 'Timer', icon: 'timer' },
  { id: 'stopwatch', label: 'Stopwatch', icon: 'speed' },
  { id: 'world', label: 'World', icon: 'globe' },
];

function stopwatchParts(ms) {
  const total = Math.max(0, Math.floor(ms));
  return {
    h: Math.floor(total / 3600000),
    m: Math.floor((total % 3600000) / 60000),
    s: Math.floor((total % 60000) / 1000),
    cs: Math.floor((total % 1000) / 10),
  };
}

/** HH:MM:SS clock readout for the stopwatch. */
function fmtStopwatchMain(ms) {
  const p = stopwatchParts(ms);
  return `${pad2(p.h)}:${pad2(p.m)}:${pad2(p.s)}`;
}

function fmtStopwatch(ms) {
  const p = stopwatchParts(ms);
  return `${pad2(p.h)}:${pad2(p.m)}:${pad2(p.s)}.${pad2(p.cs)}`;
}

function fmtCountdown(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad2(m)}:${pad2(s)}` : `${pad2(m)}:${pad2(s)}`;
}

function fmtAlarm12(time24) {
  const [h, m] = String(time24 || '07:00').split(':').map(Number);
  const hh = Number.isFinite(h) ? h : 7;
  return { h: hh % 12 || 12, m: Number.isFinite(m) ? m : 0, ampm: hh >= 12 ? 'PM' : 'AM' };
}

function alarmLabel(a) {
  const days = Array.isArray(a.days) ? [...a.days].sort((x, y) => x - y) : [];
  if (!days.length) return 'Once';
  if (days.length === 7) return 'Every day';
  const workdays = [1, 2, 3, 4, 5];
  if (days.length === 5 && workdays.every((d) => days.includes(d))) return 'Weekdays';
  if (days.length === 2 && days.includes(0) && days.includes(6)) return 'Weekends';
  return days.map((d) => WEEKDAYS[d].slice(0, 3)).join(', ');
}

function sanitizeAlarms(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((a) => a && typeof a === 'object' && /^([01]\d|2[0-3]):[0-5]\d$/.test(String(a.time || '')))
    .map((a, i) => ({
      id: String(a.id || `alarm-${i}`),
      time: String(a.time),
      label: String(a.label || 'Alarm').slice(0, 40),
      days: Array.isArray(a.days) ? [...new Set(a.days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))] : [],
      enabled: a.enabled !== false,
      snoozeUntil: Number(a.snoozeUntil) || 0,
      createdAt: Number(a.createdAt) || 0,
      lastFired: typeof a.lastFired === 'string' ? a.lastFired : '',
    }));
}

/** Keep a rotating hand moving forward continuously; never spin back over 360°. */
function makeHandTracker() {
  const state = { sec: null, min: null, hour: null };
  return (name, target) => {
    const last = state[name];
    let angle = target;
    if (last !== null) {
      while (angle - last > 180) angle -= 360;
      while (angle - last < -180) angle += 360;
    }
    state[name] = angle;
    return angle;
  };
}

export default {
  id: 'clock',
  name: 'Clock',
  blurb: 'Clock, alarms, timers',
  accent: '#ff9f0a',
  mount(root, ctx) {
    const state = ctx.state;
    state.alarms = sanitizeAlarms(state.alarms);
    if (!Array.isArray(state.timers)) state.timers = [];
    if (!state.timers.length && (state.timer?.running || state.timer?.remainingMs > 0)) {
      state.timers.push({
        id: uid('timer'), label: state.timer.label || 'Timer', running: !!state.timer.running,
        endsAt: Number(state.timer.endsAt) || 0, remainingMs: Math.max(0, Number(state.timer.remainingMs) || 0),
        totalMs: Math.max(0, Number(state.timer.totalMs) || 0), done: false,
      });
    }
    state.timer = state.timer && typeof state.timer === 'object' ? state.timer : { endsAt: 0, remainingMs: 0, running: false, totalMs: 0, label: 'Timer' };

    const initialTab = ctx.appOptions?.tab;
    let tab = TABS.some((t) => t.id === initialTab) ? initialTab : 'clock';
    let stopRunning = false;
    let stopElapsed = 0;
    let stopStart = 0;
    let lapBase = 0; // elapsed time at the previous lap, so each lap shows its own split
    let laps = [];
    let tickTimer = 0;
    let saveTimer = 0;
    let stopRaf = 0;
    let picker = null; // { id, hour12, minute, period, days:Set, label }
    let timerDraft = { minutes: 5, seconds: 0 };
    let clockHands = makeHandTracker();
    let stopHands = makeHandTracker();
    const stopCache = { main: '', cs: '' };

    const runningTimers = () => state.timers.filter((t) => t && t.running && Number(t.endsAt) > 0).sort((a, b) => a.endsAt - b.endsAt);
    const timerLeft = (t) => Math.max(0, t.running ? t.endsAt - Date.now() : Number(t.remainingMs) || 0);
    const numTimers = () => state.timers.length;
    const activeAlarms = () => state.alarms.filter((a) => a.enabled).length;

    const currentElapsed = () => stopElapsed + (stopRunning ? performance.now() - stopStart : 0);

    const persistSoon = () => {
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(() => ctx.host.persist(), 300);
    };

    /* ------------------------------------------------------------- picker */

    const pickerHost = () => root.querySelector('#clk-picker-host');

    const pickerHTML = () => {
      if (!picker) return '';
      const p = picker;
      const custom = p.label || '';
      return `
        <div class="clk-picker" role="dialog" aria-modal="true" aria-label="${p.id ? 'Edit alarm' : 'New alarm'}">
          <div class="clk-picker__card app-card">
            <div class="clk-picker__head">
              <span class="app-eyebrow">${icon('bell', 13)} ${p.id ? 'Edit alarm' : 'New alarm'}</span>
              <strong>Set a time</strong>
            </div>
            <div class="clk-picker__time" aria-live="polite">
              <div class="clk-stepper">
                <button class="clk-step ripple-host" type="button" data-clk-step="hour" data-dir="1" aria-label="Hour up">${icon('plus', 16)}</button>
                <strong data-clk-pick="hour">${pad2(p.hour12)}</strong>
                <button class="clk-step ripple-host" type="button" data-clk-step="hour" data-dir="-1" aria-label="Hour down">${icon('minus', 16)}</button>
              </div>
              <span class="clk-picker__colon">:</span>
              <div class="clk-stepper">
                <button class="clk-step ripple-host" type="button" data-clk-step="minute" data-dir="1" aria-label="Minute up">${icon('plus', 16)}</button>
                <strong data-clk-pick="minute">${pad2(p.minute)}</strong>
                <button class="clk-step ripple-host" type="button" data-clk-step="minute" data-dir="-1" aria-label="Minute down">${icon('minus', 16)}</button>
              </div>
              <div class="clk-picker__ampm" role="group" aria-label="AM or PM">
                <button class="ripple-host${p.period === 'AM' ? ' is-on' : ''}" type="button" data-clk-period="AM" aria-pressed="${p.period === 'AM'}">AM</button>
                <button class="ripple-host${p.period === 'PM' ? ' is-on' : ''}" type="button" data-clk-period="PM" aria-pressed="${p.period === 'PM'}">PM</button>
              </div>
            </div>
            <div class="clk-picker__section">
              <span class="clk-picker__label">Repeat</span>
              <div class="clk-days" role="group" aria-label="Repeat days">
                ${DAY_LETTERS.map((d, i) => `<button class="clk-day ripple-host${p.days.has(i) ? ' is-on' : ''}" type="button" data-clk-day="${i}" aria-pressed="${p.days.has(i)}" aria-label="${WEEKDAYS[i]}">${d}</button>`).join('')}
              </div>
            </div>
            <div class="clk-picker__section">
              <span class="clk-picker__label">Label</span>
              <input class="clk-label-input" type="text" maxlength="32" autocomplete="off" spellcheck="false" placeholder="Alarm (or type your own label)" aria-label="Alarm label" data-clk-label-input value="${escapeHTML(custom)}">
              <div class="clk-labels">
                ${LABELS.map((l) => `<button class="clk-label ripple-host${p.label === l ? ' is-on' : ''}" type="button" data-clk-label="${escapeHTML(l)}" aria-pressed="${p.label === l}">${escapeHTML(l)}</button>`).join('')}
              </div>
            </div>
            <div class="clk-picker__actions">
              <button class="clk-btn clk-btn--text ripple-host" type="button" data-clk-picker-cancel>Cancel</button>
              <button class="clk-btn clk-btn--filled ripple-host" type="button" data-clk-picker-save>${icon('check', 16)} Save alarm</button>
            </div>
          </div>
        </div>`;
    };

    const openPicker = (config) => {
      picker = config;
      let host = pickerHost();
      if (!host) {
        host = document.createElement('div');
        host.id = 'clk-picker-host';
        root.querySelector('.clk-page')?.appendChild(host);
      }
      host.innerHTML = pickerHTML();
    };

    const closePicker = () => {
      picker = null;
      const host = pickerHost();
      if (host) host.innerHTML = '';
    };

    let pickBumpTimer = 0;
    const bumpPickValue = (el) => {
      if (!el) return;
      el.classList.remove('is-bump');
      void el.offsetWidth;
      el.classList.add('is-bump');
      window.clearTimeout(pickBumpTimer);
    };

    /* -------------------------------------------------------------- views */

    const worldHTML = () => `
      <div class="clk-world">
        ${CITIES.map((c, i) => `
          <div class="clk-world-row app-card" data-world-zone="${c.zone}" style="--i:${i}">
            <span class="clk-world__icon">${icon('globe', 18)}</span>
            <span class="clk-world__city"><strong>${escapeHTML(c.name)}</strong><small data-world-date>—</small></span>
            <span class="clk-world__time" data-world-time>--:--</span>
          </div>`).join('')}
      </div>`;

    const stopwatchDialSVG = () => {
      const ticks = Array.from({ length: 60 }, (_, i) => {
        const major = i % 5 === 0;
        const a = (i * 6 * Math.PI) / 180;
        const r1 = major ? 40 : 44;
        const r2 = 48;
        return `<line x1="${(50 + Math.sin(a) * r1).toFixed(2)}" y1="${(50 - Math.cos(a) * r1).toFixed(2)}" x2="${(50 + Math.sin(a) * r2).toFixed(2)}" y2="${(50 - Math.cos(a) * r2).toFixed(2)}" class="${major ? 'clk-tick clk-tick--major' : 'clk-tick'}"/>`;
      }).join('');
      return `
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="49" class="clk-face"/>
          ${ticks}
          <line id="clk-sw-hour" x1="50" y1="50" x2="50" y2="30" class="clk-hand clk-hand--hour clk-hand--sw"/>
          <line id="clk-sw-min" x1="50" y1="50" x2="50" y2="17" class="clk-hand clk-hand--min clk-hand--sw"/>
          <line id="clk-sw-sec" x1="50" y1="56" x2="50" y2="12" class="clk-hand clk-hand--sec clk-hand--sw"/>
          <circle cx="50" cy="50" r="2.8" class="clk-pin"/>
        </svg>`;
    };

    const stopwatchHTML = () => `
      <div class="clk-stop">
        <div class="clk-stop__dial app-card">
          ${stopwatchDialSVG()}
        </div>
        <div class="clk-stop__side">
          <div class="clk-stop__read">
            <span class="clk-stop__label">${icon('speed', 13)} Elapsed time</span>
            <div class="clk-stop__clock"><strong id="clk-stop-main">${fmtStopwatchMain(currentElapsed())}</strong><small id="clk-stop-cs">.${pad2(stopwatchParts(currentElapsed()).cs)}</small></div>
          </div>
          <div class="clk-stop__actions">
            <button class="clk-btn clk-btn--tonal ripple-host" type="button" data-clk-stopact="lap" ${stopRunning ? '' : 'disabled'}>${icon('timer', 15)} Lap</button>
            <button class="clk-btn clk-btn--filled ripple-host clk-stop__main" type="button" data-clk-stopact="toggle">${icon(stopRunning ? 'pause' : 'play', 16)} <span data-clk-stop-label>${stopRunning ? 'Pause' : (stopElapsed > 0 ? 'Resume' : 'Start')}</span></button>
            <button class="clk-btn clk-btn--tonal ripple-host" type="button" data-clk-stopact="reset">${icon('refresh', 15)} Reset</button>
          </div>
          <div class="clk-laps hide-scrollbar" id="clk-laps" aria-live="polite">
            ${laps.length ? laps.map((l, i) => lapRowHTML(l, i)).join('') : '<p class="clk-laps__empty">No laps yet</p>'}
          </div>
        </div>
      </div>`;

    const lapRowHTML = (l, i) => `<div class="clk-lap"><span>Lap ${laps.length - i}</span><strong>${fmtStopwatch(l)}</strong></div>`;

    const alarmsHTML = () => {
      const list = state.alarms.slice().sort((a, b) => a.time.localeCompare(b.time));
      return `
        <div class="clk-alarms">
          <div class="clk-section-head">
            <div><span class="app-eyebrow">${icon('bell', 13)} Alarms</span><h2 data-clk-alarm-count>${list.length ? `${list.length} alarm${list.length === 1 ? '' : 's'}` : 'No alarms yet'}</h2></div>
            <button class="clk-btn clk-btn--filled ripple-host" type="button" data-clk-alarm-add>${icon('plus', 16)} Add alarm</button>
          </div>
          <div class="clk-alarm-list">
            ${list.length ? list.map((a, i) => {
              const t = fmtAlarm12(a.time);
              return `
                <div class="clk-alarm app-card${a.enabled ? '' : ' is-off'}" data-clk-alarm-row="${escapeHTML(a.id)}" style="--i:${i}">
                  <button class="clk-alarm__main ripple-host" type="button" data-clk-alarm-edit="${escapeHTML(a.id)}" aria-label="Edit alarm ${t.h}:${pad2(t.m)} ${t.ampm}">
                    <span class="clk-alarm__time"><strong>${t.h}:${pad2(t.m)}</strong><small>${t.ampm}</small></span>
                    <span class="clk-alarm__meta"><strong>${escapeHTML(a.label || 'Alarm')}</strong><small>${escapeHTML(alarmLabel(a))}</small></span>
                  </button>
                  <button class="clk-switch ripple-host${a.enabled ? ' is-on' : ''}" type="button" role="switch" aria-checked="${a.enabled}" aria-label="Turn alarm ${a.enabled ? 'off' : 'on'}" data-clk-alarm-toggle="${escapeHTML(a.id)}"><i></i></button>
                  <button class="clk-alarm__del ripple-host" type="button" data-clk-alarm-del="${escapeHTML(a.id)}" aria-label="Delete alarm">${icon('trash', 16)}</button>
                </div>`;
            }).join('') : `
              <div class="clk-empty app-card">
                <span class="clk-empty__icon">${icon('bell', 30)}</span>
                <strong>Nothing scheduled</strong>
                <p>Add an alarm for mornings, reminders, or a quick nap.</p>
                <button class="clk-btn clk-btn--filled ripple-host" type="button" data-clk-alarm-add>${icon('plus', 16)} Add alarm</button>
              </div>`}
          </div>
        </div>`;
    };

    const timerHTML = () => {
      const all = state.timers.slice();
      const running = runningTimers();
      const focus = running[0] || all.find((t) => !t.running && !t.done && Number(t.remainingMs) > 0) || null;
      const draftMs = (timerDraft.minutes * 60 + timerDraft.seconds) * 1000;
      const remain = focus ? timerLeft(focus) : draftMs;
      const total = focus ? Math.max(1, Number(focus.totalMs) || remain || 1) : Math.max(1, draftMs || 1);
      const frac = focus ? Math.max(0, Math.min(1, remain / total)) : 1;
      const dash = 326.73;
      return `
        <div class="clk-timer">
          <div class="clk-timer__ring app-card">
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="52" class="clk-ring-bg"/>
              <circle cx="60" cy="60" r="52" class="clk-ring-fg clk-ring-fg--timer" stroke-dasharray="${dash}" stroke-dashoffset="${(dash * (1 - frac)).toFixed(2)}"/>
            </svg>
            <div class="clk-timer__read">
              <strong id="clk-timer-time">${fmtCountdown(remain)}</strong>
              <small id="clk-timer-state">${focus ? (focus.running ? (running.length > 1 ? `${running.length} timers running` : 'Counting down') : 'Paused') : 'New timer'}</small>
            </div>
          </div>
          <div class="clk-timer__set">
            <div class="clk-presets">
              ${TIMER_PRESETS.map((m) => `<button class="clk-preset ripple-host${timerDraft.minutes === m && timerDraft.seconds === 0 ? ' is-on' : ''}" type="button" data-clk-preset="${m}">${m} min</button>`).join('')}
            </div>
            <div class="clk-timer__steppers">
              <div class="clk-stepper clk-stepper--sm">
                <button class="clk-step ripple-host" type="button" data-clk-tstep="minutes" data-dir="1" aria-label="Minutes up">${icon('plus', 14)}</button>
                <strong data-clk-tdraft="minutes">${pad2(timerDraft.minutes)}</strong>
                <small>min</small>
                <button class="clk-step ripple-host" type="button" data-clk-tstep="minutes" data-dir="-1" aria-label="Minutes down">${icon('minus', 14)}</button>
              </div>
              <div class="clk-stepper clk-stepper--sm">
                <button class="clk-step ripple-host" type="button" data-clk-tstep="seconds" data-dir="5" aria-label="Seconds up">${icon('plus', 14)}</button>
                <strong data-clk-tdraft="seconds">${pad2(timerDraft.seconds)}</strong>
                <small>sec</small>
                <button class="clk-step ripple-host" type="button" data-clk-tstep="seconds" data-dir="-5" aria-label="Seconds down">${icon('minus', 14)}</button>
              </div>
            </div>
          </div>
          <div class="clk-stop__actions">
            <button class="clk-btn clk-btn--filled ripple-host clk-stop__main" type="button" data-clk-timer="start" ${draftMs <= 0 ? 'disabled' : ''}>${icon('play', 16)} Start timer</button>
          </div>
          ${all.length ? `<div class="clk-timers">
            ${all.map((t) => {
              const left = fmtCountdown(timerLeft(t));
              return `<div class="clk-timer-row app-card${t.done ? ' is-done' : t.running ? '' : ' is-paused'}" style="--i:0">
                <span class="clk-timer-row__icon">${icon('timer', 16)}</span>
                <span class="clk-timer-row__text"><strong>${escapeHTML(t.label || 'Timer')}</strong><small data-clk-timer-left="${escapeHTML(t.id)}">${t.done ? 'Done' : left}${t.running || t.done ? '' : ' · Paused'}</small></span>
                ${t.done ? '' : t.running
                  ? `<button class="clk-mini ripple-host" type="button" data-clk-timer-pause="${escapeHTML(t.id)}" aria-label="Pause timer">${icon('pause', 14)}</button>`
                  : `<button class="clk-mini ripple-host" type="button" data-clk-timer-resume="${escapeHTML(t.id)}" aria-label="Resume timer">${icon('play', 14)}</button>`}
                <button class="clk-mini ripple-host" type="button" data-clk-timer-remove="${escapeHTML(t.id)}" aria-label="Delete timer">${icon('close', 14)}</button>
              </div>`;
            }).join('')}
          </div>` : ''}
        </div>`;
    };

    const clockDialSVG = () => {
      const ticks = Array.from({ length: 60 }, (_, i) => {
        const major = i % 5 === 0;
        const a = (i * 6 * Math.PI) / 180;
        const r1 = major ? 39 : 42.5;
        const r2 = 46;
        return `<line x1="${(50 + Math.sin(a) * r1).toFixed(2)}" y1="${(50 - Math.cos(a) * r1).toFixed(2)}" x2="${(50 + Math.sin(a) * r2).toFixed(2)}" y2="${(50 - Math.cos(a) * r2).toFixed(2)}" class="${major ? 'clk-tick clk-tick--major' : 'clk-tick'}"/>`;
      }).join('');
      return `
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="48" class="clk-face"/>
          ${ticks}
          <line id="clk-hour" x1="50" y1="50" x2="50" y2="28" class="clk-hand clk-hand--hour"/>
          <line id="clk-min" x1="50" y1="50" x2="50" y2="16" class="clk-hand clk-hand--min"/>
          <line id="clk-sec" x1="50" y1="55" x2="50" y2="13" class="clk-hand clk-hand--sec"/>
          <circle cx="50" cy="50" r="2.6" class="clk-pin"/>
        </svg>`;
    };

    const clockHTML = () => {
      const nextAlarm = state.alarms.filter((a) => a.enabled).sort((a, b) => a.time.localeCompare(b.time))[0];
      const running = runningTimers();
      const timerOn = running.length > 0;
      const timerLabel = timerOn ? fmtCountdown(timerLeft(running[0])) : '';
      return `
        <div class="clk-clock">
          <div class="clk-analog app-card">
            ${clockDialSVG()}
          </div>
          <div class="clk-digital">
            <span class="app-eyebrow">${icon('clock', 13)} Local time</span>
            <div class="clk-digital__time"><strong id="clk-time">--:--</strong><small id="clk-ampm"></small></div>
            <div class="clk-digital__date" id="clk-date">—</div>
            <div class="clk-digital__chips">
              <button class="clk-chip ripple-host" type="button" data-clk-goto="alarms">${icon('bell', 13)} ${nextAlarm ? `Next alarm ${fmtAlarm12(nextAlarm.time).h}:${pad2(fmtAlarm12(nextAlarm.time).m)} ${fmtAlarm12(nextAlarm.time).ampm}` : 'No alarm set'}</button>
              <button class="clk-chip ripple-host" type="button" data-clk-goto="timer">${icon('timer', 13)} ${timerOn ? `Timer ${timerLabel}` : 'Timer ready'}</button>
            </div>
          </div>
          <div class="clk-quick">
            <button class="clk-quick__card app-card ripple-host" type="button" data-clk-goto="alarms">
              <span>${icon('bell', 20)}</span><strong>Alarms</strong><small>${activeAlarms()} active</small>
            </button>
            <button class="clk-quick__card app-card ripple-host" type="button" data-clk-goto="timer">
              <span>${icon('timer', 20)}</span><strong>Timer</strong><small>${timerOn ? timerLabel : 'Set a countdown'}</small>
            </button>
            <button class="clk-quick__card app-card ripple-host" type="button" data-clk-goto="stopwatch">
              <span>${icon('speed', 20)}</span><strong>Stopwatch</strong><small>${stopRunning ? 'Running' : 'Ready'}</small>
            </button>
          </div>
        </div>`;
    };

    const viewHTML = () => {
      if (tab === 'alarms') return alarmsHTML();
      if (tab === 'timer') return timerHTML();
      if (tab === 'stopwatch') return stopwatchHTML();
      if (tab === 'world') return worldHTML();
      return clockHTML();
    };

    function nowLine() {
      const n = new Date();
      return `${n.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}`;
    }

    /* ---------------------------------------------------------- dynamic UI */

    const setHand = (el, deg) => {
      if (el) el.style.transform = `rotate(${deg.toFixed(2)}deg)`;
    };

    const updateStopwatch = () => {
      if (tab !== 'stopwatch') return;
      const ms = currentElapsed();
      const p = stopwatchParts(ms);
      const main = fmtStopwatchMain(ms);
      const cs = `.${pad2(p.cs)}`;
      if (stopCache.main !== main) {
        stopCache.main = main;
        const el = root.querySelector('#clk-stop-main');
        if (el) el.textContent = main;
      }
      if (stopCache.cs !== cs) {
        stopCache.cs = cs;
        const el = root.querySelector('#clk-stop-cs');
        if (el) el.textContent = cs;
      }
      // Hands: seconds, minutes and hours elapsed, each sweeping forward.
      const sec = stopHands('sec', ((ms / 60000) % 1) * 360);
      const min = stopHands('min', ((ms / 3600000) % 1) * 360);
      const hour = stopHands('hour', ((ms / 43200000) % 1) * 360);
      setHand(root.querySelector('#clk-sw-sec'), sec);
      setHand(root.querySelector('#clk-sw-min'), min);
      setHand(root.querySelector('#clk-sw-hour'), hour);
    };

    const stopRafLoop = () => {
      if (stopRaf) { window.cancelAnimationFrame(stopRaf); stopRaf = 0; }
    };
    const startRafLoop = () => {
      if (stopRaf) return;
      const step = () => {
        stopRaf = 0;
        if (tab !== 'stopwatch') return;
        updateStopwatch();
        if (stopRunning) stopRaf = window.requestAnimationFrame(step);
      };
      stopRaf = window.requestAnimationFrame(step);
    };

    const updateDynamic = () => {
      const now = new Date();
      if (tab === 'clock') {
        const timeEl = root.querySelector('#clk-time');
        if (timeEl) {
          const t = `${now.getHours() % 12 || 12}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`;
          if (timeEl.textContent !== t) timeEl.textContent = t;
          const ampm = root.querySelector('#clk-ampm');
          if (ampm) { const a = now.getHours() >= 12 ? 'PM' : 'AM'; if (ampm.textContent !== a) ampm.textContent = a; }
          const date = root.querySelector('#clk-date');
          const d = `${WEEKDAYS[now.getDay()]}, ${MONTHS[now.getMonth()]} ${now.getDate()}`;
          if (date && date.textContent !== d) date.textContent = d;
        }
        const ms = now.getMilliseconds() / 1000;
        const secDeg = clockHands('sec', (now.getSeconds() + ms) * 6);
        const minDeg = clockHands('min', (now.getMinutes() + now.getSeconds() / 60) * 6);
        const hourDeg = clockHands('hour', ((now.getHours() % 12) + now.getMinutes() / 60) * 30);
        setHand(root.querySelector('#clk-sec'), secDeg);
        setHand(root.querySelector('#clk-min'), minDeg);
        setHand(root.querySelector('#clk-hour'), hourDeg);
      } else if (tab === 'world') {
        root.querySelectorAll('[data-world-zone]').forEach((row) => {
          const zone = row.dataset.worldZone;
          try {
            const t = new Intl.DateTimeFormat([], { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(now);
            const d = new Intl.DateTimeFormat([], { timeZone: zone, weekday: 'short', month: 'short', day: 'numeric' }).format(now);
            const tEl = row.querySelector('[data-world-time]');
            const dEl = row.querySelector('[data-world-date]');
            if (tEl && tEl.textContent !== t) tEl.textContent = t;
            if (dEl && dEl.textContent !== d) dEl.textContent = d;
          } catch (_) { /* unsupported zone */ }
        });
      }
    };

    const updateAlarmCounts = () => {
      const n = state.alarms.length;
      const countEl = root.querySelector('[data-clk-alarm-count]');
      if (countEl) countEl.textContent = n ? `${n} alarm${n === 1 ? '' : 's'}` : 'No alarms yet';
      const badge = root.querySelector('[data-clk-alarm-badge]');
      if (badge) {
        const on = activeAlarms();
        badge.textContent = String(on);
        badge.hidden = !on;
      }
    };

    const render = ({ animate = false } = {}) => {
      stopRafLoop();
      clockHands = makeHandTracker();
      stopHands = makeHandTracker();
      stopCache.main = '';
      stopCache.cs = '';
      root.innerHTML = `
        <div class="app-page app-page--clockclk clk-page">
          <div class="clk-shell">
            <aside class="clk-rail">
              <div class="clk-rail__brand">
                <img src="apps/icons/clock.png" alt="">
                <div><strong>Clock</strong><small data-clk-rail-date>${nowLine()}</small></div>
              </div>
              <nav class="clk-tabs" role="tablist" aria-label="Clock sections">
                ${TABS.map((t) => `
                  <button class="clk-tab ripple-host${t.id === tab ? ' is-active' : ''}" type="button" role="tab" data-clk-tab="${t.id}" aria-selected="${t.id === tab}">
                    <span class="clk-tab__icon">${icon(t.icon, 18)}</span><span class="clk-tab__label">${t.label}</span>
                    ${t.id === 'alarms' ? `<i class="clk-tab__badge" data-clk-alarm-badge ${activeAlarms() ? '' : 'hidden'}>${activeAlarms()}</i>` : ''}
                    ${t.id === 'timer' && numTimers() ? `<i class="clk-tab__live"></i>` : ''}
                  </button>`).join('')}
              </nav>
              <div class="clk-rail__foot">${icon('shield', 12)} Local only</div>
            </aside>
            <main class="clk-main hide-scrollbar" id="clk-main" role="tabpanel">
              <div class="clk-main__inner">${viewHTML()}</div>
            </main>
          </div>
          <div id="clk-picker-host"></div>
        </div>`;
      updateDynamic();
      if (tab === 'stopwatch') { updateStopwatch(); if (stopRunning) startRafLoop(); }
      if (animate) {
        const main = root.querySelector('#clk-main');
        if (main) {
          main.classList.remove('is-enter');
          void main.offsetWidth;
          main.classList.add('is-enter');
        }
      }
    };

    /* ------------------------------------------------------------ timer ops */

    const startTimer = () => {
      const ms = (timerDraft.minutes * 60 + timerDraft.seconds) * 1000;
      if (ms <= 0) return;
      state.timers = state.timers.filter((t) => !t.done);
      state.timers.push({ id: uid('timer'), label: 'Timer', endsAt: Date.now() + ms, remainingMs: ms, running: true, totalMs: ms, done: false });
      ctx.host.timersChanged?.();
      render();
    };
    const pauseTimer = (id) => {
      const t = state.timers.find((x) => x.id === id);
      if (!t) return;
      t.remainingMs = Math.max(0, t.endsAt - Date.now());
      t.running = false;
      t.endsAt = 0;
      ctx.host.timersChanged?.();
      render();
    };
    const resumeTimer = (id) => {
      const t = state.timers.find((x) => x.id === id);
      if (!t) return;
      const ms = Math.max(1000, t.remainingMs);
      t.endsAt = Date.now() + ms;
      t.running = true;
      t.done = false;
      ctx.host.timersChanged?.();
      render();
    };
    const removeTimer = (id) => {
      state.timers = state.timers.filter((x) => x.id !== id);
      ctx.host.timersChanged?.();
      render();
    };

    /* --------------------------------------------------------- stopwatch UI */

    const refreshStopButtons = () => {
      const lapBtn = root.querySelector('[data-clk-stopact="lap"]');
      if (lapBtn) lapBtn.disabled = !stopRunning;
      const toggleBtn = root.querySelector('[data-clk-stopact="toggle"]');
      if (toggleBtn) {
        const label = stopRunning ? 'Pause' : (stopElapsed > 0 ? 'Resume' : 'Start');
        toggleBtn.innerHTML = `${icon(stopRunning ? 'pause' : 'play', 16)} <span data-clk-stop-label>${label}</span>`;
      }
    };

    const addLapRow = (ms) => {
      const list = root.querySelector('#clk-laps');
      if (!list) return;
      const empty = list.querySelector('.clk-laps__empty');
      if (empty) empty.remove();
      list.querySelectorAll('.clk-lap').forEach((row, i) => { row.firstElementChild.textContent = `Lap ${laps.length - i - 1}`; });
      const wrap = document.createElement('div');
      wrap.innerHTML = lapRowHTML(ms, 0).trim();
      const row = wrap.firstElementChild;
      row.classList.add('is-new');
      list.prepend(row);
    };

    const stopwatchAction = (act) => {
      if (act === 'toggle') {
        if (stopRunning) {
          stopElapsed = currentElapsed();
          stopRunning = false;
          stopRafLoop();
        } else {
          stopStart = performance.now();
          stopRunning = true;
          startRafLoop();
        }
        refreshStopButtons();
        updateStopwatch();
      } else if (act === 'reset') {
        stopRunning = false;
        stopElapsed = 0;
        lapBase = 0;
        laps = [];
        stopRafLoop();
        stopHands = makeHandTracker();
        stopCache.main = '';
        stopCache.cs = '';
        refreshStopButtons();
        updateStopwatch();
        const list = root.querySelector('#clk-laps');
        if (list) list.innerHTML = '<p class="clk-laps__empty">No laps yet</p>';
      } else if (act === 'lap' && stopRunning) {
        const now = currentElapsed();
        const split = Math.max(0, now - lapBase);
        lapBase = now;
        laps.unshift(split);
        addLapRow(split);
      }
    };

    /* --------------------------------------------------------------- events */

    const onClick = (event) => {
      const t = event.target;
      const tabBtn = t.closest('[data-clk-tab]');
      if (tabBtn) {
        const next = tabBtn.dataset.clkTab;
        if (next === tab) return;
        tab = next;
        if (picker) closePicker();
        render({ animate: true });
        return;
      }
      const go = t.closest('[data-clk-goto]');
      if (go) {
        tab = go.dataset.clkGoto;
        if (picker) closePicker();
        render({ animate: true });
        return;
      }

      // Picker (all updates in place: no panel refresh, no replayed animation)
      if (picker && t.closest('.clk-picker')) {
        const stepBtn = t.closest('[data-clk-step]');
        if (stepBtn) {
          const dir = Number(stepBtn.dataset.dir) || 1;
          const which = stepBtn.dataset.clkStep;
          if (which === 'hour') {
            picker.hour12 = ((picker.hour12 - 1 + dir + 12) % 12) + 1;
            bumpPickValue(root.querySelector('[data-clk-pick="hour"]'));
            const el = root.querySelector('[data-clk-pick="hour"]');
            if (el) el.textContent = pad2(picker.hour12);
          } else {
            picker.minute = (picker.minute + dir * 5 + 60) % 60;
            bumpPickValue(root.querySelector('[data-clk-pick="minute"]'));
            const el = root.querySelector('[data-clk-pick="minute"]');
            if (el) el.textContent = pad2(picker.minute);
          }
          return;
        }
        const periodBtn = t.closest('[data-clk-period]');
        if (periodBtn) {
          picker.period = periodBtn.dataset.clkPeriod;
          const pickerEl = root.querySelector('.clk-picker');
          pickerEl?.querySelectorAll('[data-clk-period]').forEach((b) => {
            const on = b.dataset.clkPeriod === picker.period;
            b.classList.toggle('is-on', on);
            b.setAttribute('aria-pressed', String(on));
          });
          return;
        }
        const dayBtn = t.closest('[data-clk-day]');
        if (dayBtn) {
          const d = Number(dayBtn.dataset.clkDay);
          if (picker.days.has(d)) picker.days.delete(d); else picker.days.add(d);
          const on = picker.days.has(d);
          dayBtn.classList.toggle('is-on', on);
          dayBtn.setAttribute('aria-pressed', String(on));
          return;
        }
        const labelBtn = t.closest('[data-clk-label]');
        if (labelBtn) {
          picker.label = labelBtn.dataset.clkLabel;
          const input = root.querySelector('[data-clk-label-input]');
          if (input) input.value = picker.label;
          root.querySelectorAll('.clk-label').forEach((b) => {
            const on = b.dataset.clkLabel === picker.label;
            b.classList.toggle('is-on', on);
            b.setAttribute('aria-pressed', String(on));
          });
          return;
        }
        if (t.closest('[data-clk-picker-cancel]')) { closePicker(); return; }
        if (t.closest('[data-clk-picker-save]')) {
          let h24 = picker.hour12 % 12;
          if (picker.period === 'PM') h24 += 12;
          const time = `${pad2(h24)}:${pad2(picker.minute)}`;
          const days = [...picker.days].sort((a, b) => a - b);
          const input = root.querySelector('[data-clk-label-input]');
          const label = String((input ? input.value : picker.label) || '').trim().slice(0, 32) || 'Alarm';
          if (picker.id) {
            const a = state.alarms.find((x) => x.id === picker.id);
            if (a) { a.time = time; a.days = days; a.label = label; a.enabled = true; a.snoozeUntil = 0; a.createdAt = Date.now(); a.lastFired = ''; }
          } else {
            state.alarms.push({ id: uid('alarm'), time, days, label, enabled: true, snoozeUntil: 0, createdAt: Date.now(), lastFired: '' });
          }
          ctx.host.persist();
          closePicker();
          render();
          return;
        }
        return;
      }

      // Alarms
      if (t.closest('[data-clk-alarm-add]')) {
        const n = new Date();
        // New alarms start with an empty custom label field (placeholder "Alarm").
        openPicker({ id: null, hour12: n.getHours() % 12 || 12, minute: Math.ceil((n.getMinutes() + 1) / 5) * 5 % 60, period: n.getHours() >= 12 ? 'PM' : 'AM', days: new Set(), label: '' });
        return;
      }
      const editBtn = t.closest('[data-clk-alarm-edit]');
      if (editBtn) {
        const a = state.alarms.find((x) => x.id === editBtn.dataset.clkAlarmEdit);
        if (a) {
          const f = fmtAlarm12(a.time);
          openPicker({ id: a.id, hour12: f.h, minute: f.m, period: f.ampm, days: new Set(a.days || []), label: a.label || 'Alarm' });
        }
        return;
      }
      const toggleBtn = t.closest('[data-clk-alarm-toggle]');
      if (toggleBtn) {
        const a = state.alarms.find((x) => x.id === toggleBtn.dataset.clkAlarmToggle);
        if (a) {
          a.enabled = !a.enabled;
          if (a.enabled) { a.snoozeUntil = 0; a.lastFired = ''; }
          ctx.host.persist();
          // Update the switch, the row, and the counters in place.
          toggleBtn.classList.toggle('is-on', a.enabled);
          toggleBtn.setAttribute('aria-checked', String(a.enabled));
          toggleBtn.setAttribute('aria-label', `Turn alarm ${a.enabled ? 'off' : 'on'}`);
          toggleBtn.closest('.clk-alarm')?.classList.toggle('is-off', !a.enabled);
          updateAlarmCounts();
        }
        return;
      }
      const delBtn = t.closest('[data-clk-alarm-del]');
      if (delBtn) {
        const id = delBtn.dataset.clkAlarmDel;
        const row = delBtn.closest('.clk-alarm');
        state.alarms = state.alarms.filter((x) => x.id !== id);
        ctx.host.persist();
        if (row && state.alarms.length) {
          row.classList.add('is-leaving');
          updateAlarmCounts();
          window.setTimeout(() => { row.remove(); }, 190);
        } else {
          render();
        }
        return;
      }

      // Timer
      const presetBtn = t.closest('[data-clk-preset]');
      if (presetBtn) {
        timerDraft = { minutes: Number(presetBtn.dataset.clkPreset) || 5, seconds: 0 };
        root.querySelectorAll('.clk-preset').forEach((b) => b.classList.toggle('is-on', b === presetBtn));
        const mEl = root.querySelector('[data-clk-tdraft="minutes"]');
        const sEl = root.querySelector('[data-clk-tdraft="seconds"]');
        if (mEl) mEl.textContent = pad2(timerDraft.minutes);
        if (sEl) sEl.textContent = pad2(timerDraft.seconds);
        return;
      }
      const tstep = t.closest('[data-clk-tstep]');
      if (tstep) {
        const dir = Number(tstep.dataset.dir) || 1;
        if (tstep.dataset.clkTstep === 'minutes') {
          timerDraft.minutes = Math.min(99, Math.max(0, timerDraft.minutes + dir));
          const mEl = root.querySelector('[data-clk-tdraft="minutes"]');
          if (mEl) mEl.textContent = pad2(timerDraft.minutes);
        } else {
          timerDraft.seconds = (timerDraft.seconds + dir + 60) % 60;
          const sEl = root.querySelector('[data-clk-tdraft="seconds"]');
          if (sEl) sEl.textContent = pad2(timerDraft.seconds);
        }
        root.querySelectorAll('.clk-preset').forEach((b) => b.classList.toggle('is-on', Number(b.dataset.clkPreset) === timerDraft.minutes && timerDraft.seconds === 0));
        return;
      }
      const pauseBtn = t.closest('[data-clk-timer-pause]');
      if (pauseBtn) { pauseTimer(pauseBtn.dataset.clkTimerPause); return; }
      const resumeBtn = t.closest('[data-clk-timer-resume]');
      if (resumeBtn) { resumeTimer(resumeBtn.dataset.clkTimerResume); return; }
      const removeBtn = t.closest('[data-clk-timer-remove]');
      if (removeBtn) { removeTimer(removeBtn.dataset.clkTimerRemove); return; }
      const timerAct = t.closest('[data-clk-timer]');
      if (timerAct) {
        if (timerAct.dataset.clkTimer === 'start') startTimer();
        return;
      }

      // Stopwatch
      const stopAct = t.closest('[data-clk-stopact]');
      if (stopAct) {
        stopwatchAction(stopAct.dataset.clkStopact);
      }
    };

    const onInput = (event) => {
      const input = event.target.closest('[data-clk-label-input]');
      if (input && picker) {
        picker.label = input.value.slice(0, 32);
        root.querySelectorAll('.clk-label').forEach((b) => {
          const on = b.dataset.clkLabel === picker.label;
          b.classList.toggle('is-on', on);
          b.setAttribute('aria-pressed', String(on));
        });
      }
    };

    const onKey = (event) => {
      if (event.key === 'Escape' && picker) {
        closePicker();
        event.stopPropagation();
      }
    };

    const tick = () => {
      updateDynamic();
      if (tab === 'stopwatch' && !stopRunning) updateStopwatch();
      if (tab === 'timer') {
        const running = runningTimers();
        const focus = running[0] || state.timers.find((x) => !x.running && !x.done && Number(x.remainingMs) > 0) || null;
        if (focus) {
          const remain = timerLeft(focus);
          const el = root.querySelector('#clk-timer-time');
          if (el) el.textContent = fmtCountdown(remain);
          const total = Math.max(1, Number(focus.totalMs) || remain || 1);
          const arc = root.querySelector('.clk-ring-fg--timer');
          if (arc) arc.setAttribute('stroke-dashoffset', String((326.73 * (1 - Math.max(0, Math.min(1, remain / total)))).toFixed(2)));
        }
        state.timers.forEach((tm) => {
          const cell = root.querySelector(`[data-clk-timer-left="${tm.id}"]`);
          if (cell) cell.textContent = tm.done ? 'Done' : `${fmtCountdown(timerLeft(tm))}${tm.running ? '' : ' · Paused'}`;
        });
      }
      if (tab === 'clock' && !picker && runningTimers().length) {
        const chip = root.querySelector('[data-clk-goto="timer"]');
        const next = `${icon('timer', 13)} Timer ${fmtCountdown(timerLeft(runningTimers()[0]))}`;
        if (chip && chip.dataset.sig !== next) { chip.dataset.sig = next; chip.innerHTML = next; }
      }
      const railDate = root.querySelector('[data-clk-rail-date]');
      if (railDate) { const line = nowLine(); if (railDate.textContent !== line) railDate.textContent = line; }
    };

    root.addEventListener('click', onClick);
    root.addEventListener('input', onInput);
    document.addEventListener('keydown', onKey);
    render();
    tickTimer = window.setInterval(tick, 125);
    tick();

    return {
      refresh: () => { if (!picker) render(); },
      destroy() {
        window.clearInterval(tickTimer);
        window.clearTimeout(saveTimer);
        window.clearTimeout(pickBumpTimer);
        stopRafLoop();
        root.removeEventListener('click', onClick);
        root.removeEventListener('input', onInput);
        document.removeEventListener('keydown', onKey);
        state.timers.forEach((tm) => { if (tm.running) tm.remainingMs = Math.max(0, tm.endsAt - Date.now()); });
        ctx.host.timersChanged?.();
      },
    };
  },
};
