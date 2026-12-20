import { icon, escapeHTML, segmented, switchRow } from '../shared.js';
import { THEME_PRESETS, PRESET_ORDER } from '../../js/theme-engine.js';
import { ALERT_SOUNDS, RINGTONE_SOUNDS, DEFAULT_SOUNDS } from '../../js/sound-fx.js';
import { m3Slider, attachM3Sliders } from '../m3-slider.js';

const TABS = [
  { id: 'wifi', label: 'Wi-Fi', icon: 'wifi', sub: 'Network' },
  { id: 'display', label: 'Display', icon: 'sliders', sub: 'Brightness and scheme' },
  { id: 'customization', label: 'Customization', icon: 'palette', sub: 'Colors and style' },
  { id: 'dnd', label: 'Do Not Disturb', icon: 'moon', sub: 'Quiet mode' },
  { id: 'sounds', label: 'Sounds', icon: 'volume', sub: 'Media and alarms' },
  { id: 'camera', label: 'Camera', icon: 'camera', sub: 'Night sensing' },
  { id: 'device', label: 'Device options', icon: 'grid', sub: 'Scale and rotation' },
  { id: 'notifications', label: 'Notifications', icon: 'bell', sub: 'Alerts and history' },
  { id: 'location', label: 'Location', icon: 'mapPin', sub: 'Weather and news' },
  { id: 'general', label: 'General', icon: 'info', sub: 'Units, reset, about' },
];

const CAM_TEXT = {
  active: 'The camera watches room light and motion for Night mode.',
  requesting: 'Waiting for camera permission…',
  blocked: 'Camera access is blocked. Night mode follows the schedule.',
  unsupported: 'No camera was found. Night mode follows the schedule.',
  idle: 'The camera is off. Night mode follows the schedule.',
};

const fmtAgo = (ts) => {
  const diff = Math.max(0, Date.now() - Number(ts || 0));
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hr ago`;
  return `${Math.floor(h / 24)} d ago`;
};

function timeText(value, fallback) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || '')) ? String(value) : fallback;
}

export default {
  id: 'settings',
  name: 'Settings',
  blurb: 'Wi-Fi, display, sounds, and device',
  accent: '#8e8e93',
  mount(root, ctx) {
    const host = ctx.host;
    const state = ctx.state;
    if (!state.ui || typeof state.ui !== 'object') state.ui = {};
    const validIds = ['account', ...TABS.map((t) => t.id)];
    const requested = ctx.appOptions && ctx.appOptions.tab;
    let tab = validIds.includes(requested) ? requested : 'account';
    let confirmReset = false;

    const ui = (key, fallback) => (state.ui[key] !== undefined && state.ui[key] !== null ? state.ui[key] : fallback);
    const num = (key, fallback) => {
      const n = Number(state.ui[key]);
      return Number.isFinite(n) ? n : fallback;
    };
    const bool = (key, fallback) => !!ui(key, fallback);
    const setUi = (key, value) => {
      state.ui[key] = value;
      if (typeof host.setUiPref === 'function') host.setUiPref(key, value);
      else host.persist();
    };
    const owner = () => String(ui('owner', 'Player One') || 'Player One');
    const deviceName = () => String(ui('deviceName', 'HorizonOS Display') || 'HorizonOS Display');
    const unit = () => (state.units?.temp === 'C' ? 'C' : 'F');
    const initial = owner().trim().charAt(0).toUpperCase() || 'H';
    const photoCount = () => {
      try { return ctx.photos.snapshot().items.length; } catch (_) { return 0; }
    };
    const stackCount = () => {
      if (Array.isArray(state.stacks)) return state.stacks.length;
      return Array.isArray(state.enabledFaces) ? state.enabledFaces.length : 0;
    };

    const head = (ic, eyebrow, title, text, pill = '') => `
      <div class="cust-panel__head">
        <div><span class="app-eyebrow">${icon(ic, 13)} ${eyebrow}</span><h2>${title}</h2>${text ? `<p>${text}</p>` : ''}</div>
        ${pill ? `<span class="cust-current-pill">${pill}</span>` : ''}
      </div>`;

    const toggle = (key, title, sub, checked) => switchRow('data-set-toggle', key, title, sub, checked);

    const sliderCard = ({ key, title, sub, value, min, max, step, format, labels = [], iconName = '' }) => {
      // `value` is the display text; the slider itself needs the numeric state value.
      const pct = format === 'percent' || format === 'scale' ? 100 : 1;
      const numeric = Number.isFinite(Number(state.ui[key])) ? Number(state.ui[key]) : (parseFloat(String(value)) || 0) / pct;
      return `
      <section class="cust-subcard set-slider-card">
        <div class="cust-row cust-row--top">
          <div class="cust-row__text">
            <strong>${iconName ? `${icon(iconName, 14)} ` : ''}${escapeHTML(title)}</strong>
            ${sub ? `<small>${escapeHTML(sub)}</small>` : ''}
          </div>
          <span class="cust-duration"><strong data-m3s-out="${key}">${escapeHTML(String(value))}</strong></span>
        </div>
        ${m3Slider({ key, value: numeric, min, max, step, format, ariaLabel: title })}
        ${labels.length ? `<div class="m3s-scale">${labels.map((l) => `<span>${escapeHTML(l)}</span>`).join('')}</div>` : ''}
      </section>`;
    };

    const panelAccount = () => `
      ${head('home', 'Your account', escapeHTML(owner()), 'A local profile for this display. Nothing syncs to a cloud.', 'Local only')}
      <section class="set-profile-card">
        <span class="set-avatar set-avatar--xl" aria-hidden="true">${escapeHTML(initial)}</span>
        <div class="set-profile-card__text">
          <strong>${escapeHTML(owner())}</strong>
          <small>${escapeHTML(deviceName())}</small>
          <span class="app-pill">${icon('shield', 12)} Local account · this device only</span>
        </div>
      </section>
      <section class="cust-subcard">
        <label class="set-field">
          <span>Display name</span>
          <input class="set-input" type="text" maxlength="28" autocomplete="off" spellcheck="false" data-set-field="owner" value="${escapeHTML(owner())}" placeholder="Your name">
        </label>
        <label class="set-field">
          <span>Device name</span>
          <input class="set-input" type="text" maxlength="32" autocomplete="off" spellcheck="false" data-set-field="deviceName" value="${escapeHTML(deviceName())}" placeholder="HorizonOS Display">
        </label>
      </section>
      <div class="set-tiles">
        <div class="app-card set-tile"><span>${icon('layers', 18)}</span><strong>${stackCount()}</strong><small>Stacks in rotation</small></div>
        <div class="app-card set-tile"><span>${icon('edit', 18)}</span><strong>${(state.notes || []).length}</strong><small>Notes saved</small></div>
        <div class="app-card set-tile"><span>${icon('bell', 18)}</span><strong>${(state.reminders || []).filter((r) => !r.done).length}</strong><small>Open reminders</small></div>
        <div class="app-card set-tile"><span>${icon('photo', 18)}</span><strong>${photoCount()}</strong><small>Photos in library</small></div>
      </div>
      <section class="cust-subcard set-note-card">
        <span class="set-note-card__icon">${icon('shield', 18)}</span>
        <div class="cust-row__text"><strong>Private by design</strong><small>Notes, photos, stacks, and preferences stay in this browser on this device. Erase them anytime in General.</small></div>
      </section>`;

    const panelWifi = () => {
      const info = typeof host.networkInfo === 'function' ? host.networkInfo() : { enabled: bool('wifi', true), connected: navigator.onLine !== false, label: 'Wi-Fi', detail: 'Online', effectiveType: '', downlink: 0, rtt: 0 };
      const on = !!info.enabled;
      const status = !on ? 'Off' : info.connected ? 'Connected' : 'No internet';
      return `
        ${head('wifi', 'Wi-Fi', 'Real device network', 'HorizonOS reads this device’s actual connection. Turning Wi-Fi off disables weather, news, updates, and every other online feature across the system.', status)}
        <button class="set-hero-card ripple-host${on && info.connected ? ' is-on' : ''}" type="button" data-set-toggle="wifi" role="switch" aria-checked="${on}">
          <span class="set-hero-card__icon">${icon('wifi', 24)}</span>
          <span class="set-hero-card__text">
            <strong>${on ? `${escapeHTML(info.label)} · ${info.connected ? 'Connected' : 'No internet'}` : 'Wi-Fi is off'}</strong>
            <small>${on ? escapeHTML(info.detail) : 'Turn on Wi-Fi to use online features'}</small>
          </span>
          <span class="app-switch" aria-hidden="true"><i></i></span>
        </button>
        <div class="set-inline-actions">
          <button class="app-btn app-btn--tonal ripple-host" type="button" data-set-toggle="wifi">${icon(on ? 'close' : 'wifi', 15)} ${on ? 'Turn Wi-Fi off' : 'Turn Wi-Fi on'}</button>
          <button class="app-btn app-btn--outlined ripple-host" type="button" data-set-refresh ${on && info.connected ? '' : 'disabled'}>${icon('refresh', 15)} Refresh data</button>
        </div>
        <section class="cust-subcard">
          <div class="set-subhead"><strong>Connection details</strong><small>Live from this device</small></div>
          <div class="set-about">
            <span>Status</span><strong>${on ? (info.connected ? 'Connected' : 'Wi-Fi on · no internet') : 'Wi-Fi off'}</strong>
            <span>Link</span><strong>${on ? escapeHTML(info.label) : 'Disabled in HorizonOS'}</strong>
            <span>Connection</span><strong>${on && info.detail ? escapeHTML(info.detail) : '—'}</strong>
            <span>Online features</span><strong>${on && info.connected ? 'Enabled' : 'Disabled everywhere'}</strong>
          </div>
        </section>
        <div class="set-foot-note">${icon('info', 12)} Browsers cannot list nearby Wi-Fi names. HorizonOS shows the real connection type, speed, and latency this device reports, and the Wi-Fi switch controls all online features on this display.</div>`;
    };

    const panelDisplay = () => {
      const brightness = num('brightness', 0.9);
      const fullscreen = bool('fullscreen', true);
      return `
        ${head('sliders', 'Display', 'Screen and light', 'Tune the look of the screen, brightness, and full-screen mode.', escapeHTML(String(state.theme?.scheme || 'dark').replace(/^./, (c) => c.toUpperCase())))}
        <section class="cust-subcard">
          <div class="cust-row">
            <div class="cust-row__text"><strong>Surface scheme</strong><small>Dark and light tonal surfaces for every app</small></div>
            ${segmented('Color scheme', [{ id: 'dark', label: 'Dark' }, { id: 'light', label: 'Light' }], state.theme?.scheme === 'light' ? 'light' : 'dark', 'data-set-scheme')}
          </div>
          ${toggle('display-dynamic', 'Dynamic photo colors', 'Recolor cards, clock, and highlights from the active photo', !!state.theme?.dynamic)}
          ${toggle('autoBrightness', 'Auto brightness', 'Adapt the screen to the light in the room with the camera light sensor', bool('autoBrightness', true))}
          ${toggle('fullscreen', 'Full screen', 'Hide the status bar and navigation bar around HorizonOS', fullscreen)}
        </section>
        ${sliderCard({ key: 'brightness', title: 'Brightness', sub: 'Base brightness · auto brightness adjusts around it', value: `${Math.round(brightness * 100)}%`, min: 0.25, max: 1, step: 0.05, format: 'percent', labels: ['Dim', 'Bright'], iconName: 'sun' })}
        <section class="cust-subcard">
          <div class="cust-row">
            <div class="cust-row__text"><strong>Temperature unit</strong><small>Weather stacks, Weather app, and forecasts</small></div>
            ${segmented('Temperature unit', [{ id: 'F', label: '°F' }, { id: 'C', label: '°C' }], unit(), 'data-set-unit')}
          </div>
        </section>
        <div class="set-foot-note">${icon('info', 12)} Full screen hides system bars when HorizonOS is installed or supported.</div>`;
    };

    const panelCustomization = () => {
      const glass = num('glass', 0.65);
      const presetName = THEME_PRESETS[state.theme?.preset]?.name || 'Sage & Moss';
      return `
        ${head('palette', 'Customization', 'Colors and style', 'Jump into the Customizer to change palettes, stack styles, glass, and motion.', escapeHTML(presetName))}
        <section class="set-cust-hero">
          <div class="set-cust-hero__swatches" aria-hidden="true">
            ${['--md-sys-color-primary', '--md-sys-color-secondary', '--md-sys-color-tertiary', '--md-sys-color-primary-container', '--md-sys-color-surface-container-highest', '--md-sys-color-surface-container-low'].map((v) => `<i style="background:var(${v})"></i>`).join('')}
          </div>
          <div class="set-cust-hero__row">
            <div class="cust-row__text"><strong>${escapeHTML(presetName)}</strong><small>Material You palette · ${escapeHTML(state.theme?.scheme === 'light' ? 'Light' : 'Dark')}</small></div>
            <button class="app-btn app-btn--filled ripple-host" type="button" data-set-open-cust>${icon('palette', 15)} Open Customizer</button>
          </div>
        </section>
        <section class="cust-subcard">
          <div class="set-subhead"><strong>Quick palette</strong><small>${PRESET_ORDER.length} palettes</small></div>
          <div class="set-palette-dots">
            ${PRESET_ORDER.map((id) => {
              const preset = THEME_PRESETS[id];
              if (!preset) return '';
              const colors = ctx.theme.getPresetPreview(id, preset.forcedDark ? 'dark' : (state.theme?.scheme === 'light' ? 'light' : 'dark'), false);
              const on = state.theme?.preset === id;
              return `<button class="set-palette-dot ripple-host${on ? ' is-on' : ''}" type="button" data-set-preset="${id}" aria-label="${escapeHTML(preset.name)}" aria-pressed="${on}" title="${escapeHTML(preset.name)}">
                <span style="background:${colors[0]}"></span><span style="background:${colors[1]}"></span><span style="background:${colors[2]}"></span>${on ? `<i>${icon('check', 11, 3)}</i>` : ''}
              </button>`;
            }).join('')}
          </div>
        </section>
        ${sliderCard({ key: 'glass', title: 'Glass strength', sub: 'Fast control for frosted depth across the interface', value: `${Math.round(glass * 100)}%`, min: 0, max: 1, step: 0.05, format: 'percent', labels: ['Clear', 'Frosted'], iconName: 'layers' })}
        <div class="set-foot-note">${icon('sparkle', 12)} Stack styles and motion live in Customizer.</div>`;
    };

    const panelDnd = () => {
      const on = bool('dnd', false);
      return `
        ${head('moon', 'Do Not Disturb', 'Quiet mode', 'Silence notification banners and ambient chimes while the display keeps showing your stacks.', on ? 'On' : 'Off')}
        <button class="set-hero-card set-hero-card--dnd ripple-host${on ? ' is-on' : ''}" type="button" data-set-toggle="dnd" role="switch" aria-checked="${on}">
          <span class="set-hero-card__icon">${icon('moon', 24)}</span>
          <span class="set-hero-card__text">
            <strong>${on ? 'Do Not Disturb is on' : 'Do Not Disturb is off'}</strong>
            <small>${on ? 'Notifications are held quietly until you turn this off' : 'Notifications and chimes can show as usual'}</small>
          </span>
          <span class="app-switch" aria-hidden="true"><i></i></span>
        </button>
        <section class="cust-subcard set-quiet-list">
          <div class="set-quiet-row"><span>${icon('bell', 17)}</span><div><strong>Notification banners</strong><small>${on ? 'Hidden while Do Not Disturb is on' : 'Shown in Control Center'}</small></div><b class="${on ? 'is-on' : ''}">${on ? 'Silenced' : 'Active'}</b></div>
          <div class="set-quiet-row"><span>${icon('volume', 17)}</span><div><strong>Ambient chimes</strong><small>${on ? 'Muted for the interface' : 'Play at the set media volume'}</small></div><b class="${on ? 'is-on' : ''}">${on ? 'Silenced' : 'Active'}</b></div>
          <div class="set-quiet-row"><span>${icon('clock', 17)}</span><div><strong>Alarms and timers</strong><small>Always ring, even in quiet mode</small></div><b>Active</b></div>
        </section>
        <div class="set-foot-note">${icon('info', 12)} You can also switch Do Not Disturb from Control Center.</div>`;
    };

    const snd = () => (state.sounds && typeof state.sounds === 'object' ? state.sounds : {});
    const soundRow = (key, title, sub, list, iconName) => {
      const cur = list.includes(snd()[key]) ? snd()[key] : DEFAULT_SOUNDS[key];
      return `
        <section class="cust-subcard set-sound-card">
          <div class="cust-row cust-row--top">
            <div class="cust-row__text"><strong>${icon(iconName, 14)} ${escapeHTML(title)}</strong><small>${escapeHTML(sub)}</small></div>
            <span class="cust-duration"><strong>${escapeHTML(cur)}</strong></span>
          </div>
          <div class="set-sound-chips" role="group" aria-label="${escapeHTML(title)} sound">
            ${list.map((name) => `<button class="set-sound-chip ripple-host${name === cur ? ' is-on' : ''}" type="button" data-set-sound="${key}" data-sound-name="${escapeHTML(name)}" aria-pressed="${name === cur}">${icon(name === cur ? 'check' : 'play', 12)}<span>${escapeHTML(name)}</span></button>`).join('')}
          </div>
        </section>`;
    };

    const panelSounds = () => {
      const volume = num('volume', 0.6);
      const alarmVolume = num('alarmVolume', 0.7);
      const keyboardOn = snd().keyboard !== false;
      return `
        ${head('volume', 'Sounds', 'Sounds', 'Pick notification alerts, ringtones, and keyboard feedback for this display.', `${Math.round(volume * 100)}%`)}
        ${sliderCard({ key: 'volume', title: 'Media volume', sub: 'Music and media playback', value: `${Math.round(volume * 100)}%`, min: 0, max: 1, step: 0.05, format: 'percent', labels: ['Mute', 'Loud'], iconName: 'volume' })}
        ${sliderCard({ key: 'alarmVolume', title: 'Alarm volume', sub: 'Clock alarms and timers', value: `${Math.round(alarmVolume * 100)}%`, min: 0, max: 1, step: 0.05, format: 'percent', labels: ['Soft', 'Loud'], iconName: 'bell' })}
        <div class="set-subhead"><strong>Notification alerts</strong><small>Tap a sound to preview it</small></div>
        ${soundRow('alert', 'General notifications', 'Default alert for every app', ALERT_SOUNDS, 'bell')}
        ${soundRow('calendar', 'Calendar alerts', 'Event reminders from Calendar', ALERT_SOUNDS, 'calendar')}
        ${soundRow('reminders', 'Reminder alerts', 'Due items from Reminders', ALERT_SOUNDS, 'check')}
        ${soundRow('news', 'News alerts', 'Breaking stories and digests', ALERT_SOUNDS, 'globe')}
        <div class="set-subhead"><strong>Timers and alarms</strong><small>Ringtones from your library</small></div>
        ${soundRow('timer', 'Timer ringtone', 'Plays when a timer finishes', RINGTONE_SOUNDS, 'timer')}
        ${soundRow('alarm', 'Alarm ringtone', 'Plays when an alarm goes off', RINGTONE_SOUNDS, 'clock')}
        <section class="cust-subcard">
          ${toggle('keyboard', 'Keyboard sounds', 'Play a soft click on on-screen keys', keyboardOn)}
        </section>
        <div class="set-inline-actions">
          <button class="app-btn app-btn--tonal ripple-host" type="button" data-set-test-sound>${icon('volume', 15)} Preview alert sound</button>
        </div>
        <div class="set-foot-note">${icon('info', 12)} Alarm volume is separate so alarms stay audible at night.</div>`;
    };

    const panelCamera = () => {
      const night = ctx.night || {};
      const camState = night.cameraState || 'idle';
      const mode = state.night?.mode || 'auto';
      const showEnable = !['active', 'requesting', 'unsupported'].includes(camState);
      const active = night.active ? (night.awake ? 'Night mode · brightened' : 'Night mode · dimmed') : 'Night mode off';
      return `
        ${head('camera', 'Camera', 'Camera and night sensing', 'The camera reads room light and motion for Night mode. It never records or uploads video.', escapeHTML(active))}
        <section class="set-hero-card${camState === 'active' ? ' is-on' : ''}">
          <span class="set-hero-card__icon">${icon('camera', 24)}</span>
          <div class="set-hero-card__text">
            <strong>${camState === 'active' ? 'Ambient light camera is on' : camState === 'blocked' ? 'Camera access is blocked' : camState === 'unsupported' ? 'No camera found' : camState === 'requesting' ? 'Starting camera…' : 'Ambient light camera is off'}</strong>
            <small>${escapeHTML(CAM_TEXT[camState] || CAM_TEXT.idle)}</small>
          </div>
          ${showEnable ? `<button class="app-btn app-btn--filled ripple-host" type="button" data-set-enable-cam>${icon('camera', 15)} Enable camera</button>` : ''}
        </section>
        <section class="cust-subcard">
          <div class="cust-row cust-row--top">
            <div class="cust-row__text"><strong>Night mode</strong><small>Auto uses the camera, or the schedule when the camera is not available.</small></div>
            ${segmented('Night mode', [{ id: 'auto', label: 'Auto' }, { id: 'on', label: 'On' }, { id: 'off', label: 'Off' }], mode, 'data-set-nightmode')}
          </div>
          <div class="set-time-grid">
            <label class="set-field set-field--time"><span>Night starts</span><input class="set-input" type="time" data-set-night-time="start" value="${escapeHTML(timeText(state.night?.start, '21:00'))}"></label>
            <label class="set-field set-field--time"><span>Night ends</span><input class="set-input" type="time" data-set-night-time="end" value="${escapeHTML(timeText(state.night?.end, '07:00'))}"></label>
          </div>
        </section>
        <section class="cust-subcard set-note-card">
          <span class="set-note-card__icon">${icon('moon', 18)}</span>
          <div class="cust-row__text"><strong>How Night mode works</strong><small>In a dark room, the display dims to OLED black. Motion or a tap brightens it for 10 seconds, then it settles back down.</small></div>
        </section>`;
    };

    const panelDevice = () => {
      const scale = num('scale', 1) || 1;
      const motion = num('motion', 1) || 1;
      const duration = ctx.rotation?.duration || state.rotationDuration || 60;
      return `
        ${head('grid', 'Device options', escapeHTML(deviceName()), 'Scale, motion, rotation, and naming for this display.', 'HorizonOS V1')}
        <section class="cust-subcard">
          <label class="set-field">
            <span>Device name</span>
            <input class="set-input" type="text" maxlength="32" autocomplete="off" spellcheck="false" data-set-field="deviceName" value="${escapeHTML(deviceName())}">
          </label>
        </section>
        ${sliderCard({ key: 'duration', title: 'Time on each stack', sub: 'How long one stack stays before rotation moves on', value: `${Math.round(duration)} sec`, min: 25, max: 180, step: 5, format: 'seconds', labels: ['25 sec', '1 min', '2 min', '3 min'], iconName: 'clock' })}
        ${sliderCard({ key: 'scale', title: 'Interface scale', sub: 'Size of text, icons, spacing, and controls', value: `${Math.round(scale * 100)}%`, min: 0.85, max: 1.25, step: 0.05, format: 'scale', labels: ['Compact', 'Default', 'Large'], iconName: 'sliders' })}
        ${sliderCard({ key: 'motion', title: 'Animation speed', sub: 'Pace of transitions, morphs, and app motion', value: `${motion.toFixed(2)}×`, min: 0.5, max: 1.6, step: 0.05, format: 'speed', labels: ['Calm', 'Standard', 'Snappy'], iconName: 'speed' })}
        <div class="set-tiles set-tiles--two">
          <div class="app-card set-tile"><span>${icon('info', 18)}</span><strong>1.0</strong><small>HorizonOS version</small></div>
          <div class="app-card set-tile"><span>${icon('shield', 18)}</span><strong>Local</strong><small>Data storage</small></div>
        </div>`;
    };

    const panelNotifications = () => {
      const list = Array.isArray(state.notifications) ? state.notifications : [];
      const dnd = bool('dnd', false);
      return `
        ${head('bell', 'Notifications', 'Alerts', 'Recent alerts from alarms, timers, weather, and apps on this display.', list.length ? `${list.length} recent` : 'All clear')}
        <section class="cust-subcard">
          ${toggle('dnd', 'Do Not Disturb', 'Hold notification banners quietly', dnd)}
        </section>
        <section class="cust-subcard">
          <div class="set-subhead"><strong>Recent</strong>${list.length ? `<button class="set-link-btn ripple-host" type="button" data-set-clear-notifs>Clear all</button>` : '<small>Nothing new</small>'}</div>
          ${list.length ? `<div class="set-list">${list.map((n) => `
            <div class="set-notif-row">
              <span class="set-notif-row__icon">${icon(n.icon || 'bell', 16)}</span>
              <div class="set-notif-row__text"><strong>${escapeHTML(n.title || 'Notification')}</strong>${n.body ? `<small>${escapeHTML(n.body)}</small>` : ''}</div>
              <time>${escapeHTML(fmtAgo(n.ts))}</time>
            </div>`).join('')}</div>` : `
            <div class="app-empty set-empty">
              <span class="app-empty__icon">${icon('bell', 24)}</span>
              <strong>No notifications</strong>
              <p>Alerts from alarms, timers, and apps collect here.</p>
            </div>`}
        </section>`;
    };

    const panelLocation = () => {
      const data = ctx.weather?.data;
      const place = data?.location?.name || 'Waiting for location';
      const live = data?.live;
      return `
        ${head('mapPin', 'Location', 'Weather and local news', 'An approximate location is used for the forecast and the My area news tab.', live ? 'Live' : 'Offline')}
        <section class="set-hero-card is-on">
          <span class="set-hero-card__icon">${icon('mapPin', 24)}</span>
          <div class="set-hero-card__text">
            <strong>${escapeHTML(place)}</strong>
            <small>${data?.current ? `Current conditions · ${data.live ? 'Updated from Open-Meteo' : 'Offline sample forecast'}` : 'Location is requested when the Weather app loads'}</small>
          </div>
        </section>
        <div class="set-inline-actions">
          <button class="app-btn app-btn--filled ripple-host" type="button" data-set-refresh>${icon('refresh', 15)} Refresh weather &amp; news</button>
          <button class="app-btn app-btn--tonal ripple-host" type="button" data-set-open-app="weather">${icon('weather', 15)} Open Weather</button>
        </div>
        <section class="cust-subcard set-note-card">
          <span class="set-note-card__icon">${icon('shield', 18)}</span>
          <div class="cust-row__text"><strong>Approximate only</strong><small>Location stays in this browser and is sent only to weather and news providers to fetch local data.</small></div>
        </section>`;
    };

    const panelGeneral = () => {
      const swReady = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
      return `
        ${head('info', 'General', 'Units, reset, about', 'Core preferences for this device.', 'HorizonOS V1')}
        <section class="cust-subcard">
          <div class="cust-row">
            <div class="cust-row__text"><strong>Temperature unit</strong><small>Used by Weather stacks and the Weather app</small></div>
            ${segmented('Temperature unit', [{ id: 'F', label: '°F' }, { id: 'C', label: '°C' }], unit(), 'data-set-unit')}
          </div>
          <div class="set-row-note">Fahrenheit is the default. Celsius updates every forecast and weather stack.</div>
        </section>
        <section class="cust-subcard set-danger-card${confirmReset ? ' is-confirm' : ''}">
          <div class="set-danger-card__head">
            <span class="set-note-card__icon">${icon('trash', 18)}</span>
            <div class="cust-row__text">
              <strong>${confirmReset ? 'Erase everything on this device?' : 'Reset HorizonOS'}</strong>
              <small>${confirmReset ? 'This removes stacks, themes, photos, uploads, music, alarms, notes, reminders, events, and settings. It cannot be undone.' : 'Erase saved state, uploaded photos, uploaded music, and preferences from this device.'}</small>
            </div>
          </div>
          <div class="set-inline-actions">
            ${confirmReset
              ? `<button class="app-btn app-btn--tonal ripple-host" type="button" data-set-reset-cancel>Cancel</button><button class="app-btn app-btn--danger ripple-host" type="button" data-set-reset-confirm>${icon('trash', 15)} Erase local data</button>`
              : `<button class="app-btn app-btn--outlined ripple-host" type="button" data-set-reset-start>${icon('trash', 15)} Erase local data</button>`}
          </div>
        </section>
        <section class="cust-subcard">
          <div class="set-subhead"><strong>About</strong><small>HorizonOS V1</small></div>
          <div class="set-about">
            <span>Version</span><strong>${escapeHTML(String(host.updateInfo?.().current || state.system?.version || '1.4.3'))}</strong>
            <span>Design</span><strong>Material 3 · Material You</strong>
            <span>Storage</span><strong>Local only</strong>
            <span>Offline shell</span><strong>${swReady ? 'Ready' : 'Preparing'}</strong>
          </div>
        </section>`;
    };

    const PANELS = {
      account: panelAccount, wifi: panelWifi, display: panelDisplay, customization: panelCustomization,
      dnd: panelDnd, sounds: panelSounds, camera: panelCamera, device: panelDevice,
      notifications: panelNotifications, location: panelLocation, general: panelGeneral,
    };

    const updateCardHTML = () => {
      const info = typeof host.updateInfo === 'function' ? host.updateInfo() : { available: false, current: '1.4.3', latest: '1.4.3', connected: true };
      if (info.available) {
        return `
          <section class="set-update-card${info.connected ? '' : ' is-offline'}" aria-label="System update">
            <span class="set-update-card__glow" aria-hidden="true"></span>
            <span class="set-update-card__icon"><img src="icons/update.png" alt=""></span>
            <div class="set-update-card__text">
              <span class="app-eyebrow">System update</span>
              <strong>HorizonOS v${escapeHTML(info.latest)} is available</strong>
              <small data-set-update-note>${info.connected ? `You have v${escapeHTML(info.current)}. Save your data, download, and restart to install.` : 'Turn on Wi-Fi to download this update.'}</small>
            </div>
            <button class="app-btn app-btn--filled ripple-host" type="button" data-set-update-install ${info.installing ? 'disabled' : ''}>${icon('refresh', 15)} ${info.installing ? 'Installing…' : 'Install update'}</button>
          </section>`;
      }
      return `
        <section class="set-update-card is-current" aria-label="System update">
          <span class="set-update-card__icon"><img src="icons/update.png" alt=""></span>
          <div class="set-update-card__text">
            <span class="app-eyebrow">System update</span>
            <strong>HorizonOS is up to date</strong>
            <small>Version v${escapeHTML(info.latest)} · You have the latest version.</small>
          </div>
          <span class="set-update-card__check">${icon('check', 16, 2.6)}</span>
        </section>`;
    };

    const renderPanel = ({ animate = false, resetScroll = false } = {}) => {
      const main = root.querySelector('#set-panel');
      if (!main) return;
      const keepTop = resetScroll ? 0 : (main.scrollTop || 0);
      main.innerHTML = `${updateCardHTML()}${(PANELS[tab] || panelAccount)()}`;
      main.scrollTop = keepTop;
      root.querySelectorAll('[data-set-tab]').forEach((b) => {
        const on = b.dataset.setTab === tab;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      const prof = root.querySelector('[data-set-profile]');
      if (prof) prof.classList.toggle('is-active', tab === 'account');
      // Replay the panel entrance only when the section changes, not on every toggle.
      if (animate) {
        main.classList.remove('is-enter');
        void main.offsetWidth;
        main.classList.add('is-enter');
      }
    };

    const render = () => {
      root.innerHTML = `
        <div class="app-page app-page--settings">
          <div class="set-app cust-app">
            <aside class="cust-side set-side">
              <div class="cust-brand set-brand">
                <img src="apps/icons/settings.png" alt="">
                <strong>Settings</strong>
                <small>Device preferences</small>
              </div>
              <button class="set-profile ripple-host" type="button" data-set-profile aria-label="Your account">
                <span class="set-avatar" aria-hidden="true" data-set-profile-initial>${escapeHTML(initial)}</span>
                <span class="set-profile__text"><strong data-set-profile-name>${escapeHTML(owner())}</strong><small>Your account · Local</small></span>
                ${icon('chevronRight', 15)}
              </button>
              <nav class="cust-tabs set-tabs" role="tablist" aria-label="Settings sections">
                ${TABS.map((t) => `
                  <button class="cust-tab set-tab ripple-host${t.id === tab ? ' is-active' : ''}" type="button" role="tab" data-set-tab="${t.id}" aria-selected="${t.id === tab}">
                    <span class="cust-tab__icon">${icon(t.icon, 18)}</span>
                    <span class="cust-tab__text"><strong>${t.label}</strong><small>${t.sub}</small></span>
                  </button>`).join('')}
              </nav>
              <div class="cust-side__foot set-side-foot">
                <span>${icon('shield', 13)} Local only</span>
                <small>Preferences save on this device.</small>
              </div>
            </aside>
            <section class="cust-main set-main hide-scrollbar" id="set-panel" role="tabpanel"></section>
          </div>
        </div>`;
      renderPanel({ animate: true });
    };

    const syncToggleInPlace = (el, on) => {
      if (!el) return;
      el.classList.toggle('is-on', !!on);
      if (el.hasAttribute('aria-checked')) el.setAttribute('aria-checked', on ? 'true' : 'false');
      if (el.hasAttribute('aria-pressed')) el.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (el.classList.contains('set-hero-card')) {
        const small = el.querySelector('.set-hero-card__text small');
        const strong = el.querySelector('.set-hero-card__text strong');
        if (small && small.dataset.onText && small.dataset.offText) small.textContent = on ? small.dataset.onText : small.dataset.offText;
        if (strong && strong.dataset.onText && strong.dataset.offText) strong.textContent = on ? strong.dataset.onText : strong.dataset.offText;
      } else if (el.matches('.app-btn[data-set-toggle]')) {
        el.innerHTML = `${icon(on ? 'close' : 'wifi', 15)} ${on ? 'Turn Wi-Fi off' : 'Turn Wi-Fi on'}`;
      }
    };

    const onClick = async (event) => {
      const tabBtn = event.target.closest('[data-set-tab]');
      if (tabBtn) { tab = tabBtn.dataset.setTab; confirmReset = false; renderPanel({ animate: true, resetScroll: true }); return; }
      if (event.target.closest('[data-set-profile]')) { tab = 'account'; renderPanel({ animate: true, resetScroll: true }); return; }

      if (event.target.closest('[data-set-update-install]')) {
        const btn = event.target.closest('[data-set-update-install]');
        btn.disabled = true;
        btn.textContent = 'Installing…';
        const res = await host.installUpdate?.();
        if (res && res.ok === false) {
          btn.disabled = false;
          btn.innerHTML = `${icon('refresh', 15)} Install update`;
          const note = root.querySelector('[data-set-update-note]');
          if (note) note.textContent = res.reason === 'offline' ? 'Turn on Wi-Fi to download this update.' : res.reason === 'latest' ? 'HorizonOS is already up to date.' : 'Please wait…';
        }
        return;
      }

      const soundBtn = event.target.closest('[data-set-sound]');
      if (soundBtn) {
        const key = soundBtn.dataset.setSound;
        const name = soundBtn.dataset.soundName;
        if (typeof host.setSound === 'function') host.setSound(key, name);
        if (typeof host.previewSound === 'function') host.previewSound(key, name);
        renderPanel();
        return;
      }

      const toggleBtn = event.target.closest('[data-set-toggle]');
      if (toggleBtn) {
        const key = toggleBtn.dataset.setToggle;
        if (key === 'keyboard') {
          const next = !(snd().keyboard !== false);
          if (typeof host.setSound === 'function') host.setSound('keyboard', next);
          else { if (!state.sounds) state.sounds = {}; state.sounds.keyboard = next; host.persist(); }
          if (next && typeof host.previewSound === 'function') host.previewSound('keyboard');
          syncToggleInPlace(toggleBtn, next);
          return;
        }
        if (key === 'display-dynamic') { host.setDynamic(!state.theme?.dynamic); syncToggleInPlace(toggleBtn, !!state.theme?.dynamic); return; }
        const next = !bool(key, key === 'wifi' || key === 'fullscreen' || key === 'autoBrightness');
        setUi(key, next);
        // Wi-Fi refreshes the panel once through handleNetworkChange.
        if (key !== 'wifi') {
          root.querySelectorAll(`[data-set-toggle="${CSS.escape(key)}"]`).forEach((el) => syncToggleInPlace(el, next));
          if (key === 'dnd') renderPanel();
        }
        return;
      }

      const scheme = event.target.closest('[data-set-scheme]');
      if (scheme) { host.setScheme(scheme.dataset.setScheme); renderPanel(); return; }
      const unitBtn = event.target.closest('[data-set-unit]');
      if (unitBtn) { host.setUnits(unitBtn.dataset.setUnit); renderPanel(); return; }
      const presetBtn = event.target.closest('[data-set-preset]');
      if (presetBtn) { host.setPreset(presetBtn.dataset.setPreset); renderPanel(); return; }
      if (event.target.closest('[data-set-open-cust]')) {
        host.openApp('customizer', event.target.closest('[data-set-open-cust]'));
        return;
      }
      const wifiRow = event.target.closest('[data-set-wifi-name]');
      if (wifiRow) {
        state.ui.wifiName = wifiRow.dataset.setWifiName;
        state.ui.wifi = true;
        host.setUiPref('wifiName', state.ui.wifiName);
        if (typeof host.setUiPref === 'function') host.setUiPref('wifi', true);
        else host.persist();
        renderPanel();
        return;
      }
      const nightBtn = event.target.closest('[data-set-nightmode]');
      if (nightBtn) { host.setNightMode(nightBtn.dataset.setNightmode); renderPanel(); return; }
      if (event.target.closest('[data-set-enable-cam]')) {
        const btn = event.target.closest('[data-set-enable-cam]');
        btn.disabled = true;
        try { await host.enableCamera(); } catch (_) { /* ignore */ }
        if (ctx.night && typeof ctx.night._status === 'function') { /* status arrives through onStatus */ }
        renderPanel();
        return;
      }
      if (event.target.closest('[data-set-refresh]')) {
        const btn = event.target.closest('[data-set-refresh]');
        btn.disabled = true;
        try { if (typeof host.refreshData === 'function') await host.refreshData(); } catch (_) { /* keep old data */ }
        renderPanel();
        return;
      }
      const openAppBtn = event.target.closest('[data-set-open-app]');
      if (openAppBtn) { host.openApp(openAppBtn.dataset.setOpenApp, openAppBtn); return; }
      if (event.target.closest('[data-set-clear-notifs]')) {
        state.notifications = [];
        host.persist();
        renderPanel();
        return;
      }
      if (event.target.closest('[data-set-test-sound]')) {
        if (typeof host.previewSound === 'function') host.previewSound('alert');
        return;
      }
      if (event.target.closest('[data-set-reset-start]')) { confirmReset = true; renderPanel(); return; }
      if (event.target.closest('[data-set-reset-cancel]')) { confirmReset = false; renderPanel(); return; }
      if (event.target.closest('[data-set-reset-confirm]')) {
        try { await host.clearLocalData(); } catch (_) { /* ignore */ }
      }
    };

    const onInput = (event) => {
      const field = event.target.closest('[data-set-field]');
      if (!field) return;
      const key = field.dataset.setField;
      state.ui[key] = field.value;
      if (key === 'owner') {
        const name = field.value.trim() || 'Player One';
        const nameEl = root.querySelector('[data-set-profile-name]');
        const initEl = root.querySelector('[data-set-profile-initial]');
        if (nameEl) nameEl.textContent = name;
        if (initEl) initEl.textContent = name.charAt(0).toUpperCase() || 'H';
      }
    };

    const onChange = (event) => {
      const field = event.target.closest('[data-set-field]');
      if (field) {
        const key = field.dataset.setField;
        const fallback = key === 'owner' ? 'Player One' : 'HorizonOS Display';
        const value = field.value.trim() || fallback;
        field.value = value;
        setUi(key, value);
        return;
      }
      const time = event.target.closest('[data-set-night-time]');
      if (time) host.setNightTime(time.dataset.setNightTime, time.value);
    };

    const onSlider = (key, value, phase) => {
      if (key === 'duration') {
        host.setDuration(value, phase === 'end');
        return;
      }
      if (['glass', 'motion', 'scale'].includes(key) && phase === 'input' && String(state.ui[key]) === String(value)) return;
      setUi(key, value);
    };

    root.addEventListener('click', onClick);
    root.addEventListener('input', onInput);
    root.addEventListener('change', onChange);
    const detachSliders = attachM3Sliders(root, onSlider);
    render();
    return {
      refresh: () => renderPanel(),
      destroy() {
        root.removeEventListener('click', onClick);
        root.removeEventListener('input', onInput);
        root.removeEventListener('change', onChange);
        detachSliders();
      },
    };
  },
};
