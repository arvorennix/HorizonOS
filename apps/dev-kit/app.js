import { appbar, icon, escapeHTML } from '../shared.js';

const TABS = [
  { id: 'diag', label: 'Diagnostics', icon: 'terminal', sub: 'Live system readout' },
  { id: 'tweaks', label: 'Tweaks', icon: 'sliders', sub: 'Scale, motion, caches' },
  { id: 'actions', label: 'Actions', icon: 'sparkle', sub: 'Run hidden commands' },
];

const ACTIONS = [
  { id: 'refresh', label: 'Refresh data', sub: 'Weather + news', icon: 'refresh', tone: 'primary' },
  { id: 'weather', label: 'Open Weather', sub: 'Launch the app', icon: 'weather', tone: 'tone' },
  { id: 'customizer', label: 'Open Customizer', sub: 'Jump to looks', icon: 'palette', tone: 'tone' },
  { id: 'stacks', label: 'Open Stacks', sub: 'Stack switcher', icon: 'layers', tone: 'tone' },
  { id: 'frame', label: 'Picture Frame', sub: 'Start the reel', icon: 'frame', tone: 'tone' },
  { id: 'persist', label: 'Force save', sub: 'Write state now', icon: 'shield', tone: 'tone' },
];

function fmtBytes(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return '0 B';
  if (v < 1024) return `${v} B`;
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`;
  if (v < 1024 * 1024 * 1024) return `${(v / (1024 * 1024)).toFixed(2)} MB`;
  return `${(v / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function fmtUptime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${r}s`;
  return `${r}s`;
}

export default {
  id: 'dev-kit',
  name: 'Dev-Kit',
  blurb: 'Diagnostics, tweaks, and custom actions',
  accent: '#30d158',
  mount(root, ctx) {
    const state = ctx.state;
    const bootAt = performance.now();
    let tab = 'diag';
    let wipeArmed = false;
    let log = [{ kind: 'ok', text: 'dev-kit ready · HorizonOS V1' }];

    const ui = () => {
      if (!state.ui || typeof state.ui !== 'object') state.ui = {};
      return state.ui;
    };

    const pushLog = (kind, text) => {
      log.push({ kind, text });
      log = log.slice(-6);
      const el = root.querySelector('[data-dk-log]');
      if (el) {
        el.innerHTML = log.map((l) => `<span class="dk-line dk-line--${l.kind}"><i>${l.kind === 'ok' ? '✓' : l.kind === 'warn' ? '!' : l.kind === 'err' ? '×' : '›'}</i>${escapeHTML(l.text)}</span>`).join('');
      }
    };

    const setPref = (key, value) => {
      if (key === 'scale' || key === 'motion') {
        ui()[key] = value;
        try { ctx.host.setUiPref?.(key, value); } catch (_) { /* ignore */ }
        try { ctx.host.persist?.(); } catch (_) { /* ignore */ }
        applyLocalPref(key, value);
      }
    };

    const applyLocalPref = (key, value) => {
      if (key === 'motion') document.documentElement.style.setProperty('--motion-scale', String(value));
      if (key === 'scale') {
        // The shell owns --ui-scale; this local nudge keeps the preview honest if the host is busy.
        try { window.dispatchEvent(new Event('resize')); } catch (_) { /* ignore */ }
      }
    };

    /* ------------------------------------------------------------ diagnostics */
    const collectDiagnostics = async () => {
      const rows = [];
      const sw = 'serviceWorker' in navigator ? navigator.serviceWorker : null;
      const reg = sw ? await sw.getRegistration().catch(() => null) : null;
      let swState = 'unsupported';
      if (sw) {
        if (sw.controller) swState = 'active · controlling page';
        else if (reg?.active) swState = 'active · waiting for reload';
        else if (reg?.installing) swState = 'installing…';
        else if (reg) swState = 'registered';
        else swState = 'not registered';
      }
      let cacheNames = [];
      try { if ('caches' in window) cacheNames = await caches.keys(); } catch (_) { cacheNames = []; }
      let estimate = null;
      try { if (navigator.storage?.estimate) estimate = await navigator.storage.estimate(); } catch (_) { estimate = null; }
      let stateBytes = 0;
      try { stateBytes = new Blob([localStorage.getItem('horizonos-v2-state') || '']).size; } catch (_) { stateBytes = 0; }
      let photos = 0;
      try { photos = ctx.photos?.snapshot?.().items?.length || 0; } catch (_) { photos = 0; }
      const rootStyles = getComputedStyle(document.documentElement);
      const uiScale = rootStyles.getPropertyValue('--ui-scale').trim() || '—';
      const motionScale = rootStyles.getPropertyValue('--motion-scale').trim() || String(ui().motion ?? 1);

      rows.push(['key', 'system', `HorizonOS V1 · app 1.0 · build local`]);
      rows.push(['ok', 'theme', `${state.theme?.preset || 'sage'} · ${ui().nightDim || state.theme?.scheme || 'dark'} · ${state.theme?.dynamic ? 'dynamic colors on' : 'static palette'}`]);
      rows.push(['info', 'display', `${window.innerWidth} × ${window.innerHeight} px · DPR ${window.devicePixelRatio || 1} · UI scale ${uiScale}${ui().scale && Number(ui().scale) !== 1 ? ` (override ×${Number(ui().scale).toFixed(2)})` : ''}`]);
      rows.push(['info', 'motion', `speed ×${Number(motionScale).toFixed(2)} · reduced motion ${window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'on' : 'off'}`]);
      rows.push([swState.startsWith('active') ? 'ok' : 'warn', 'service worker', swState]);
      rows.push(['info', 'caches', cacheNames.length ? `${cacheNames.join(', ')}` : 'no caches yet']);
      rows.push(['info', 'storage', estimate ? `${fmtBytes(estimate.usage)} used of ${fmtBytes(estimate.quota)} quota · state ${fmtBytes(stateBytes)}` : `state ${fmtBytes(stateBytes)} · quota unavailable`]);
      rows.push(['info', 'library', `${photos} photos · ${(state.notes || []).length} notes · ${(state.reminders || []).length} reminders · ${(state.calendar?.events || []).length} events · ${(state.stacks || state.enabledFaces || []).length} stacks`]);
      rows.push(['info', 'network', `${navigator.onLine === false ? 'offline' : 'online'} · weather ${ctx.weather?.data?.live ? 'live' : 'sample'} · news ${ctx.news?.data?.live ? 'live' : 'sample'}`]);
      rows.push(['info', 'session', `uptime ${fmtUptime((performance.now() - bootAt) / 1000)} · ${navigator.userAgent.includes('Android') ? 'Android' : navigator.platform || 'device'}`]);
      return rows;
    };

    const renderDiagnostics = async () => {
      const body = root.querySelector('[data-dk-diag]');
      if (!body) return;
      body.innerHTML = `<span class="dk-line dk-line--dim"><i>…</i>reading system state</span>`;
      const rows = await collectDiagnostics();
      if (!root.querySelector('[data-dk-diag]')) return;
      body.innerHTML = rows.map(([kind, key, text]) => `
        <span class="dk-line dk-line--${kind}">
          <em>${escapeHTML(key.padEnd(14, ' '))}</em>
          <i>${kind === 'ok' ? '✓' : kind === 'warn' ? '!' : kind === 'err' ? '×' : '›'}</i>
          <span>${escapeHTML(text)}</span>
        </span>`).join('');
    };

    /* ------------------------------------------------------------ panels */
    const diagHTML = () => `
      <div class="dk-panel__head">
        <div><span class="dk-eyebrow">${icon('terminal', 12, 2)} Diagnostics</span><h2>System readout</h2></div>
        <button class="app-btn app-btn--tonal ripple-host" type="button" data-dk-refresh>${icon('refresh', 15)} Refresh</button>
      </div>
      <div class="app-card dk-console">
        <div class="dk-console__bar">
          <span class="dk-dot dk-dot--r"></span><span class="dk-dot dk-dot--y"></span><span class="dk-dot dk-dot--g"></span>
          <strong>horizonos://diagnostics</strong>
          <span class="dk-console__live"><i></i>live</span>
        </div>
        <div class="dk-lines hide-scrollbar" data-dk-diag aria-live="polite"></div>
      </div>
      <div class="dk-cards">
        <div class="app-card dk-mini"><span>${icon('shield', 16, 2)}</span><div><strong>Local-first</strong><small>State stays in this browser</small></div></div>
        <div class="app-card dk-mini"><span>${icon('layers', 16, 2)}</span><div><strong>Offline shell</strong><small>${ctx.state.stacks?.length || ctx.state.enabledFaces?.length || 0} stacks · ${(ctx.state.notes || []).length} notes cached</small></div></div>
      </div>`;

    const sliderRow = ({ key, label, sub, min, max, step, value, format, marks }) => {
      const pct = ((value - min) / (max - min)) * 100;
      return `
        <section class="app-card dk-tweak">
          <div class="dk-tweak__top">
            <div><strong>${label}</strong><small>${sub}</small></div>
            <span class="dk-tweak__val" data-dk-val="${key}">${format(value)}</span>
          </div>
          <div class="dk-slider-wrap">
            <input class="dk-slider" type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-dk-pref="${key}" style="--pct:${pct.toFixed(1)}%" aria-label="${label}">
          </div>
          <div class="dk-slider-scale">${marks.map((m) => `<span>${m}</span>`).join('')}</div>
        </section>`;
    };

    const tweaksHTML = () => {
      const u = ui();
      const scalePct = Math.round((Number(u.scale) || 1) * 100);
      const motion = Number(u.motion) || 1;
      return `
        <div class="dk-panel__head">
          <div><span class="dk-eyebrow">${icon('sliders', 12, 2)} Tweaks</span><h2>Device tuning</h2></div>
          <button class="app-btn app-btn--tonal ripple-host" type="button" data-dk-reset-tweaks>${icon('refresh', 15)} Reset</button>
        </div>
        <div class="dk-tweaks">
          ${sliderRow({
            key: 'scale', label: 'UI scale override', sub: 'Multiplies every control and text size', min: 80, max: 140, step: 5,
            value: Math.min(140, Math.max(80, scalePct)), format: (v) => `${v}%`,
            marks: ['80%', '100%', '120%', '140%'],
          })}
          ${sliderRow({
            key: 'motion', label: 'Animation speed', sub: 'Scales transitions and entrance motion', min: 50, max: 160, step: 5,
            value: Math.round(Math.min(160, Math.max(50, motion * 100))), format: (v) => `×${(v / 100).toFixed(2)}`,
            marks: ['0.5×', '0.9×', '1.1×', '1.6×'],
          })}
        </div>
        <section class="app-card dk-danger">
          <div class="dk-danger__text"><strong>Cache control</strong><small>Clear the offline shell cache, or reload the app shell.</small></div>
          <div class="dk-danger__actions">
            <button class="app-btn app-btn--outlined ripple-host" type="button" data-dk-clear-cache>${icon('trash', 15)} Clear caches</button>
            <button class="app-btn app-btn--filled ripple-host" type="button" data-dk-reload>${icon('refresh', 15)} Reload</button>
          </div>
        </section>
        <div class="app-card dk-log-card">
          <span class="dk-eyebrow">${icon('info', 12, 2)} Activity</span>
          <div class="dk-log" data-dk-log>${log.map((l) => `<span class="dk-line dk-line--${l.kind}"><i>${l.kind === 'ok' ? '✓' : l.kind === 'warn' ? '!' : l.kind === 'err' ? '×' : '›'}</i>${escapeHTML(l.text)}</span>`).join('')}</div>
        </div>`;
    };

    const actionsHTML = () => `
      <div class="dk-panel__head">
        <div><span class="dk-eyebrow">${icon('sparkle', 12, 2)} Actions</span><h2>Custom commands</h2></div>
        <span class="dk-pill">${ACTIONS.length} shortcuts</span>
      </div>
      <div class="dk-actions">
        ${ACTIONS.map((a, i) => `
          <button class="app-card dk-action ripple-host dk-action--${a.tone}" type="button" data-dk-action="${a.id}" style="--i:${i}">
            <span class="dk-action__icon">${icon(a.icon, 19, 2)}</span>
            <span class="dk-action__text"><strong>${a.label}</strong><small>${a.sub}</small></span>
            <span class="dk-action__go">${icon('chevronRight', 15, 2.2)}</span>
          </button>`).join('')}
      </div>
      <div class="app-card dk-log-card">
        <span class="dk-eyebrow">${icon('info', 12, 2)} Activity</span>
        <div class="dk-log" data-dk-log>${log.map((l) => `<span class="dk-line dk-line--${l.kind}"><i>${l.kind === 'ok' ? '✓' : l.kind === 'warn' ? '!' : l.kind === 'err' ? '×' : '›'}</i>${escapeHTML(l.text)}</span>`).join('')}</div>
      </div>`;

    const panelHTML = () => (tab === 'diag' ? diagHTML() : tab === 'tweaks' ? tweaksHTML() : actionsHTML());

    const renderPanel = ({ animate = false } = {}) => {
      const main = root.querySelector('#dk-panel');
      if (!main) return;
      main.innerHTML = panelHTML();
      root.querySelectorAll('[data-dk-tab]').forEach((b) => {
        const on = b.dataset.dkTab === tab;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      if (animate) {
        main.classList.remove('is-enter');
        void main.offsetWidth;
        main.classList.add('is-enter');
      }
      if (tab === 'diag') renderDiagnostics();
    };

    const render = () => {
      root.innerHTML = `
        <div class="app-page app-page--devkit dk-page">
          <div class="dk-app">
            <aside class="dk-side">
              <div class="dk-brand">
                <span class="dk-brand__icon">${icon('terminal', 20, 2)}</span>
                <div><strong>Dev-Kit</strong><small>HorizonOS tools</small></div>
              </div>
              <nav class="dk-tabs" role="tablist" aria-label="Dev-Kit sections">
                ${TABS.map((t) => `
                  <button class="dk-tab ripple-host${t.id === tab ? ' is-active' : ''}" type="button" role="tab" data-dk-tab="${t.id}" aria-selected="${t.id === tab}">
                    <span class="dk-tab__icon">${icon(t.icon, 17, 2)}</span>
                    <span class="dk-tab__text"><strong>${t.label}</strong><small>${t.sub}</small></span>
                  </button>`).join('')}
              </nav>
              <div class="dk-side__foot"><span class="dk-side__pulse"></span>v1.0 · local build</div>
            </aside>
            <section class="dk-main hide-scrollbar" id="dk-panel" role="tabpanel"></section>
          </div>
        </div>`;
      renderPanel({ animate: true });
    };

    const runAction = async (id) => {
      if (id === 'refresh') {
        pushLog('info', 'refreshing weather and news…');
        try {
          if (ctx.host.refreshData) await ctx.host.refreshData();
          else await Promise.allSettled([ctx.weather?.load?.({ force: true }), ctx.news?.load?.({ force: true })]);
          pushLog('ok', 'weather and news refreshed');
        } catch (_) { pushLog('warn', 'refresh failed · showing cached data'); }
      } else if (id === 'weather') {
        pushLog('ok', 'opening Weather');
        ctx.host.openApp?.('weather');
      } else if (id === 'customizer') {
        pushLog('ok', 'opening Customizer');
        ctx.host.openApp?.('customizer');
      } else if (id === 'stacks') {
        pushLog('ok', 'opening Stacks');
        ctx.host.openManager?.();
      } else if (id === 'frame') {
        pushLog('ok', 'starting Picture Frame');
        ctx.host.startPictureFrame?.();
      } else if (id === 'persist') {
        try { ctx.host.persist?.(); pushLog('ok', 'state written to local storage'); } catch (_) { pushLog('err', 'could not save state'); }
      }
    };

    const onClick = async (event) => {
      const tabBtn = event.target.closest('[data-dk-tab]');
      if (tabBtn) { tab = tabBtn.dataset.dkTab; renderPanel({ animate: true }); return; }
      if (event.target.closest('[data-dk-refresh]')) {
        pushLog('info', 'diagnostics refreshed');
        renderDiagnostics();
        return;
      }
      if (event.target.closest('[data-dk-reset-tweaks]')) {
        setPref('scale', 1);
        setPref('motion', 1);
        pushLog('ok', 'tweaks reset to defaults');
        renderPanel();
        return;
      }
      if (event.target.closest('[data-dk-clear-cache]')) {
        pushLog('info', 'clearing caches…');
        try {
          if (ctx.host.clearCaches) await ctx.host.clearCaches();
          else if ('caches' in window) { const keys = await caches.keys(); await Promise.all(keys.map((k) => caches.delete(k))); }
          pushLog('warn', 'caches cleared · reload to fetch a fresh shell');
        } catch (_) { pushLog('err', 'cache clear failed'); }
        return;
      }
      if (event.target.closest('[data-dk-reload]')) {
        pushLog('info', 'reloading app shell…');
        window.setTimeout(() => { try { location.reload(); } catch (_) { /* ignore */ } }, 220);
        return;
      }
      const action = event.target.closest('[data-dk-action]');
      if (action) { await runAction(action.dataset.dkAction); return; }
      if (wipeArmed) wipeArmed = false;
    };

    const onInput = (event) => {
      const slider = event.target.closest('[data-dk-pref]');
      if (!slider) return;
      const key = slider.dataset.dkPref;
      const raw = Number(slider.value);
      const min = Number(slider.min);
      const max = Number(slider.max);
      const pct = ((raw - min) / (max - min)) * 100;
      slider.style.setProperty('--pct', `${pct.toFixed(1)}%`);
      const valEl = root.querySelector(`[data-dk-val="${key}"]`);
      if (valEl) valEl.textContent = key === 'scale' ? `${raw}%` : `×${(raw / 100).toFixed(2)}`;
      if (key === 'scale') setPref('scale', raw / 100);
      else setPref('motion', raw / 100);
    };

    const onChange = (event) => {
      const slider = event.target.closest('[data-dk-pref]');
      if (!slider) return;
      pushLog('ok', `${slider.dataset.dkPref === 'scale' ? 'UI scale' : 'animation speed'} set to ${slider.value}${slider.dataset.dkPref === 'scale' ? '%' : '% speed'}`);
    };

    root.addEventListener('click', onClick);
    root.addEventListener('input', onInput);
    root.addEventListener('change', onChange);
    render();

    return {
      refresh() { renderPanel(); },
      destroy() {
        root.removeEventListener('click', onClick);
        root.removeEventListener('input', onInput);
        root.removeEventListener('change', onChange);
      },
    };
  },
};
