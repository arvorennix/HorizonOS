import { appbar, icon, escapeHTML, pad2 } from '../shared.js';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const CITIES = [
  { name: 'Cupertino', zone: 'America/Los_Angeles' },
  { name: 'New York', zone: 'America/New_York' },
  { name: 'London', zone: 'Europe/London' },
  { name: 'Tokyo', zone: 'Asia/Tokyo' },
  { name: 'Sydney', zone: 'Australia/Sydney' },
];

function fmtStopwatch(ms) {
  const total = Math.max(0, Math.floor(ms));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const cs = Math.floor((total % 1000) / 10);
  return `${pad2(m)}:${pad2(s)}.${pad2(cs)}`;
}

export default {
  id: 'clock',
  name: 'Clock',
  blurb: 'Clock, world times, stopwatch',
  accent: '#ff9f0a',
  mount(root, ctx) {
    let tab = 'clock';
    let stopRunning = false;
    let stopElapsed = 0;
    let stopStart = 0;
    let laps = [];
    let timer = 0;

    const ticks = Array.from({ length: 60 }, (_, i) => {
      const major = i % 5 === 0;
      const a = (i * 6 * Math.PI) / 180;
      const r1 = major ? 39 : 42;
      const r2 = 46;
      return `<line x1="${(50 + Math.sin(a) * r1).toFixed(2)}" y1="${(50 - Math.cos(a) * r1).toFixed(2)}" x2="${(50 + Math.sin(a) * r2).toFixed(2)}" y2="${(50 - Math.cos(a) * r2).toFixed(2)}" class="${major ? 'cl-tick cl-tick--major' : 'cl-tick'}"/>`;
    }).join('');

    const viewHTML = () => {
      if (tab === 'world') {
        return `<div class="cl-world">${CITIES.map((c) => `
          <div class="app-card cl-world-row" data-world-zone="${c.zone}">
            <span class="cl-world__city"><strong>${c.name}</strong><small data-world-date>—</small></span>
            <span class="cl-world__time" data-world-time>--:--</span>
          </div>`).join('')}</div>`;
      }
      if (tab === 'stopwatch') {
        return `
          <div class="app-card cl-stop">
            <div class="cl-stop__ring">
              <span class="cl-stop__time" id="cl-stop-time">${fmtStopwatch(currentElapsed())}</span>
              <small>Stopwatch</small>
            </div>
            <div class="cl-stop__actions">
              <button class="app-btn app-btn--tonal ripple-host" type="button" data-stop="lap" ${stopRunning ? '' : 'disabled'}>${icon('timer', 15)} Lap</button>
              <button class="app-btn ${stopRunning ? 'app-btn--danger' : 'app-btn--filled'} ripple-host cl-stop__main" type="button" data-stop="toggle">${icon(stopRunning ? 'pause' : 'play', 16)} ${stopRunning ? 'Pause' : (stopElapsed > 0 ? 'Resume' : 'Start')}</button>
              <button class="app-btn app-btn--tonal ripple-host" type="button" data-stop="reset">${icon('refresh', 15)} Reset</button>
            </div>
            <div class="cl-laps hide-scrollbar" id="cl-laps">
              ${laps.length ? laps.map((l, i) => `<div class="cl-lap"><span>Lap ${laps.length - i}</span><strong>${fmtStopwatch(l)}</strong></div>`).join('') : '<p class="cl-laps__empty">Laps show here after you press Lap.</p>'}
            </div>
          </div>`;
      }
      return `
        <div class="cl-clock">
          <div class="cl-analog app-card">
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r="48" class="cl-face"/>
              ${ticks}
              <line id="cl-hour" x1="50" y1="50" x2="50" y2="27" class="cl-hand cl-hand--hour"/>
              <line id="cl-min" x1="50" y1="50" x2="50" y2="17" class="cl-hand cl-hand--min"/>
              <line id="cl-sec" x1="50" y1="54" x2="50" y2="14" class="cl-hand cl-hand--sec"/>
              <circle cx="50" cy="50" r="2.6" class="cl-pin"/>
            </svg>
          </div>
          <div class="cl-digital">
            <span class="app-eyebrow">${icon('clock', 13)} Local time</span>
            <div class="cl-digital__time"><strong id="cl-time">--:--</strong><small id="cl-ampm"></small></div>
            <div class="cl-digital__date" id="cl-date">—</div>
            <div class="cl-digital__chips">
              <span class="app-pill">${CITIES.length} world clocks</span>
              <span class="app-pill">Stopwatch ready</span>
            </div>
          </div>
        </div>`;
    };

    function currentElapsed() {
      return stopElapsed + (stopRunning ? performance.now() - stopStart : 0);
    }

    const updateClock = () => {
      const now = new Date();
      const h = now.getHours() % 12 || 12;
      const timeEl = root.querySelector('#cl-time');
      if (timeEl) {
        timeEl.textContent = `${h}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`;
        const ampm = root.querySelector('#cl-ampm');
        if (ampm) ampm.textContent = now.getHours() >= 12 ? 'PM' : 'AM';
        const date = root.querySelector('#cl-date');
        if (date) date.textContent = `${WEEKDAYS[now.getDay()]}, ${MONTHS[now.getMonth()]} ${now.getDate()}`;
        const secDeg = now.getSeconds() * 6;
        const minDeg = now.getMinutes() * 6 + now.getSeconds() * 0.1;
        const hourDeg = (now.getHours() % 12) * 30 + now.getMinutes() * 0.5;
        const setHand = (id, deg) => {
          const el = root.querySelector(id);
          if (el) el.setAttribute('transform', `rotate(${deg} 50 50)`);
        };
        setHand('#cl-sec', secDeg);
        setHand('#cl-min', minDeg);
        setHand('#cl-hour', hourDeg);
      }
      if (tab === 'world') {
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
      if (tab === 'stopwatch') {
        const el = root.querySelector('#cl-stop-time');
        if (el) el.textContent = fmtStopwatch(currentElapsed());
      }
    };

    const render = () => {
      root.innerHTML = `
        <div class="app-page app-page--clock">
          ${appbar(this, 'Time, world clocks, stopwatch')}
          <div class="app-body cl-body">
            <div class="cl-main app-card">${viewHTML()}</div>
            <nav class="cl-tabs app-card" aria-label="Clock sections">
              <button class="cl-tab ripple-host${tab === 'clock' ? ' is-active' : ''}" type="button" data-cl-tab="clock">${icon('clock', 22)}<span>Clock</span></button>
              <button class="cl-tab ripple-host${tab === 'world' ? ' is-active' : ''}" type="button" data-cl-tab="world">${icon('globe', 22)}<span>World</span></button>
              <button class="cl-tab ripple-host${tab === 'stopwatch' ? ' is-active' : ''}" type="button" data-cl-tab="stopwatch">${icon('timer', 22)}<span>Stopwatch</span></button>
            </nav>
          </div>
        </div>`;
      updateClock();
    };

    const onClick = (event) => {
      const tabBtn = event.target.closest('[data-cl-tab]');
      if (tabBtn) { tab = tabBtn.dataset.clTab; render(); return; }
      const stopBtn = event.target.closest('[data-stop]');
      if (!stopBtn) return;
      const action = stopBtn.dataset.stop;
      if (action === 'toggle') {
        if (stopRunning) {
          stopElapsed = currentElapsed();
          stopRunning = false;
        } else {
          stopStart = performance.now();
          stopRunning = true;
        }
        render();
      } else if (action === 'reset') {
        stopRunning = false; stopElapsed = 0; laps = [];
        render();
      } else if (action === 'lap' && stopRunning) {
        laps.unshift(currentElapsed());
        const list = root.querySelector('#cl-laps');
        if (list) list.innerHTML = laps.map((l, i) => `<div class="cl-lap"><span>Lap ${laps.length - i}</span><strong>${fmtStopwatch(l)}</strong></div>`).join('');
      }
    };

    root.addEventListener('click', onClick);
    render();
    timer = window.setInterval(updateClock, 100);
    return {
      destroy() {
        window.clearInterval(timer);
        root.removeEventListener('click', onClick);
      },
    };
  },
};
