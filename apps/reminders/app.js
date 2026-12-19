import { appbar, icon, escapeHTML, uid } from '../shared.js';

export default {
  id: 'reminders',
  name: 'Reminders',
  blurb: 'Small tasks, saved locally',
  accent: '#ff9f0a',
  mount(root, ctx) {
    const state = ctx.state;
    if (!Array.isArray(state.reminders)) state.reminders = [];
    let filter = 'open';

    const fmtRemind = (ts) => {
      const d = new Date(ts);
      const today = new Date();
      const time = `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() >= 12 ? 'PM' : 'AM'}`;
      return d.toDateString() === today.toDateString() ? time : `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${time}`;
    };

    const rowHTML = (r) => `
      <div class="rem-row${r.done ? ' is-done' : ''}" data-rem-id="${escapeHTML(r.id)}">
        <button class="rem-check ripple-host" type="button" data-rem-toggle="${escapeHTML(r.id)}" role="checkbox" aria-checked="${r.done}" aria-label="Mark ${escapeHTML(r.text)} as ${r.done ? 'not done' : 'done'}">${icon('check', 15, 2.6)}</button>
        <span class="rem-text">${escapeHTML(r.text)}</span>
        ${!r.done && r.remindAt ? `<span class="rem-time">${icon('clock', 12)} ${escapeHTML(fmtRemind(r.remindAt))}</span>` : ''}
        <button class="app-iconbtn app-iconbtn--danger ripple-host" type="button" data-rem-delete="${escapeHTML(r.id)}" aria-label="Delete reminder">${icon('trash', 15)}</button>
      </div>`;

    const render = () => {
      const open = state.reminders.filter((r) => !r.done);
      const done = state.reminders.filter((r) => r.done);
      const shown = filter === 'open' ? open : done;
      root.innerHTML = `
        <div class="app-page app-page--reminders">
          ${appbar(this, `${open.length} open · ${done.length} done`)}
          <div class="app-body rem-body">
            <div class="rem-main app-card">
              <form class="rem-form" id="rem-form" autocomplete="off">
                <span class="rem-form__icon">${icon('plus', 18)}</span>
                <input class="app-input" id="rem-input" type="text" maxlength="120" placeholder="Add a reminder…" aria-label="New reminder">
                <input class="app-input rem-time-input" id="rem-time" type="time" aria-label="Reminder time (optional)" title="Optional reminder time">
                <button class="app-btn app-btn--filled ripple-host" type="submit">Add</button>
              </form>
              <div class="rem-tabs">
                <button class="app-seg__btn ripple-host${filter === 'open' ? ' is-on' : ''}" type="button" data-rem-filter="open" aria-pressed="${filter === 'open'}">To do · ${open.length}</button>
                <button class="app-seg__btn ripple-host${filter === 'done' ? ' is-on' : ''}" type="button" data-rem-filter="done" aria-pressed="${filter === 'done'}">Done · ${done.length}</button>
              </div>
              <div class="rem-list hide-scrollbar" id="rem-list">
                ${shown.length ? shown.map(rowHTML).join('') : `
                  <div class="app-empty">
                    <span class="app-empty__icon">${icon(filter === 'open' ? 'bell' : 'check', 24)}</span>
                    <strong>${filter === 'open' ? 'All clear' : 'Nothing finished yet'}</strong>
                    <p>${filter === 'open' ? 'Reminders stay on this device.' : 'Completed reminders will collect here.'}</p>
                  </div>`}
              </div>
            </div>
            <aside class="rem-side">
              <div class="app-card rem-side-card">
                <span class="app-eyebrow">${icon('sparkle', 13)} Local only</span>
                <strong>${state.reminders.length ? `${state.reminders.length} reminder${state.reminders.length === 1 ? '' : 's'} on this device` : 'No reminders yet'}</strong>
                <p>Reminders save as you type and never leave this device.</p>
              </div>
              ${done.length ? `<button class="app-btn app-btn--tonal ripple-host rem-clear" type="button" data-rem-clear>${icon('trash', 15)} Clear completed (${done.length})</button>` : ''}
            </aside>
          </div>
        </div>`;
    };

    const onClick = (event) => {
      const toggle = event.target.closest('[data-rem-toggle]');
      if (toggle) {
        const r = state.reminders.find((x) => x.id === toggle.dataset.remToggle);
        if (r) { r.done = !r.done; ctx.host.persist(); render(); }
        return;
      }
      const del = event.target.closest('[data-rem-delete]');
      if (del) {
        state.reminders = state.reminders.filter((x) => x.id !== del.dataset.remDelete);
        ctx.host.persist(); render();
        return;
      }
      const f = event.target.closest('[data-rem-filter]');
      if (f) { filter = f.dataset.remFilter; render(); return; }
      if (event.target.closest('[data-rem-clear]')) {
        state.reminders = state.reminders.filter((x) => !x.done);
        ctx.host.persist(); render();
      }
    };

    const onSubmit = (event) => {
      if (event.target.id !== 'rem-form') return;
      event.preventDefault();
      const input = root.querySelector('#rem-input');
      const text = (input?.value || '').trim();
      if (!text) { input?.focus(); return; }
      let remindAt = 0;
      const timeVal = root.querySelector('#rem-time')?.value || '';
      if (/^\d{2}:\d{2}$/.test(timeVal)) {
        const [h, m] = timeVal.split(':').map(Number);
        const d = new Date();
        const target = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m, 0, 0);
        if (target.getTime() <= Date.now()) target.setDate(target.getDate() + 1);
        remindAt = target.getTime();
      }
      state.reminders.unshift({ id: uid('rem'), text, done: false, createdAt: Date.now(), remindAt, alerted: false });
      filter = 'open';
      ctx.host.persist();
      render();
      root.querySelector('#rem-input')?.focus();
    };

    root.addEventListener('click', onClick);
    root.addEventListener('submit', onSubmit);
    render();
    return {
      destroy() {
        ctx.host.persist();
        root.removeEventListener('click', onClick);
        root.removeEventListener('submit', onSubmit);
      },
    };
  },
};
