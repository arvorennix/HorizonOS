import {
  appbar, icon, escapeHTML, weatherIcon, weatherCondition, convertTemp, tempUnitLabel, pad2, localISO, switchRow,
} from '../shared.js';

const WIDGETS = [
  { id: 'clock', label: 'Clock', sub: 'Time and date' },
  { id: 'weather', label: 'Weather', sub: 'Current conditions' },
  { id: 'apps', label: 'Quick apps', sub: 'Four one-tap apps' },
  { id: 'calendar', label: 'Calendar', sub: 'Today’s events' },
  { id: 'reminders', label: 'Reminders', sub: 'Your next open tasks' },
];
const QUICK_APPS = ['weather', 'calendar', 'notes', 'music'];

export default {
  id: 'widget-board',
  name: 'Widget Board',
  blurb: 'A photo grid with live widgets',
  accent: '#bf5af2',
  mount(root, ctx) {
    const state = ctx.state;
    const defaults = { bgId: '', visible: { clock: true, weather: true, apps: true, calendar: true, reminders: true } };
    state.widgetBoard = { ...defaults, ...(state.widgetBoard || {}), visible: { ...defaults.visible, ...(state.widgetBoard?.visible || {}) } };
    let editing = false;
    let unsubWeather = null;
    let clockTimer = 0;

    const now = new Date();
    const todayISO = localISO(now);
    const unit = () => (state.units?.temp === 'C' ? 'C' : 'F');

    const boardHTML = () => {
      const snap = ctx.photos.snapshot();
      const bg = (state.widgetBoard.bgId && snap.items.find((it) => it.id === state.widgetBoard.bgId)) || snap.current || snap.items[0];
      const v = state.widgetBoard.visible;
      const t = now;
      const events = (state.calendar?.events || []).filter((e) => e.date === todayISO).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
      const reminders = (state.reminders || []).filter((r) => !r.done).slice(0, 3);
      const data = ctx.weather.data;
      const cur = data?.current;
      const cond = cur ? weatherCondition(cur.code, cur.isDay) : null;

      const widget = (id, cls, inner) => v[id] ? `<section class="wb-widget ${cls}" data-wb-widget="${id}">${inner}</section>` : '';

      return `
        <div class="wb-board" id="wb-board" style="--wb-art:${bg?.gradient || 'linear-gradient(135deg,#16222c,#314b58)'}">
          ${bg ? `<img class="wb-board__bg" src="${escapeHTML(bg.src)}" alt="" decoding="async">` : ''}
          <span class="wb-board__shade" aria-hidden="true"></span>
          <div class="wb-grid" aria-label="Widget grid, 5 columns by 6 rows">
            ${widget('clock', 'wb-w--clock', `
              <span class="wb-widget__glass"></span>
              <div class="wb-clock"><strong id="wb-time">${t.getHours() % 12 || 12}:${pad2(t.getMinutes())}</strong><small id="wb-ampm">${t.getHours() >= 12 ? 'PM' : 'AM'}</small></div>
              <span class="wb-sub" id="wb-date">${t.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}</span>`)}
            ${widget('weather', 'wb-w--weather', `
              <span class="wb-widget__glass"></span>
              <div class="wb-weather__top"><span class="wb-eyebrow">${icon('mapPin', 11)} ${escapeHTML((data?.location?.name || 'Local').split(',')[0])}</span><span>${cur ? weatherIcon(cond.kind, 'wicon') : ''}</span></div>
              <div class="wb-weather__temp">${cur ? `<strong>${convertTemp(cur.temp, unit())}°</strong><small>${tempUnitLabel(unit())}</small>` : `<strong>--°</strong>`}</div>
              <span class="wb-sub">${cond ? escapeHTML(cond.label) : 'Loading forecast…'}</span>`)}
            ${widget('apps', 'wb-w--apps', `
              <span class="wb-widget__glass"></span>
              <span class="wb-eyebrow">${icon('grid', 11)} Quick apps</span>
              <div class="wb-quick">
                ${QUICK_APPS.map((id) => `<button class="wb-quick__app ripple-host" type="button" data-wb-app="${id}" aria-label="Open ${id}"><img src="apps/icons/${id}.png" alt=""><span>${id === 'weather' ? 'Weather' : id === 'calendar' ? 'Calendar' : id === 'notes' ? 'Notes' : 'Music'}</span></button>`).join('')}
              </div>`)}
            ${widget('calendar', 'wb-w--calendar', `
              <span class="wb-widget__glass"></span>
              <span class="wb-eyebrow">${icon('calendar', 11)} Today</span>
              <strong class="wb-cal__date">${t.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}</strong>
              <div class="wb-cal__list">
                ${events.length ? events.slice(0, 2).map((e) => `<span class="wb-cal__row"><i>${escapeHTML(e.time || '—')}</i><span>${escapeHTML(e.title)}</span></span>`).join('') : '<span class="wb-sub">No events today</span>'}
              </div>`)}
            ${widget('reminders', 'wb-w--reminders', `
              <span class="wb-widget__glass"></span>
              <span class="wb-eyebrow">${icon('bell', 11)} Reminders</span>
              <div class="wb-rem__list">
                ${reminders.length ? reminders.map((r) => `<span class="wb-rem__row"><i></i><span>${escapeHTML(r.text)}</span></span>`).join('') : '<span class="wb-sub">All clear. Nothing open.</span>'}
              </div>`)}
          </div>
        </div>`;
    };

    const editHTML = () => `
      <aside class="app-card wb-panel">
        <div class="wb-panel__head">
          <div><span class="app-eyebrow">${icon('palette', 13)} Board setup</span><h2>Photo background</h2></div>
        </div>
        <div class="wb-bgs hide-scrollbar">
          <button class="wb-bg ripple-host${!state.widgetBoard.bgId ? ' is-on' : ''}" type="button" data-wb-bg="" aria-label="Use current photo" aria-pressed="${!state.widgetBoard.bgId}"><span>${icon('photo', 18)}</span><small>Current</small></button>
          ${ctx.photos.snapshot().items.map((it) => `
            <button class="wb-bg ripple-host${state.widgetBoard.bgId === it.id ? ' is-on' : ''}" type="button" data-wb-bg="${escapeHTML(it.id)}" aria-label="Use ${escapeHTML(it.name)}" aria-pressed="${state.widgetBoard.bgId === it.id}">
              <img src="${escapeHTML(it.src)}" alt="" loading="lazy" decoding="async"><small>${escapeHTML(it.name.split(' ')[0])}</small>
            </button>`).join('')}
        </div>
        <div class="wb-panel__head wb-panel__head--second"><div><span class="app-eyebrow">${icon('grid', 13)} Widgets</span><h2>Show on the 5 × 6 grid</h2></div></div>
        <div class="wb-toggles">
          ${WIDGETS.map((w) => switchRow('data-wb-toggle', w.id, w.label, w.sub, state.widgetBoard.visible[w.id])).join('')}
        </div>
        <p class="wb-panel__hint">The board fills all 30 cells: Clock 2×2, Weather 3×2, Quick apps 2×2, Calendar 3×2, Reminders 5×2. Saved on this device.</p>
      </aside>`;

    const render = () => {
      const snap = ctx.photos.snapshot();
      root.innerHTML = `
        <div class="app-page app-page--widgetboard">
          ${appbar(this, 'Photo background · 5 × 6 grid · live widgets', `
            <button class="app-btn ${editing ? 'app-btn--filled' : 'app-btn--tonal'} ripple-host" type="button" data-wb-edit>${icon(editing ? 'check' : 'edit', 15)} ${editing ? 'Done' : 'Edit board'}</button>`)}
          <div class="app-body wb-body${editing ? ' is-editing' : ''}">
            <div class="wb-stage">${boardHTML()}</div>
            ${editing ? editHTML() : ''}
          </div>
        </div>`;
    };

    const updateClock = () => {
      const t = new Date();
      const timeEl = root.querySelector('#wb-time');
      if (!timeEl) return;
      timeEl.textContent = `${t.getHours() % 12 || 12}:${pad2(t.getMinutes())}`;
      const ampm = root.querySelector('#wb-ampm');
      if (ampm) ampm.textContent = t.getHours() >= 12 ? 'PM' : 'AM';
    };

    const onClick = (event) => {
      if (event.target.closest('[data-wb-edit]')) { editing = !editing; render(); return; }
      const bg = event.target.closest('[data-wb-bg]');
      if (bg) { state.widgetBoard.bgId = bg.dataset.wbBg; ctx.host.persist(); render(); return; }
      const toggle = event.target.closest('[data-wb-toggle]');
      if (toggle) {
        const key = toggle.dataset.wbToggle;
        state.widgetBoard.visible[key] = !state.widgetBoard.visible[key];
        ctx.host.persist();
        render();
        return;
      }
      const appBtn = event.target.closest('[data-wb-app]');
      if (appBtn) {
        ctx.host.openApp(appBtn.dataset.wbApp, appBtn);
      }
    };

    root.addEventListener('click', onClick);
    unsubWeather = ctx.weather.subscribe(() => { if (root.querySelector('#wb-board')) render(); });
    clockTimer = window.setInterval(updateClock, 1000);
    render();
    return {
      refresh: () => { if (root.querySelector('#wb-board')) render(); },
      destroy() {
        window.clearInterval(clockTimer);
        if (unsubWeather) unsubWeather();
        root.removeEventListener('click', onClick);
      },
    };
  },
};
