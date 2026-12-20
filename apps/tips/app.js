import { icon, escapeHTML } from '../shared.js';

const TIPS = [
  {
    icon: 'sparkle',
    tag: 'Dynamic Island',
    title: 'A living Dynamic Island',
    text: 'The pill in the top corner morphs for music, locks, and live activities. When two things are active, a thin divider keeps each one clear. After five quiet seconds on a locked stack, only the lock stays.',
    image: 'assets/weather/clear-day.png',
  },
  {
    icon: 'layers',
    tag: 'Stacks',
    title: 'Stacks that fit any moment',
    text: 'Weather, news, photos, analog, digital, modular, calendar, reminders, notes, and Game Center stacks all share one switcher. Stack previews are real live views, slide smoothly as you swipe, and hold-to-reorder lines them up in a row.',
    image: 'assets/weather/clear-night.png',
  },
  {
    icon: 'grid',
    tag: 'Launchpad',
    title: 'Launchpad and the app dock',
    text: 'Open the launchpad for a blurred, searchable view of every app. Apps fly in together like an iPhone unlock and close all at once. Notifications appear on the left with an X or a swipe-left dismiss. Drag favorites to the dock to pin or reorder them; Return stays fixed.',
    image: 'assets/weather/cloudy.png',
  },
  {
    icon: 'sliders',
    tag: 'Control Center',
    title: 'Everything within one swipe',
    text: 'A swipe down from the top edge brings in Control Center. It has controls only: Wi-Fi, Do Not Disturb, dark mode, night mode, brightness, volume, alarm volume, media, and shortcuts. Notifications live in the launchpad.',
    image: 'assets/weather/storm.png',
  },
  {
    icon: 'moon',
    tag: 'Night mode',
    title: 'Gentle on the eyes at night',
    text: 'Night mode watches the room with the camera when it can, or follows a schedule when it cannot. The display settles into true-black OLED tones and wakes softly for ten seconds when you move or tap.',
    image: 'assets/weather/clear-night.png',
  },
  {
    icon: 'music',
    tag: 'Music',
    title: 'Sound that moves with the room',
    text: 'Add music in almost any audio format from your device. The Dynamic Island shows music only while a song plays; tap it and the island expands into a full-screen quick player. Playback continues when you close the Music app.',
    image: 'assets/weather/clear-day.png',
  },
  {
    icon: 'frame',
    tag: 'Picture Frame',
    title: 'Your photos, framed properly',
    text: 'The Photo library starts empty: add your own pictures from the Photos app. Each photo shows in full with a soft, blurred version of itself filling the edges. The clock sits at the top left, the capture date at the bottom left, and the exit control hides until you tap.',
    image: 'assets/weather/rain.png',
  },
  {
    icon: 'refresh',
    tag: 'Updates',
    title: 'Fresh updates, one tap away',
    text: 'When a new HorizonOS version is ready, Settings shows a notification dot, a System update card, and a notification in the launchpad. Install it to save your data, download, restart, and finish on the v1.4.3 welcome splash.',
    image: 'assets/weather/snow.png',
  },
  {
    icon: 'bell',
    tag: 'Clock',
    title: 'Alarms and timers that stay close',
    text: 'Set repeating alarms with a Material You time picker and start timers that keep running in the background. They appear as live activities in the Dynamic Island and follow you across stacks and apps, so the next event is always in view.',
    image: 'assets/weather/clear-night.png',
  },
  {
    icon: 'shield',
    tag: 'Privacy',
    title: 'Your data stays on this device',
    text: 'Notes, reminders, photos, music, alarms, game scores, and preferences live on this device. No account, no cloud sync, and no tracking. Weather and news stop completely when you turn Wi-Fi off.',
    image: 'assets/weather/cloudy.png',
  },
];

const STORE_KEY = 'horizonos-tips-index';

export default {
  id: 'tips',
  name: 'Tips',
  blurb: 'Feature highlights',
  accent: '#30d158',
  mount(root) {
    let index = 0;
    try {
      const saved = Number(localStorage.getItem(STORE_KEY));
      if (Number.isInteger(saved) && saved >= 0 && saved < TIPS.length) index = saved;
    } catch (_) { /* ignore */ }
    let drawerOpen = false;
    let drag = null;
    let suppressClick = false;

    const save = () => { try { localStorage.setItem(STORE_KEY, String(index)); } catch (_) { /* ignore */ } };

    const cardHTML = (tip, i, pos) => `
      <article class="tipx-card tipx-card--${pos}" data-tipx-card="${i}" aria-hidden="${pos !== 'current'}">
        <div class="tipx-card__media">
          <img src="${escapeHTML(tip.image)}" alt="" draggable="false" decoding="async">
          <span class="tipx-card__shade"></span>
          <span class="tipx-card__tag">${icon(tip.icon, 13)} ${escapeHTML(tip.tag)}</span>
          <span class="tipx-card__count">${String(i + 1).padStart(2, '0')} <i>/ ${String(TIPS.length).padStart(2, '0')}</i></span>
        </div>
        <div class="tipx-card__body">
          <span class="tipx-card__eyebrow">${icon(tip.icon, 14)} ${escapeHTML(tip.tag)}</span>
          <h2>${escapeHTML(tip.title)}</h2>
          <p>${escapeHTML(tip.text)}</p>
          <div class="tipx-card__foot">
            <span class="tipx-card__dots" aria-hidden="true">${TIPS.map((_, d) => `<i class="${d === i ? 'is-on' : ''}"></i>`).join('')}</span>
            <span class="tipx-card__nav">
              <button class="tipx-arrow ripple-host" type="button" data-tipx-step="-1" aria-label="Previous tip" ${i === 0 ? 'disabled' : ''}>${icon('chevronLeft', 17)}</button>
              <button class="tipx-arrow ripple-host" type="button" data-tipx-step="1" aria-label="Next tip" ${i === TIPS.length - 1 ? 'disabled' : ''}>${icon('chevronRight', 17)}</button>
            </span>
          </div>
        </div>
      </article>`;

    const drawerHTML = () => `
      <div class="tipx-scrim${drawerOpen ? ' is-open' : ''}" data-tipx-scrim aria-hidden="true"></div>
      <aside class="tipx-drawer${drawerOpen ? ' is-open' : ''}" aria-hidden="${!drawerOpen}" aria-label="All tips">
        <div class="tipx-drawer__head">
          <div><span class="app-eyebrow">${icon('bulb', 13)} Tips</span><h2>Browse all tips</h2></div>
          <button class="tipx-drawer__close ripple-host" type="button" data-tipx-drawer-toggle aria-label="Close tips list">${icon('close', 16)}</button>
        </div>
        <div class="tipx-drawer__list hide-scrollbar">
          ${TIPS.map((t, i) => `
            <button class="tipx-list-item ripple-host${i === index ? ' is-active' : ''}" type="button" data-tipx-goto="${i}" aria-current="${i === index ? 'true' : 'false'}">
              <span class="tipx-list-item__thumb"><img src="${escapeHTML(t.image)}" alt="" loading="lazy" decoding="async"></span>
              <span class="tipx-list-item__text"><small>${escapeHTML(t.tag)}</small><strong>${escapeHTML(t.title)}</strong></span>
              <span class="tipx-list-item__num">${String(i + 1).padStart(2, '0')}</span>
            </button>`).join('')}
        </div>
      </aside>`;

    const render = (animateDir = 0) => {
      const stage = root.querySelector('#tipx-stage');
      const drawerHost = root.querySelector('#tipx-drawer-host');
      const prev = TIPS[(index - 1 + TIPS.length) % TIPS.length];
      const next = TIPS[(index + 1) % TIPS.length];
      const hasPrev = index > 0;
      const hasNext = index < TIPS.length - 1;
      if (stage) {
        stage.innerHTML = `
          ${hasPrev ? cardHTML(prev, index - 1, 'prev') : ''}
          ${cardHTML(TIPS[index], index, 'current')}
          ${hasNext ? cardHTML(next, index + 1, 'next') : ''}`;
        stage.classList.remove('tipx-stage--in-left', 'tipx-stage--in-right');
        if (animateDir) {
          void stage.offsetWidth;
          stage.classList.add(animateDir < 0 ? 'tipx-stage--in-left' : 'tipx-stage--in-right');
        }
        stage.style.removeProperty('--tipx-drag');
      }
      if (drawerHost) drawerHost.innerHTML = drawerHTML();
      updateProgress();
    };

    const go = (target, dir = 0) => {
      const next = Math.max(0, Math.min(TIPS.length - 1, target));
      if (next === index) return;
      const dirActual = dir || (next > index ? 1 : -1);
      index = next;
      save();
      render(dirActual);
    };

    const fullRender = () => {
      root.innerHTML = `
        <div class="app-page app-page--tipsx">
          <div class="tipx-shell">
            <header class="tipx-head">
              <div class="tipx-head__id">
                <span class="tipx-head__icon">${icon('bulb', 18)}</span>
                <div><strong>Tips</strong><small>Highlights of HorizonOS</small></div>
              </div>
              <div class="tipx-head__progress" aria-hidden="true">
                <span><b id="tipx-progress-num">${String(index + 1).padStart(2, '0')}</b> / ${String(TIPS.length).padStart(2, '0')}</span>
                <i class="tipx-head__bar"><b id="tipx-progress-bar" style="width:${(((index + 1) / TIPS.length) * 100).toFixed(1)}%"></b></i>
              </div>
            </header>
            <div class="tipx-body">
              <div class="tipx-stage" id="tipx-stage"></div>
            </div>
            <button class="tipx-tab ripple-host${drawerOpen ? ' is-open' : ''}" type="button" data-tipx-drawer-toggle aria-label="Open tips list" aria-expanded="${drawerOpen}">
              <span class="tipx-tab__icon">${icon('layers', 16)}</span>
              <span class="tipx-tab__label">Tips</span>
              <span class="tipx-tab__count">${TIPS.length}</span>
            </button>
            <div id="tipx-drawer-host"></div>
          </div>
        </div>`;
      render(0);
      bindStage();
    };

    const updateProgress = () => {
      const num = root.querySelector('#tipx-progress-num');
      const bar = root.querySelector('#tipx-progress-bar');
      if (num) num.textContent = String(index + 1).padStart(2, '0');
      if (bar) bar.style.width = `${(((index + 1) / TIPS.length) * 100).toFixed(1)}%`;
    };

    const syncDrawer = () => {
      const host = root.querySelector('#tipx-drawer-host');
      if (host) host.innerHTML = drawerHTML();
      const tab = root.querySelector('.tipx-tab');
      if (tab) {
        tab.classList.toggle('is-open', drawerOpen);
        tab.setAttribute('aria-expanded', drawerOpen ? 'true' : 'false');
      }
      const stage = root.querySelector('#tipx-stage');
      if (stage) stage.classList.toggle('is-pushed', drawerOpen);
    };

    const bindStage = () => {
      const stage = root.querySelector('#tipx-stage');
      if (!stage) return;
      stage.addEventListener('pointerdown', (event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if (drawerOpen) return;
        if (event.target.closest('button')) return;
        const current = stage.querySelector('.tipx-card--current');
        if (!current) return;
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, t: performance.now(), locked: null, current };
        try { stage.setPointerCapture(event.pointerId); } catch (_) { /* ignore */ }
      });
      stage.addEventListener('pointermove', (event) => {
        if (!drag || drag.id !== event.pointerId) return;
        const dx = event.clientX - drag.x;
        const dy = event.clientY - drag.y;
        if (!drag.locked) {
          if (Math.hypot(dx, dy) < 7) return;
          drag.locked = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
          if (drag.locked === 'y') { drag = null; stage.style.removeProperty('--tipx-drag'); return; }
          stage.classList.add('is-dragging');
        }
        // Rubber-band at the ends.
        let resist = dx;
        if ((index === 0 && dx > 0) || (index === TIPS.length - 1 && dx < 0)) resist = dx * 0.28;
        drag.dx = resist;
        drag.dxRaw = dx;
        stage.style.setProperty('--tipx-drag', `${resist.toFixed(1)}px`);
      });
      const end = (event) => {
        if (!drag || drag.id !== event.pointerId) return;
        const d = drag;
        drag = null;
        stage.classList.remove('is-dragging');
        stage.style.removeProperty('--tipx-drag');
        if (!d.locked) return;
        const elapsed = Math.max(1, performance.now() - d.t);
        const velocity = (d.dxRaw || d.dx) / elapsed;
        const threshold = Math.min(150, stage.clientWidth * 0.16);
        if (d.dx <= -threshold || (velocity < -0.55 && d.dx < -24)) {
          if (index < TIPS.length - 1) { go(index + 1, 1); return; }
        } else if (d.dx >= threshold || (velocity > 0.55 && d.dx > 24)) {
          if (index > 0) { go(index - 1, -1); return; }
        }
        suppressClick = true;
        window.setTimeout(() => { suppressClick = false; }, 60);
      };
      stage.addEventListener('pointerup', end);
      stage.addEventListener('pointercancel', end);
    };

    const onClick = (event) => {
      if (suppressClick) return;
      if (event.target.closest('[data-tipx-drawer-toggle]')) {
        drawerOpen = !drawerOpen;
        syncDrawer();
        return;
      }
      if (event.target.closest('[data-tipx-scrim]')) {
        drawerOpen = false;
        syncDrawer();
        return;
      }
      const item = event.target.closest('[data-tipx-goto]');
      if (item) {
        const target = Number(item.dataset.tipxGoto) || 0;
        drawerOpen = false;
        const dir = target === index ? 0 : target > index ? 1 : -1;
        index = target;
        save();
        render(dir);
        syncDrawer();
        return;
      }
      const step = event.target.closest('[data-tipx-step]');
      if (step) {
        go(index + (Number(step.dataset.tipxStep) || 1), Number(step.dataset.tipxStep) || 1);
      }
    };

    const onKey = (event) => {
      if (event.key === 'Escape' && drawerOpen) {
        drawerOpen = false;
        syncDrawer();
      } else if (event.key === 'ArrowRight' && !drawerOpen) {
        go(index + 1, 1);
      } else if (event.key === 'ArrowLeft' && !drawerOpen) {
        go(index - 1, -1);
      }
    };

    root.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    fullRender();

    return {
      refresh: () => { render(0); syncDrawer(); },
      destroy() {
        root.removeEventListener('click', onClick);
        document.removeEventListener('keydown', onKey);
      },
    };
  },
};
