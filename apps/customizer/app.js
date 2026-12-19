import { THEME_PRESETS, PRESET_ORDER } from '../../js/theme-engine.js';
import { FACE_ORDER, FACE_VARIANTS, normalizeVariant } from '../../js/faces.js';
import { icon, escapeHTML, segmented, switchRow } from '../shared.js';

const TABS = [
  { id: 'colors', label: 'Colors', icon: 'palette', sub: 'Palettes and mood' },
  { id: 'display', label: 'Display', icon: 'sliders', sub: 'Faces, time, units' },
  { id: 'night', label: 'Night', icon: 'moon', sub: 'Dimming and camera' },
];

export default {
  id: 'customizer',
  name: 'Customizer',
  blurb: 'Colors, faces, and how HorizonOS feels',
  accent: '#bf5af2',
  mount(root, ctx) {
    const host = ctx.host;
    const state = ctx.state;
    let tab = 'colors';

    const effectiveThemeName = () => host.themeName();

    const paletteCard = (id) => {
      const preset = THEME_PRESETS[id];
      if (!preset) return '';
      const selected = state.theme.preset === id;
      const scheme = preset.forcedDark ? 'dark' : state.theme.scheme;
      const colors = ctx.theme.getPresetPreview(id, scheme, false);
      return `
        <button class="cust-palette ripple-host${id === 'oled' ? ' cust-palette--wide' : ''}" type="button" data-cust-preset="${id}" aria-pressed="${selected}">
          <span class="cust-palette__swatches" aria-hidden="true">${colors.map((c, i) => `<i style="background:${c};${i === 0 ? 'flex:1.5' : ''}"></i>`).join('')}</span>
          <span class="cust-palette__meta"><strong>${escapeHTML(preset.name)}</strong><small>${escapeHTML(preset.desc)}</small></span>
          <span class="cust-palette__check" aria-hidden="true">${icon('check', 12, 2.5)}</span>
        </button>`;
    };

    const colorsHTML = () => {
      const standard = PRESET_ORDER.filter((id) => id !== 'oled');
      return `
        <div class="cust-panel__head">
          <div><span class="app-eyebrow">${icon('palette', 13)} Colors</span><h2>Color palette</h2><p>Pick a Material You palette. Rounded cards, glass, and icons change together.</p></div>
          <span class="cust-current-pill">${escapeHTML(effectiveThemeName())}</span>
        </div>
        <div class="cust-palettes">${standard.map(paletteCard).join('')}${paletteCard('oled')}</div>
        <div class="cust-subcard">
          <div class="cust-row">
            <div class="cust-row__text"><strong>Surface scheme</strong><small>Dark and light tonal surfaces</small></div>
            ${segmented('Color scheme', [{ id: 'dark', label: 'Dark' }, { id: 'light', label: 'Light' }], state.theme.scheme, 'data-cust-scheme')}
          </div>
          ${switchRow('data-cust-dynamic', 'dynamic', 'Dynamic photo colors', 'Recolor cards, clock, and pills from the active photo', state.theme.dynamic)}
        </div>`;
    };

    const displayHTML = () => {
      const duration = ctx.rotation ? ctx.rotation.duration : state.rotationDuration;
      const pct = ((duration - 25) / (180 - 25)) * 100;
      const unit = state.units?.temp === 'C' ? 'C' : 'F';
      const faceIds = state.enabledFaces;
      return `
        <div class="cust-panel__head">
          <div><span class="app-eyebrow">${icon('sliders', 13)} Display</span><h2>Faces and feel</h2><p>Set how long each face stays, switch face styles, and choose temperature units.</p></div>
        </div>
        <section class="cust-subcard cust-rotation">
          <div class="cust-row cust-row--top">
            <div class="cust-row__text"><strong>Time on each face</strong><small>25 seconds to 3 minutes · default 60 seconds</small></div>
            <span class="cust-duration"><strong id="cust-duration-value">${duration}</strong><small>sec</small></span>
          </div>
          <input id="cust-duration" class="cz-slider" type="range" min="25" max="180" step="5" value="${duration}" style="--pct:${pct.toFixed(1)}%" aria-label="Seconds on each face">
          <div class="cz-slider-scale"><span>25 sec</span><span>1 min</span><span>2 min</span><span>3 min</span></div>
        </section>

        <section class="cust-subcard">
          <div class="cust-row">
            <div class="cust-row__text"><strong>Temperature unit</strong><small>Used by Weather faces and the Weather app</small></div>
            ${segmented('Temperature unit', [{ id: 'F', label: '°F' }, { id: 'C', label: '°C' }], unit, 'data-cust-unit')}
          </div>
        </section>

        <section class="cust-faces">
          <div class="cust-section-head">
            <div><span class="app-eyebrow">${icon('layers', 13)} Face styles</span><h3>Each face has its own look</h3></div>
            <button class="app-btn app-btn--tonal ripple-host" type="button" data-cust-manage>${icon('layers', 15)} Manage faces</button>
          </div>
          <div class="cust-face-list">
            ${faceIds.map((id) => {
              const def = faceIds && FACE_ORDER.includes(id) ? id : null;
              if (!def) return '';
              const variants = FACE_VARIANTS[id] || [];
              const current = normalizeVariant(id, state.faceVariants?.[id]);
              const title = id === 'home' ? 'Home' : id === 'photo' ? 'Photo Frame' : id === 'weather' ? 'Weather' : 'News';
              return `
                <div class="cust-face-row">
                  <span class="cust-face-row__name"><strong>${title}</strong><small>${variants.length} style${variants.length === 1 ? '' : 's'}${state.enabledFaces.includes(id) ? '' : ' · not in rotation'}</small></span>
                  <div class="cust-variants">
                    ${variants.map((v) => `<button class="cust-variant ripple-host${v.id === current ? ' is-on' : ''}" type="button" data-cust-face="${id}" data-cust-variant="${v.id}" aria-pressed="${v.id === current}">${escapeHTML(v.label)}</button>`).join('')}
                  </div>
                </div>`;
            }).join('')}
          </div>
        </section>`;
    };

    const nightHTML = () => {
      const night = ctx.night;
      const mode = state.night.mode;
      const camState = night ? night.cameraState : 'idle';
      const camText = camState === 'active'
        ? 'Camera watches light level and motion.'
        : camState === 'blocked'
          ? 'Camera access is blocked. Night mode uses the schedule.'
          : camState === 'unsupported'
            ? 'No camera found. Night mode uses the schedule.'
            : camState === 'requesting'
              ? 'Waiting for camera permission…'
              : 'Camera is not active. Night mode uses the schedule.';
      const showEnable = camState !== 'active' && camState !== 'unsupported' && camState !== 'requesting';
      const status = night?.active ? (night.awake ? 'Night mode on · screen brightened' : 'Night mode on') : 'Night mode off';
      return `
        <div class="cust-panel__head">
          <div><span class="app-eyebrow">${icon('moon', 13)} Night</span><h2>Night mode</h2><p>The camera watches light and motion. Without camera access, the schedule below takes over.</p></div>
          <span class="cust-current-pill">${escapeHTML(status)}</span>
        </div>
        <section class="cust-subcard">
          <div class="cust-row cust-row--top">
            <div class="cust-row__text"><strong>When Night mode starts</strong><small>Auto uses the camera, or the schedule if no camera is available.</small></div>
            ${segmented('Night mode', [{ id: 'auto', label: 'Auto' }, { id: 'on', label: 'Always on' }, { id: 'off', label: 'Off' }], mode, 'data-cust-nightmode')}
          </div>
        </section>
        <section class="cust-subcard">
          <div class="cust-cam">
            <span class="cust-cam__icon${camState === 'active' ? ' is-active' : ''}">${icon('camera', 18)}</span>
            <div class="cust-row__text"><strong>Ambient light camera</strong><small>${escapeHTML(camText)}</small></div>
            ${showEnable ? `<button class="app-btn app-btn--tonal ripple-host" type="button" data-cust-enable-cam>Enable camera</button>` : ''}
          </div>
          <div class="cust-times">
            <label class="cust-time"><span>Night starts</span><input type="time" data-cust-time="start" value="${escapeHTML(state.night.start)}" aria-label="Night mode start time"></label>
            <label class="cust-time"><span>Night ends</span><input type="time" data-cust-time="end" value="${escapeHTML(state.night.end)}" aria-label="Night mode end time"></label>
          </div>
          <p class="cust-hint">In the dark, Night mode turns the theme to OLED Night. When the camera sees motion, the screen brightens for 10 seconds, then dims again. A tap also brightens it.</p>
        </section>`;
    };

    const renderPanel = () => {
      const main = root.querySelector('#cust-panel');
      if (!main) return;
      main.innerHTML = tab === 'colors' ? colorsHTML() : tab === 'display' ? displayHTML() : nightHTML();
      root.querySelectorAll('[data-cust-tab]').forEach((b) => {
        const on = b.dataset.custTab === tab;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      main.classList.remove('is-enter');
      void main.offsetWidth;
      main.classList.add('is-enter');
    };

    const render = () => {
      root.innerHTML = `
        <div class="app-page app-page--customizer">
          <div class="cust-app">
            <aside class="cust-side">
              <div class="cust-brand">
                <img src="apps/icons/customizer.png" alt="">
                <strong>Customizer</strong>
                <small>Make HorizonOS yours</small>
              </div>
              <nav class="cust-tabs" role="tablist" aria-label="Customizer sections">
                ${TABS.map((t) => `
                  <button class="cust-tab ripple-host${t.id === tab ? ' is-active' : ''}" type="button" role="tab" data-cust-tab="${t.id}" aria-selected="${t.id === tab}">
                    <span class="cust-tab__icon">${icon(t.icon, 19)}</span>
                    <span class="cust-tab__text"><strong>${t.label}</strong><small>${t.sub}</small></span>
                  </button>`).join('')}
              </nav>
              <div class="cust-side__foot">
                <span>${icon('shield', 13)} Local only</span>
                <small>Colors, faces, and settings save on this device.</small>
              </div>
            </aside>
            <section class="cust-main hide-scrollbar" id="cust-panel" role="tabpanel"></section>
          </div>
        </div>`;
      renderPanel();
    };

    const onClick = async (event) => {
      const tabBtn = event.target.closest('[data-cust-tab]');
      if (tabBtn) { tab = tabBtn.dataset.custTab; renderPanel(); return; }
      const pal = event.target.closest('[data-cust-preset]');
      if (pal) { host.setPreset(pal.dataset.custPreset); renderPanel(); return; }
      const scheme = event.target.closest('[data-cust-scheme]');
      if (scheme) { host.setScheme(scheme.dataset.custScheme); renderPanel(); return; }
      const dyn = event.target.closest('[data-cust-dynamic]');
      if (dyn) { host.setDynamic(!state.theme.dynamic); renderPanel(); return; }
      const unit = event.target.closest('[data-cust-unit]');
      if (unit) { host.setUnits(unit.dataset.custUnit); renderPanel(); return; }
      const variant = event.target.closest('[data-cust-variant]');
      if (variant) { host.setFaceVariant(variant.dataset.custFace, variant.dataset.custVariant); renderPanel(); return; }
      if (event.target.closest('[data-cust-manage]')) { host.openManager(); return; }
      const nightMode = event.target.closest('[data-cust-nightmode]');
      if (nightMode) { host.setNightMode(nightMode.dataset.custNightmode); renderPanel(); return; }
      if (event.target.closest('[data-cust-enable-cam]')) {
        const btn = event.target.closest('[data-cust-enable-cam]');
        btn.disabled = true;
        await host.enableCamera();
        renderPanel();
      }
    };

    const onInput = (event) => {
      if (event.target.id !== 'cust-duration') return;
      const val = Number(event.target.value);
      host.setDuration(val, false);
      event.target.style.setProperty('--pct', `${(((val - 25) / 155) * 100).toFixed(1)}%`);
      const valueEl = root.querySelector('#cust-duration-value');
      if (valueEl) valueEl.textContent = String(ctx.rotation.duration);
    };

    const onChange = (event) => {
      if (event.target.id === 'cust-duration') {
        host.setDuration(Number(event.target.value), true);
        return;
      }
      const time = event.target.closest('[data-cust-time]');
      if (time) {
        host.setNightTime(time.dataset.custTime, time.value);
      }
    };

    root.addEventListener('click', onClick);
    root.addEventListener('input', onInput);
    root.addEventListener('change', onChange);
    render();
    return {
      refresh: () => renderPanel(),
      destroy() {
        root.removeEventListener('click', onClick);
        root.removeEventListener('input', onInput);
        root.removeEventListener('change', onChange);
      },
    };
  },
};
