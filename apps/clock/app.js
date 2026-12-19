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

function fmtStopwatch(ms) {
  const total = Math.max(0, Math.floor(ms));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const cs = Math.floor((total % 1000) / 10);
  return `${pad2(m)}:${pad2(s)}.${pad2(cs)}`;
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
    }));
}

function setupAlarmAudio() {
  let ac = null;
  let timer = 0;
  let gain = null;
  const stop = () => {
    window.clearInterval(timer);
    timer = 0;
    if (gain) {
      try { gain.gain.setTargetAtTime(0, ac.currentTime, 0.04); } catch (_) { /* ignore */ }
    }
    const old = ac;
    window.setTimeout(() => { try { if (old) old.close(); } catch (_) { /* ignore */ } }, 220);
    ac = null;
    gain = null;
  };
  const beep = (freq = 880, when = 0, dur = 0.16) => {
    if (!ac || !gain) return;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    const t = ac.currentTime + when;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.18, t + 0.03);
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g);
    g.connect(gain);
    o.start(t);
    o.stop(t + dur + 0.03);
  };
  const start = () => {
    stop();
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      gain = ac.createGain();
      gain.gain.value = 0.9;
      gain.connect(ac.destination);
      const ring = () => { beep(880, 0, 0.18); beep(1175, 0.26, 0.18); beep(880, 0.52, 0.18); };
      ring();
      timer = window.setInterval(ring, 1500);
    } catch (_) { /* audio unavailable */ }
  };
  return { start, stop };
}

export default {
  id: 'clock',
  name: 'Clock',
  blurb: 'Clock, alarms, timers',
  accent: '#ff9f0a',
  mount(root, ctx) {
    const state = ctx.state;
    state.alarms = sanitizeAlarms(state.alarms);
    if (!state.timer || typeof state.timer !== 'object') state.timer = { endsAt: 0, remainingMs: 0, running: false, totalMs: 0, label: 'Timer' };
    else {
      state.timer.running = !!state.timer.running;
      state.timer.endsAt = Number(state.timer.endsAt) || 0;
      state.timer.remainingMs = Math.max(0, Number(state.timer.remainingMs) || 0);
      state.timer.totalMs = Math.max(0, Number(state.timer.totalMs) || 0);
    }

    const initialTab = ctx.appOptions?.tab;
    let tab = TABS.some((t) => t.id === initialTab) ? initialTab : 'clock';
    let stopRunning = false;
    let stopElapsed = 0;
    let stopStart = 0;
    let laps = [];
    let tickTimer = 0;
    let saveTimer = 0;
    let ringing = null; // { alarm, snooze? }
    let picker = null; // { id, hour12, minute, period, days:Set, label }
    let timerDraft = { minutes: 5, seconds: 0 };
    let timerDone = false;
    let timerDoneTimer = 0;
    const audio = setupAlarmAudio();

    if (state.timer.running && state.timer.endsAt <= Date.now()) {
      state.timer.running = false;
      state.timer.remainingMs = 0;
    }
    if (state.timer.running) {
      const remain = Math.max(0, state.timer.endsAt - Date.now());
      timerDraft = { minutes: Math.floor(remain / 60000), seconds: Math.floor((remain % 60000) / 1000) };
    } else if (state.timer.remainingMs > 0) {
      timerDraft = { minutes: Math.floor(state.timer.remainingMs / 60000), seconds: Math.floor((state.timer.remainingMs % 60000) / 1000) };
    }

    const timerRemaining = () => {
      const t = state.timer;
      if (t.running) return Math.max(0, t.endsAt - Date.now());
      return Math.max(0, t.remainingMs);
    };
    const timerTotal = () => Math.max(1, state.timer.totalMs || timerRemaining() || 1);

    const currentElapsed = () => stopElapsed + (stopRunning ? performance.now() - stopStart : 0);

    const persistSoon = () => {
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(() => ctx.host.persist(), 300);
    };

    const stopRinging = () => {
      audio.stop();
      ringing = null;
    };

    const fireAlarm = (alarm) => {
      if (ringing) return;
      ringing = { alarm };
      state.alarms.forEach((a) => { if (a.id === alarm.id) a.snoozeUntil = 0; });
      if (!Array.isArray(alarm.days) || alarm.days.length === 0) {
        const live = state.alarms.find((a) => a.id === alarm.id);
        if (live) live.enabled = false;
      }
      ctx.host.persist();
      audio.start();
      try { ctx.host.notify?.('clock', 'Alarm', alarm.label || 'Alarm'); } catch (_) { /* optional */ }
      render();
    };

    const checkAlarms = () => {
      const now = new Date();
      const hhmm = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
      const nowMs = now.getTime();
      if (!ringing) {
        for (const a of state.alarms) {
          if (!a.enabled) continue;
          if (a.snoozeUntil && nowMs >= a.snoozeUntil) { fireAlarm(a); return; }
          const daysOk = !a.days.length || a.days.includes(now.getDay());
          if (a.time === hhmm && daysOk && a.lastFired !== `${now.toDateString()} ${hhmm}`) {
            a.lastFired = `${now.toDateString()} ${hhmm}`;
            fireAlarm(a);
            return;
          }
        }
      }
      if (state.timer.running && state.timer.endsAt <= nowMs) {
        state.timer.running = false;
        state.timer.remainingMs = 0;
        state.timer.endsAt = 0;
        timerDone = true;
        ctx.host.persist();
        try { ctx.host.notify?.('clock', 'Timer', 'Your timer finished'); } catch (_) { /* optional */ }
        audio.start();
        window.clearTimeout(timerDoneTimer);
        timerDoneTimer = window.setTimeout(() => { if (!ringing) audio.stop(); }, 5000);
        render();
      }
    };

    const ringHTML = () => {
      if (!ringing) return '';
      const a = ringing.alarm;
      const t = fmtAlarm12(a.time);
      return `
        <div class="clk-ring" role="alertdialog" aria-modal="true" aria-label="Alarm ringing">
          <div class="clk-ring__card">
            <span class="clk-ring__bell">${icon('bell', 40, 1.9)}</span>
            <span class="clk-ring__eyebrow">Alarm</span>
            <strong class="clk-ring__time">${t.h}:${pad2(t.m)} <small>${t.ampm}</small></strong>
            <span class="clk-ring__label">${escapeHTML(a.label || 'Alarm')}</span>
            <div class="clk-ring__actions">
              <button class="clk-btn clk-btn--tonal ripple-host" type="button" data-clk-snooze>${icon('moon', 16)} Snooze 5 min</button>
              <button class="clk-btn clk-btn--filled ripple-host" type="button" data-clk-stopring>${icon('stop', 16)} Stop</button>
            </div>
          </div>
        </div>`;
    };

    const pickerHTML = () => {
      if (!picker) return '';
      const p = picker;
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
                <strong>${pad2(p.hour12)}</strong>
                <button class="clk-step ripple-host" type="button" data-clk-step="hour" data-dir="-1" aria-label="Hour down">${icon('minus', 16)}</button>
              </div>
              <span class="clk-picker__colon">:</span>
              <div class="clk-stepper">
                <button class="clk-step ripple-host" type="button" data-clk-step="minute" data-dir="1" aria-label="Minute up">${icon('plus', 16)}</button>
                <strong>${pad2(p.minute)}</strong>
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

    const worldHTML = () => `
      <div class="clk-world">
        ${CITIES.map((c, i) => `
          <div class="clk-world-row app-card" data-world-zone="${c.zone}" style="--i:${i}">
            <span class="clk-world__icon">${icon('globe', 18)}</span>
            <span class="clk-world__city"><strong>${escapeHTML(c.name)}</strong><small data-world-date>—</small></span>
            <span class="clk-world__time" data-world-time>--:--</span>
          </div>`).join('')}
      </div>`;

    const stopwatchHTML = () => `
      <div class="clk-stop">
        <div class="clk-stop__ring app-card" style="--p:${(currentElapsed() % 60000) / 60000}">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="52" class="clk-ring-bg"/>
            <circle cx="60" cy="60" r="52" class="clk-ring-fg" id="clk-stop-arc" stroke-dasharray="326.73" stroke-dashoffset="326.73"/>
          </svg>
          <div class="clk-stop__read"><strong id="clk-stop-time">${fmtStopwatch(currentElapsed())}</strong><small>Stopwatch</small></div>
        </div>
        <div class="clk-stop__actions">
          <button class="clk-btn clk-btn--tonal ripple-host" type="button" data-clk-stopact="lap" ${stopRunning ? '' : 'disabled'}>${icon('timer', 15)} Lap</button>
          <button class="clk-btn clk-btn--filled ripple-host clk-stop__main" type="button" data-clk-stopact="toggle">${icon(stopRunning ? 'pause' : 'play', 16)} ${stopRunning ? 'Pause' : (stopElapsed > 0 ? 'Resume' : 'Start')}</button>
          <button class="clk-btn clk-btn--tonal ripple-host" type="button" data-clk-stopact="reset">${icon('refresh', 15)} Reset</button>
        </div>
        <div class="clk-laps hide-scrollbar" id="clk-laps">
          ${laps.length ? laps.map((l, i) => `<div class="clk-lap"><span>Lap ${laps.length - i}</span><strong>${fmtStopwatch(l)}</strong></div>`).join('') : '<p class="clk-laps__empty">No laps yet</p>'}
        </div>
      </div>`;

    const alarmsHTML = () => {
      const list = state.alarms.slice().sort((a, b) => a.time.localeCompare(b.time));
      return `
        <div class="clk-alarms">
          <div class="clk-section-head">
            <div><span class="app-eyebrow">${icon('bell', 13)} Alarms</span><h2>${list.length ? `${list.length} alarm${list.length === 1 ? '' : 's'}` : 'No alarms yet'}</h2></div>
            <button class="clk-btn clk-btn--filled ripple-host" type="button" data-clk-alarm-add>${icon('plus', 16)} Add alarm</button>
          </div>
          <div class="clk-alarm-list">
            ${list.length ? list.map((a, i) => {
              const t = fmtAlarm12(a.time);
              return `
                <div class="clk-alarm app-card${a.enabled ? '' : ' is-off'}" style="--i:${i}">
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
      const t = state.timer;
      const remain = timerRemaining();
      const total = timerTotal();
      const frac = t.running || remain > 0 ? Math.max(0, Math.min(1, remain / total)) : 1;
      const dash = 326.73;
      const active = t.running || remain > 0;
      return `
        <div class="clk-timer">
          <div class="clk-timer__ring app-card${timerDone ? ' is-done' : ''}">
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="52" class="clk-ring-bg"/>
              <circle cx="60" cy="60" r="52" class="clk-ring-fg clk-ring-fg--timer" stroke-dasharray="${dash}" stroke-dashoffset="${(dash * (1 - frac)).toFixed(2)}"/>
            </svg>
            <div class="clk-timer__read">
              <strong id="clk-timer-time">${timerDone ? '00:00' : fmtCountdown(active ? remain : (timerDraft.minutes * 60 + timerDraft.seconds) * 1000)}</strong>
              <small>${timerDone ? 'Timer done' : t.running ? 'Counting down' : remain > 0 ? 'Paused' : 'Timer'}</small>
            </div>
          </div>
          ${!active ? `
            <div class="clk-timer__set">
              <div class="clk-presets">
                ${TIMER_PRESETS.map((m) => `<button class="clk-preset ripple-host${timerDraft.minutes === m && timerDraft.seconds === 0 ? ' is-on' : ''}" type="button" data-clk-preset="${m}">${m} min</button>`).join('')}
              </div>
              <div class="clk-timer__steppers">
                <div class="clk-stepper clk-stepper--sm">
                  <button class="clk-step ripple-host" type="button" data-clk-tstep="minutes" data-dir="1" aria-label="Minutes up">${icon('plus', 14)}</button>
                  <strong>${pad2(timerDraft.minutes)}</strong>
                  <small>min</small>
                  <button class="clk-step ripple-host" type="button" data-clk-tstep="minutes" data-dir="-1" aria-label="Minutes down">${icon('minus', 14)}</button>
                </div>
                <div class="clk-stepper clk-stepper--sm">
                  <button class="clk-step ripple-host" type="button" data-clk-tstep="seconds" data-dir="5" aria-label="Seconds up">${icon('plus', 14)}</button>
                  <strong>${pad2(timerDraft.seconds)}</strong>
                  <small>sec</small>
                  <button class="clk-step ripple-host" type="button" data-clk-tstep="seconds" data-dir="-5" aria-label="Seconds down">${icon('minus', 14)}</button>
                </div>
              </div>
            </div>` : ''}
          <div class="clk-stop__actions">
            ${!active ? `
              <button class="clk-btn clk-btn--filled ripple-host clk-stop__main" type="button" data-clk-timer="start" ${(timerDraft.minutes * 60 + timerDraft.seconds) <= 0 ? 'disabled' : ''}>${icon('play', 16)} Start timer</button>` : `
              <button class="clk-btn clk-btn--tonal ripple-host" type="button" data-clk-timer="reset">${icon('refresh', 15)} Reset</button>
              <button class="clk-btn clk-btn--filled ripple-host clk-stop__main" type="button" data-clk-timer="${t.running ? 'pause' : 'resume'}">${icon(t.running ? 'pause' : 'play', 16)} ${t.running ? 'Pause' : 'Resume'}</button>`}
          </div>
          ${!active && remain === 0 && !timerDone ? `<button class="clk-btn clk-btn--tonal ripple-host" type="button" data-clk-tstep="minutes" data-dir="1">${icon('plus', 14)} 1 min</button>` : ''}
        </div>`;
    };

    const clockHTML = () => {
      const now = new Date();
      const nextAlarm = state.alarms.filter((a) => a.enabled).sort((a, b) => a.time.localeCompare(b.time))[0];
      const timerOn = state.timer.running;
      const ticks = Array.from({ length: 60 }, (_, i) => {
        const major = i % 5 === 0;
        const a = (i * 6 * Math.PI) / 180;
        const r1 = major ? 39 : 42.5;
        const r2 = 46;
        return `<line x1="${(50 + Math.sin(a) * r1).toFixed(2)}" y1="${(50 - Math.cos(a) * r1).toFixed(2)}" x2="${(50 + Math.sin(a) * r2).toFixed(2)}" y2="${(50 - Math.cos(a) * r2).toFixed(2)}" class="${major ? 'clk-tick clk-tick--major' : 'clk-tick'}"/>`;
      }).join('');
      return `
        <div class="clk-clock">
          <div class="clk-analog app-card">
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r="48" class="clk-face"/>
              ${ticks}
              <line id="clk-hour" x1="50" y1="50" x2="50" y2="28" class="clk-hand clk-hand--hour"/>
              <line id="clk-min" x1="50" y1="50" x2="50" y2="16" class="clk-hand clk-hand--min"/>
              <line id="clk-sec" x1="50" y1="55" x2="50" y2="13" class="clk-hand clk-hand--sec"/>
              <circle cx="50" cy="50" r="2.6" class="clk-pin"/>
            </svg>
          </div>
          <div class="clk-digital">
            <span class="app-eyebrow">${icon('clock', 13)} Local time</span>
            <div class="clk-digital__time"><strong id="clk-time">--:--</strong><small id="clk-ampm"></small></div>
            <div class="clk-digital__date" id="clk-date">—</div>
            <div class="clk-digital__chips">
              <button class="clk-chip ripple-host" type="button" data-clk-goto="alarms">${icon('bell', 13)} ${nextAlarm ? `Next alarm ${fmtAlarm12(nextAlarm.time).h}:${pad2(fmtAlarm12(nextAlarm.time).m)} ${fmtAlarm12(nextAlarm.time).ampm}` : 'No alarm set'}</button>
              <button class="clk-chip ripple-host" type="button" data-clk-goto="timer">${icon('timer', 13)} ${timerOn ? `Timer ${fmtCountdown(timerRemaining())}` : 'Timer ready'}</button>
            </div>
          </div>
          <div class="clk-quick">
            <button class="clk-quick__card app-card ripple-host" type="button" data-clk-goto="alarms">
              <span>${icon('bell', 20)}</span><strong>Alarms</strong><small>${state.alarms.filter((a) => a.enabled).length} active</small>
            </button>
            <button class="clk-quick__card app-card ripple-host" type="button" data-clk-goto="timer">
              <span>${icon('timer', 20)}</span><strong>Timer</strong><small>${timerOn ? fmtCountdown(timerRemaining()) : 'Set a countdown'}</small>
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

    const updateDynamic = () => {
      const now = new Date();
      if (tab === 'clock') {
        const timeEl = root.querySelector('#clk-time');
        if (timeEl) {
          timeEl.textContent = `${now.getHours() % 12 || 12}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`;
          const ampm = root.querySelector('#clk-ampm');
          if (ampm) ampm.textContent = now.getHours() >= 12 ? 'PM' : 'AM';
          const date = root.querySelector('#clk-date');
          if (date) date.textContent = `${WEEKDAYS[now.getDay()]}, ${MONTHS[now.getMonth()]} ${now.getDate()}`;
        }
        const secDeg = now.getSeconds() * 6 + now.getMilliseconds() * 0.006;
        const minDeg = now.getMinutes() * 6 + now.getSeconds() * 0.1;
        const hourDeg = (now.getHours() % 12) * 30 + now.getMinutes() * 0.5;
        const setHand = (id, deg) => {
          const el = root.querySelector(id);
          if (el) el.style.transform = `rotate(${deg.toFixed(2)}deg)`;
        };
        setHand('#clk-sec', secDeg);
        setHand('#clk-min', minDeg);
        setHand('#clk-hour', hourDeg);
      } else if (tab === 'world') {
        root.querySelectorAll('[data-world-zone]').forEach((row) => {
          const zone = row.dataset.worldZone;
          try {
            const t = new Intl.DateTimeFormat([], { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(now);
            const d = new Intl.DateTimeFormat([], { timeZone: zone, weekday: 'short', month: 'short', day: 'numeric' }).format(now);
            const tEl = row.querySelector('[data-world-time]');
            const dEl = row.querySelector('[data-world-date]');
            if (tEl) tEl.textContent = t;
            if (dEl) dEl.textContent = d;
          } catch (_) { /* unsupported zone */ }
        });
      }
    };

    const render = () => {
      root.innerHTML = `
        <div class="app-page app-page--clockclk clk-page">
          <div class="clk-shell">
            <aside class="clk-rail">
              <div class="clk-rail__brand">
                <img src="apps/icons/clock.png" alt="">
                <div><strong>Clock</strong><small>${nowLine()}</small></div>
              </div>
              <nav class="clk-tabs" role="tablist" aria-label="Clock sections">
                ${TABS.map((t) => `
                  <button class="clk-tab ripple-host${t.id === tab ? ' is-active' : ''}" type="button" role="tab" data-clk-tab="${t.id}" aria-selected="${t.id === tab}">
                    <span class="clk-tab__icon">${icon(t.icon, 18)}</span><span>${t.label}</span>
                    ${t.id === 'alarms' && state.alarms.filter((a) => a.enabled).length ? `<i class="clk-tab__badge">${state.alarms.filter((a) => a.enabled).length}</i>` : ''}
                    ${t.id === 'timer' && state.timer.running ? '<i class="clk-tab__live"></i>' : ''}
                  </button>`).join('')}
              </nav>
              <div class="clk-rail__foot">${icon('shield', 12)} Local only</div>
            </aside>
            <main class="clk-main hide-scrollbar" id="clk-main" role="tabpanel">
              <div class="clk-main__inner">${viewHTML()}</div>
            </main>
          </div>
          ${pickerHTML()}
          ${ringHTML()}
        </div>`;
      updateDynamic();
      root.querySelector('#clk-main')?.classList.add('is-enter');
    };

    function nowLine() {
      const n = new Date();
      return `${n.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}`;
    }

    /* ------------------------------------------------------------ timer ops */

    const startTimer = () => {
      const ms = (timerDraft.minutes * 60 + timerDraft.seconds) * 1000;
      if (ms <= 0) return;
      state.timer = { endsAt: Date.now() + ms, remainingMs: ms, running: true, totalMs: ms, label: 'Timer' };
      timerDone = false;
      ctx.host.persist();
      render();
    };
    const pauseTimer = () => {
      const t = state.timer;
      t.remainingMs = Math.max(0, t.endsAt - Date.now());
      t.running = false;
      t.endsAt = 0;
      ctx.host.persist();
      render();
    };
    const resumeTimer = () => {
      const t = state.timer;
      const ms = Math.max(1000, t.remainingMs);
      t.endsAt = Date.now() + ms;
      t.running = true;
      timerDone = false;
      ctx.host.persist();
      render();
    };
    const resetTimer = () => {
      state.timer = { endsAt: 0, remainingMs: 0, running: false, totalMs: 0, label: 'Timer' };
      timerDone = false;
      timerDraft = { minutes: 5, seconds: 0 };
      ctx.host.persist();
      render();
    };

    /* --------------------------------------------------------------- events */

    const onClick = (event) => {
      const t = event.target;
      const tabBtn = t.closest('[data-clk-tab]');
      if (tabBtn) { tab = tabBtn.dataset.clkTab; render(); return; }
      const go = t.closest('[data-clk-goto]');
      if (go) { tab = go.dataset.clkGoto; render(); return; }

      // Ringing
      if (t.closest('[data-clk-stopring]')) { stopRinging(); render(); return; }
      if (t.closest('[data-clk-snooze]')) {
        if (ringing) {
          const a = state.alarms.find((x) => x.id === ringing.alarm.id);
          if (a) { a.enabled = true; a.snoozeUntil = Date.now() + 5 * 60 * 1000; }
          ctx.host.persist();
        }
        stopRinging();
        render();
        return;
      }

      // Picker
      if (picker) {
        const stepBtn = t.closest('[data-clk-step]');
        if (stepBtn) {
          const dir = Number(stepBtn.dataset.dir) || 1;
          if (stepBtn.dataset.clkStep === 'hour') {
            picker.hour12 = ((picker.hour12 - 1 + dir + 12) % 12) + 1;
          } else {
            picker.minute = (picker.minute + dir * 5 + 60) % 60;
          }
          render();
          return;
        }
        const periodBtn = t.closest('[data-clk-period]');
        if (periodBtn) { picker.period = periodBtn.dataset.clkPeriod; render(); return; }
        const dayBtn = t.closest('[data-clk-day]');
        if (dayBtn) {
          const d = Number(dayBtn.dataset.clkDay);
          if (picker.days.has(d)) picker.days.delete(d); else picker.days.add(d);
          render();
          return;
        }
        const labelBtn = t.closest('[data-clk-label]');
        if (labelBtn) { picker.label = labelBtn.dataset.clkLabel; render(); return; }
        if (t.closest('[data-clk-picker-cancel]')) { picker = null; render(); return; }
        if (t.closest('[data-clk-picker-save]')) {
          let h24 = picker.hour12 % 12;
          if (picker.period === 'PM') h24 += 12;
          const time = `${pad2(h24)}:${pad2(picker.minute)}`;
          const days = [...picker.days].sort((a, b) => a - b);
          if (picker.id) {
            const a = state.alarms.find((x) => x.id === picker.id);
            if (a) { a.time = time; a.days = days; a.label = picker.label || 'Alarm'; a.enabled = true; a.snoozeUntil = 0; }
          } else {
            state.alarms.push({ id: uid('alarm'), time, days, label: picker.label || 'Alarm', enabled: true, snoozeUntil: 0 });
          }
          picker = null;
          ctx.host.persist();
          render();
          return;
        }
      }

      // Alarms
      if (t.closest('[data-clk-alarm-add]')) {
        const n = new Date();
        picker = { id: null, hour12: n.getHours() % 12 || 12, minute: Math.ceil((n.getMinutes() + 1) / 5) * 5 % 60, period: n.getHours() >= 12 ? 'PM' : 'AM', days: new Set(), label: 'Wake up' };
        render();
        return;
      }
      const editBtn = t.closest('[data-clk-alarm-edit]');
      if (editBtn) {
        const a = state.alarms.find((x) => x.id === editBtn.dataset.clkAlarmEdit);
        if (a) {
          const f = fmtAlarm12(a.time);
          picker = { id: a.id, hour12: f.h, minute: f.m, period: f.ampm, days: new Set(a.days || []), label: a.label || 'Alarm' };
          render();
        }
        return;
      }
      const toggleBtn = t.closest('[data-clk-alarm-toggle]');
      if (toggleBtn) {
        const a = state.alarms.find((x) => x.id === toggleBtn.dataset.clkAlarmToggle);
        if (a) { a.enabled = !a.enabled; if (a.enabled) a.snoozeUntil = 0; ctx.host.persist(); render(); }
        return;
      }
      const delBtn = t.closest('[data-clk-alarm-del]');
      if (delBtn) {
        state.alarms = state.alarms.filter((x) => x.id !== delBtn.dataset.clkAlarmDel);
        ctx.host.persist();
        render();
        return;
      }

      // Timer
      const presetBtn = t.closest('[data-clk-preset]');
      if (presetBtn) {
        timerDraft = { minutes: Number(presetBtn.dataset.clkPreset) || 5, seconds: 0 };
        timerDone = false;
        render();
        return;
      }
      const tstep = t.closest('[data-clk-tstep]');
      if (tstep) {
        const dir = Number(tstep.dataset.dir) || 1;
        if (tstep.dataset.clkTstep === 'minutes') {
          timerDraft.minutes = Math.min(99, Math.max(0, timerDraft.minutes + dir));
        } else {
          timerDraft.seconds = (timerDraft.seconds + dir + 60) % 60;
        }
        timerDone = false;
        render();
        return;
      }
      const timerAct = t.closest('[data-clk-timer]');
      if (timerAct) {
        const act = timerAct.dataset.clkTimer;
        if (act === 'start') startTimer();
        else if (act === 'pause') pauseTimer();
        else if (act === 'resume') resumeTimer();
        else if (act === 'reset') resetTimer();
        return;
      }

      // Stopwatch
      const stopAct = t.closest('[data-clk-stopact]');
      if (stopAct) {
        const act = stopAct.dataset.clkStopact;
        if (act === 'toggle') {
          if (stopRunning) { stopElapsed = currentElapsed(); stopRunning = false; }
          else { stopStart = performance.now(); stopRunning = true; }
          render();
        } else if (act === 'reset') {
          stopRunning = false; stopElapsed = 0; laps = [];
          render();
        } else if (act === 'lap' && stopRunning) {
          laps.unshift(currentElapsed());
          const list = root.querySelector('#clk-laps');
          if (list) list.innerHTML = laps.map((l, i) => `<div class="clk-lap"><span>Lap ${laps.length - i}</span><strong>${fmtStopwatch(l)}</strong></div>`).join('');
        }
      }
    };

    const tick = () => {
      checkAlarms();
      updateDynamic();
      if (tab === 'stopwatch' && stopRunning) {
        const el = root.querySelector('#clk-stop-time');
        if (el) el.textContent = fmtStopwatch(currentElapsed());
        const arc = root.querySelector('#clk-stop-arc');
        if (arc) {
          const frac = (currentElapsed() % 60000) / 60000;
          arc.setAttribute('stroke-dashoffset', String((326.73 * (1 - frac)).toFixed(2)));
        }
      }
      if (tab === 'timer' && state.timer.running) {
        const el = root.querySelector('#clk-timer-time');
        const remain = timerRemaining();
        if (el) el.textContent = fmtCountdown(remain);
        const arc = root.querySelector('.clk-ring-fg--timer');
        if (arc) arc.setAttribute('stroke-dashoffset', String((326.73 * (1 - Math.max(0, Math.min(1, remain / timerTotal())))).toFixed(2)));
      }
      if (tab === 'clock' && !picker && !ringing && state.timer.running) {
        const chip = root.querySelector('[data-clk-goto="timer"]');
        if (chip) chip.innerHTML = `${icon('timer', 13)} Timer ${fmtCountdown(timerRemaining())}`;
      }
    };

    const onKey = (event) => {
      if (event.key === 'Escape') {
        if (ringing) { stopRinging(); render(); event.stopPropagation(); }
        else if (picker) { picker = null; render(); event.stopPropagation(); }
      }
    };

    root.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    render();
    tickTimer = window.setInterval(tick, 250);
    tick();

    return {
      refresh: () => { if (!picker && !ringing) render(); },
      destroy() {
        window.clearInterval(tickTimer);
        window.clearTimeout(saveTimer);
        window.clearTimeout(timerDoneTimer);
        stopRinging();
        root.removeEventListener('click', onClick);
        document.removeEventListener('keydown', onKey);
        if (state.timer.running) state.timer.remainingMs = Math.max(0, state.timer.endsAt - Date.now());
        ctx.host.persist();
      },
    };
  },
};
