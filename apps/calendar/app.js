import { appbar, icon, escapeHTML, uid, localISO, addDays, pad2 } from '../shared.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function fmtTime(t) {
  if (!t) return 'All day';
  const [h, m] = t.split(':').map(Number);
  const h12 = h % 12 || 12;
  return `${h12}:${pad2(m)} ${h >= 12 ? 'PM' : 'AM'}`;
}

export default {
  id: 'calendar',
  name: 'Calendar',
  blurb: 'Month view and local events',
  accent: '#ff453a',
  mount(root, ctx) {
    const state = ctx.state;
    const today = new Date();
    if (!state.calendar || !state.calendar.seeded) {
      const sample = [
        { offset: 0, time: '10:00', title: 'Morning review' },
        { offset: 0, time: '14:30', title: 'Design check-in' },
        { offset: 1, time: '19:00', title: 'Dinner with Sam' },
      ];
      state.calendar = {
        seeded: true,
        events: sample.map((s) => ({ id: uid('ev'), date: localISO(addDays(today, s.offset)), time: s.time, title: s.title })),
      };
      ctx.host.persist();
    }
    let viewYear = today.getFullYear();
    let viewMonth = today.getMonth();
    let selected = localISO(today);

    const eventsOn = (iso) => state.calendar.events.filter((e) => e.date === iso).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
    const selectedDate = () => {
      const [y, m, d] = selected.split('-').map(Number);
      return new Date(y, m - 1, d, 12);
    };

    const render = () => {
      const first = new Date(viewYear, viewMonth, 1, 12);
      const startDay = first.getDay();
      const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
      const cells = [];
      for (let i = 0; i < 42; i++) {
        const d = new Date(viewYear, viewMonth, 1 - startDay + i, 12);
        const iso = localISO(d);
        const inMonth = d.getMonth() === viewMonth;
        const count = eventsOn(iso).length;
        cells.push(`
          <button class="cal-cell ripple-host${inMonth ? '' : ' is-out'}${iso === localISO(today) ? ' is-today' : ''}${iso === selected ? ' is-selected' : ''}${count ? ' has-events' : ''}" type="button" data-cal-day="${iso}" aria-label="${MONTHS[d.getMonth()]} ${d.getDate()}${count ? `, ${count} event${count > 1 ? 's' : ''}` : ''}" aria-pressed="${iso === selected}">
            <span>${d.getDate()}</span>${count ? `<i>${count}</i>` : ''}
          </button>`);
      }
      const sel = selectedDate();
      const list = eventsOn(selected);
      root.innerHTML = `
        <div class="app-page app-page--calendar">
          ${appbar(this, `${state.calendar.events.length} local event${state.calendar.events.length === 1 ? '' : 's'}`, `<button class="app-iconbtn ripple-host" type="button" data-cal-nav="-1" aria-label="Previous month">${icon('chevronLeft', 18)}</button><button class="app-btn app-btn--tonal ripple-host" type="button" data-cal-today>Today</button><button class="app-iconbtn ripple-host" type="button" data-cal-nav="1" aria-label="Next month">${icon('chevronRight', 18)}</button>`)}
          <div class="app-body cal-body">
            <section class="app-card cal-month">
              <div class="cal-month__head"><h2>${MONTHS[viewMonth]} <span>${viewYear}</span></h2><small>Tap a day to see its plans</small></div>
              <div class="cal-weekdays">${WEEKDAYS.map((w) => `<span>${w}</span>`).join('')}</div>
              <div class="cal-grid">${cells.join('')}</div>
            </section>
            <aside class="app-card cal-agenda">
              <div class="cal-agenda__head">
                <div><span class="app-eyebrow">${icon('calendar', 13)} ${WEEKDAYS[sel.getDay()]}</span><h3>${MONTHS[sel.getMonth()]} ${sel.getDate()}</h3></div>
                <span class="cal-count">${list.length}</span>
              </div>
              <div class="cal-events hide-scrollbar">
                ${list.length ? list.map((e) => `
                  <div class="cal-event">
                    <span class="cal-event__time">${escapeHTML(fmtTime(e.time))}</span>
                    <span class="cal-event__title">${escapeHTML(e.title)}</span>
                    <button class="app-iconbtn app-iconbtn--danger ripple-host" type="button" data-cal-del="${escapeHTML(e.id)}" aria-label="Delete ${escapeHTML(e.title)}">${icon('close', 13)}</button>
                  </div>`).join('') : `<div class="cal-empty">${icon('sun', 20)}<span>No events on this day</span></div>`}
              </div>
              <form class="cal-add" id="cal-form" autocomplete="off">
                <input class="app-input cal-add__time" type="time" id="cal-time" aria-label="Event time" value="12:00">
                <input class="app-input cal-add__title" type="text" id="cal-title" maxlength="70" placeholder="Add an event…" aria-label="Event title">
                <button class="app-iconbtn app-iconbtn--filled ripple-host" type="submit" aria-label="Add event">${icon('plus', 17)}</button>
              </form>
            </aside>
          </div>
        </div>`;
    };

    const onClick = (event) => {
      const nav = event.target.closest('[data-cal-nav]');
      if (nav) {
        viewMonth += Number(nav.dataset.calNav);
        if (viewMonth < 0) { viewMonth = 11; viewYear -= 1; }
        if (viewMonth > 11) { viewMonth = 0; viewYear += 1; }
        render(); return;
      }
      if (event.target.closest('[data-cal-today]')) {
        const now = new Date();
        viewYear = now.getFullYear(); viewMonth = now.getMonth(); selected = localISO(now);
        render(); return;
      }
      const day = event.target.closest('[data-cal-day]');
      if (day) {
        selected = day.dataset.calDay;
        const [y, m] = selected.split('-').map(Number);
        viewYear = y; viewMonth = m - 1;
        render(); return;
      }
      const del = event.target.closest('[data-cal-del]');
      if (del) {
        state.calendar.events = state.calendar.events.filter((e) => e.id !== del.dataset.calDel);
        ctx.host.persist(); render();
      }
    };

    const onSubmit = (event) => {
      if (event.target.id !== 'cal-form') return;
      event.preventDefault();
      const title = (root.querySelector('#cal-title')?.value || '').trim();
      const time = root.querySelector('#cal-time')?.value || '';
      if (!title) { root.querySelector('#cal-title')?.focus(); return; }
      state.calendar.events.push({ id: uid('ev'), date: selected, time, title });
      ctx.host.persist();
      render();
      root.querySelector('#cal-title')?.focus();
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
