import {
  icon, escapeHTML, weatherIcon, weatherCondition, convertTemp, tempUnitLabel, pad2, localISO, uid,
} from '../shared.js';

const COLS = 5;
const ROWS = 6;
const HOLD_MS = 520;
const DRAG_SLOP = 9;

const WIDGET_DEFS = [
  { type: 'clock', label: 'Clock', icon: 'clock', sub: 'Time and date' },
  { type: 'weather', label: 'Weather', icon: 'cloud', sub: 'Live conditions' },
  { type: 'apps', label: 'Quick apps', icon: 'grid', sub: 'App icons' },
  { type: 'calendar', label: 'Calendar', icon: 'calendar', sub: 'Today’s events' },
  { type: 'reminders', label: 'Reminders', icon: 'bell', sub: 'Open tasks' },
  { type: 'notes', label: 'Notes', icon: 'edit', sub: 'Latest note' },
  { type: 'photo', label: 'Photo', icon: 'photo', sub: 'Picture frame' },
];

const SPANS = {
  clock: [2, 2],
  weather: [3, 2],
  apps: [2, 2],
  calendar: [3, 2],
  reminders: [2, 2],
  notes: [2, 2],
  photo: [3, 2],
};

const QUICK_APPS = [
  { id: 'weather', label: 'Weather' },
  { id: 'notes', label: 'Notes' },
  { id: 'music', label: 'Music' },
  { id: 'calendar', label: 'Calendar' },
];

/** First-fit packing on the fixed 5 × 6 grid. Returns null when an item cannot fit. */
function pack(items) {
  const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  const out = [];
  for (const item of items) {
    const span = SPANS[item.type];
    if (!span) continue;
    const [w, h] = span;
    let placed = false;
    for (let r = 0; r <= ROWS - h && !placed; r += 1) {
      for (let c = 0; c <= COLS - w && !placed; c += 1) {
        let ok = true;
        for (let rr = r; rr < r + h && ok; rr += 1) {
          for (let cc = c; cc < c + w; cc += 1) {
            if (grid[rr][cc]) { ok = false; break; }
          }
        }
        if (!ok) continue;
        for (let rr = r; rr < r + h; rr += 1) {
          for (let cc = c; cc < c + w; cc += 1) grid[rr][cc] = true;
        }
        out.push({ ...item, col: c + 1, row: r + 1, w, h });
        placed = true;
      }
    }
    if (!placed) return null;
  }
  return out;
}

/** Pack as many items as fit, keeping state clean if saved data is too dense. */
function fitItems(items) {
  const kept = [];
  for (const item of items) {
    if (pack([...kept, item])) kept.push(item);
  }
  return kept;
}

function formatEventTime(t) {
  if (!t) return 'All day';
  const [h, m] = String(t).split(':').map(Number);
  if (!Number.isFinite(h)) return 'All day';
  return `${h % 12 || 12}:${pad2(m || 0)} ${h >= 12 ? 'PM' : 'AM'}`;
}

export default {
  id: 'widget-board',
  name: 'Widget Board',
  blurb: 'Your widgets, on your photos',
  accent: '#bf5af2',
  mount(root, ctx) {
    const state = ctx.state;
    const raw = state.widgetBoard && typeof state.widgetBoard === 'object' ? state.widgetBoard : {};
    const wb = { bgId: typeof raw.bgId === 'string' ? raw.bgId : '', items: [] };
    if (Array.isArray(raw.items)) {
      wb.items = fitItems(raw.items.filter((it) => it && typeof it === 'object' && SPANS[it.type]).map((it) => ({
        id: String(it.id || uid('wbd')),
        type: it.type,
      })));
    }
    state.widgetBoard = wb;

    let editing = false;
    let settled = false;
    let settleTimer = 0;
    let recentId = null;
    let trayNote = '';
    let noteTimer = 0;
    let recentTimer = 0;
    let clockTimer = 0;
    let longTimer = 0;
    let longStart = null;
    let suppressClickUntil = 0;
    let drag = null;
    let unsubWeather = null;
    let unsubPhotos = null;
    let destroyed = false;

    const unit = () => (state.units?.temp === 'C' ? 'C' : 'F');

    const currentPhoto = () => {
      const snap = ctx.photos.snapshot();
      if (wb.bgId) {
        const picked = snap.items.find((it) => it.id === wb.bgId);
        if (picked) return picked;
      }
      return snap.current || snap.items[0] || null;
    };

    const banner = (text) => {
      trayNote = text;
      window.clearTimeout(noteTimer);
      noteTimer = window.setTimeout(() => {
        trayNote = '';
        const el = root.querySelector('.wbd-tray__note');
        if (el) { el.textContent = ''; el.classList.remove('is-visible'); }
        const tray = root.querySelector('.wbd-tray');
        if (tray) tray.classList.remove('is-shake');
      }, 2400);
    };

    const widgetHTML = (p, now) => {
      const attrs = `style="grid-column:${p.col} / span ${p.w};grid-row:${p.row} / span ${p.h};--wbd-i:${p.row * COLS + p.col}"`;
      const remove = editing ? `<button class="wbd-remove ripple-host" type="button" data-wbd-remove="${escapeHTML(p.id)}" aria-label="Remove widget">${icon('close', 13, 2.6)}</button>` : '';
      const fresh = p.id === recentId ? ' is-new' : '';
      const base = `class="wbd-widget wbd-w-${p.type}${editing ? ' is-editable' : ''}${fresh}" data-wbd-widget="${escapeHTML(p.id)}" data-wbd-type="${p.type}" ${attrs}`;

      if (p.type === 'clock') {
        return `
          <section ${base}>
            <span class="wbd-glass" aria-hidden="true"></span>
            ${remove}
            <span class="wbd-eyebrow">${icon('clock', 12)} Clock</span>
            <div class="wbd-clock">
              <strong id="wbd-time">${now.getHours() % 12 || 12}:${pad2(now.getMinutes())}</strong>
              <small id="wbd-ampm">${now.getHours() >= 12 ? 'PM' : 'AM'}</small>
            </div>
            <span class="wbd-sub" id="wbd-date">${escapeHTML(now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }))}</span>
          </section>`;
      }

      if (p.type === 'weather') {
        const data = ctx.weather.data;
        const cur = data?.current;
        const cond = cur ? weatherCondition(cur.code, cur.isDay) : null;
        const today = data?.today;
        const u = unit();
        return `
          <section ${base} data-wbd-open="weather">
            <span class="wbd-glass" aria-hidden="true"></span>
            ${remove}
            <div class="wbd-wx__top">
              <span class="wbd-eyebrow">${icon('mapPin', 12)} ${escapeHTML((data?.location?.name || 'Local').split(',')[0])}</span>
              <span class="wbd-wx__icon">${cur ? weatherIcon(cond.kind, 'wicon wbd-wicon') : icon('cloud', 20)}</span>
            </div>
            <div class="wbd-wx__main">
              <div class="wbd-wx__temp">${cur ? `<strong>${convertTemp(cur.temp, u)}°</strong><small>${tempUnitLabel(u)}</small>` : '<strong>--°</strong>'}</div>
              <div class="wbd-wx__meta">
                <strong>${cond ? escapeHTML(cond.label) : 'Loading…'}</strong>
                ${today && cur ? `<small>H ${convertTemp(today.max, u)}° · L ${convertTemp(today.min, u)}°</small>` : ''}
              </div>
            </div>
          </section>`;
      }

      if (p.type === 'apps') {
        return `
          <section ${base}>
            <span class="wbd-glass" aria-hidden="true"></span>
            ${remove}
            <div class="wbd-quick" role="group" aria-label="Quick apps">
              ${QUICK_APPS.map((a) => `
                <button class="wbd-quick__app ripple-host" type="button" data-wbd-app="${a.id}" aria-label="Open ${a.label}">
                  <img src="apps/icons/${a.id}.png" alt="" draggable="false" decoding="async">
                </button>`).join('')}
            </div>
          </section>`;
      }

      if (p.type === 'calendar') {
        const todayISO = localISO(now);
        const events = (state.calendar?.events || [])
          .filter((e) => e.date === todayISO)
          .sort((a, b) => (a.time || '').localeCompare(b.time || ''));
        const shown = events.slice(0, 2);
        const more = events.length - shown.length;
        return `
          <section ${base} data-wbd-open="calendar">
            <span class="wbd-glass" aria-hidden="true"></span>
            ${remove}
            <div class="wbd-cal__head">
              <div>
                <span class="wbd-eyebrow">${icon('calendar', 12)} Today</span>
                <strong class="wbd-cal__date">${escapeHTML(now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }))}</strong>
              </div>
              <span class="wbd-cal__count">${events.length}</span>
            </div>
            <div class="wbd-cal__list">
              ${shown.length
                ? shown.map((e) => `<span class="wbd-cal__row"><i>${escapeHTML(formatEventTime(e.time))}</i><span>${escapeHTML(e.title)}</span></span>`).join('')
                : '<span class="wbd-sub">No events today</span>'}
              ${more > 0 ? `<span class="wbd-cal__more">+${more} more</span>` : ''}
            </div>
          </section>`;
      }

      if (p.type === 'reminders') {
        const open = (state.reminders || []).filter((r) => !r.done).slice(0, 3);
        return `
          <section ${base} data-wbd-open="reminders">
            <span class="wbd-glass" aria-hidden="true"></span>
            ${remove}
            <span class="wbd-eyebrow">${icon('bell', 12)} Reminders</span>
            <div class="wbd-rem__list">
              ${open.length
                ? open.map((r) => `<span class="wbd-rem__row"><i aria-hidden="true"></i><span>${escapeHTML(r.text)}</span></span>`).join('')
                : '<span class="wbd-sub">All clear</span>'}
            </div>
          </section>`;
      }

      if (p.type === 'notes') {
        const notes = Array.isArray(state.notes) ? [...state.notes].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)) : [];
        const top = notes[0];
        const snippet = top ? (top.body || '').replace(/\s+/g, ' ').trim().slice(0, 90) : '';
        return `
          <section ${base} data-wbd-open="notes">
            <span class="wbd-glass" aria-hidden="true"></span>
            ${remove}
            <span class="wbd-eyebrow">${icon('edit', 12)} Notes</span>
            ${top ? `
              <strong class="wbd-note__title">${escapeHTML(top.title || 'Untitled note')}</strong>
              <p class="wbd-note__body">${escapeHTML(snippet || 'No text yet')}</p>` : `
              <div class="wbd-note__empty">${icon('edit', 18)}<span>No notes yet</span></div>`}
          </section>`;
      }

      if (p.type === 'photo') {
        const snap = ctx.photos.snapshot();
        const item = currentPhoto();
        const taken = item?.takenAt ? new Date(item.takenAt) : null;
        const dateLabel = taken && Number.isFinite(taken.getTime())
          ? taken.toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' })
          : now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
        return `
          <section ${base} data-wbd-open="photo">
            ${item ? `<img class="wbd-photo__img" src="${escapeHTML(item.src)}" alt="" decoding="async" draggable="false">` : ''}
            <span class="wbd-photo__shade" aria-hidden="true"></span>
            ${remove}
            <div class="wbd-photo__meta">
              <span class="wbd-eyebrow">${icon('photo', 12)} ${escapeHTML(item?.name || 'Photo')}</span>
              <strong>${escapeHTML(dateLabel)}</strong>
            </div>
            ${snap.items.length > 1 ? `<span class="wbd-photo__count">${(snap.currentIndex || 0) + 1} / ${snap.items.length}</span>` : ''}
          </section>`;
      }
      return '';
    };

    const trayHTML = () => {
      const snap = ctx.photos.snapshot();
      const have = new Set(wb.items.map((it) => it.type));
      return `
        <div class="wbd-tray__grab" aria-hidden="true"></div>
        <div class="wbd-tray__head">
          <div class="wbd-tray__titles">
            <span class="wbd-tray__eyebrow">Edit board</span>
            <strong>Widgets</strong>
          </div>
          <button class="wbd-done ripple-host" type="button" data-wbd-done>${icon('check', 15, 2.4)} Done</button>
        </div>
        <div class="wbd-tray__row wbd-tray__widgets hide-scrollbar" role="group" aria-label="Widget types">
          ${WIDGET_DEFS.map((w) => {
            const on = have.has(w.type);
            return `
              <button class="wbd-chip${on ? ' is-added' : ''} ripple-host" type="button" data-wbd-add="${w.type}" ${on ? 'disabled' : ''} aria-pressed="${on}">
                <span class="wbd-chip__icon">${icon(w.icon, 19)}</span>
                <span class="wbd-chip__text"><strong>${w.label}</strong><small>${w.sub}</small></span>
                <span class="wbd-chip__mark" aria-hidden="true">${icon(on ? 'check' : 'plus', 13, 2.4)}</span>
              </button>`;
          }).join('')}
        </div>
        <div class="wbd-tray__row wbd-tray__bgs hide-scrollbar" role="group" aria-label="Board background">
          <button class="wbd-bg-btn${!wb.bgId ? ' is-on' : ''} ripple-host" type="button" data-wbd-bg="" aria-pressed="${!wb.bgId}">
            <span class="wbd-bg-btn__art wbd-bg-btn__art--auto">${icon('sparkle', 16)}</span>
            <small>Current</small>
          </button>
          ${snap.items.map((it) => `
            <button class="wbd-bg-btn${wb.bgId === it.id ? ' is-on' : ''} ripple-host" type="button" data-wbd-bg="${escapeHTML(it.id)}" aria-pressed="${wb.bgId === it.id}" aria-label="Use ${escapeHTML(it.name)}">
              <img class="wbd-bg-btn__art" src="${escapeHTML(it.src)}" alt="" loading="lazy" decoding="async" draggable="false">
              <small>${escapeHTML(it.name.split(' ')[0])}</small>
            </button>`).join('')}
        </div>
        <p class="wbd-tray__note${trayNote ? ' is-visible' : ''}" aria-live="polite">${escapeHTML(trayNote)}</p>`;
    };

    const render = () => {
      if (destroyed) return;
      const oldWidgetsScroll = root.querySelector('.wbd-tray__widgets')?.scrollLeft || 0;
      const oldBgsScroll = root.querySelector('.wbd-tray__bgs')?.scrollLeft || 0;
      const now = new Date();
      const bg = currentPhoto();
      const placements = pack(wb.items) || [];
      root.innerHTML = `
        <div class="app-page app-page--widgetboard wbd-page" data-wbd-editing="${editing ? 'true' : 'false'}" data-wbd-settled="${settled ? 'true' : 'false'}">
          <div class="wbd-bg" aria-hidden="true" style="--wbd-art:${bg?.gradient || 'linear-gradient(135deg,#101821 0%,#283b4a 55%,#57697a 100%)'}">
            ${bg ? `<img class="wbd-bg__blur" src="${escapeHTML(bg.src)}" alt=""><img class="wbd-bg__img" src="${escapeHTML(bg.src)}" alt="">` : ''}
            <span class="wbd-bg__shade"></span>
          </div>
          <div class="wbd-grid" aria-label="Widget board">
            ${placements.map((p) => widgetHTML(p, now)).join('')}
          </div>
          <button class="wbd-editbtn${editing ? ' is-hidden' : ''}" type="button" data-wbd-edit aria-label="Edit widgets">${icon('edit', 19)}</button>
          <section class="wbd-tray${editing ? ' is-open' : ''}" aria-hidden="${editing ? 'false' : 'true'}" role="dialog" aria-label="Widget tray">
            ${trayHTML()}
          </section>
        </div>`;
      const widgetsRow = root.querySelector('.wbd-tray__widgets');
      const bgsRow = root.querySelector('.wbd-tray__bgs');
      if (widgetsRow) widgetsRow.scrollLeft = oldWidgetsScroll;
      if (bgsRow) bgsRow.scrollLeft = oldBgsScroll;
    };

    const markSettled = () => {
      if (settled) return;
      settled = true;
      root.querySelector('.wbd-page')?.setAttribute('data-wbd-settled', 'true');
    };

    const persist = () => {
      state.widgetBoard = { bgId: wb.bgId, items: wb.items.slice() };
      ctx.host.persist();
    };

    const setEditing = (next) => {
      if (editing === next) return;
      editing = next;
      if (!editing) {
        if (drag) { drag = null; }
      }
      window.clearTimeout(longTimer);
      longStart = null;
      render();
    };

    const addWidget = (type) => {
      if (!SPANS[type]) return;
      if (wb.items.some((it) => it.type === type)) return;
      const item = { id: uid('wbd'), type };
      if (!pack([...wb.items, item])) {
        banner('No room for another widget');
        const tray = root.querySelector('.wbd-tray');
        if (tray) {
          tray.classList.remove('is-shake');
          void tray.offsetWidth;
          tray.classList.add('is-shake');
        }
        return;
      }
      wb.items.push(item);
      recentId = item.id;
      trayNote = '';
      persist();
      render();
      window.clearTimeout(recentTimer);
      recentTimer = window.setTimeout(() => {
        recentId = null;
        root.querySelector('.wbd-widget.is-new')?.classList.remove('is-new');
      }, 720);
    };

    const removeWidget = (id) => {
      wb.items = wb.items.filter((it) => it.id !== id);
      trayNote = '';
      persist();
      render();
    };

    const quickSwap = (targetId) => {
      if (!drag || !targetId || drag.id === targetId) return;
      const from = wb.items.findIndex((it) => it.id === drag.id);
      const to = wb.items.findIndex((it) => it.id === targetId);
      if (from < 0 || to < 0) return;
      const next = wb.items.slice();
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      if (!pack(next)) return;
      wb.items = next;
      persist();
      render();
      root.querySelector(`[data-wbd-widget="${CSS.escape(drag.id)}"]`)?.classList.add('is-dragging');
    };

    /* --------------------------------------------------------------- input */

    const onPointerDown = (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (event.target.closest('.wbd-tray')) return;
      if (editing) {
        const widgetEl = event.target.closest('.wbd-widget');
        if (widgetEl && !event.target.closest('.wbd-remove') && !event.target.closest('.wbd-quick__app')) {
          drag = {
            id: widgetEl.dataset.wbdWidget,
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            moved: false,
          };
          return;
        }
        if (!widgetEl) {
          longStart = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
          window.clearTimeout(longTimer);
          longTimer = window.setTimeout(() => {
            if (!longStart || editing !== true) return;
            longStart = null;
            suppressClickUntil = performance.now() + 700;
            setEditing(false);
          }, HOLD_MS);
        }
        return;
      }
      longStart = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
      window.clearTimeout(longTimer);
      longTimer = window.setTimeout(() => {
        if (!longStart || editing) return;
        longStart = null;
        suppressClickUntil = performance.now() + 700;
        try { if (navigator.vibrate) navigator.vibrate(12); } catch (_) { /* optional */ }
        setEditing(true);
      }, HOLD_MS);
    };

    const cancelLong = () => {
      window.clearTimeout(longTimer);
      longTimer = 0;
      longStart = null;
    };

    const onPointerMove = (event) => {
      if (longStart && longStart.pointerId === event.pointerId) {
        if (Math.hypot(event.clientX - longStart.x, event.clientY - longStart.y) > 10) cancelLong();
      }
      if (!drag || drag.pointerId !== event.pointerId || !editing) return;
      const dist = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
      if (!drag.moved) {
        if (dist < DRAG_SLOP) return;
        drag.moved = true;
        root.querySelector('.wbd-page')?.classList.add('is-reordering');
        root.querySelector(`[data-wbd-widget="${CSS.escape(drag.id)}"]`)?.classList.add('is-dragging');
      }
      const under = document.elementFromPoint(event.clientX, event.clientY);
      const over = under && under.closest ? under.closest('.wbd-widget') : null;
      if (over && root.contains(over)) quickSwap(over.dataset.wbdWidget);
    };

    const onPointerEnd = (event) => {
      if (longStart && longStart.pointerId === event.pointerId) cancelLong();
      if (drag && drag.pointerId === event.pointerId) {
        if (drag.moved) suppressClickUntil = performance.now() + 200;
        drag = null;
        root.querySelector('.wbd-page')?.classList.remove('is-reordering');
        root.querySelectorAll('.wbd-widget.is-dragging').forEach((el) => el.classList.remove('is-dragging'));
      }
    };

    const onClickCapture = (event) => {
      if (performance.now() < suppressClickUntil) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    const onContextMenu = (event) => event.preventDefault();

    const onClick = (event) => {
      if (performance.now() < suppressClickUntil) return;
      if (event.target.closest('[data-wbd-done]')) {
        if (editing) setEditing(false);
        return;
      }
      if (event.target.closest('[data-wbd-edit]')) {
        if (!editing) setEditing(true);
        return;
      }
      const addBtn = event.target.closest('[data-wbd-add]');
      if (addBtn) {
        if (editing && !addBtn.disabled) addWidget(addBtn.dataset.wbdAdd);
        return;
      }
      const removeBtn = event.target.closest('[data-wbd-remove]');
      if (removeBtn) {
        event.stopPropagation();
        if (editing) removeWidget(removeBtn.dataset.wbdRemove);
        return;
      }
      const bgBtn = event.target.closest('[data-wbd-bg]');
      if (bgBtn) {
        wb.bgId = bgBtn.dataset.wbdBg || '';
        persist();
        render();
        return;
      }
      if (editing) return;
      const appBtn = event.target.closest('[data-wbd-app]');
      if (appBtn) {
        ctx.host.openApp(appBtn.dataset.wbdApp, appBtn);
        return;
      }
      const openEl = event.target.closest('[data-wbd-open]');
      if (openEl) {
        const target = openEl.dataset.wbdOpen;
        if (target === 'photo') ctx.host.startPictureFrame();
        else ctx.host.openApp(target, openEl);
      }
    };

    const updateClock = () => {
      const t = new Date();
      const timeEl = root.querySelector('#wbd-time');
      if (!timeEl) return;
      timeEl.textContent = `${t.getHours() % 12 || 12}:${pad2(t.getMinutes())}`;
      const ampm = root.querySelector('#wbd-ampm');
      if (ampm) ampm.textContent = t.getHours() >= 12 ? 'PM' : 'AM';
      const date = root.querySelector('#wbd-date');
      if (date) date.textContent = t.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
    };

    root.addEventListener('pointerdown', onPointerDown);
    root.addEventListener('contextmenu', onContextMenu);
    root.addEventListener('click', onClick, true);
    root.addEventListener('click', onClick);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', onPointerEnd);

    unsubWeather = ctx.weather.subscribe(() => {
      if (!destroyed && root.querySelector('.wbd-page')) render();
    });
    if (ctx.photos && typeof ctx.photos.subscribe === 'function') {
      unsubPhotos = ctx.photos.subscribe(() => {
        if (!destroyed && root.querySelector('.wbd-page')) render();
      });
    }
    clockTimer = window.setInterval(updateClock, 1000);
    render();
    settleTimer = window.setTimeout(markSettled, 1000);

    return {
      refresh: () => render(),
      destroy() {
        destroyed = true;
        window.clearInterval(clockTimer);
        window.clearTimeout(longTimer);
        window.clearTimeout(noteTimer);
        window.clearTimeout(recentTimer);
        window.clearTimeout(settleTimer);
        if (unsubWeather) unsubWeather();
        if (unsubPhotos) unsubPhotos();
        root.removeEventListener('pointerdown', onPointerDown);
        root.removeEventListener('contextmenu', onContextMenu);
        root.removeEventListener('click', onClick, true);
        root.removeEventListener('click', onClick);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerEnd);
        window.removeEventListener('pointercancel', onPointerEnd);
      },
    };
  },
};
