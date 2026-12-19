import { THEME_PRESETS, PRESET_ORDER } from '../../js/theme-engine.js';
import { FACE_ORDER, FACE_VARIANTS, normalizeVariant } from '../../js/faces.js';
import { icon, escapeHTML, segmented, switchRow } from '../shared.js';
import { m3Slider, attachM3Sliders } from '../m3-slider.js';

const TABS = [
  { id: 'palettes', label: 'Palettes', icon: 'palette', sub: 'Material You colors' },
  { id: 'appearance', label: 'Appearance', icon: 'layers', sub: 'Styles and stacks' },
  { id: 'motion', label: 'Motion & glass', icon: 'speed', sub: 'Glass, motion, scale' },
];

const GLASS_DEFAULT = 0.65;
const MOTION_DEFAULT = 1;
const SCALE_DEFAULT = 1;

export default {
  id: 'customizer',
  name: 'Customizer',
  blurb: 'Colors, styles, and the feel of HorizonOS',
  accent: '#bf5af2',
  mount(root, ctx) {
    const host = ctx.host;
    const state = ctx.state;
    let tab = 'palettes';

    const uiNum = (key, fallback) => {
      const raw = Number(state.ui && state.ui[key]);
      return Number.isFinite(raw) ? raw : fallback;
    };
    const setUi = (key, value) => {
      if (!state.ui) state.ui = {};
      state.ui[key] = value;
      if (typeof host.setUiPref === 'function') host.setUiPref(key, value);
      else host.persist();
    };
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

    const palettesHTML = () => {
      const standard = PRESET_ORDER.filter((id) => id !== 'oled');
      return `
        <div class="cust-panel__head">
          <div><span class="app-eyebrow">${icon('palette', 13)} Palettes</span><h2>Color palette</h2><p>Pick a Material You palette. Cards, glass, icons, and highlights change together.</p></div>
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

    const typeTitle = (id) => {
      const names = {
        home: 'Home', photo: 'Photo Frame', weather: 'Weather', news: 'News',
        analog: 'Analog Clock', digital: 'Digital Clock', modular: 'Modular', calendar: 'Calendar',
        reminders: 'Reminders', notes: 'Notes', 'game-center': 'Game Center',
      };
      return names[id] || id.replace(/(^|-)([a-z])/g, (_, __, c) => ` ${c.toUpperCase()}`).trim();
    };

    const appearanceHTML = () => {
      const types = FACE_ORDER.filter((id) => Array.isArray(FACE_VARIANTS[id]) && FACE_VARIANTS[id].length);
      const stacksNow = Array.isArray(state.stacks) ? state.stacks : [];
      return `
        <div class="cust-panel__head">
          <div><span class="app-eyebrow">${icon('layers', 13)} Appearance</span><h2>Stack styles</h2><p>Give each stack its own look. Every copy of a stack type shares this style.</p></div>
          <button class="app-btn app-btn--tonal ripple-host" type="button" data-cust-manage>${icon('layers', 15)} Stack Switcher</button>
        </div>
        <div class="cust-face-list">
          ${types.map((id) => {
            const variants = FACE_VARIANTS[id] || [];
            const copies = stacksNow.filter((s) => s.type === id);
            const current = normalizeVariant(id, copies[0]?.variant);
            const inUse = copies.length > 0;
            return `
              <div class="cust-face-row cust-style-row">
                <span class="cust-face-row__name">
                  <strong>${escapeHTML(typeTitle(id))}</strong>
                  <small>${variants.length} style${variants.length === 1 ? '' : 's'}${inUse ? '' : ' · not in rotation'}</small>
                </span>
                <div class="cust-variants">
                  ${variants.map((v) => `<button class="cust-variant ripple-host${v.id === current ? ' is-on' : ''}" type="button" data-cust-stack-type="${escapeHTML(id)}" data-cust-variant="${escapeHTML(v.id)}" aria-pressed="${v.id === current}">${escapeHTML(v.label)}</button>`).join('')}
                </div>
              </div>`;
          }).join('')}
        </div>`;
    };

    const motionHTML = () => {
      const glass = uiNum('glass', GLASS_DEFAULT);
      const motion = uiNum('motion', MOTION_DEFAULT);
      const scale = uiNum('scale', SCALE_DEFAULT) || SCALE_DEFAULT;
      return `
        <div class="cust-panel__head">
          <div><span class="app-eyebrow">${icon('speed', 13)} Motion & glass</span><h2>Feel of the interface</h2><p>Shape the glass depth, the speed of animations, and the size of every control.</p></div>
          <span class="cust-current-pill">Live preview</span>
        </div>
        <section class="cust-subcard cust-motion-card">
          <div class="cust-row cust-row--top">
            <div class="cust-row__text"><strong>Glass strength</strong><small>Depth of frosted blur behind cards, dock, and panels</small></div>
            <span class="cust-duration"><strong data-m3s-out="glass">${Math.round(glass * 100)}%</strong></span>
          </div>
          ${m3Slider({ key: 'glass', value: glass, min: 0, max: 1, step: 0.05, format: 'percent', ariaLabel: 'Glass strength' })}
          <div class="m3s-scale"><span>Clear</span><span>Balanced</span><span>Frosted</span></div>
        </section>
        <section class="cust-subcard cust-motion-card">
          <div class="cust-row cust-row--top">
            <div class="cust-row__text"><strong>Animation speed</strong><small>Pace of transitions, morphs, and app motion</small></div>
            <span class="cust-duration"><strong data-m3s-out="motion" data-m3s-format="speed">${motion.toFixed(2)}×</strong></span>
          </div>
          ${m3Slider({ key: 'motion', value: motion, min: 0.5, max: 1.6, step: 0.05, format: 'speed', ariaLabel: 'Animation speed' })}
          <div class="m3s-scale"><span>Calm</span><span>Standard</span><span>Snappy</span></div>
        </section>
        <section class="cust-subcard cust-motion-card">
          <div class="cust-row cust-row--top">
            <div class="cust-row__text"><strong>Interface scale</strong><small>Size of text, icons, spacing, and controls</small></div>
            <span class="cust-duration"><strong data-m3s-out="scale">${Math.round(scale * 100)}%</strong></span>
          </div>
          ${m3Slider({ key: 'scale', value: scale, min: 0.85, max: 1.25, step: 0.05, format: 'scale', ariaLabel: 'Interface scale' })}
          <div class="m3s-scale"><span>Compact</span><span>Default</span><span>Large</span></div>
        </section>
        <div class="cust-motion-preview" aria-hidden="true">
          <span class="cust-motion-preview__orb"></span>
          <span class="cust-motion-preview__orb"></span>
          <span class="cust-motion-preview__orb"></span>
          <div><strong>Material You motion</strong><small>${escapeHTML(effectiveThemeName())} · ${escapeHTML(state.theme.scheme)}</small></div>
        </div>`;
    };

    const panelHTML = () => (tab === 'palettes' ? palettesHTML() : tab === 'appearance' ? appearanceHTML() : motionHTML());

    const renderPanel = ({ animate = false } = {}) => {
      const main = root.querySelector('#cust-panel');
      if (!main) return;
      main.innerHTML = panelHTML();
      main.scrollTop = 0;
      root.querySelectorAll('[data-cust-tab]').forEach((b) => {
        const on = b.dataset.custTab === tab;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      if (animate) {
        main.classList.remove('is-enter');
        void main.offsetWidth;
        main.classList.add('is-enter');
      }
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
                <small>Colors and styles save on this device.</small>
              </div>
            </aside>
            <section class="cust-main hide-scrollbar" id="cust-panel" role="tabpanel"></section>
          </div>
        </div>`;
      renderPanel({ animate: true });
    };

    const onClick = (event) => {
      const tabBtn = event.target.closest('[data-cust-tab]');
      if (tabBtn) { tab = tabBtn.dataset.custTab; renderPanel({ animate: true }); return; }
      const pal = event.target.closest('[data-cust-preset]');
      if (pal) { host.setPreset(pal.dataset.custPreset); renderPanel(); return; }
      const scheme = event.target.closest('[data-cust-scheme]');
      if (scheme) { host.setScheme(scheme.dataset.custScheme); renderPanel(); return; }
      const dyn = event.target.closest('[data-cust-dynamic]');
      if (dyn) { host.setDynamic(!state.theme.dynamic); renderPanel(); return; }
      const variant = event.target.closest('[data-cust-variant]');
      if (variant) {
        host.setFaceVariant(variant.dataset.custStackType, variant.dataset.custVariant);
        renderPanel();
        return;
      }
      if (event.target.closest('[data-cust-manage]')) { host.openManager(); return; }
    };

    const onSlider = (key, value, phase) => {
      if (!['glass', 'motion', 'scale'].includes(key)) return;
      if (phase === 'input' && String(state.ui?.[key]) === String(value)) return;
      setUi(key, value);
    };

    root.addEventListener('click', onClick);
    const detachSliders = attachM3Sliders(root, onSlider);
    render();
    return {
      refresh: () => renderPanel(),
      destroy() {
        root.removeEventListener('click', onClick);
        detachSliders();
      },
    };
  },
};
