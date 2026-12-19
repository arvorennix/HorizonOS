/**
 * app.js
 * HorizonOS V1 — local state, the morphing Dynamic Island, the face manager
 * (previews, variants, reorder, add panel), the launchpad, the shared app
 * runtime, music, picture frame, night mode, and persistent local data.
 */

import { THEME_PRESETS, PRESET_ORDER, ThemeEngine } from './theme-engine.js';
import { RotationEngine, DEFAULT_DURATION, MIN_DURATION, MAX_DURATION, clampDuration } from './rotation-engine.js';
import { SmartSensors, NightMode } from './sensors.js';
import {
  FACE_ORDER,
  FACE_DEFS,
  FACE_VARIANTS,
  normalizeVariant,
  defaultVariantFor,
  mountFace,
  icon,
  escapeHTML,
  WeatherService,
  PhotoStore,
  SoundscapeEngine,
  NewsService,
  formatPhotoDate,
  convertTemp,
  tempUnitLabel,
  weatherCondition,
  weatherIcon,
  weatherSceneFor,
} from './faces.js';
import { APPS, getApp } from '../apps/registry.js';

const STORAGE_KEY = 'horizonos-v2-state';
const CHROME_IDLE_MS = 5000;
const LOCK_IDLE_MS = 5000;
const UNLOCK_HINT_MS = 6000;
const PHOTO_MIN_INTERVAL_MS = 2500;
const FRAME_SLIDE_MS = 7000;
const FRAME_EXIT_IDLE_MS = 5000;
const MAX_FACES = 10;
const HOLD_TO_REORDER_MS = 460;

const DEFAULT_WIDGETS = { clock: true, weather: true, apps: true, calendar: true, reminders: true };

const DEFAULT_STATE = {
  version: 3,
  theme: { preset: 'sage', lastPreset: 'sage', scheme: 'dark', dynamic: false },
  rotationDuration: DEFAULT_DURATION,
  enabledFaces: FACE_ORDER.slice(),
  faceVariants: Object.fromEntries(FACE_ORDER.map((id) => [id, defaultVariantFor(id)])),
  photoIndex: 0,
  night: { mode: 'auto', start: '21:00', end: '07:00' },
  units: { temp: 'F' },
  notes: [],
  reminders: [],
  calendar: { seeded: false, events: [] },
  games: { ttt: { x: 0, o: 0, draw: 0 } },
  widgetBoard: { bgId: '', visible: { ...DEFAULT_WIDGETS } },
};

const FACE_META = {
  home: { icon: 'home', bg: 'linear-gradient(135deg, #1f2f27 0%, #3f6a52 55%, #c4a56a 100%)', tag: 'Smart home hub, coming later' },
  photo: { icon: 'photo', bg: 'linear-gradient(135deg, #1c1230 0%, #7d2f57 50%, #e8925a 100%)', tag: 'Your photos and stacked clock' },
  weather: { icon: 'weather', bg: 'linear-gradient(160deg, #1450a8 0%, #3f8fe4 48%, #a8d4f7 100%)', tag: 'Live conditions and animated skies' },
  news: { icon: 'news', bg: 'linear-gradient(135deg, #3a1d1d 0%, #9c4638 55%, #e6ae76 100%)', tag: 'Today’s top stories' },
};
const FACE_TITLES = Object.fromEntries(FACE_DEFS.map((def) => [def.id, def.title]));

const pad2 = (n) => String(n).padStart(2, '0');
const clamp01 = (v) => Math.min(1, Math.max(0, Number(v) || 0));
const formatClock = (seconds) => {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${pad2(s % 60)}`;
};

/* ==========================================================================
   Global UI scale: every layout unit grows with the screen, with 844×390 as 1×.
   ========================================================================== */
let uiScale = 1;
function updateUiScale() {
  const raw = Math.min(window.innerWidth / 844, window.innerHeight / 390);
  uiScale = Math.min(1.8, Math.max(0.8, raw));
  document.documentElement.style.setProperty('--ui-scale', uiScale.toFixed(4));
}
updateUiScale();
window.addEventListener('resize', () => {
  updateUiScale();
  if (rotation) renderIsland();
});

/* ==========================================================================
   DOM references
   ========================================================================== */
const app = document.getElementById('app');
const viewport = document.getElementById('faces-viewport');
const dockEl = document.getElementById('rotation-dock');
const photoInput = document.getElementById('photo-input');

const islandEl = document.getElementById('dynamic-island');
const islandMusicBtn = document.getElementById('island-music');
const islandBars = islandMusicBtn.querySelector('.island-music__bars');
const islandAsk = document.getElementById('island-ask');
const islandLocked = document.getElementById('island-locked');
const islandUnlockView = document.getElementById('island-unlock');
const islandLockonly = document.getElementById('island-lockonly');
const islandFaceGlyph = document.getElementById('island-face-glyph');
const islandFaceName = document.getElementById('island-face-name');
const islandLockBtn = document.getElementById('island-lock');
const islandLockedLabel = document.getElementById('island-locked-label');
const islandUnlockLabel = document.getElementById('island-unlock-label');
const islandUnlockBtn = document.getElementById('island-unlock-btn');
const islandViews = {
  music: islandMusicBtn,
  prompt: islandAsk,
  locked: islandLocked,
  unlock: islandUnlockView,
  lockonly: islandLockonly,
};

const managerEl = document.getElementById('face-manager');
const fmName = document.getElementById('fm-name');
const fmStage = document.getElementById('fm-stage');
const fmTrack = document.getElementById('fm-track');
const fmDelete = document.getElementById('fm-delete');
const fmTypes = document.getElementById('fm-types');
const fmDone = document.getElementById('fm-done');
const fmCustomize = document.getElementById('fm-customize');
const fmAdd = document.getElementById('fm-add');
const fmAddPanel = document.getElementById('fm-add-panel');
const fmAddList = document.getElementById('fm-add-list');
const fmAddCount = document.getElementById('fm-add-count');
const fmAddLimit = document.getElementById('fm-add-limit');

const launchpadEl = document.getElementById('launchpad');
const launchpadGrid = document.getElementById('launchpad-grid');
const lpClock = document.getElementById('lp-clock');
const lpClose = document.getElementById('lp-close');

const appStage = document.getElementById('app-stage');
const appSurface = document.getElementById('app-surface');
const appBackdrop = document.getElementById('app-backdrop');
const appWindow = document.getElementById('app-window');
const appSplash = document.getElementById('app-splash');
const appSplashInner = appSplash.querySelector('.app-splash__inner') || appSplash;
const appSplashIconWrap = document.getElementById('app-splash-icon-wrap');
const appSplashIcon = document.getElementById('app-splash-icon');
const appSplashName = document.getElementById('app-splash-name');
const appSplashNote = document.getElementById('app-splash-note');
const appHomePill = document.getElementById('app-home-pill');

const musicEl = document.getElementById('music-overlay');
const musicBgImg = document.getElementById('music-bg-img');
const musicCover = document.getElementById('music-cover');
const musicTitle = document.getElementById('music-title');
const musicArtist = document.getElementById('music-artist');
const musicPlayBtn = document.getElementById('music-play');
const musicMuteBtn = document.getElementById('music-mute');
const musicLibraryBtn = document.getElementById('music-library-btn');
const musicLibrary = document.getElementById('music-library');
const musicSlider = document.getElementById('music-slider');
const musicFill = document.getElementById('music-fill');
const musicKnob = document.getElementById('music-knob');
const musicElapsed = document.getElementById('music-elapsed');
const musicRemaining = document.getElementById('music-remaining');
const musicHandle = document.getElementById('music-close');
const musicControls = musicEl.querySelector('.music-controls');

const frameEl = document.getElementById('picture-frame');
const pfLayers = Array.from(frameEl.querySelectorAll('.pf-layer'));
const pfImgs = pfLayers.map((layer) => layer.querySelector('img'));
const pfTime = document.getElementById('pf-time');
const pfAmpm = document.getElementById('pf-ampm');
const pfDate = document.getElementById('pf-date');
const pfExit = document.getElementById('pf-exit');

const nightTimeEl = document.getElementById('night-clock-time');
const nightDateEl = document.getElementById('night-clock-date');

/* ==========================================================================
   State persistence
   ========================================================================== */
function clampNumber(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function sanitizeNotes(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter((n) => n && typeof n === 'object').map((n, i) => ({
    id: String(n.id || `note-restored-${i}`),
    title: String(n.title || '').slice(0, 120),
    body: String(n.body || '').slice(0, 20000),
    updatedAt: Number(n.updatedAt) || Date.now(),
  }));
}

function sanitizeReminders(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter((r) => r && typeof r === 'object' && r.text).map((r, i) => ({
    id: String(r.id || `rem-restored-${i}`),
    text: String(r.text).slice(0, 200),
    done: !!r.done,
    createdAt: Number(r.createdAt) || Date.now(),
  }));
}

function sanitizeCalendar(raw) {
  const seeded = !!(raw && raw.seeded);
  const events = [];
  if (raw && Array.isArray(raw.events)) {
    raw.events.forEach((e, i) => {
      if (!e || typeof e !== 'object' || !e.title) return;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(e.date || ''))) return;
      events.push({
        id: String(e.id || `ev-restored-${i}`),
        date: String(e.date),
        time: /^\d{2}:\d{2}$/.test(String(e.time || '')) ? String(e.time) : '',
        title: String(e.title).slice(0, 120),
      });
    });
  }
  return { seeded, events };
}

function loadState() {
  const base = JSON.parse(JSON.stringify(DEFAULT_STATE));
  let raw = null;
  try { raw = localStorage.getItem(STORAGE_KEY); } catch (_) { return base; }
  if (!raw) return base;
  try {
    const loaded = JSON.parse(raw);
    if (!loaded || typeof loaded !== 'object') return base;

    const themeRaw = loaded.theme && typeof loaded.theme === 'object' ? loaded.theme : {};
    const theme = { ...base.theme, ...themeRaw };
    if (!THEME_PRESETS[theme.preset]) theme.preset = 'sage';
    if (!THEME_PRESETS[theme.lastPreset] || theme.lastPreset === 'oled') theme.lastPreset = theme.preset === 'oled' ? 'sage' : theme.preset;
    theme.scheme = theme.scheme === 'light' ? 'light' : 'dark';
    theme.dynamic = !!theme.dynamic;
    delete theme.nightDim;

    let enabled = Array.isArray(loaded.enabledFaces)
      ? [...new Set(loaded.enabledFaces.filter((id) => FACE_ORDER.includes(id)))]
      : FACE_ORDER.slice();
    if (!enabled.length) enabled = FACE_ORDER.slice();
    enabled = enabled.slice(0, MAX_FACES);

    const variants = {};
    for (const id of FACE_ORDER) {
      variants[id] = normalizeVariant(id, loaded.faceVariants ? loaded.faceVariants[id] : undefined);
    }

    const nightRaw = loaded.night && typeof loaded.night === 'object' ? loaded.night : {};
    const validTime = (v, fb) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || '')) ? String(v) : fb);
    const night = {
      mode: ['auto', 'on', 'off'].includes(nightRaw.mode) ? nightRaw.mode : 'auto',
      start: validTime(nightRaw.start, '21:00'),
      end: validTime(nightRaw.end, '07:00'),
    };

    const photoIdx = Number(loaded.photoIndex);
    const ttt = loaded.games?.ttt || {};
    const wb = loaded.widgetBoard && typeof loaded.widgetBoard === 'object' ? loaded.widgetBoard : {};

    return {
      version: 3,
      theme,
      rotationDuration: clampDuration(loaded.rotationDuration ?? DEFAULT_DURATION),
      enabledFaces: enabled,
      faceVariants: variants,
      photoIndex: Number.isFinite(photoIdx) && photoIdx >= 0 ? Math.round(photoIdx) : 0,
      night,
      units: { temp: loaded.units?.temp === 'C' ? 'C' : 'F' },
      notes: sanitizeNotes(loaded.notes),
      reminders: sanitizeReminders(loaded.reminders),
      calendar: sanitizeCalendar(loaded.calendar),
      games: {
        ttt: {
          x: Math.max(0, Math.round(Number(ttt.x) || 0)),
          o: Math.max(0, Math.round(Number(ttt.o) || 0)),
          draw: Math.max(0, Math.round(Number(ttt.draw) || 0)),
        },
      },
      widgetBoard: {
        bgId: typeof wb.bgId === 'string' ? wb.bgId : '',
        visible: { ...DEFAULT_WIDGETS, ...(wb.visible && typeof wb.visible === 'object' ? wb.visible : {}) },
      },
    };
  } catch (err) {
    console.warn('[state] Ignoring unreadable saved state.', err);
    return base;
  }
}

const state = loadState();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('[state] Could not persist state.', err);
  }
}

/* ==========================================================================
   Services
   ========================================================================== */
const theme = new ThemeEngine(document.documentElement);
let rotation = null;
let sensors = null;
let night = null;

const weather = new WeatherService();
const news = new NewsService();
const sound = new SoundscapeEngine();

let currentFace = null;
let activeApp = null;
let appController = null;
let appRootEl = null;

const photos = new PhotoStore({
  onChange: (snap, meta) => {
    if (meta.reason !== 'init' && state.photoIndex !== snap.currentIndex) {
      state.photoIndex = snap.currentIndex;
      persist();
    }
    if (rotation && rotation.currentId === 'photo' && meta.reason !== 'init') {
      refreshTheme();
      restartPhotoTicker();
    }
    if (frameOpen() && meta.reason !== 'init') {
      renderFramePhoto({ animate: meta.reason !== 'remove' });
    }
  },
});
photos.restoreIndex(state.photoIndex);

theme.applyPreset(state.theme.preset, state.theme.scheme);
app.dataset.nightDim = state.theme.preset === 'oled' ? 'true' : 'false';

/* ==========================================================================
   Host API shared with the app modules
   ========================================================================== */
const host = {
  persist,
  themeName: () => effectiveThemeName(),
  setPreset: (id) => setPreset(id),
  setScheme: (scheme) => setScheme(scheme),
  setDynamic: (flag) => setDynamic(flag),
  setDuration: (sec, save = true) => setDurationFromHost(sec, save),
  setUnits: (unit) => setUnits(unit),
  setFaceVariant: (faceId, variantId) => setFaceVariant(faceId, variantId),
  setNightMode: (mode) => setNightMode(mode),
  enableCamera: () => enableCameraFromHost(),
  setNightTime: (which, value) => setNightTime(which, value),
  openManager: () => openManagerFromHost(),
  openApp: (id, originEl) => openApp(id, originEl || null),
  closeApp: () => closeApp(),
  usePhoto: (id) => usePhotoOnFace(id),
  startPictureFrame: () => startPictureFrameFromHost(),
  clearLocalData: () => clearLocalData(),
  prepareReturn: () => prepareReturn(),
};

/* ==========================================================================
   Faces & face context
   ========================================================================== */
const ctx = {
  state,
  theme,
  weather,
  photos,
  sound,
  news,
  host,
  get rotation() { return rotation; },
  get night() { return night; },
  get sensors() { return sensors; },
  isRotationPaused: () => !!((rotation && (rotation.paused || rotation.locked)) || overlayOpen()),
};

const controllers = new Map();
for (const def of FACE_DEFS) {
  const controller = mountFace(def.id, { ...ctx, variant: normalizeVariant(def.id, state.faceVariants[def.id]) });
  controller.el.setAttribute('aria-hidden', 'true');
  viewport.appendChild(controller.el);
  controllers.set(def.id, controller);
}

const appCtx = {
  state,
  theme,
  weather,
  photos,
  sound,
  news,
  host,
  get rotation() { return rotation; },
  get night() { return night; },
  get sensors() { return sensors; },
};

/* ==========================================================================
   Overlay / face helpers
   ========================================================================== */
function overlayOpen() {
  return isManagerOpen() || isLaunchpadOpen() || activeApp !== null || musicOpen() || frameOpen();
}
function isManagerOpen() { return app.dataset.manager === 'open'; }
function isLaunchpadOpen() { return app.dataset.launchpad === 'open'; }
function musicOpen() { return app.dataset.music === 'open'; }
function frameOpen() { return app.dataset.frame === 'open'; }

function enabledIds() {
  const seen = new Set();
  const out = [];
  for (const id of state.enabledFaces) {
    if (FACE_ORDER.includes(id) && !seen.has(id)) { seen.add(id); out.push(id); }
  }
  return out.slice(0, MAX_FACES);
}
function enabledDefs() {
  return enabledIds().map((id) => FACE_DEFS.find((def) => def.id === id)).filter(Boolean);
}
function rotationFaceDefs() {
  return enabledDefs().map(({ id, label, title }) => ({ id, label, title }));
}

function setEnabledFaces(next, { allowEmpty = false } = {}) {
  const seen = new Set();
  const ordered = [];
  for (const id of next || []) {
    if (FACE_ORDER.includes(id) && !seen.has(id)) { seen.add(id); ordered.push(id); }
  }
  if (!ordered.length && !allowEmpty) return false;
  state.enabledFaces = ordered.slice(0, MAX_FACES);
  persist();
  const activeId = rotation.currentId;
  const keep = state.enabledFaces.includes(activeId) ? activeId : state.enabledFaces[0];
  rotation.setFaces(rotationFaceDefs(), { currentId: keep });
  if (rotation.currentId !== currentFace) {
    applyFace(rotation.currentId, { source: 'manager' });
  }
  restartPhotoTicker();
  return true;
}

function effectiveThemeName() {
  if (night && night.active) return 'Night mode';
  if (state.theme.preset === 'oled') return 'OLED Night Dim';
  if (theme.current && theme.current.mode === 'photo') return 'Photo-extracted palette';
  return THEME_PRESETS[state.theme.preset]?.name || 'Sage & Moss';
}

function refreshTheme() {
  const t = state.theme;
  const nightOn = !!(night && night.active);
  const oledPreset = t.preset === 'oled';
  app.dataset.nightDim = nightOn || oledPreset ? 'true' : 'false';
  if (nightOn || oledPreset) {
    theme.applyPreset('oled', 'dark');
    app.dataset.photoTheme = 'false';
    return;
  }
  const scheme = t.scheme === 'light' ? 'light' : 'dark';
  const activeId = rotation ? rotation.currentId : 'home';
  const snap = photos.snapshot();
  const usePhoto = (t.dynamic || activeId === 'photo') && snap && snap.current;
  if (usePhoto) {
    theme.applyFromImage(snap.current.src, { preset: t.preset, scheme }).then((seeds) => {
      app.dataset.photoTheme = seeds && !(night && night.active) ? 'true' : 'false';
    });
  } else {
    app.dataset.photoTheme = 'false';
    theme.applyPreset(t.preset, scheme);
  }
}

function setFaceVariant(faceId, variantId) {
  if (!FACE_ORDER.includes(faceId)) return;
  const v = normalizeVariant(faceId, variantId);
  if (!state.faceVariants) state.faceVariants = {};
  state.faceVariants[faceId] = v;
  persist();
  controllers.get(faceId)?.setVariant?.(v);
  if (activeApp === 'widget-board' || activeApp === 'weather') appController?.refresh?.();
}

/* ==========================================================================
   Photo cycling
   ========================================================================== */
let photoTimer = 0;

function photoTiming() {
  const snap = photos.snapshot();
  const count = Math.max(1, snap.items.length);
  const duration = state.rotationDuration;
  const intervalSec = Math.max(PHOTO_MIN_INTERVAL_MS / 1000, duration / count);
  const intervalMs = Math.round(intervalSec * 1000);
  return { count, intervalMs, slotMs: intervalMs * count };
}

function stopPhotoTicker() {
  if (photoTimer) {
    window.clearInterval(photoTimer);
    photoTimer = 0;
  }
}

function restartPhotoTicker() {
  stopPhotoTicker();
  if (!rotation || rotation.currentId !== 'photo' || frameOpen()) return;
  const { intervalMs } = photoTiming();
  photoTimer = window.setInterval(() => {
    if (!rotation || rotation.currentId !== 'photo' || frameOpen()) return;
    const snap = photos.snapshot();
    const count = snap.items.length;
    if (count <= 1) return;
    if (rotation.locked) { photos.next('auto'); return; }
    if (rotation.paused) return;
    if (snap.currentIndex >= count - 1) return;
    photos.next('auto');
  }, intervalMs);
}

function effectiveDurationMs(faceId) {
  if (faceId === 'photo') return photoTiming().slotMs;
  return state.rotationDuration * 1000;
}

/* ==========================================================================
   Face activation
   ========================================================================== */
function applyFace(id, { source = 'init' } = {}) {
  if (!controllers.has(id)) return;
  if (id === currentFace) {
    refreshTheme();
    return;
  }
  controllers.forEach((controller, faceId) => {
    const isActive = faceId === id;
    controller.el.classList.toggle('is-active', isActive);
    controller.el.setAttribute('aria-hidden', isActive ? 'false' : 'true');
    if (faceId === currentFace) controller.setActive(false);
    if (isActive) controller.setActive(true);
  });
  currentFace = id;
  app.dataset.face = id;
  document.title = `${FACE_TITLES[id] || 'Smart Display'} · HorizonOS`;

  if (id === 'photo' && !['init', 'upload'].includes(source)) {
    const snap = photos.snapshot();
    if (snap.items.length > 1 && snap.currentIndex >= snap.items.length - 1) {
      photos.setCurrent(0, { reason: 'face' });
    }
  }
  refreshTheme();
  restartPhotoTicker();
  if (source !== 'init' && !overlayOpen()) {
    revealChrome();
    showIslandPrompt();
  }
}

/* ==========================================================================
   Chrome reveal / hide + Dynamic Island (morphing, lock-only idle state)
   ========================================================================== */
let chromeTimer = 0;
let islandLogical = 'hidden'; // hidden | prompt | locked | unlock | lockonly
let islandTimer = 0;
let islandShownView = 'hidden';
let islandFrame = 0;

function measureIslandView(view) {
  if (view === 'hidden') {
    const lock = islandViews.lockonly;
    return { w: lock.offsetWidth || Math.round(44 * uiScale), h: lock.offsetHeight || Math.round(44 * uiScale) };
  }
  const el = islandViews[view];
  return { w: el.offsetWidth, h: el.offsetHeight };
}

function setIslandBox(w, h) {
  islandEl.style.width = `${Math.max(1, Math.round(w))}px`;
  islandEl.style.height = `${Math.max(1, Math.round(h))}px`;
}

function revealChrome(ms = CHROME_IDLE_MS) {
  if (night && night.active && !night.awake) return;
  window.clearTimeout(chromeTimer);
  if (rotation && rotation.locked) {
    dockEl.classList.remove('is-visible');
    chromeTimer = window.setTimeout(() => hideChrome(), ms);
    return;
  }
  dockEl.classList.add('is-visible');
  chromeTimer = window.setTimeout(() => hideChrome(), ms);
}

function hideChrome() {
  window.clearTimeout(chromeTimer);
  chromeTimer = 0;
  dockEl.classList.remove('is-visible');
  if (rotation && rotation.locked) {
    if (islandLogical === 'prompt' || islandLogical === 'unlock') {
      islandLogical = 'lockonly';
      renderIsland();
    }
  } else if (islandLogical === 'prompt') {
    islandLogical = 'hidden';
    renderIsland();
  }
}

function islandMusicVisible() {
  if (overlayOpen()) return false;
  const st = sound.getState();
  return st.playing || st.position > 0.4;
}

function activeIslandView() {
  if (overlayOpen()) return 'hidden';
  if (night && night.active && !night.awake) return 'hidden';
  if (islandLogical !== 'hidden') return islandLogical;
  if (islandMusicVisible()) return 'music';
  return 'hidden';
}

function renderIsland() {
  const view = activeIslandView();
  const wasVisible = islandEl.classList.contains('is-visible');
  const visible = view !== 'hidden';
  const prevView = islandEl.dataset.mode;
  islandEl.dataset.mode = view;
  islandEl.setAttribute('aria-hidden', visible ? 'false' : 'true');

  Object.entries(islandViews).forEach(([name, el]) => {
    const on = name === view;
    el.classList.toggle('is-current', on);
    el.setAttribute('aria-hidden', on ? 'false' : 'true');
    const interactive = name === 'music' || name === 'locked' || name === 'lockonly' || name === 'unlock';
    el.tabIndex = on && interactive ? 0 : -1;
  });

  islandUnlockBtn.classList.toggle('is-visible', view === 'unlock');
  const musicOn = view === 'music';
  islandEl.classList.toggle('is-music-playing', !!(musicOn && sound.getState().playing));
  const st = sound.getState();
  if (st.track && Array.isArray(st.track.bars)) {
    const bars = islandBars.querySelectorAll('i');
    st.track.bars.forEach((color, i) => { if (bars[i]) bars[i].style.setProperty('--bar', color); });
  }
  islandMusicBtn.setAttribute('aria-label', `Now playing: ${st.track.title}. Open player`);

  const title = currentFace ? (FACE_TITLES[currentFace] || 'This face') : 'This face';
  if (islandFaceName.textContent !== title) islandFaceName.textContent = title;
  if (islandLockedLabel.textContent !== title) islandLockedLabel.textContent = title;
  if (islandUnlockLabel.textContent !== title) islandUnlockLabel.textContent = title;
  const meta = FACE_META[currentFace] || FACE_META.home;
  const glyphKey = `${currentFace}`;
  if (islandFaceGlyph.dataset.face !== glyphKey) {
    islandFaceGlyph.dataset.face = glyphKey;
    islandFaceGlyph.innerHTML = icon(meta.icon, 15, 2);
  }

  window.cancelAnimationFrame(islandFrame);
  if (visible) {
    const target = measureIslandView(view);
    if (!wasVisible) {
      const circle = measureIslandView('hidden');
      setIslandBox(circle.w, circle.h);
      islandShownView = view;
      islandFrame = window.requestAnimationFrame(() => {
        islandEl.classList.add('is-visible');
        islandFrame = window.requestAnimationFrame(() => {
          if (activeIslandView() !== view) return;
          const next = measureIslandView(view);
          setIslandBox(next.w, next.h);
        });
      });
    } else {
      islandShownView = view;
      setIslandBox(target.w, target.h);
    }
  } else {
    const circle = measureIslandView('hidden');
    islandShownView = 'hidden';
    // A pill collapses to a circle first, then shrinks and fades. A circle
    // (lock-only) or an already hidden island shrinks and fades right away.
    const fromPill = !!prevView && prevView !== 'hidden' && prevView !== 'lockonly';
    islandEl.classList.toggle('is-hiding-from-pill', fromPill);
    islandEl.classList.remove('is-visible');
    setIslandBox(circle.w, circle.h);
  }
}

function showIslandPrompt() {
  window.clearTimeout(islandTimer);
  if (rotation && rotation.locked) { showIslandLocked(); return; }
  islandLogical = 'prompt';
  renderIsland();
  islandTimer = window.setTimeout(() => {
    if (islandLogical === 'prompt') {
      islandLogical = 'hidden';
      renderIsland();
    }
  }, CHROME_IDLE_MS);
}

function showIslandLocked() {
  window.clearTimeout(islandTimer);
  islandLogical = 'locked';
  renderIsland();
  islandTimer = window.setTimeout(() => {
    if (islandLogical === 'locked' && rotation && rotation.locked) {
      islandLogical = 'lockonly';
      renderIsland();
    }
  }, LOCK_IDLE_MS);
}

function showIslandUnlock() {
  if (!rotation || !rotation.locked) return;
  window.clearTimeout(islandTimer);
  islandLogical = 'unlock';
  renderIsland();
  islandTimer = window.setTimeout(() => {
    if (islandLogical === 'unlock' && rotation && rotation.locked) {
      islandLogical = 'lockonly';
      renderIsland();
    }
  }, UNLOCK_HINT_MS);
}

function lockCurrentFace() {
  if (!rotation || rotation.locked) return;
  rotation.lock();
  window.clearTimeout(chromeTimer);
  chromeTimer = 0;
  dockEl.classList.remove('is-visible');
  showIslandLocked();
  restartPhotoTicker();
}

function unlockFace() {
  if (!rotation || !rotation.locked) return;
  rotation.unlock();
  window.clearTimeout(islandTimer);
  islandLogical = 'hidden';
  renderIsland();
  restartPhotoTicker();
  if (night && night.active) {
    syncRotationPause();
    return;
  }
  revealChrome();
}

/* ==========================================================================
   Rotation engine
   ========================================================================== */
rotation = new RotationEngine({
  faces: rotationFaceDefs(),
  duration: state.rotationDuration,
  initialFace: enabledIds()[0] || 'home',
  dockEl,
  getDurationMs: (id) => effectiveDurationMs(id),
  onChange: (id, meta) => applyFace(id, meta),
  onStateChange: () => {},
  onLongPress: () => openManager(),
  onLaunchpad: () => openLaunchpad('dock'),
});
applyFace(rotation.currentId, { source: 'init' });

function syncRotationPause() {
  if (!rotation) return;
  if (overlayOpen()) {
    rotation.pause('ui');
    return;
  }
  if (night && night.active) {
    rotation.pause('night');
    return;
  }
  if (rotation.paused && (rotation.pauseReason === 'ui' || rotation.pauseReason === 'night')) {
    rotation.resume();
  }
}

function resumeAfterOverlay() {
  syncRotationPause();
  if (night && night.active) {
    renderIsland();
    if (night.awake) revealChrome();
    return;
  }
  if (rotation.locked) {
    showIslandLocked();
    return;
  }
  rotation.noteActivity();
  revealChrome();
  restartPhotoTicker();
  renderIsland();
}

function handleUserActivity(source) {
  if (night && night.active) night.wake(source === 'key' ? 'key' : 'touch');
  if (!cameraAutoTried && night && night.cameraState === 'idle' && state.night.mode === 'auto' && source === 'pointer' && !night.wasCameraDenied()) {
    cameraAutoTried = true;
    night.enableCamera().then(() => {
      if (activeApp === 'customizer') appController?.refresh?.();
    }).catch(() => {});
  }
  if (overlayOpen()) return;
  if (rotation.locked) {
    if (islandLogical !== 'unlock') showIslandUnlock();
    revealChrome();
    return;
  }
  rotation.noteActivity();
  revealChrome();
  showIslandPrompt();
}

function handleSwipeGesture(direction) {
  if (overlayOpen()) return;
  if (night && night.active) { night.wake('touch'); return; }
  if (!rotation || rotation.locked) return;
  rotation.handleSwipe(direction);
}

/* ==========================================================================
   Dynamic Island interactions
   ========================================================================== */
islandLockBtn.addEventListener('click', (event) => {
  event.stopPropagation();
  lockCurrentFace();
});
islandUnlockBtn.addEventListener('click', (event) => {
  event.stopPropagation();
  unlockFace();
});
islandLocked.addEventListener('click', () => {
  if (!rotation || !rotation.locked) return;
  showIslandUnlock();
});
islandLockonly.addEventListener('click', () => {
  if (!rotation || !rotation.locked) return;
  showIslandUnlock();
});
islandMusicBtn.addEventListener('click', (event) => {
  event.stopPropagation();
  openMusic();
});
islandMusicBtn.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openMusic(); }
});

/* ==========================================================================
   Music full-screen player (expanded Dynamic Island)
   ========================================================================== */
let musicLibOpen = false;
let musicDragging = false;

function toggleMusicLibrary(open) {
  musicLibOpen = !!open;
  musicLibrary.classList.toggle('is-open', musicLibOpen);
  musicLibrary.setAttribute('aria-hidden', musicLibOpen ? 'false' : 'true');
  musicLibraryBtn.classList.toggle('is-active', musicLibOpen);
}

function renderMusicProgress(st) {
  const ratio = clamp01(st.ratio);
  musicFill.style.transform = `scaleX(${ratio.toFixed(4)})`;
  musicKnob.style.left = `${(ratio * 100).toFixed(2)}%`;
  musicElapsed.textContent = formatClock(st.position);
  musicRemaining.textContent = `-${formatClock(Math.max(0, st.duration - st.position))}`;
  musicSlider.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
  musicSlider.setAttribute('aria-valuetext', `${formatClock(st.position)} of ${formatClock(st.duration)}`);
}

function renderMusic(st) {
  const { track, playing } = st;
  musicEl.style.setProperty('--music-art', track.art);
  if (musicCover.getAttribute('src') !== track.cover) {
    musicCover.src = track.cover;
    musicBgImg.src = track.cover;
  }
  musicCover.alt = `${track.title} cover art`;
  musicTitle.textContent = track.title;
  musicArtist.textContent = track.artist;
  musicEl.classList.toggle('is-playing', playing);
  musicEl.classList.toggle('is-muted', !!st.muted);
  musicPlayBtn.innerHTML = icon(playing ? 'pause' : 'play', 44);
  musicPlayBtn.setAttribute('aria-label', playing ? 'Pause soundscape' : 'Play soundscape');
  musicMuteBtn.innerHTML = icon(st.muted ? 'volumeX' : 'volume', 22);
  musicMuteBtn.setAttribute('aria-label', st.muted ? 'Unmute' : 'Mute');
  musicMuteBtn.classList.toggle('is-active', !!st.muted);
  Array.from(musicLibrary.querySelectorAll('.music-track-row')).forEach((row, i) => {
    row.classList.toggle('is-current', i === st.index);
    row.setAttribute('aria-pressed', i === st.index ? 'true' : 'false');
  });
  renderMusicProgress(st);
}

function openMusic() {
  if (musicOpen() || frameOpen() || isManagerOpen() || isLaunchpadOpen() || activeApp) return;
  app.dataset.music = 'open';
  musicEl.setAttribute('aria-hidden', 'false');
  toggleMusicLibrary(false);
  renderMusic(sound.getState());
  syncRotationPause();
  window.clearTimeout(chromeTimer);
  chromeTimer = 0;
  dockEl.classList.remove('is-visible');
  window.clearTimeout(islandTimer);
  renderIsland();
  window.requestAnimationFrame(() => { try { musicEl.focus({ preventScroll: true }); } catch (_) { /* ignore */ } });
}

function closeMusic() {
  if (!musicOpen()) return;
  app.dataset.music = 'closed';
  musicEl.setAttribute('aria-hidden', 'true');
  toggleMusicLibrary(false);
  resumeAfterOverlay();
  renderIsland();
}

function musicRatioFromEvent(event) {
  const rect = musicSlider.getBoundingClientRect();
  return clamp01((event.clientX - rect.left) / Math.max(1, rect.width));
}

function buildMusicStatic() {
  musicPlayBtn.innerHTML = icon('play', 44);
  musicEl.querySelector('[data-music-action="prev"]').innerHTML = icon('prev', 40);
  musicEl.querySelector('[data-music-action="next"]').innerHTML = icon('next', 40);
  musicMuteBtn.innerHTML = icon('volume', 22);
  musicLibraryBtn.innerHTML = icon('broadcast', 24);
  musicLibrary.innerHTML = sound.tracks.map((track, i) => `
    <button class="music-track-row ripple-host" type="button" data-track-index="${i}" aria-pressed="false">
      <img src="${escapeHTML(track.cover)}" alt="" loading="lazy" decoding="async">
      <span class="music-track-row__text"><strong>${escapeHTML(track.title)}</strong><small>${escapeHTML(track.artist)}</small></span>
      <span class="music-track-row__dur">${formatClock(track.duration)}</span>
    </button>`).join('');

  musicControls.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-music-action]');
    if (!btn || !musicControls.contains(btn)) return;
    const action = btn.dataset.musicAction;
    sound.prime();
    if (action === 'toggle') sound.toggle();
    else if (action === 'prev') sound.prev();
    else if (action === 'next') sound.next();
  });
  musicLibrary.addEventListener('click', (event) => {
    const row = event.target.closest('[data-track-index]');
    if (!row) return;
    sound.prime();
    sound.select(Number(row.dataset.trackIndex), { autoplay: true });
    toggleMusicLibrary(false);
  });
  musicLibraryBtn.addEventListener('click', () => toggleMusicLibrary(!musicLibOpen));
  musicMuteBtn.addEventListener('click', () => sound.setMuted(!sound.muted));
  musicHandle.addEventListener('click', closeMusic);

  musicSlider.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    musicDragging = true;
    try { musicSlider.setPointerCapture(event.pointerId); } catch (_) { /* ignore */ }
    sound.seek(musicRatioFromEvent(event));
  });
  musicSlider.addEventListener('pointermove', (event) => { if (musicDragging) sound.seek(musicRatioFromEvent(event)); });
  const endDrag = (event) => {
    if (!musicDragging) return;
    musicDragging = false;
    try { musicSlider.releasePointerCapture(event.pointerId); } catch (_) { /* ignore */ }
  };
  musicSlider.addEventListener('pointerup', endDrag);
  musicSlider.addEventListener('pointercancel', endDrag);
  musicSlider.addEventListener('keydown', (event) => {
    const st = sound.getState();
    const step = event.shiftKey ? 0.1 : 0.03;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') { event.preventDefault(); event.stopPropagation(); sound.seek(clamp01(st.ratio + step)); }
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') { event.preventDefault(); event.stopPropagation(); sound.seek(clamp01(st.ratio - step)); }
    else if (event.key === 'Home') { event.preventDefault(); event.stopPropagation(); sound.seek(0); }
    else if (event.key === 'End') { event.preventDefault(); event.stopPropagation(); sound.seek(1); }
  });
}

sound.subscribe((st) => {
  renderIsland();
  if (musicOpen()) renderMusic(st);
  if (activeApp === 'music') appController?.refresh?.();
});
sound.onTick = (st) => { if (musicOpen()) renderMusicProgress(st); };

/* ==========================================================================
   Face Manager: previews, finite carousel, variants, swipe-up delete, hold+reorder
   ========================================================================== */
const manager = {
  index: 0,
  lifted: false,
  addOpen: false,
  reordering: null,
  pointer: null,
  dragX: 0,
  nudgeDir: 0,
};
let nudgeTimer = 0;

function previewHTML(id, variant) {
  const meta = FACE_META[id] || FACE_META.home;
  if (id === 'home') {
    if (variant === 'minimal') {
      return `<div class="fmp fmp--home fmp--home-min"><span class="fmp-home__badge">${icon('home', 22, 1.7)}</span><span class="fmp-home__mini">Not available yet</span></div>`;
    }
    return `
      <div class="fmp fmp--home">
        <span class="fmp-home__glow"></span>
        <span class="fmp-home__badge">${icon('home', 26, 1.6)}</span>
        <strong>Home is not available to HorizonOS yet</strong>
        <small>Smart home controls will live here later</small>
      </div>`;
  }
  if (id === 'photo') {
    const snap = photos.snapshot();
    const item = snap.current || snap.items[0];
    const now = new Date();
    const minimal = variant === 'minimal';
    return `
      <div class="fmp fmp--photo${minimal ? ' fmp--photo-min' : ''}" style="background-image:url('${escapeHTML(item?.src || 'assets/art/dusk.svg')}')">
        <span class="fmp-photo__shade"></span>
        <div class="fmp-photo__clock">
          ${minimal
            ? `<b>${now.getHours() % 12 || 12}:${pad2(now.getMinutes())}</b><small>${now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}</small>`
            : `<b>${now.getHours() % 12 || 12}</b><b>${pad2(now.getMinutes())}<small>${now.getHours() >= 12 ? 'PM' : 'AM'}</small></b><span>${now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}</span>`}
        </div>
      </div>`;
  }
  if (id === 'weather') {
    const data = weather.data;
    const unit = state.units?.temp === 'C' ? 'C' : 'F';
    const cur = data?.current;
    const cond = cur ? weatherCondition(cur.code, cur.isDay) : weatherCondition(2, true);
    const scene = cur ? weatherSceneFor(cond, cur.isDay) : 'partly-day';
    const temp = convertTemp(cur ? cur.temp : 21, unit);
    const hi = convertTemp(data?.today ? data.today.max : 24, unit);
    const lo = convertTemp(data?.today ? data.today.min : 13, unit);
    const v = variant || 'glass';
    return `
      <div class="fmp fmp--weather fmp--weather-${v} fmp-scene-${scene}">
        <span class="fmp-wx__sky"></span>
        <span class="fmp-wx__glow"></span>
        <div class="fmp-wx__main">
          <span class="fmp-wx__icon">${weatherIcon(cond.kind)}</span>
          <div class="fmp-wx__temp"><strong>${temp}°</strong><small>${tempUnitLabel(unit)}</small></div>
          <div class="fmp-wx__text"><strong>${escapeHTML(cond.label)}</strong><small>H ${hi}° · L ${lo}°</small></div>
        </div>
        ${v === 'glass' ? `<div class="fmp-wx__cards"><span><i></i><i></i><i></i></span><span><i></i><i></i><i></i><i></i></span></div>`
          : v === 'immersive' ? `<div class="fmp-wx__foot"><span>Next hours</span><span>5-day outlook</span><span>Air quality</span></div>`
            : `<div class="fmp-wx__mini"><span><small>Rain</small><b>15%</b></span><span><small>Wind</small><b>9</b></span><span><small>Humidity</small><b>58%</b></span></div>`}
      </div>`;
  }
  // news
  const data = news.data;
  const items = data?.items || [{ title: 'Today’s top stories appear here when HorizonOS is online', source: 'News', category: 'Top stories', publishedAt: Date.now() }];
  const top = items[0];
  const v = variant || 'hero';
  if (v === 'headlines') {
    return `
      <div class="fmp fmp--news fmp--news-headlines">
        <span class="fmp-news__eyebrow">${icon('news', 13)} Headlines</span>
        <div class="fmp-news__list">
          ${items.slice(0, 4).map((it, i) => `<span class="fmp-news__line"><i>${i + 1}</i><b>${escapeHTML(String(it.title).slice(0, 58))}</b></span>`).join('')}
        </div>
      </div>`;
  }
  return `
    <div class="fmp fmp--news fmp--news-hero">
      <span class="fmp-news__eyebrow">${icon('news', 13)} Top stories</span>
      <div class="fmp-news__hero">
        <span class="fmp-news__thumb"></span>
        <div><strong>${escapeHTML(String(top.title).slice(0, 78))}</strong><small>${escapeHTML(top.source || 'News')} · ${escapeHTML(top.category || 'Top stories')}</small></div>
      </div>
      <div class="fmp-news__rows"><i></i><i></i><i></i></div>
    </div>`;
}

function buildManagerCards() {
  const ids = manager.reordering ? manager.reordering.order : enabledIds();
  fmTrack.innerHTML = ids.map((id) => {
    const variant = normalizeVariant(id, state.faceVariants?.[id]);
    const active = id === currentFace;
    return `
      <div class="fm-card" data-fm-face="${escapeHTML(id)}">
        <div class="fm-card__inner">
          ${previewHTML(id, variant)}
          <span class="fm-card__icon" aria-hidden="true">${icon((FACE_META[id] || FACE_META.home).icon, 20, 2)}</span>
          ${active ? `<span class="fm-card__check" aria-label="Active face">${icon('check', 13, 2.8)}</span>` : ''}
        </div>
      </div>`;
  }).join('');
}

function layoutZoomCards() {
  const ids = enabledIds();
  const cards = Array.from(fmTrack.querySelectorAll('.fm-card'));
  const byId = new Map(cards.map((c) => [c.dataset.fmFace, c]));
  cards.forEach((card) => {
    card.style.width = '';
    card.style.height = '';
    card.style.left = '';
    card.style.top = '';
  });
  ids.forEach((id, ci) => {
    const card = byId.get(id);
    if (!card) return;
    const offset = ci - manager.index;
    const abs = Math.abs(offset);
    const current = offset === 0;
    card.classList.toggle('is-current', current);
    card.classList.toggle('is-side', Math.abs(offset) === 1);
    card.classList.toggle('is-hidden', abs > 2);
    card.style.opacity = current ? '1' : abs === 1 ? '0.5' : abs === 2 ? '0.2' : '0';
    card.style.visibility = abs > 2 ? 'hidden' : 'visible';
    card.style.pointerEvents = abs > 2 ? 'none' : 'auto';
    card.style.zIndex = String(20 - abs);
    card.style.filter = current ? 'none' : abs === 1 ? 'blur(1.1px)' : 'blur(2.4px)';
    const drag = current ? manager.dragX : 0;
    card.style.transform = `translate(-50%, -50%) translate3d(calc(${offset * 86}% + ${drag.toFixed(1)}px), 0, 0) rotate(${(offset * 4.5).toFixed(2)}deg) scale(${current ? 1 : abs === 1 ? 0.8 : 0.64})`;
  });
}

function layoutReorderCards() {
  const r = manager.reordering;
  if (!r) return;
  const rect = fmStage.getBoundingClientRect();
  const W = rect.width || 1;
  const n = r.order.length;
  const slot = W / n;
  const gap = 10 * uiScale;
  const cardW = Math.max(52 * uiScale, Math.min(196 * uiScale, slot - gap));
  const cardH = cardW / 1.58;
  const cards = Array.from(fmTrack.querySelectorAll('.fm-card'));
  cards.forEach((card) => {
    const id = card.dataset.fmFace;
    const idx = r.order.indexOf(id);
    const centerX = (idx + 0.5) * slot - W / 2;
    const isDrag = id === r.dragId;
    card.classList.toggle('is-dragging', isDrag);
    card.classList.toggle('is-current', isDrag);
    card.classList.remove('is-hidden', 'is-side');
    card.style.width = `${cardW}px`;
    card.style.height = `${cardH}px`;
    card.style.visibility = 'visible';
    card.style.pointerEvents = isDrag ? 'none' : 'auto';
    card.style.opacity = isDrag ? '1' : '0.94';
    card.style.filter = 'none';
    card.style.zIndex = isDrag ? '80' : String(40 + idx);
    if (isDrag) {
      const dragX = r.x != null ? r.x - rect.left - W / 2 : centerX;
      card.style.transform = `translate(-50%, -50%) translate3d(${dragX.toFixed(1)}px, -8px, 0) rotate(-2.5deg) scale(1.06)`;
    } else {
      card.style.transform = `translate(-50%, -50%) translate3d(${centerX.toFixed(1)}px, 0, 0) scale(1)`;
    }
  });
}

function renderManager() {
  const ids = manager.reordering ? manager.reordering.order : enabledIds();
  if (!ids.length) return;
  if (!manager.reordering) {
    manager.index = clampNumber(manager.index, 0, ids.length - 1);
  }
  const selectedId = manager.reordering ? manager.reordering.dragId : ids[manager.index];
  fmName.textContent = FACE_TITLES[selectedId] || selectedId;
  fmTrack.classList.toggle('is-lifted', manager.lifted && !manager.reordering);
  fmTrack.classList.toggle('is-reordering', !!manager.reordering);
  fmTrack.classList.toggle('is-nudge-left', manager.nudgeDir === -1);
  fmTrack.classList.toggle('is-nudge-right', manager.nudgeDir === 1);

  if (manager.reordering) {
    fmTypes.innerHTML = `<span class="fm-reorder-hint">${icon('layers', 14)} Drag a card to change the order</span>`;
    fmDelete.classList.remove('is-visible');
    fmDelete.disabled = true;
    layoutReorderCards();
    return;
  }

  const variants = FACE_VARIANTS[selectedId] || [];
  const currentVariant = normalizeVariant(selectedId, state.faceVariants?.[selectedId]);
  fmTypes.innerHTML = variants.length
    ? `<span class="fm-types__label">${icon('layers', 13)} Style</span>${variants.map((v) => `<button class="fm-type-chip ripple-host${v.id === currentVariant ? ' is-active' : ''}" type="button" data-fm-variant="${escapeHTML(v.id)}" aria-pressed="${v.id === currentVariant}">${escapeHTML(v.label)}</button>`).join('')}`
    : '';

  const canDelete = ids.length > 1;
  fmDelete.classList.toggle('is-visible', manager.lifted && canDelete);
  fmDelete.disabled = !canDelete;
  fmDelete.querySelector('span').textContent = canDelete ? `Delete ${FACE_TITLES[selectedId] || 'face'}` : 'Keep at least one face';
  layoutZoomCards();
}

function setManagerIndex(nextIndex, { select = true } = {}) {
  const ids = enabledIds();
  if (!ids.length) return;
  const clamped = clampNumber(nextIndex, 0, ids.length - 1);
  const changed = clamped !== manager.index;
  manager.index = clamped;
  manager.lifted = false;
  manager.dragX = 0;
  const id = ids[manager.index];
  if (select && id && id !== currentFace) {
    rotation.goTo(id, { source: 'manager' });
  }
  buildManagerCards();
  renderManager();
  return changed;
}

function nudgeManager(dir) {
  window.clearTimeout(nudgeTimer);
  manager.nudgeDir = dir;
  fmTrack.classList.remove('is-nudge-left', 'is-nudge-right');
  void fmTrack.offsetWidth;
  fmTrack.classList.add(dir < 0 ? 'is-nudge-left' : 'is-nudge-right');
  nudgeTimer = window.setTimeout(() => {
    manager.nudgeDir = 0;
    fmTrack.classList.remove('is-nudge-left', 'is-nudge-right');
  }, 360);
}

function openManager(startId = currentFace) {
  if (isManagerOpen() || isLaunchpadOpen() || activeApp || musicOpen() || frameOpen()) return;
  const ids = enabledIds();
  manager.index = Math.max(0, ids.indexOf(startId));
  manager.lifted = false;
  manager.addOpen = false;
  manager.reordering = null;
  manager.pointer = null;
  manager.dragX = 0;
  fmAddPanel.classList.remove('is-open');
  fmAddPanel.setAttribute('aria-hidden', 'true');
  fmAdd.classList.remove('is-open');
  fmAdd.setAttribute('aria-expanded', 'false');
  app.dataset.manager = 'open';
  managerEl.setAttribute('aria-hidden', 'false');
  buildManagerCards();
  renderManager();
  syncRotationPause();
  window.clearTimeout(chromeTimer);
  chromeTimer = 0;
  dockEl.classList.remove('is-visible');
  window.clearTimeout(islandTimer);
  renderIsland();
  window.requestAnimationFrame(() => { try { fmDone.focus({ preventScroll: true }); } catch (_) { /* ignore */ } });
}

function closeManager(skipResume = false) {
  if (!isManagerOpen()) return;
  closeAddPanel(true);
  window.clearTimeout(nudgeTimer);
  manager.lifted = false;
  manager.reordering = null;
  manager.pointer = null;
  manager.dragX = 0;
  fmTrack.classList.remove('is-reordering', 'is-lifted', 'is-nudge-left', 'is-nudge-right');
  app.dataset.manager = 'closed';
  managerEl.setAttribute('aria-hidden', 'true');
  if (skipResume) { renderIsland(); return; }
  resumeAfterOverlay();
}

function deleteManagerFace() {
  const ids = enabledIds();
  const id = ids[manager.index];
  if (!id || ids.length <= 1) return;
  const removedIndex = manager.index;
  setEnabledFaces(state.enabledFaces.filter((faceId) => faceId !== id));
  const remaining = enabledIds();
  manager.lifted = false;
  const curIdx = remaining.indexOf(currentFace);
  manager.index = curIdx >= 0 ? curIdx : Math.min(removedIndex, remaining.length - 1);
  buildManagerCards();
  renderManager();
}

function renderAddList(message = '') {
  const count = enabledIds().length;
  const atMax = count >= MAX_FACES;
  fmAddCount.textContent = `${count} / ${MAX_FACES}`;
  fmAddCount.classList.toggle('is-max', atMax);
  fmAddList.innerHTML = FACE_DEFS.map((def) => {
    const on = state.enabledFaces.includes(def.id);
    const meta = FACE_META[def.id] || FACE_META.home;
    const limited = atMax && !on;
    return `
      <button class="fm-add-row ripple-host${on ? ' is-on' : ''}${limited ? ' is-limited' : ''}" type="button" data-add-face="${def.id}" aria-pressed="${on}" ${limited ? 'aria-disabled="true"' : ''}>
        <span class="fm-add-row__thumb" style="background:${meta.bg}">${icon(meta.icon, 21, 1.8)}</span>
        <span class="fm-add-row__text"><strong>${escapeHTML(def.title)}</strong><small>${escapeHTML(meta.tag)}</small></span>
        <span class="fm-add-row__mark" aria-hidden="true">${icon(on ? 'check' : (limited ? 'lock' : 'plus'), 16, 2.2)}</span>
      </button>`;
  }).join('');
  fmAddLimit.textContent = message;
  fmAddLimit.classList.toggle('is-visible', !!message);
}

function openAddPanel() {
  manager.addOpen = true;
  manager.lifted = false;
  manager.dragX = 0;
  renderManager();
  renderAddList();
  fmAddPanel.classList.add('is-open');
  fmAddPanel.setAttribute('aria-hidden', 'false');
  fmAdd.classList.add('is-open');
  fmAdd.setAttribute('aria-expanded', 'true');
}

function closeAddPanel(skipManagerRefresh = false) {
  manager.addOpen = false;
  fmAddPanel.classList.remove('is-open');
  fmAddPanel.setAttribute('aria-hidden', 'true');
  fmAdd.classList.remove('is-open');
  fmAdd.setAttribute('aria-expanded', 'false');
  if (!skipManagerRefresh && isManagerOpen()) {
    if (manager.reordering) { manager.reordering = null; }
    buildManagerCards();
    renderManager();
  }
}

fmDone.addEventListener('click', () => closeManager());
fmCustomize.addEventListener('click', () => {
  openApp('customizer', fmCustomize);
});
fmAdd.addEventListener('click', () => {
  if (manager.reordering) return;
  if (manager.addOpen) closeAddPanel();
  else openAddPanel();
});
fmAddPanel.addEventListener('click', (event) => {
  if (event.target === fmAddPanel) closeAddPanel();
});
fmAddList.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-add-face]');
  if (!btn) return;
  const id = btn.dataset.addFace;
  if (!FACE_ORDER.includes(id)) return;
  const on = state.enabledFaces.includes(id);
  const ids = enabledIds();
  if (on) {
    if (ids.length <= 1) { renderAddList('Keep at least one face in rotation'); return; }
    const wasActive = currentFace === id;
    setEnabledFaces(state.enabledFaces.filter((faceId) => faceId !== id));
    const remaining = enabledIds();
    if (wasActive) manager.index = clampNumber(manager.index, 0, remaining.length - 1);
    else manager.index = Math.max(0, remaining.indexOf(currentFace));
  } else {
    if (ids.length >= MAX_FACES) {
      renderAddList(`Face limit reached. You can keep up to ${MAX_FACES} faces.`);
      fmAddPanel.classList.remove('is-shake');
      void fmAddPanel.offsetWidth;
      fmAddPanel.classList.add('is-shake');
      return;
    }
    setEnabledFaces([...ids, id]);
  }
  buildManagerCards();
  renderManager();
  renderAddList();
});

fmTypes.addEventListener('click', (event) => {
  const chip = event.target.closest('[data-fm-variant]');
  if (!chip || manager.reordering) return;
  const ids = enabledIds();
  const id = ids[manager.index];
  if (!id) return;
  setFaceVariant(id, chip.dataset.fmVariant);
  buildManagerCards();
  renderManager();
  fmTrack.classList.remove('is-swapping');
  void fmTrack.offsetWidth;
  fmTrack.classList.add('is-swapping');
  window.setTimeout(() => fmTrack.classList.remove('is-swapping'), 480);
});

function enterReorder(cardId, pointerId, clientX) {
  if (!enabledIds().includes(cardId)) return;
  const order = enabledIds();
  manager.reordering = { order, dragId: cardId, pointerId, x: clientX, changed: false };
  manager.lifted = false;
  manager.dragX = 0;
  manager.pointer = null;
  if (manager.addOpen) closeAddPanel(true);
  try { if (navigator.vibrate) navigator.vibrate(12); } catch (_) { /* optional */ }
  buildManagerCards();
  renderManager();
}

function moveReorder(clientX) {
  const r = manager.reordering;
  if (!r) return;
  const rect = fmStage.getBoundingClientRect();
  const W = rect.width || 1;
  const n = r.order.length;
  const target = clampNumber(Math.floor((clientX - rect.left) / (W / n)), 0, n - 1);
  const currentIdx = r.order.indexOf(r.dragId);
  r.x = clientX;
  if (target !== currentIdx) {
    r.order.splice(currentIdx, 1);
    r.order.splice(target, 0, r.dragId);
    r.changed = true;
    buildManagerCards();
    renderManager();
  } else {
    layoutReorderCards();
  }
}

function finishReorder() {
  const r = manager.reordering;
  if (!r) return;
  const { order, dragId, changed } = r;
  manager.reordering = null;
  const keepId = order.includes(currentFace) ? currentFace : order[0];
  state.enabledFaces = order.slice();
  persist();
  rotation.setFaces(rotationFaceDefs(), { currentId: keepId });
  manager.index = Math.max(0, order.indexOf(dragId));
  manager.lifted = false;
  if (changed && dragId && dragId !== currentFace) {
    rotation.goTo(dragId, { source: 'manager' });
  } else if (rotation.currentId !== currentFace) {
    applyFace(rotation.currentId, { source: 'manager' });
  }
  buildManagerCards();
  renderManager();
  restartPhotoTicker();
}

function managerPointerDown(event) {
  if (!isManagerOpen() || manager.addOpen) return;
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  if (event.target.closest('button')) return;
  const cardEl = event.target.closest('.fm-card');
  if (manager.reordering) {
    if (!cardEl) return;
    const r = manager.reordering;
    r.dragId = cardEl.dataset.fmFace;
    r.pointerId = event.pointerId;
    r.x = event.clientX;
    r.changed = true;
    buildManagerCards();
    renderManager();
    return;
  }
  const ids = enabledIds();
  if (!ids.length) return;
  const cardId = cardEl?.dataset.fmFace || ids[manager.index];
  const p = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    cardId,
    axis: null,
    moved: false,
    holdTimer: 0,
  };
  manager.pointer = p;
  if (ids.length > 1) {
    p.holdTimer = window.setTimeout(() => {
      if (manager.pointer !== p || p.moved || manager.lifted) return;
      if (!isManagerOpen() || manager.addOpen) return;
      enterReorder(p.cardId, p.id, p.x);
    }, HOLD_TO_REORDER_MS);
  }
}

function managerPointerMove(event) {
  const r = manager.reordering;
  if (r && r.pointerId === event.pointerId) {
    moveReorder(event.clientX);
    return;
  }
  const p = manager.pointer;
  if (!p || p.id !== event.pointerId) return;
  const dx = event.clientX - p.x;
  const dy = event.clientY - p.y;
  if (!p.moved && Math.hypot(dx, dy) > 9) {
    p.moved = true;
    window.clearTimeout(p.holdTimer);
    p.holdTimer = 0;
    p.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
  }
  if (p.moved && p.axis === 'x' && !manager.lifted) {
    manager.dragX = dx * 0.36;
    layoutZoomCards();
  }
}

function managerPointerUp(event) {
  const r = manager.reordering;
  if (r && r.pointerId === event.pointerId) {
    finishReorder();
    return;
  }
  const p = manager.pointer;
  if (!p || p.id !== event.pointerId) return;
  manager.pointer = null;
  window.clearTimeout(p.holdTimer);
  if (!isManagerOpen() || manager.addOpen) return;
  const ids = enabledIds();
  const dx = event.clientX - p.x;
  const dy = event.clientY - p.y;
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  manager.dragX = 0;

  if (!p.moved || (adx < 40 && ady < 40)) {
    if (manager.lifted) {
      manager.lifted = false;
      renderManager();
      return;
    }
    if (p.cardId && p.cardId !== ids[manager.index]) {
      setManagerIndex(ids.indexOf(p.cardId));
    } else {
      layoutZoomCards();
    }
    return;
  }

  if (ady >= adx * 1.1) {
    if (dy < -42) {
      if (ids.length > 1) {
        manager.lifted = true;
        renderManager();
      } else {
        nudgeManager(0);
        renderManager();
      }
    } else if (dy > 42) {
      if (manager.lifted) { manager.lifted = false; renderManager(); }
      else layoutZoomCards();
    } else {
      layoutZoomCards();
    }
    return;
  }

  if (adx >= 40) {
    manager.lifted = false;
    const dir = dx < 0 ? 1 : -1;
    const nextIndex = manager.index + dir;
    if (nextIndex < 0 || nextIndex > ids.length - 1) {
      layoutZoomCards();
      nudgeManager(dir);
    } else {
      setManagerIndex(nextIndex);
    }
  }
}

fmStage.addEventListener('pointerdown', managerPointerDown);
window.addEventListener('pointermove', managerPointerMove, { passive: true });
window.addEventListener('pointerup', managerPointerUp);
window.addEventListener('pointercancel', (event) => {
  if (manager.reordering && manager.reordering.pointerId === event.pointerId) finishReorder();
  if (manager.pointer && manager.pointer.id === event.pointerId) {
    window.clearTimeout(manager.pointer.holdTimer);
    manager.pointer = null;
    manager.dragX = 0;
    layoutZoomCards();
  }
});
fmDelete.addEventListener('click', deleteManagerFace);

/* ==========================================================================
   Launchpad
   ========================================================================== */
let lpLastSwipeAt = -1e9;
let lpSwipe = null;

function buildLaunchpad() {
  launchpadGrid.innerHTML = APPS.map((a, i) => `
    <button class="lp-app ripple-host" type="button" data-app-id="${escapeHTML(a.id)}" style="--i:${i}">
      <span class="lp-app__icon"><img src="apps/icons/${escapeHTML(a.id)}.png" alt="" loading="lazy" decoding="async"></span>
      <span class="lp-app__label">${escapeHTML(a.name)}</span>
    </button>`).join('');
}

function openLaunchpad() {
  if (overlayOpen()) return;
  app.dataset.launchpad = 'open';
  launchpadEl.setAttribute('aria-hidden', 'false');
  syncRotationPause();
  window.clearTimeout(chromeTimer);
  chromeTimer = 0;
  dockEl.classList.remove('is-visible');
  window.clearTimeout(islandTimer);
  renderIsland();
  launchpadGrid.scrollTop = 0;
  window.requestAnimationFrame(() => {
    const first = launchpadGrid.querySelector('.lp-app');
    if (first) { try { first.focus({ preventScroll: true }); } catch (_) { /* ignore */ } }
  });
}

function closeLaunchpad(skipResume = false) {
  if (!isLaunchpadOpen()) return;
  app.dataset.launchpad = 'closed';
  launchpadEl.setAttribute('aria-hidden', 'true');
  lpSwipe = null;
  if (skipResume) { renderIsland(); return; }
  resumeAfterOverlay();
}

launchpadEl.addEventListener('click', (event) => {
  if (performance.now() - lpLastSwipeAt < 320) return;
  const appBtn = event.target.closest('[data-app-id]');
  if (appBtn) {
    openApp(appBtn.dataset.appId, appBtn.querySelector('.lp-app__icon') || appBtn);
    return;
  }
  if (event.target.closest('#lp-close')) { closeLaunchpad(); return; }
  if (event.target === launchpadEl) closeLaunchpad();
});

launchpadEl.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  lpSwipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
});
window.addEventListener('pointermove', (event) => {
  if (!lpSwipe || lpSwipe.id !== event.pointerId || !isLaunchpadOpen()) return;
  const dy = event.clientY - lpSwipe.y;
  if (dy > 0 && Math.abs(dy) > Math.abs(event.clientX - lpSwipe.x)) {
    launchpadEl.style.setProperty('--lp-pull', `${Math.min(28, dy * 0.25).toFixed(1)}px`);
  }
}, { passive: true });
window.addEventListener('pointerup', (event) => {
  if (!lpSwipe || lpSwipe.id !== event.pointerId) return;
  const s = lpSwipe;
  lpSwipe = null;
  launchpadEl.style.removeProperty('--lp-pull');
  if (!isLaunchpadOpen()) return;
  const dx = event.clientX - s.x;
  const dy = event.clientY - s.y;
  if (dy > 64 && dy > Math.abs(dx) * 1.2) {
    lpLastSwipeAt = performance.now();
    closeLaunchpad();
  }
});

/* ==========================================================================
   Shared app runtime: splash, window, swipe-up close
   ========================================================================== */
const appRuntime = {
  timers: [],
  splashAnim: null,
  drag: null,
  closing: false,
  transition: null,
};

function clearAppTimers() {
  while (appRuntime.timers.length) window.clearTimeout(appRuntime.timers.pop());
  window.clearTimeout(appRuntime.transition);
  appRuntime.transition = 0;
  if (appRuntime.splashAnim) {
    try { appRuntime.splashAnim.cancel(); } catch (_) { /* ignore */ }
    appRuntime.splashAnim = null;
  }
}

function appTimer(fn, ms) {
  const id = window.setTimeout(() => {
    appRuntime.timers = appRuntime.timers.filter((t) => t !== id);
    fn();
  }, ms);
  appRuntime.timers.push(id);
  return id;
}

function resetAppSurface() {
  appStage.classList.remove('is-revealing', 'is-stuck', 'is-closing', 'is-dragging');
  appSurface.style.transition = '';
  appSurface.style.transform = '';
  appSurface.style.opacity = '';
  appSurface.style.borderRadius = '';
  appSurface.style.transformOrigin = '';
  appWindow.classList.remove('is-revealed');
  appWindow.style.transition = '';
  appSplash.classList.remove('is-gone', 'is-centered', 'is-stuck');
  appSplash.style.transition = '';
  appSplash.style.opacity = '';
  appHomePill.classList.remove('is-active');
}

function finishAppClose(skipResume = false) {
  clearAppTimers();
  if (appController && typeof appController.destroy === 'function') {
    try { appController.destroy(); } catch (err) { console.warn('[app] destroy failed', err); }
  }
  appController = null;
  activeApp = null;
  appRuntime.closing = false;
  appRuntime.drag = null;
  app.dataset.app = 'closed';
  delete app.dataset.appId;
  appStage.dataset.open = 'false';
  delete appStage.dataset.app;
  appStage.setAttribute('aria-hidden', 'true');
  appWindow.setAttribute('aria-hidden', 'true');
  appWindow.innerHTML = '';
  appRootEl = null;
  resetAppSurface();
  if (skipResume) { renderIsland(); return; }
  resumeAfterOverlay();
  renderIsland();
}

function closeApp({ skipResume = false } = {}) {
  if (!activeApp) return;
  finishAppClose(skipResume);
}

function openApp(id, originEl = null) {
  const def = getApp(id);
  if (!def) return;

  let originRect = null;
  if (originEl && typeof originEl.getBoundingClientRect === 'function') {
    const r = originEl.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) originRect = { left: r.left, top: r.top, width: r.width, height: r.height };
  }

  // Leaving another app directly (Widget Board quick apps).
  if (activeApp) finishAppClose(true);
  if (isManagerOpen()) closeManager(true);
  if (isLaunchpadOpen()) closeLaunchpad(true);
  if (musicOpen()) closeMusic();
  if (frameOpen()) closePictureFrame();

  clearAppTimers();
  resetAppSurface();

  activeApp = id;
  appRuntime.closing = false;
  app.dataset.app = 'open';
  app.dataset.appId = id;
  appStage.dataset.open = 'true';
  appStage.dataset.app = id;
  appStage.setAttribute('aria-hidden', 'false');
  appStage.style.setProperty('--app-accent', def.accent || 'var(--md-sys-color-primary)');

  appRootEl = document.createElement('div');
  appRootEl.className = `app-root app-root--${id}`;
  appRootEl.dataset.app = id;
  appWindow.appendChild(appRootEl);
  appWindow.setAttribute('aria-hidden', 'false');
  try {
    appController = def.mount(appRootEl, appCtx) || {};
  } catch (err) {
    console.error('[app] mount failed', err);
    appController = {};
    appRootEl.innerHTML = `<div class="app-page"><div class="app-body app-body--center"><div class="app-card app-empty"><strong>${escapeHTML(def.name)} could not open</strong><p>${escapeHTML(String(err && err.message || err))}</p></div></div></div>`;
  }

  // Splash content
  const sticky = !!def.stickySplash;
  appSplash.setAttribute('aria-hidden', 'false');
  appSplashIcon.src = `apps/icons/${id}.png`;
  appSplashIcon.alt = '';
  appSplashName.textContent = def.name;
  appSplashNote.textContent = sticky ? (def.splashNote || def.blurb || 'Not available yet') : (def.blurb || '');
  const targetSize = Math.max(76, Math.min(148 * uiScale, window.innerHeight * 0.31));
  appSplashIconWrap.style.width = `${Math.round(targetSize)}px`;
  appSplashIconWrap.style.height = `${Math.round(targetSize)}px`;

  syncRotationPause();
  window.clearTimeout(chromeTimer);
  chromeTimer = 0;
  dockEl.classList.remove('is-visible');
  window.clearTimeout(islandTimer);
  renderIsland();

  // FLIP the icon from its launch origin to the splash position.
  const finalRect = appSplashIconWrap.getBoundingClientRect();
  const from = originRect || {
    left: window.innerWidth / 2 - targetSize * 0.25,
    top: window.innerHeight / 2 - targetSize * 0.25,
    width: targetSize * 0.5,
    height: targetSize * 0.5,
  };
  const dx = from.left - finalRect.left;
  const dy = from.top - finalRect.top;
  const sc = Math.max(0.12, from.width / Math.max(1, finalRect.width));
  try {
    appRuntime.splashAnim = appSplashIconWrap.animate(
      [
        { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${sc.toFixed(3)})`, borderRadius: '22%' },
        { transform: 'translate(0px, -6px) scale(1)', borderRadius: '24%' },
      ],
      { duration: 620, easing: 'cubic-bezier(0.05, 0.7, 0.1, 1)', fill: 'both' }
    );
  } catch (_) { /* no WAAPI */ }

  if (sticky) {
    // App Store stays on its splash until the user swipes up from the bottom.
    appStage.classList.add('is-stuck');
    appSplash.classList.add('is-stuck');
    appWindow.setAttribute('aria-hidden', 'true');
    appSplash.classList.add('is-centered');
    return;
  }

  appTimer(() => {
    appStage.classList.add('is-revealing');
    appWindow.classList.add('is-revealed');
    appWindow.setAttribute('aria-hidden', 'false');
    appSplash.classList.add('is-centered');
    appHomePill.classList.add('is-active');
  }, 170);
  appTimer(() => {
    appSplash.classList.add('is-gone');
  }, 740);
  appTimer(() => {
    appSplash.setAttribute('aria-hidden', 'true');
    if (appRuntime.splashAnim) { try { appRuntime.splashAnim.cancel(); } catch (_) { /* ignore */ } appRuntime.splashAnim = null; }
    appSplashIconWrap.style.transform = '';
    try { appWindow.focus({ preventScroll: true }); } catch (_) { /* ignore */ }
  }, 1140);
}

function finishSwipeClose() {
  if (!activeApp || appRuntime.closing) return;
  appRuntime.closing = true;
  appRuntime.drag = null;
  const surface = appSurface;
  surface.style.transition = 'transform 0.34s cubic-bezier(0.3, 0, 0.8, 0.15), opacity 0.28s ease';
  const currentY = surface.dataset.dragY ? Number(surface.dataset.dragY) : 0;
  const targetY = Math.min(-120, currentY - Math.max(150, window.innerHeight * 0.32));
  surface.style.transform = `translate3d(0, ${targetY}px, 0) scale(0.8)`;
  surface.style.opacity = '0';
  appStage.classList.add('is-closing');
  appStage.classList.remove('is-dragging');
  window.clearTimeout(appRuntime.transition);
  appRuntime.transition = window.setTimeout(() => {
    appRuntime.transition = 0;
    finishAppClose();
  }, 340);
}

function appBeginDrag(event) {
  if (!activeApp || appRuntime.closing) return;
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  const onPill = !!event.target.closest('#app-home-pill');
  const nearBottom = event.clientY >= window.innerHeight - 46 * Math.max(0.85, Math.min(uiScale, 1.3));
  if (!onPill && !nearBottom) return;
  if (!onPill && event.target.closest('input, textarea, select, button, a, [role="slider"]')) return;
  appRuntime.drag = {
    id: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    moved: false,
  };
}

function appMoveDrag(event) {
  const d = appRuntime.drag;
  if (!d || d.id !== event.pointerId || appRuntime.closing) return;
  let dy = event.clientY - d.startY;
  if (!d.moved && Math.hypot(event.clientX - d.startX, dy) < 6) return;
  if (!d.moved) {
    d.moved = true;
    appStage.classList.add('is-dragging');
  }
  if (dy > 0) dy *= 0.22;
  const p = clamp01(-dy / (window.innerHeight * 0.42));
  appSurface.dataset.dragY = String(dy);
  appSurface.style.transform = `translate3d(0, ${dy.toFixed(1)}px, 0) scale(${(1 - p * 0.22).toFixed(4)})`;
  appSurface.style.opacity = String((1 - p * 0.68).toFixed(3));
  appSurface.style.borderRadius = `${(p * 30 * uiScale).toFixed(1)}px`;
}

function appEndDrag(event) {
  const d = appRuntime.drag;
  if (!d || d.id !== event.pointerId) return;
  const dy = event.clientY - d.startY;
  const moved = d.moved;
  appRuntime.drag = null;
  if (!moved) return;
  const p = clamp01(-dy / (window.innerHeight * 0.42));
  if (p >= 0.2 || dy <= -64) {
    finishSwipeClose();
    return;
  }
  appStage.classList.remove('is-dragging');
  appSurface.style.transition = 'transform 0.42s cubic-bezier(0.05, 0.7, 0.1, 1), opacity 0.3s ease, border-radius 0.35s ease';
  appSurface.style.transform = '';
  appSurface.style.opacity = '';
  appSurface.style.borderRadius = '';
  delete appSurface.dataset.dragY;
  window.clearTimeout(appRuntime.transition);
  appRuntime.transition = window.setTimeout(() => {
    appRuntime.transition = 0;
    appSurface.style.transition = '';
  }, 440);
}

appStage.addEventListener('pointerdown', appBeginDrag);
window.addEventListener('pointermove', appMoveDrag, { passive: true });
window.addEventListener('pointerup', appEndDrag);
window.addEventListener('pointercancel', appEndDrag);
appHomePill.addEventListener('click', (event) => event.preventDefault());

/* ==========================================================================
   Host actions: themes, units, night, photos, local data
   ========================================================================== */
function setPreset(id) {
  const preset = THEME_PRESETS[id];
  if (!preset) return;
  if (id === 'oled') {
    if (state.theme.preset !== 'oled') state.theme.lastPreset = state.theme.preset;
    state.theme.preset = 'oled';
    state.theme.scheme = 'dark';
  } else {
    state.theme.preset = id;
    state.theme.lastPreset = id;
  }
  persist();
  refreshTheme();
}

function setScheme(scheme) {
  if (scheme !== 'light' && scheme !== 'dark') return;
  state.theme.scheme = scheme;
  if (state.theme.preset === 'oled') state.theme.preset = state.theme.lastPreset || 'sage';
  persist();
  refreshTheme();
}

function setDynamic(flag) {
  state.theme.dynamic = !!flag;
  persist();
  refreshTheme();
}

function setDurationFromHost(value, save = true) {
  const next = clampDuration(value);
  rotation.setDuration(next);
  state.rotationDuration = rotation.duration;
  if (save) persist();
  restartPhotoTicker();
}

function setUnits(unit) {
  state.units.temp = unit === 'C' ? 'C' : 'F';
  persist();
  controllers.forEach((c) => c.refresh?.());
  if (activeApp && activeApp !== 'customizer') appController?.refresh?.();
}

function setNightMode(mode) {
  if (!['auto', 'on', 'off'].includes(mode)) return;
  state.night.mode = mode;
  persist();
  night.setSettings({ mode });
  if (mode === 'auto' && night.cameraState === 'idle' && !night.wasCameraDenied()) {
    night.enableCamera().then(() => { if (activeApp === 'customizer') appController?.refresh?.(); }).catch(() => {});
  }
}

async function enableCameraFromHost() {
  const result = await night.enableCamera();
  if (activeApp === 'customizer') appController?.refresh?.();
  return result;
}

function setNightTime(which, value) {
  if (which !== 'start' && which !== 'end') return;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || ''))) return;
  state.night[which] = value;
  persist();
  night.setSettings({ start: state.night.start, end: state.night.end });
}

function openManagerFromHost() {
  if (activeApp) closeApp({ skipResume: true });
  openManager(currentFace);
}

function usePhotoOnFace(id) {
  const snap = photos.snapshot();
  const idx = snap.items.findIndex((it) => it.id === id);
  if (idx < 0) return;
  photos.setCurrent(idx, { reason: 'manual' });
  if (!enabledIds().includes('photo')) setEnabledFaces([...enabledIds(), 'photo']);
  if (rotation && enabledIds().includes('photo')) rotation.goTo('photo', { source: 'api' });
  closeApp();
}

function startPictureFrameFromHost() {
  if (activeApp) closeApp({ skipResume: true });
  if (isLaunchpadOpen()) closeLaunchpad(true);
  if (isManagerOpen()) closeManager(true);
  startPictureFrame();
}

function prepareReturn() {
  persist();
  try { sound.pause(); } catch (_) { /* ignore */ }
  if (frameOpen()) closePictureFrame();
  if (activeApp) finishAppClose(true);
}

let wipingLocalData = false;

async function clearLocalData() {
  wipingLocalData = true;
  try { localStorage.removeItem(STORAGE_KEY); } catch (_) { /* ignore */ }
  try { localStorage.removeItem('horizonos-camera-denied'); } catch (_) { /* ignore */ }
  try { localStorage.removeItem('horizonos-weather-v1'); } catch (_) { /* ignore */ }
  try { localStorage.removeItem('horizonos-news-v1'); } catch (_) { /* ignore */ }
  const deleteDb = (name) => new Promise((resolve) => {
    try {
      const req = indexedDB.deleteDatabase(name);
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
      window.setTimeout(resolve, 900);
    } catch (_) { resolve(); }
  });
  await Promise.all([deleteDb('horizonos-media'), deleteDb('horizonos-music')]);
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch (_) { /* ignore */ }
  window.location.reload();
}

/* ==========================================================================
   Picture Frame mode
   ========================================================================== */
let frameIndex = 0;
let frameTimer = 0;
let frameExitTimer = 0;
let pfFront = 0;
let pfCurrentId = null;
let pfKbFlip = 1;

function restartPfKenBurns(img) {
  if (!img) return;
  img.style.animation = 'none';
  void img.offsetWidth;
  pfKbFlip *= -1;
  img.style.setProperty('--kb-x', `${(0.8 + Math.random() * 0.7) * pfKbFlip}%`);
  img.style.setProperty('--kb-y', `${(0.4 + Math.random() * 0.5) * pfKbFlip}%`);
  img.style.animation = '';
}

function renderFramePhoto({ animate = true } = {}) {
  const snap = photos.snapshot();
  const items = snap.items;
  if (!items.length) return;
  const item = items[((frameIndex % items.length) + items.length) % items.length] || items[0];
  const target = !animate || pfCurrentId === null ? pfFront : 1 - pfFront;
  const layer = pfLayers[target];
  const img = pfImgs[target];
  layer.style.background = item.gradient || '';
  layer.style.zIndex = '2';
  if (img.getAttribute('src') !== item.src) img.src = item.src;
  img.alt = item.name || 'Photo';
  restartPfKenBurns(img);
  layer.classList.add('is-current');
  const other = 1 - target;
  pfLayers[other].classList.remove('is-current');
  pfLayers[other].style.zIndex = '1';
  pfFront = target;
  pfCurrentId = item.id;
  const taken = item.takenAt ? formatPhotoDate(item.takenAt) : '';
  pfDate.textContent = taken ? `Taken ${taken}` : 'Date unknown';
}

function tickFrameClock() {
  const now = new Date();
  pfTime.textContent = `${now.getHours() % 12 || 12}:${pad2(now.getMinutes())}`;
  pfAmpm.textContent = now.getHours() >= 12 ? 'PM' : 'AM';
}

function hideFrameExit() {
  window.clearTimeout(frameExitTimer);
  frameExitTimer = 0;
  frameEl.classList.remove('is-exit-open');
}

function showFrameExit() {
  frameEl.classList.add('is-exit-open');
  window.clearTimeout(frameExitTimer);
  frameExitTimer = window.setTimeout(() => { frameEl.classList.remove('is-exit-open'); }, FRAME_EXIT_IDLE_MS);
}

function startPictureFrame() {
  if (frameOpen()) return;
  if (isLaunchpadOpen()) closeLaunchpad(true);
  if (isManagerOpen()) closeManager(true);
  if (musicOpen()) closeMusic();
  if (activeApp) finishAppClose(true);
  app.dataset.frame = 'open';
  frameEl.setAttribute('aria-hidden', 'false');
  hideFrameExit();
  const snap = photos.snapshot();
  frameIndex = clampNumber(snap.currentIndex || 0, 0, Math.max(0, snap.items.length - 1));
  pfCurrentId = null;
  syncRotationPause();
  window.clearTimeout(chromeTimer);
  chromeTimer = 0;
  dockEl.classList.remove('is-visible');
  window.clearTimeout(islandTimer);
  renderIsland();
  renderFramePhoto({ animate: false });
  tickFrameClock();
  window.clearInterval(frameTimer);
  frameTimer = window.setInterval(() => {
    const s = photos.snapshot();
    if (!s.items.length) return;
    frameIndex = (frameIndex + 1) % s.items.length;
    renderFramePhoto({ animate: true });
  }, FRAME_SLIDE_MS);
}

function closePictureFrame() {
  if (!frameOpen()) return;
  app.dataset.frame = 'closed';
  frameEl.setAttribute('aria-hidden', 'true');
  hideFrameExit();
  window.clearInterval(frameTimer);
  frameTimer = 0;
  resumeAfterOverlay();
  renderIsland();
}

frameEl.addEventListener('click', (event) => {
  if (!frameOpen()) return;
  if (event.target.closest('#pf-exit')) return;
  showFrameExit();
});
pfExit.addEventListener('click', (event) => {
  event.stopPropagation();
  closePictureFrame();
});

/* ==========================================================================
   Night mode
   ========================================================================== */
let cameraAutoTried = false;
let nightWasActive = false;

function handleNightChange(info) {
  const active = !!info.active;
  const wasActive = nightWasActive;
  nightWasActive = active;
  const awake = active && !!info.awake;
  app.dataset.night = active ? 'true' : 'false';
  app.dataset.nightAwake = awake ? 'true' : 'false';
  refreshTheme();

  if (active) {
    if (!awake) {
      window.clearTimeout(islandTimer);
      if (islandLogical === 'prompt') islandLogical = 'hidden';
      window.clearTimeout(chromeTimer);
      chromeTimer = 0;
      dockEl.classList.remove('is-visible');
    }
    if (rotation && !overlayOpen()) rotation.pause('night');
    else syncRotationPause();
  } else if (wasActive) {
    if (overlayOpen()) syncRotationPause();
    else resumeAfterOverlay();
  } else if (overlayOpen()) {
    syncRotationPause();
  }
  renderIsland();
  if (activeApp === 'customizer') appController?.refresh?.();
}

night = new NightMode({
  onChange: (info) => handleNightChange(info),
  onStatus: () => {
    if (activeApp === 'customizer') appController?.refresh?.();
  },
});
night.setSettings({ mode: state.night.mode, start: state.night.start, end: state.night.end });
night.start();
handleNightChange({ active: night.active, awake: night.awake, source: night.source });

async function initCameraSensing() {
  if (!night || state.night.mode !== 'auto' || night.wasCameraDenied()) return;
  try {
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      const status = await navigator.permissions.query({ name: 'camera' });
      if (status.state === 'granted') {
        cameraAutoTried = true;
        await night.enableCamera();
        if (activeApp === 'customizer') appController?.refresh?.();
      }
    }
  } catch (_) { /* permission name unsupported: camera starts on first tap */ }
}

/* ==========================================================================
   Clocks
   ========================================================================== */
function tickClocks() {
  const now = new Date();
  if (nightTimeEl) nightTimeEl.textContent = `${now.getHours() % 12 || 12}:${pad2(now.getMinutes())} ${now.getHours() >= 12 ? 'PM' : 'AM'}`;
  if (nightDateEl) nightDateEl.textContent = now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  if (lpClock) lpClock.textContent = `${now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} · ${now.getHours() % 12 || 12}:${pad2(now.getMinutes())} ${now.getHours() >= 12 ? 'PM' : 'AM'}`;
  if (frameOpen()) tickFrameClock();
}

/* ==========================================================================
   Global ripple state layers
   ========================================================================== */
document.addEventListener('pointerdown', (event) => {
  if (!(event.target instanceof Element)) return;
  const hostEl = event.target.closest('.ripple-host');
  if (!hostEl || hostEl.disabled || hostEl.getAttribute('aria-disabled') === 'true') return;
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  const rect = hostEl.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const size = Math.max(rect.width, rect.height) * 2.2;
  const ripple = document.createElement('span');
  ripple.className = 'ripple';
  ripple.style.width = `${size}px`;
  ripple.style.height = `${size}px`;
  ripple.style.left = `${event.clientX - rect.left}px`;
  ripple.style.top = `${event.clientY - rect.top}px`;
  hostEl.appendChild(ripple);
  const cleanup = () => ripple.remove();
  ripple.addEventListener('animationend', cleanup, { once: true });
  window.setTimeout(cleanup, 900);
}, { capture: true, passive: true });

/* ==========================================================================
   Keyboard shortcuts
   ========================================================================== */
document.addEventListener('keydown', (event) => {
  const key = event.key;
  const target = event.target instanceof Element ? event.target : null;

  if (key === 'Escape') {
    if (manager.addOpen) { closeAddPanel(); return; }
    if (manager.reordering) { finishReorder(); return; }
    if (musicOpen()) { closeMusic(); return; }
    if (isLaunchpadOpen()) { closeLaunchpad(); return; }
    if (activeApp) { closeApp(); return; }
    if (isManagerOpen()) { closeManager(); return; }
    if (frameOpen()) { closePictureFrame(); return; }
    if (night && night.active) { night.sleep(); return; }
  }
  if (night && night.active) {
    const wasAwake = night.awake;
    night.wake('key');
    if (!wasAwake) return;
  }
  if (overlayOpen()) return;
  if (target && target.closest('input, textarea, select, button, a, [contenteditable="true"], [role="slider"]')) return;
  if (key === 'ArrowRight') handleSwipeGesture('next');
  else if (key === 'ArrowLeft') handleSwipeGesture('prev');
  else if (key === ' ' && sound.playing) { event.preventDefault(); sound.toggle(); }
  else if (key >= '1' && key <= '9') {
    const id = enabledIds()[Number(key) - 1];
    if (id) rotation.goTo(id, { source: 'keyboard' });
  }
});

/* ==========================================================================
   Init
   ========================================================================== */
buildMusicStatic();
buildLaunchpad();
renderIsland();
tickClocks();
window.setInterval(tickClocks, 1000);

sensors = new SmartSensors({
  onActivity: (source) => handleUserActivity(source),
  onSwipe: (direction) => handleSwipeGesture(direction),
  onWakeLock: () => {},
});

weather.load().catch(() => {});
news.load().catch(() => {});
const weatherRefresh = window.setInterval(() => { weather.load({ force: true }).catch(() => {}); }, 15 * 60 * 1000);
const newsRefresh = window.setInterval(() => { news.load({ force: true }).catch(() => {}); }, 20 * 60 * 1000);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    weather.load().catch(() => {});
    if (news.data && Date.now() - news.data.fetchedAt > 15 * 60 * 1000) news.load().catch(() => {});
    if (rotation && rotation.paused && rotation.pauseReason === null && !overlayOpen()) rotation.resume();
  }
});

window.addEventListener('pagehide', () => {
  window.clearInterval(weatherRefresh);
  window.clearInterval(newsRefresh);
  if (!wipingLocalData) persist();
});

initCameraSensing();

if ('serviceWorker' in navigator) {
  const register = () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => { console.warn('[sw] Registration failed', err); });
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

export {
  state, theme, rotation, sensors, weather, photos, sound, news, night, host,
  openApp, closeApp, openLaunchpad, closeLaunchpad, openManager, closeManager, openMusic,
  startPictureFrame, closePictureFrame, lockCurrentFace, unlockFace, setFaceVariant,
};
