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
  weatherSceneHTML,
  NewsService,
  formatPhotoDate,
  convertTemp,
  tempUnitLabel,
  weatherCondition,
  weatherIcon,
  weatherSceneFor,
} from './faces.js';
import { APPS, getApp, APP_MAP } from '../apps/registry.js';
import { attachM3Sliders, m3Slider, paintM3Slider } from '../apps/m3-slider.js';
import {
  SoundFX, DEFAULT_SOUNDS, ALERT_SOUNDS, RINGTONE_SOUNDS, ALERT_KINDS, RING_KINDS,
  pickAlertName, pickRingtoneName,
} from './sound-fx.js';
import { barSuggestions, commitToken, isWord } from './dictionary.js';
import { MusicEngine } from './music-engine.js';
import { NetworkService } from './network.js';

const STORAGE_KEY = 'horizonos-v2-state';
const CHROME_IDLE_MS = 5000;
const LOCK_IDLE_MS = 5000;
const UNLOCK_HINT_MS = 6000;
const PHOTO_MIN_INTERVAL_MS = 2500;
const FRAME_SLIDE_MS = 7000;
const FRAME_EXIT_IDLE_MS = 5000;
const MAX_FACES = 10;
const HOLD_TO_REORDER_MS = 460;
const DEFAULT_DOCK = ['settings', 'photos', 'clock', 'weather'];
const APP_VERSION = '1.4.3';
const BASE_VERSION = '1.4.2';
const UPDATE_NOTIF_ID = `update-${APP_VERSION}`;
const NOTIF_COLORS = { settings: '#5b9dff', system: '#5b9dff', clock: '#ffd60a', calendar: '#ff6961', reminders: '#ffb340', news: '#ff7a59', games: '#bf5af2', music: '#ff375f', weather: '#64d2ff', photos: '#ff9f0a' };
const DEFAULT_UI = {
  motion: 1, glass: 0.65, scale: 1, brightness: 0.95, volume: 0.6, alarmVolume: 0.7,
  wifi: true, wifiName: 'Wi-Fi', dnd: false, mute: false, autoBrightness: true, fullscreen: true, nightMode: false,
  owner: 'Player One', deviceName: 'HorizonOS Display',
};
const FACE_TYPE_IDS = ['home', 'photo', 'weather', 'news'];

const DEFAULT_STATE = {
  version: 4,
  theme: { preset: 'sage', lastPreset: 'sage', scheme: 'dark', dynamic: false },
  ui: { ...DEFAULT_UI },
  rotationDuration: DEFAULT_DURATION,
  stacks: FACE_TYPE_IDS.map((type, i) => ({ id: `${type}-${i + 1}`, type, variant: defaultVariantFor(type), title: '' })),
  activeStack: 'home-1',
  dock: [...DEFAULT_DOCK],
  photoIndex: 0,
  night: { mode: 'auto', start: '21:00', end: '07:00' },
  units: { temp: 'F' },
  notes: [],
  reminders: [],
  alarms: [],
  timers: [],
  timer: { endsAt: 0, remainingMs: 0, running: false, totalMs: 0, label: 'Timer' },
  sounds: { ...DEFAULT_SOUNDS },
  notifications: [],
  calendar: { seeded: false, events: [] },
  games: { ttt: { x: 0, o: 0, draw: 0 }, stats: { played: 0, wins: 0, losses: 0, draws: 0 }, scores: {}, achievements: [], playedGames: {}, recent: [] },
  system: { version: BASE_VERSION, pendingSplash: '' },
};

const FACE_META = {
  home: { icon: 'home', bg: 'linear-gradient(135deg, #1d3650 0%, #2f5f8a 55%, #8fc4ef 100%)', tag: 'Clock, quick tiles and live status' },
  photo: { icon: 'photo', bg: 'linear-gradient(135deg, #1c1230 0%, #7d2f57 50%, #e8925a 100%)', tag: 'Full-frame photos with a soft frosted backdrop' },
  weather: { icon: 'weather', bg: 'linear-gradient(160deg, #1450a8 0%, #3f8fe4 48%, #a8d4f7 100%)', tag: 'Live conditions and animated skies' },
  news: { icon: 'news', bg: 'linear-gradient(135deg, #3a1d1d 0%, #9c4638 55%, #e6ae76 100%)', tag: 'Today’s top stories' },
  analog: { icon: 'clock', bg: 'linear-gradient(135deg, #1a1d24 0%, #404a5c 55%, #b8c4d8 100%)', tag: 'Sweeping clock hands and date' },
  digital: { icon: 'clock', bg: 'linear-gradient(135deg, #0e1a2e 0%, #2a4a7a 55%, #7fb3f0 100%)', tag: 'Big digital time, three styles' },
  modular: { icon: 'grid', bg: 'linear-gradient(135deg, #1c1f1a 0%, #4a5940 55%, #c2c98a 100%)', tag: 'Time, weather, date and what is next' },
  calendar: { icon: 'calendar', bg: 'linear-gradient(135deg, #2a1517 0%, #8a3a3a 55%, #f0a08a 100%)', tag: 'Today at a glance' },
  reminders: { icon: 'bell', bg: 'linear-gradient(135deg, #2a1e10 0%, #8a5a2a 55%, #f0c48a 100%)', tag: 'Open tasks on the wall' },
  notes: { icon: 'edit', bg: 'linear-gradient(135deg, #2a2610 0%, #7a6c2a 55%, #e8d98a 100%)', tag: 'Your latest note, pinned' },
  'game-center': { icon: 'trophy', bg: 'linear-gradient(135deg, #1a142e 0%, #4f3c9a 55%, #f0c65a 100%)', tag: 'Trophies and high scores' },
};
const FACE_TITLES = Object.fromEntries(FACE_DEFS.map((def) => [def.id, def.title]));
const STACK_TYPE_IDS = FACE_ORDER.slice();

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
  const mult = (window.__hzScaleMult ?? 1);
  uiScale = Math.min(1.8, Math.max(0.6, raw * mult));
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
const islandLive = document.getElementById('island-live');
const islandLiveBadge = document.getElementById('island-live-badge');
const islandLiveTitle = document.getElementById('island-live-title');
const islandLiveSub = document.getElementById('island-live-sub');
const islandIdle = document.getElementById('island-idle');
const islandIdleTime = document.getElementById('island-idle-time');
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
  status: null,
  idle: islandIdle,
  music: islandMusicBtn,
  live: islandLive,
  prompt: islandAsk,
  locked: islandLocked,
  unlock: islandUnlockView,
  lockonly: islandLockonly,
};
const islandStatus = document.getElementById('island-status');
islandViews.status = islandStatus;

const managerEl = document.getElementById('face-manager');
const fmName = document.getElementById('fm-name');
const fmStage = document.getElementById('fm-stage');
const fmTrack = document.getElementById('fm-track');
const fmDelete = document.getElementById('fm-delete');
const fmTypes = document.getElementById('fm-types');
const fmDone = document.getElementById('fm-done');
const fmCustomize = document.getElementById('fm-customize');
const fmAdd = document.getElementById('fm-add');
const launchpadEl = document.getElementById('launchpad');
const launchpadGrid = document.getElementById('launchpad-grid');
const lpGridWrap = launchpadGrid.parentElement;
const lpNotifs = document.getElementById('lp-notifs');
const lpClock = document.getElementById('lp-clock');
const lpSearch = document.getElementById('launchpad-search');
const lpSearchClear = document.getElementById('lp-search-clear');
const lpEmpty = document.getElementById('lp-empty');
const lpSearchIcon = document.getElementById('lp-search-icon');
const appDock = document.getElementById('app-dock');
const dockDrop = document.getElementById('dock-drop');
const stackEditorEl = document.getElementById('stack-editor');
const seCats = document.getElementById('se-cats');
const seStage = document.getElementById('se-stage');
const seCustom = document.getElementById('se-custom');
const seTitle = document.getElementById('se-title');
const seIcon = document.getElementById('se-icon');
const seCancel = document.getElementById('se-cancel');
const seAdd = document.getElementById('se-add');
const controlEl = document.getElementById('control-center');
const ccScrim = document.getElementById('cc-scrim');
const ccPanel = document.getElementById('cc-panel');
const ccBody = document.getElementById('cc-body');
const ccHandle = document.getElementById('cc-handle');
const softKb = document.getElementById('soft-keyboard');

const appStage = document.getElementById('app-stage');
const appSurface = document.getElementById('app-surface');
const appBackdrop = document.getElementById('app-backdrop');
const appWindow = document.getElementById('app-window');
const appSplash = document.getElementById('app-splash');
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
const musicOpenAppBtn = document.getElementById('music-open-app');
const musicArtEmpty = document.getElementById('music-art-empty');

const updateProgressEl = document.getElementById('update-progress');
const updateSplashEl = document.getElementById('update-splash');
const returnPromptEl = document.getElementById('return-prompt');
const returnClosedEl = document.getElementById('return-closed');

const frameEl = document.getElementById('picture-frame');
const pfLayers = Array.from(frameEl.querySelectorAll('.pf-layer'));
const pfImgs = pfLayers.map((layer) => layer.querySelector('img'));
const pfTime = document.getElementById('pf-time');
const pfAmpm = document.getElementById('pf-ampm');
const pfDate = document.getElementById('pf-date');
const pfExit = document.getElementById('pf-exit');

const nightTimeEl = document.getElementById('night-clock-time');
const nightDateEl = document.getElementById('night-clock-date');

const islandInner = document.getElementById('island-inner');
const timerScrim = document.getElementById('timer-scrim');
const timerFinalEl = document.getElementById('timer-final');
const timerFinalLabel = document.getElementById('timer-final-label');
const timerFinalCount = document.getElementById('timer-final-count');
const timerFinalArc = document.getElementById('timer-final-arc');
const timerFinalNote = document.getElementById('timer-final-note');
const timerFinalStop = document.getElementById('timer-final-stop');
const alarmRingEl = document.getElementById('alarm-ring');
const alarmScrim = document.getElementById('alarm-scrim');
const alarmRingBell = document.getElementById('alarm-ring-bell');
const alarmRingTime = document.getElementById('alarm-ring-time');
const alarmRingLabel = document.getElementById('alarm-ring-label');
const alarmSnoozeBtn = document.getElementById('alarm-snooze');
const alarmStopBtn = document.getElementById('alarm-stop');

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
    remindAt: Number(r.remindAt) || 0,
    alerted: !!r.alerted,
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
        alerted: !!e.alerted,
      });
    });
  }
  return { seeded, events };
}

function sanitizeStacks(loaded) {
  const out = [];
  const seen = new Set();
  const push = (type, variant, id, title) => {
    if (!STACK_TYPE_IDS.includes(type) || out.length >= MAX_FACES) return;
    let sid = typeof id === 'string' && id ? id.replace(/[^a-zA-Z0-9_-]/g, '') : '';
    const prefix = `${type}-`;
    if (!sid) {
      let n = 1;
      while (seen.has(`${prefix}${n}`)) n += 1;
      sid = `${prefix}${n}`;
    }
    if (seen.has(sid)) return;
    seen.add(sid);
    out.push({ id: sid, type, variant: normalizeVariant(type, variant), title: typeof title === 'string' ? title.slice(0, 40) : '' });
  };
  if (Array.isArray(loaded.stacks)) {
    for (const s of loaded.stacks) {
      if (s && typeof s === 'object') push(s.type, s.variant, s.id, s.title);
    }
  } else {
    const legacy = Array.isArray(loaded.enabledFaces) && loaded.enabledFaces.length ? loaded.enabledFaces : FACE_TYPE_IDS;
    legacy.forEach((type, i) => push(type, loaded.faceVariants ? loaded.faceVariants[type] : undefined, `${type}-${i + 1}`, ''));
  }
  if (!out.length) FACE_TYPE_IDS.forEach((type, i) => push(type, undefined, `${type}-${i + 1}`, ''));
  return out;
}

function sanitizeUi(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const n = (v, fb, min, max) => {
    const x = Number(v);
    return Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : fb;
  };
  return {
    motion: n(r.motion, DEFAULT_UI.motion, 0.4, 2),
    glass: n(r.glass, DEFAULT_UI.glass, 0, 1),
    scale: n(r.scale, DEFAULT_UI.scale, 0.8, 1.4),
    brightness: n(r.brightness, DEFAULT_UI.brightness, 0.25, 1),
    volume: n(r.volume, DEFAULT_UI.volume, 0, 1),
    alarmVolume: n(r.alarmVolume, DEFAULT_UI.alarmVolume, 0, 1),
    wifi: r.wifi !== false,
    wifiName: typeof r.wifiName === 'string' && r.wifiName ? r.wifiName.slice(0, 40) : DEFAULT_UI.wifiName,
    dnd: !!r.dnd,
    mute: !!r.mute,
    autoBrightness: r.autoBrightness !== false,
    fullscreen: r.fullscreen !== false,
    nightMode: !!r.nightMode,
    owner: typeof r.owner === 'string' && r.owner.trim() ? r.owner.trim().slice(0, 30) : DEFAULT_UI.owner,
    deviceName: typeof r.deviceName === 'string' && r.deviceName.trim() ? r.deviceName.trim().slice(0, 30) : DEFAULT_UI.deviceName,
  };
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

    const stacks = sanitizeStacks(loaded);
    const stackIds = stacks.map((s) => s.id);
    let activeStack = typeof loaded.activeStack === 'string' && stackIds.includes(loaded.activeStack) ? loaded.activeStack : stackIds[0];

    const nightRaw = loaded.night && typeof loaded.night === 'object' ? loaded.night : {};
    const validTime = (v, fb) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || '')) ? String(v) : fb);
    const night = {
      mode: ['auto', 'on', 'off'].includes(nightRaw.mode) ? nightRaw.mode : 'auto',
      start: validTime(nightRaw.start, '21:00'),
      end: validTime(nightRaw.end, '07:00'),
    };

    const photoIdx = Number(loaded.photoIndex);
    const ttt = loaded.games?.ttt || {};
    const g = loaded.games && typeof loaded.games === 'object' ? loaded.games : {};
    const gs = g.stats && typeof g.stats === 'object' ? g.stats : {};
    const wb = loaded.widgetBoard && typeof loaded.widgetBoard === 'object' ? loaded.widgetBoard : {};
    const dock = Array.isArray(loaded.dock)
      ? [...new Set(loaded.dock.filter((id) => typeof id === 'string' && APP_MAP[id] && id !== 'launchpad' && id !== 'return'))].slice(0, 5)
      : [...DEFAULT_DOCK];
    const sysRaw = loaded.system && typeof loaded.system === 'object' ? loaded.system : {};
    const system = {
      version: sysRaw.version === APP_VERSION ? APP_VERSION : BASE_VERSION,
      pendingSplash: sysRaw.pendingSplash === APP_VERSION ? APP_VERSION : '',
    };
    const alarms = Array.isArray(loaded.alarms)
      ? loaded.alarms.filter((a) => a && typeof a === 'object' && /^([01]\d|2[0-3]):[0-5]\d$/.test(String(a.time || ''))).slice(0, 20).map((a, i) => ({
          id: String(a.id || `alarm-restored-${i}`), time: String(a.time), label: String(a.label || 'Alarm').slice(0, 40),
          days: Array.isArray(a.days) ? a.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : [], enabled: a.enabled !== false,
          createdAt: Number(a.createdAt) || 0, snoozeUntil: Number(a.snoozeUntil) || 0,
          lastFired: typeof a.lastFired === 'string' ? a.lastFired.slice(0, 80) : '',
        }))
      : [];
    const tm = loaded.timer && typeof loaded.timer === 'object' ? loaded.timer : {};
    const timer = {
      endsAt: Number(tm.endsAt) || 0, remainingMs: Math.max(0, Number(tm.remainingMs) || 0),
      running: !!tm.running, totalMs: Math.max(0, Number(tm.totalMs) || 0), label: String(tm.label || 'Timer').slice(0, 30),
    };
    if (timer.running && timer.endsAt && timer.endsAt <= Date.now()) { timer.running = false; timer.endsAt = 0; timer.remainingMs = 0; }
    const timers = (Array.isArray(loaded.timers) ? loaded.timers : [])
      .filter((t) => t && typeof t === 'object')
      .slice(0, 12)
      .map((t, i) => {
        const running = !!t.running && Number(t.endsAt) > Date.now();
        return {
          id: String(t.id || `timer-restored-${i}`),
          label: String(t.label || 'Timer').slice(0, 30),
          running,
          endsAt: running ? Number(t.endsAt) : 0,
          remainingMs: running ? Math.max(0, Number(t.endsAt) - Date.now()) : Math.max(0, Number(t.remainingMs) || 0),
          totalMs: Math.max(0, Number(t.totalMs) || 0),
          done: !!t.done,
        };
      });
    if (!timers.length && (timer.running || timer.remainingMs > 0)) {
      timers.push({ id: 'timer-1', label: timer.label || 'Timer', running: timer.running, endsAt: timer.endsAt, remainingMs: timer.remainingMs, totalMs: timer.totalMs, done: false });
    }
    const sndRaw = loaded.sounds && typeof loaded.sounds === 'object' ? loaded.sounds : {};
    const sounds = {
      alert: pickAlertName(sndRaw.alert), calendar: pickAlertName(sndRaw.calendar),
      reminders: pickAlertName(sndRaw.reminders), news: pickAlertName(sndRaw.news),
      timer: pickRingtoneName(sndRaw.timer), alarm: pickRingtoneName(sndRaw.alarm),
      keyboard: sndRaw.keyboard !== false,
    };
    const notifications = Array.isArray(loaded.notifications)
      ? loaded.notifications.filter((n) => n && typeof n === 'object').slice(0, 30).map((n, i) => ({
          id: String(n.id || `notif-${i}`), app: String(n.app || 'system'), title: String(n.title || 'Notification').slice(0, 80),
          body: String(n.body || '').slice(0, 200), ts: Number(n.ts) || Date.now(),
        }))
      : [];
    const wbItems = Array.isArray(wb.items)
      ? wb.items.filter((it) => it && typeof it === 'object' && ['clock', 'weather', 'apps', 'calendar', 'reminders', 'notes', 'photo'].includes(it.type)).slice(0, 8)
        .map((it, i) => ({ id: String(it.id || `w-${i}-${Date.now().toString(36)}`), type: it.type }))
      : [];

    return {
      version: 4,
      theme,
      ui: sanitizeUi(loaded.ui),
      rotationDuration: clampDuration(loaded.rotationDuration ?? DEFAULT_DURATION),
      stacks,
      activeStack,
      dock,
      photoIndex: Number.isFinite(photoIdx) && photoIdx >= 0 ? Math.round(photoIdx) : 0,
      night,
      units: { temp: loaded.units?.temp === 'C' ? 'C' : 'F' },
      notes: sanitizeNotes(loaded.notes),
      reminders: sanitizeReminders(loaded.reminders),
      alarms,
      timers,
      timer,
      sounds,
      notifications,
      calendar: sanitizeCalendar(loaded.calendar),
      games: {
        ...g,
        ttt: { x: Math.max(0, Math.round(Number(ttt.x) || 0)), o: Math.max(0, Math.round(Number(ttt.o) || 0)), draw: Math.max(0, Math.round(Number(ttt.draw) || 0)) },
        stats: { played: Math.max(0, Number(gs.played) || 0), wins: Math.max(0, Number(gs.wins) || 0), losses: Math.max(0, Number(gs.losses) || 0), draws: Math.max(0, Number(gs.draws) || 0) },
        scores: g.scores && typeof g.scores === 'object' ? g.scores : {},
        achievements: Array.isArray(g.achievements) ? g.achievements.filter((a) => typeof a === 'string') : [],
        playedGames: g.playedGames && typeof g.playedGames === 'object' ? g.playedGames : {},
        recent: Array.isArray(g.recent) ? g.recent.slice(0, 8) : [],
      },
      system,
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
   UI preferences: glass strength, motion speed, scale, brightness, fullscreen
   ========================================================================== */
const rootEl = document.documentElement;
let glassLevel = state.ui.glass;

function applyUiPrefs() {
  const ui = state.ui;
  window.__hzScaleMult = ui.scale;
  updateUiScale();
  rootEl.style.setProperty('--glass-strength', String(ui.glass));
  rootEl.style.setProperty('--motion', String(ui.motion));
  applyBrightnessVars();
  app.dataset.dnd = ui.dnd ? 'true' : 'false';
  app.dataset.mute = ui.mute ? 'true' : 'false';
  app.dataset.wifi = ui.wifi ? 'on' : 'off';
  if (network) app.dataset.online = network.isConnected() ? 'true' : 'false';
  if (sound) sound.volume = Math.max(0, ui.volume);
}

/* Auto brightness: the camera light sensor drives a gentle multiplier on top of
   the Brightness setting. A dark room lowers the screen, a bright room keeps it at 100%. */
let ambientFactor = 1;
function applyBrightnessVars() {
  const base = state.ui.brightness;
  const factor = state.ui.autoBrightness ? ambientFactor : 1;
  const eff = Math.min(1, Math.max(0.22, base * factor));
  rootEl.style.setProperty('--ui-brightness', eff.toFixed(3));
  rootEl.style.setProperty('--ui-dim', Math.max(0, (1 - eff) * 0.72).toFixed(3));
}
function handleAmbientLight(info) {
  const luma = Number(info && info.luma);
  if (!Number.isFinite(luma)) return;
  const t = clamp01((luma - 18) / 170);
  const smooth = t * t * (3 - 2 * t);
  const target = 0.6 + 0.4 * smooth;
  ambientFactor += (target - ambientFactor) * 0.3;
  if (state.ui.autoBrightness) applyBrightnessVars();
}

function setUiPref(key, value) {
  const ui = state.ui;
  if (key === 'owner' || key === 'deviceName' || key === 'wifiName') {
    ui[key] = String(value || '').trim().slice(0, 40) || DEFAULT_UI[key];
  } else if (key === 'wifi' || key === 'dnd' || key === 'mute' || key === 'fullscreen' || key === 'nightMode' || key === 'autoBrightness') {
    ui[key] = !!value;
  } else if (['motion', 'glass', 'scale', 'brightness', 'volume', 'alarmVolume'].includes(key)) {
    const v = Number(value);
    if (Number.isFinite(v)) ui[key] = Math.min(2, Math.max(0, v));
    if (key === 'brightness') ui.brightness = Math.min(1, Math.max(0.25, ui.brightness));
    if (key === 'scale') ui.scale = Math.min(1.4, Math.max(0.8, ui.scale));
    if (key === 'motion') ui.motion = Math.min(1.6, Math.max(0.4, ui.motion));
  }
  persist();
  if (key === 'autoBrightness') {
    if (!ui.autoBrightness) ambientFactor = 1;
    if (night) {
      night.setLightSensing(!!ui.autoBrightness);
      if (ui.autoBrightness && night.cameraState === 'idle' && !night.wasCameraDenied()) night.enableCamera().catch(() => {});
    }
  }
  applyUiPrefs();
  if (key === 'fullscreen') {
    if (ui.fullscreen) requestAppFullscreen();
    else exitAppFullscreen();
  }
  if (key === 'nightMode') refreshTheme();
  if (key === 'wifi' && network) handleNetworkChange(network.notify(), 'wifi');
  if (key === 'scale' || key === 'glass' || key === 'motion' || key === 'mute' || key === 'dnd' || key === 'nightMode' || key === 'wifi') renderIsland();
  if (['brightness', 'volume', 'alarmVolume', 'glass', 'motion', 'scale'].includes(key)) syncUiControls(key);
  if (key === 'wifi' && isControlOpen()) syncControlCenter();
}

/* When Wi-Fi or real connectivity changes, every online surface updates in place. */
function handleNetworkChange(info, source) {
  if (!info) return;
  app.dataset.wifi = info.enabled ? 'on' : 'off';
  app.dataset.online = info.connected ? 'true' : 'false';
  const weatherFace = controllers.get('weather');
  const newsFace = controllers.get('news');
  if (weatherFace) { if (!info.connected) weather.load().catch(() => {}); weatherFace.refresh?.(); }
  if (newsFace) { if (!info.connected) news.load().catch(() => {}); newsFace.refresh?.(); }
  if (info.connected && source !== 'init') {
    weather.load({ force: true }).catch(() => {});
    news.load({ force: true }).catch(() => {});
  }
  if (activeApp === 'news' && typeof window.__nfNetChange === 'function') window.__nfNetChange();
  else if (activeApp === 'weather' || activeApp === 'news' || activeApp === 'settings') appController?.refresh?.();
  if (isLaunchpadOpen()) renderLaunchpadNotifications();
  if (isControlOpen()) syncControlCenter();
  renderIsland();
}

/** Keep every slider and readout in sync with the current UI settings. */
function syncUiControls(skipKey = '') {
  const values = { brightness: state.ui.brightness, volume: state.ui.volume, alarmVolume: state.ui.alarmVolume, glass: state.ui.glass, motion: state.ui.motion, scale: state.ui.scale };
  document.querySelectorAll('.m3s[data-key]').forEach((el) => {
    const key = el.dataset.key;
    if (!(key in values) || key === skipKey) return;
    if (el.classList.contains('is-dragging')) return;
    const v = values[key];
    const min = Number(el.dataset.min);
    const max = Number(el.dataset.max);
    const step = Number(el.dataset.step);
    const snapped = step > 0 ? min + Math.round((v - min) / step) * step : v;
    const clamped = Math.min(max, Math.max(min, snapped));
    const ratio = (clamped - min) / Math.max(0.0001, max - min);
    el.dataset.value = String(clamped);
    el.style.setProperty('--v', ratio.toFixed(4));
    el.setAttribute('aria-valuenow', String(clamped));
    const scope = el.closest('.cust-subcard, .cc-slider-row') || el.parentElement;
    if (scope) scope.querySelectorAll(`[data-m3s-out="${key}"]`).forEach((out) => {
      out.textContent = el.dataset.format === 'speed' ? `${clamped.toFixed(2)}×` : `${Math.round(clamped * 100)}%`;
    });
  });
}

/* ==========================================================================
   Services
   ========================================================================== */
const theme = new ThemeEngine(document.documentElement);
let rotation = null;
let sensors = null;
let night = null;

const network = new NetworkService({
  isWifiEnabled: () => !!state.ui.wifi,
  onChange: (info, source) => handleNetworkChange(info, source),
});
const weather = new WeatherService({ canNetwork: () => network.isConnected() });
const news = new NewsService({ canNetwork: () => network.isConnected() });
const sound = new MusicEngine();
const sfx = new SoundFX({ getSettings: () => state });

function setSound(key, value) {
  if (ALERT_KINDS.includes(key)) state.sounds[key] = pickAlertName(value, DEFAULT_SOUNDS[key]);
  else if (RING_KINDS.includes(key)) state.sounds[key] = pickRingtoneName(value, DEFAULT_SOUNDS[key]);
  else if (key === 'keyboard') state.sounds.keyboard = !!value;
  else return;
  persist();
  if (activeApp === 'settings' && appController?.refresh) appController.refresh();
}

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
    if (rotation && stackType(rotation.currentId) === 'photo' && meta.reason !== 'init') {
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
  setUiPref: (key, value) => setUiPref(key, value),
  refreshData: () => refreshAllData(),
  clearCaches: () => clearAppCaches(),
  notify: (appId, title, body, opts) => pushNotification(appId, title, body, opts),
  networkInfo: () => network.getInfo(),
  isNetworkConnected: () => network.isConnected(),
  updateInfo: () => updateInfo(),
  installUpdate: () => startSystemUpdate(),
  showReturnPrompt: () => openReturnPrompt(),
  openClock: (tab = 'alarms') => openApp('clock', null, { tab }),
  setSound: (key, value) => setSound(key, value),
  previewSound: (key, name) => sfx.preview(key, name),
  startRing: (kind = 'alarm') => sfx.startRing(kind),
  stopRing: () => sfx.stopRing(),
  timersChanged: () => { syncPrimaryTimer(); persist(); tickTimers(); renderIsland(); },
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
  network,
  host,
  get rotation() { return rotation; },
  get night() { return night; },
  get sensors() { return sensors; },
  isRotationPaused: () => !!((rotation && (rotation.paused || rotation.locked)) || overlayOpen()),
};

const controllers = new Map();
for (const def of FACE_DEFS) {
  const firstStack = state.stacks.find((s) => s.type === def.id);
  const controller = mountFace(def.id, { ...ctx, variant: normalizeVariant(def.id, firstStack?.variant ?? defaultVariantFor(def.id)) });
  controller.el.setAttribute('aria-hidden', 'true');
  viewport.appendChild(controller.el);
  controllers.set(def.id, controller);
}

let appOptionsData = {};
const appCtx = {
  state,
  theme,
  weather,
  photos,
  sound,
  news,
  network,
  host,
  get appOptions() { return appOptionsData; },
  get rotation() { return rotation; },
  get night() { return night; },
  get sensors() { return sensors; },
};

/* ==========================================================================
   Overlay / face helpers
   ========================================================================== */
function overlayOpen() {
  return isManagerOpen() || isLaunchpadOpen() || activeApp !== null || musicOpen() || frameOpen() || isEditorOpen() || isControlOpen() || returnPromptOpen() || returnClosedOpen()
    || !!(updateSplashEl && updateSplashEl.classList.contains('is-open')) || !!(updateProgressEl && updateProgressEl.classList.contains('is-open'));
}
function returnPromptOpen() { return app.dataset.return === 'prompt'; }
function returnClosedOpen() { return app.dataset.return === 'closed'; }
function isEditorOpen() { return app.dataset.editor === 'open'; }
function isControlOpen() { return app.dataset.control === 'open'; }
function isManagerOpen() { return app.dataset.manager === 'open'; }
function isLaunchpadOpen() { return app.dataset.launchpad === 'open'; }
function musicOpen() { return app.dataset.music === 'open'; }
function frameOpen() { return app.dataset.frame === 'open'; }

function enabledIds() {
  return state.stacks.map((s) => s.id);
}
function stackById(id) {
  return state.stacks.find((s) => s.id === id) || null;
}
function stackType(id = currentFace) {
  return stackById(id)?.type || (FACE_ORDER.includes(id) ? id : 'home');
}
function stackTitle(stack) {
  if (!stack) return 'Stack';
  return stack.title || FACE_TITLES[stack.type] || 'Stack';
}
function currentStack() {
  return stackById(currentFace) || state.stacks[0] || null;
}
function rotationFaceDefs() {
  return state.stacks.map((s) => ({ id: s.id, label: stackTitle(s), title: stackTitle(s) }));
}
function nextStackId(type) {
  let n = 1;
  while (stackById(`${type}-${n}`)) n += 1;
  return `${type}-${n}`;
}

function effectiveThemeName() {
  if (night && night.active) return 'Night mode';
  if (state.ui.nightMode) return 'Night mode';
  if (state.theme.preset === 'oled') return 'OLED Night Dim';
  if (theme.current && theme.current.mode === 'photo') return 'Photo-extracted palette';
  return THEME_PRESETS[state.theme.preset]?.name || 'Sage & Moss';
}

function refreshTheme() {
  const t = state.theme;
  const nightOn = !!(night && night.active) || !!state.ui.nightMode;
  const oledPreset = t.preset === 'oled';
  app.dataset.nightDim = nightOn || oledPreset ? 'true' : 'false';
  if (nightOn || oledPreset) {
    theme.applyPreset('oled', 'dark');
    app.dataset.photoTheme = 'false';
    return;
  }
  const scheme = t.scheme === 'light' ? 'light' : 'dark';
  const activeType = rotation ? stackType(rotation.currentId) : 'home';
  const snap = photos.snapshot();
  const usePhoto = (t.dynamic || activeType === 'photo') && snap && snap.current;
  if (usePhoto) {
    theme.applyFromImage(snap.current.src, { preset: t.preset, scheme }).then((seeds) => {
      app.dataset.photoTheme = seeds && !(night && night.active) && !state.ui.nightMode ? 'true' : 'false';
    });
  } else {
    app.dataset.photoTheme = 'false';
    theme.applyPreset(t.preset, scheme);
  }
}

function setFaceVariant(faceId, variantId) {
  // A stack id changes one stack; a type id changes every copy of that type.
  const byId = stackById(faceId);
  let targets = byId ? [byId] : state.stacks.filter((s) => s.type === faceId);
  if (!targets.length) {
    const cur = currentStack();
    if (cur) targets = [cur];
  }
  if (!targets.length) return;
  const type = targets[0].type;
  const v = normalizeVariant(type, variantId);
  targets.forEach((t) => { t.variant = v; });
  persist();
  if (currentStack()?.type === type) controllers.get(type)?.setVariant?.(v);
  if (activeApp === 'customizer' || activeApp === 'settings') appController?.refresh?.();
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
  if (!rotation || stackType(rotation.currentId) !== 'photo' || frameOpen()) return;
  const { intervalMs } = photoTiming();
  photoTimer = window.setInterval(() => {
    if (!rotation || stackType(rotation.currentId) !== 'photo' || frameOpen()) return;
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
  if (stackType(faceId) === 'photo') return photoTiming().slotMs;
  return state.rotationDuration * 1000;
}

/* ==========================================================================
   Face activation
   ========================================================================== */
function applyFace(id, { source = 'init', force = false } = {}) {
  const stack = stackById(id) || state.stacks[0];
  if (!stack) return;
  const type = stack.type;
  if (!controllers.has(type)) return;
  if (currentFace === stack.id && !force) {
    controllers.get(type).setVariant?.(stack.variant);
    refreshTheme();
    return;
  }
  const prevType = stackType(currentFace);
  controllers.forEach((controller, typeId) => {
    const isActive = typeId === type;
    const wasActive = controller.el.classList.contains('is-active');
    controller.el.classList.toggle('is-active', isActive);
    controller.el.setAttribute('aria-hidden', isActive ? 'false' : 'true');
    if (wasActive && !isActive) controller.setActive(false);
    else if (typeId === prevType && !force && isActive) controller.setActive(false);
    if (isActive) { controller.setVariant?.(stack.variant); controller.setActive(true); }
  });
  currentFace = stack.id;
  state.activeStack = stack.id;
  persist();
  app.dataset.face = type;
  document.title = `${stackTitle(stack)} · HorizonOS`;

  if (type === 'photo' && !['init', 'upload'].includes(source)) {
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
let islandFrame = 0;

function setIslandBox(w, h) {
  islandEl.style.width = `${Math.max(1, Math.round(w))}px`;
  islandEl.style.height = `${Math.max(1, Math.round(h))}px`;
}

function syncDock(showPinned = false) {
  const nightHidden = night && night.active && !night.awake;
  const pinned = isLaunchpadOpen() || (showPinned && !overlayOpen() && !nightHidden && !(rotation && rotation.locked));
  appDock.classList.toggle('is-visible', !!pinned);
}

function revealChrome(ms = CHROME_IDLE_MS) {
  if (night && night.active && !night.awake) return;
  window.clearTimeout(chromeTimer);
  if (rotation && rotation.locked) {
    dockEl.classList.remove('is-visible');
    appDock.classList.remove('is-visible');
    chromeTimer = window.setTimeout(() => hideChrome(), ms);
    return;
  }
  dockEl.classList.add('is-visible');
  // The pinned-app dock stays out of full-screen overlays (it would cover the Stack Switcher controls).
  if (isLaunchpadOpen() || !overlayOpen()) appDock.classList.add('is-visible');
  chromeTimer = window.setTimeout(() => hideChrome(), ms);
}

function hideChrome() {
  window.clearTimeout(chromeTimer);
  chromeTimer = 0;
  dockEl.classList.remove('is-visible');
  if (!isLaunchpadOpen()) appDock.classList.remove('is-visible');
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
  const st = sound.getState();
  // The music activity only exists while audio is actually playing.
  return !!(st.playing && st.track && !musicOpen());
}

function nextAlarmInfo() {
  const now = new Date();
  let best = null;
  for (const a of state.alarms || []) {
    if (!a.enabled) continue;
    const recent = Number(a.createdAt) || 0;
    // A snoozed alarm counts from its snooze time.
    if (Number(a.snoozeUntil) > now.getTime()) {
      const when = new Date(Number(a.snoozeUntil));
      if (!best || when.getTime() < best.when.getTime() || (when.getTime() === best.when.getTime() && recent > best.recent)) best = { alarm: a, when, recent };
      continue;
    }
    const [h, m] = a.time.split(':').map(Number);
    for (let add = 0; add <= 7; add++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + add, h, m, 0, 0);
      if (d.getTime() <= now.getTime() + 1000) continue;
      if (Array.isArray(a.days) && a.days.length && !a.days.includes(d.getDay())) continue;
      const recent = Number(a.createdAt) || 0;
      // Closest alarm wins; if two alarms fire at the same time, the newest one shows.
      if (!best || d.getTime() < best.when.getTime() || (d.getTime() === best.when.getTime() && recent > best.recent)) {
        best = { alarm: a, when: d, recent };
      }
      break;
    }
  }
  return best;
}

/** Running timers, the one closest to finishing first. */
function runningTimers() {
  return (state.timers || []).filter((t) => t && t.running && Number(t.endsAt) > 0).sort((a, b) => a.endsAt - b.endsAt);
}

function nextEndingTimer() {
  return runningTimers()[0] || null;
}

/** Mirror the nearest timer into state.timer for older stack previews. */
function syncPrimaryTimer() {
  if (!Array.isArray(state.timers)) state.timers = [];
  const running = runningTimers();
  const paused = state.timers.find((t) => t && !t.running && !t.done && Number(t.remainingMs) > 0);
  const src = running[0] || paused || null;
  state.timer = src ? {
    endsAt: src.running ? src.endsAt : 0,
    remainingMs: src.running ? Math.max(0, src.endsAt - Date.now()) : Math.max(0, Number(src.remainingMs) || 0),
    running: !!src.running,
    totalMs: Number(src.totalMs) || 0,
    label: src.label || 'Timer',
  } : { endsAt: 0, remainingMs: 0, running: false, totalMs: 0, label: 'Timer' };
}

function todayIso(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Next live activity for the island and Control Center: timer, alarm, event, reminder. */
function getLiveActivity() {
  const now = Date.now();
  const timer = nextEndingTimer();
  if (timer) {
    const left = Math.max(0, Math.ceil((timer.endsAt - now) / 1000));
    return { kind: 'timer', id: timer.id, icon: 'timer', title: timer.label || 'Timer', sub: formatClock(left) };
  }
  const alarm = nextAlarmInfo();
  if (alarm && alarm.when.getTime() - now < 18 * 3600 * 1000) {
    const h = alarm.when.getHours() % 12 || 12;
    return { kind: 'alarm', id: alarm.alarm.id, icon: 'alarm', title: alarm.alarm.label || 'Alarm', sub: `${h}:${pad2(alarm.when.getMinutes())} ${alarm.when.getHours() >= 12 ? 'PM' : 'AM'}` };
  }
  const d = new Date();
  const iso = todayIso(d);
  const nowMin = d.getHours() * 60 + d.getMinutes();
  const events = (state.calendar?.events || []).filter((e) => e.date === iso && e.time).sort((a, b) => a.time.localeCompare(b.time));
  const nextEv = events.find((e) => { const [h, m] = e.time.split(':').map(Number); return h * 60 + m >= nowMin; });
  if (nextEv) {
    const [h, m] = nextEv.time.split(':').map(Number);
    const diff = h * 60 + m - nowMin;
    return { kind: 'event', id: nextEv.id, icon: 'calendar', title: nextEv.title, sub: diff <= 90 ? `in ${diff < 1 ? '1 min' : diff + ' min'}` : `${h % 12 || 12}:${pad2(m)} ${h >= 12 ? 'PM' : 'AM'}` };
  }
  const rem = (state.reminders || []).find((r) => !r.done);
  if (rem) return { kind: 'reminder', id: rem.id, icon: 'bell', title: rem.text, sub: 'Reminder' };
  return null;
}

/** Status chips shown first (far left) on the island: mute, DND, night. */
function islandStatusList() {
  const list = [];
  if (state.ui.mute) list.push({ id: 'mute', label: 'Microphone muted' });
  if (state.ui.dnd) list.push({ id: 'dnd', label: 'Do Not Disturb' });
  if ((night && night.active) || state.ui.nightMode) list.push({ id: 'night', label: 'Night mode' });
  return list;
}

function launchpadShowing() {
  return isLaunchpadOpen() || app.dataset.launchpad === 'closing';
}

/** The island shows everywhere except the Launchpad, Picture Frame, ringing alarm, and timer final countdown. */
function activeIslandViews() {
  if (timerFinal.active || alarmState.active) return [];
  if (launchpadShowing() || frameOpen()) return [];
  if (night && night.active && !night.awake) return [];
  const parts = [];
  if (islandStatusList().length) parts.push('status');
  if (islandMusicVisible()) parts.push('music');
  if (getLiveActivity()) parts.push('live');
  // Stack-lock prompt views belong to the face layer only, not to apps or overlays.
  if (islandLogical !== 'hidden' && !overlayOpen()) parts.push(islandLogical);
  // Fallback clock pill so the island is present everywhere else.
  if (!parts.length) parts.push('idle');
  return parts;
}

function islandClockLabel(now = new Date()) {
  return `${now.getHours() % 12 || 12}:${pad2(now.getMinutes())} ${now.getHours() >= 12 ? 'PM' : 'AM'}`;
}

function renderIsland() {
  const parts = activeIslandViews();
  const view = parts.length ? parts.join('+') : 'hidden';
  const wasVisible = islandEl.classList.contains('is-visible');
  const visible = parts.length > 0;
  const prevView = islandEl.dataset.mode;
  islandEl.dataset.mode = view;
  islandEl.setAttribute('aria-hidden', visible ? 'false' : 'true');

  const live = parts.includes('live') ? getLiveActivity() : null;
  if (live) {
    if (islandLiveTitle.textContent !== live.title) islandLiveTitle.textContent = live.title;
    if (islandLiveSub.textContent !== live.sub) islandLiveSub.textContent = live.sub;
    const key = `${live.kind}:${live.icon}`;
    if (islandLiveBadge.dataset.kind !== key) {
      islandLiveBadge.dataset.kind = key;
      islandLiveBadge.innerHTML = icon(live.icon, 15, 2);
    }
  }

  if (parts.includes('idle') && islandIdleTime.textContent !== islandClockLabel()) islandIdleTime.textContent = islandClockLabel();

  Object.entries(islandViews).forEach(([name, el]) => {
    if (!el) return;
    const on = parts.includes(name);
    el.classList.toggle('is-current', on);
    el.setAttribute('aria-hidden', on ? 'false' : 'true');
    const interactive = name === 'music' || name === 'live' || name === 'locked' || name === 'lockonly' || name === 'unlock';
    el.tabIndex = on && interactive ? 0 : -1;
    el.classList.remove('is-divided');
  });

  islandUnlockBtn.classList.toggle('is-visible', parts.includes('unlock'));
  const musicOn = parts.includes('music');
  const st = sound.getState();
  islandEl.classList.toggle('is-music-playing', !!(musicOn && st.playing && !st.muted));
  syncVizLoop();
  islandEl.classList.toggle('is-composite', parts.length > 1);
  if (musicOn) islandMusicBtn.setAttribute('aria-label', `Now playing: ${st.track?.title || 'Music'}. Open quick player`);

  const stack = currentStack();
  const type = stackType(currentFace);
  const title = stack ? stackTitle(stack) : 'Stack';
  if (islandFaceName.textContent !== title) islandFaceName.textContent = title;
  if (islandLockedLabel.textContent !== title) islandLockedLabel.textContent = title;
  if (islandUnlockLabel.textContent !== title) islandUnlockLabel.textContent = title;
  const meta = FACE_META[type] || FACE_META.home;
  const glyphKey = `${type}`;
  if (islandFaceGlyph.dataset.face !== glyphKey) {
    islandFaceGlyph.dataset.face = glyphKey;
    islandFaceGlyph.innerHTML = icon(meta.icon, 15, 2);
  }

  // Status chips always sit first (far left): mute, DND, night.
  const statuses = parts.includes('status') ? islandStatusList() : [];
  const statusKey = statuses.map((s) => s.id).join(',');
  if (islandStatus.dataset.key !== statusKey) {
    islandStatus.dataset.key = statusKey;
    islandStatus.innerHTML = statuses.map((s) => `<span class="island-stat island-stat--${s.id}" role="img" aria-label="${s.label}" title="${s.label}">${icon(s.id === 'mute' ? 'micOff' : 'moon', 15, 2.1)}</span>`).join('');
  }

  islandEl.style.setProperty('--island-gap', `${Math.round(16 * uiScale)}px`);
  parts.forEach((p, i) => { if (i > 0) islandViews[p].classList.add('is-divided'); });

  // The pill is always 44 × uiScale tall, so it never gets thin mid-morph.
  const unit = Math.max(1, Math.round(44 * uiScale));
  const measure = () => Math.max(1, Math.round(islandInner.scrollWidth || islandInner.getBoundingClientRect().width));
  window.cancelAnimationFrame(islandFrame);
  if (visible) {
    const w = measure();
    rootEl.style.setProperty('--island-space', `${Math.round(Math.max(w, unit) + 14 * uiScale)}px`);
    rootEl.style.setProperty('--island-top', `${Math.round(52 * uiScale)}px`);
    if (!wasVisible) {
      setIslandBox(unit, unit);
      islandEl.classList.add('is-visible');
      islandFrame = window.requestAnimationFrame(() => {
        islandFrame = window.requestAnimationFrame(() => {
          if (activeIslandViews().join('+') !== view) return;
          setIslandBox(measure(), unit);
        });
      });
    } else {
      setIslandBox(w, unit);
    }
  } else {
    rootEl.style.setProperty('--island-space', '0px');
    rootEl.style.setProperty('--island-top', '0px');
    const fromPill = !!prevView && prevView !== 'hidden';
    islandEl.classList.toggle('is-hiding-from-pill', fromPill);
    islandEl.classList.remove('is-visible');
    setIslandBox(unit, unit);
  }
}

/* ==========================================================================
   Timer final countdown: the last 10 seconds take over from the island
   ========================================================================== */
const timerFinal = { active: false, ringing: false, id: null, label: '' };

function setTimerFinalVisible(show) {
  app.dataset.timerFinal = show ? 'true' : 'false';
  timerFinalEl.setAttribute('aria-hidden', show ? 'false' : 'true');
  timerScrim.setAttribute('aria-hidden', show ? 'false' : 'true');
}

function updateTimerFinal(remainMs) {
  const rem = Math.max(0, remainMs);
  const text = String(Math.max(0, Math.ceil(rem / 1000)));
  if (timerFinalCount.textContent !== text) timerFinalCount.textContent = text;
  const prog = clamp01(rem / 10000);
  timerFinalArc.style.strokeDashoffset = (326.73 * (1 - prog)).toFixed(2);
}

function showTimerFinal(timer, remainMs) {
  const first = !timerFinal.active;
  timerFinal.active = true;
  timerFinal.ringing = false;
  timerFinal.id = timer.id;
  timerFinal.label = timer.label || 'Timer';
  timerFinalStop.hidden = true;
  timerFinalNote.textContent = 'seconds left';
  timerFinalEl.classList.remove('is-ringing');
  timerFinalLabel.textContent = timerFinal.label;
  setTimerFinalVisible(true);
  updateTimerFinal(remainMs);
  if (first) {
    try {
      timerFinalEl.animate([
        { transform: 'scale(0.2)', opacity: 0.35 },
        { transform: 'scale(1.03)', opacity: 1, offset: 0.72 },
        { transform: 'scale(1)', opacity: 1 },
      ], { duration: 620, easing: 'cubic-bezier(0.05, 0.7, 0.1, 1)' });
    } catch (_) { /* no WAAPI */ }
    renderIsland();
  }
}

function exitTimerFinal() {
  if (!timerFinal.active) return;
  timerFinal.active = false;
  timerFinal.ringing = false;
  timerFinal.id = null;
  timerFinalEl.classList.remove('is-ringing');
  setTimerFinalVisible(false);
  renderIsland();
}

function finishTimer(t) {
  t.running = false;
  t.endsAt = 0;
  t.remainingMs = 0;
  t.done = true;
  syncPrimaryTimer();
  persist();
  if (isControlOpen()) syncControlCenter();
  pushNotification('clock', 'Timer', `${t.label || 'Timer'} finished`, { silent: true });
  timerFinal.active = true;
  timerFinal.ringing = true;
  timerFinal.id = t.id;
  timerFinal.label = t.label || 'Timer';
  timerFinalLabel.textContent = timerFinal.label;
  timerFinalCount.textContent = '0';
  timerFinalArc.style.strokeDashoffset = '326.73';
  timerFinalNote.textContent = 'Time is up';
  timerFinalStop.hidden = false;
  timerFinalEl.classList.add('is-ringing');
  setTimerFinalVisible(true);
  sfx.startRing('timer');
  renderIsland();
  if (activeApp === 'clock') appController?.refresh?.();
}

function stopTimerFinal() {
  sfx.stopRing();
  timerFinalEl.classList.remove('is-ringing');
  timerFinal.ringing = false;
  state.timers = state.timers.filter((t) => !t.done);
  syncPrimaryTimer();
  persist();
  exitTimerFinal();
  if (activeApp === 'clock') appController?.refresh?.();
}

function tickTimers() {
  const now = Date.now();
  const running = runningTimers();
  for (const t of running) {
    if (t.endsAt <= now) { finishTimer(t); return; }
  }
  const near = running[0];
  if (!near) {
    if (timerFinal.active && !timerFinal.ringing) exitTimerFinal();
    return;
  }
  const rem = near.endsAt - now;
  if (rem <= 10000) {
    if (!timerFinal.active || timerFinal.id !== near.id) showTimerFinal(near, rem);
    else if (!timerFinal.ringing) updateTimerFinal(rem);
  } else if (timerFinal.active && !timerFinal.ringing) {
    exitTimerFinal();
  }
}

timerFinalStop.addEventListener('click', (event) => { event.stopPropagation(); stopTimerFinal(); });
timerScrim.addEventListener('click', () => { if (timerFinal.active) stopTimerFinal(); });

/* ==========================================================================
   Global alarm engine: alarms fire on time from anywhere in the OS, with no
   countdown and no need to open the Clock app. Opening Clock never stops it.
   ========================================================================== */
const ALARM_SNOOZE_MS = 5 * 60 * 1000;
const alarmState = { active: false, id: null, label: '', time: '' };

function formatAlarmClock(hhmm) {
  const m = /^(\d{2}):(\d{2})$/.exec(String(hhmm || ''));
  if (!m) return String(hhmm || '');
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h >= 12 ? 'PM' : 'AM'}`;
}

function showAlarmRing() {
  alarmRingTime.textContent = formatAlarmClock(alarmState.time);
  alarmRingLabel.textContent = alarmState.label || 'Alarm';
  app.dataset.alarm = 'true';
  alarmRingEl.classList.add('is-ringing');
  alarmRingEl.setAttribute('aria-hidden', 'false');
  alarmScrim.setAttribute('aria-hidden', 'false');
  window.clearTimeout(chromeTimer);
  chromeTimer = 0;
  dockEl.classList.remove('is-visible');
  if (!isLaunchpadOpen()) appDock.classList.remove('is-visible');
}

function hideAlarmRing() {
  app.dataset.alarm = 'false';
  alarmRingEl.classList.remove('is-ringing');
  alarmRingEl.setAttribute('aria-hidden', 'true');
  alarmScrim.setAttribute('aria-hidden', 'true');
}

function fireAlarm(alarm) {
  if (!alarm || alarmState.active || timerFinal.ringing) return;
  alarmState.active = true;
  alarmState.id = alarm.id;
  alarmState.label = alarm.label || 'Alarm';
  alarmState.time = alarm.time;
  const now = new Date();
  alarm.lastFired = `${now.toDateString()} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  alarm.snoozeUntil = 0;
  // A one-time alarm turns itself off after it rings; repeating alarms stay on.
  const oneShot = !Array.isArray(alarm.days) || alarm.days.length === 0;
  if (oneShot) alarm.enabled = false;
  persist();
  sfx.startRing('alarm');
  pushNotification('clock', 'Alarm', `${alarm.label || 'Alarm'} · ${formatAlarmClock(alarm.time)}`, { silent: true });
  showAlarmRing();
  renderIsland();
  if (activeApp === 'clock') appController?.refresh?.();
}

function stopAlarmRing() {
  if (!alarmState.active) return;
  sfx.stopRing();
  alarmState.active = false;
  alarmState.id = null;
  hideAlarmRing();
  renderIsland();
  if (activeApp === 'clock') appController?.refresh?.();
}

function snoozeAlarmRing() {
  if (!alarmState.active) return;
  const alarm = (state.alarms || []).find((a) => a.id === alarmState.id);
  if (alarm) {
    alarm.enabled = true;
    alarm.snoozeUntil = Date.now() + ALARM_SNOOZE_MS;
  }
  persist();
  stopAlarmRing();
}

function checkAlarmDue() {
  if (alarmState.active || timerFinal.ringing) return;
  const now = new Date();
  const nowMs = now.getTime();
  const hhmm = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  const stamp = `${now.toDateString()} ${hhmm}`;
  for (const a of state.alarms || []) {
    if (!a || !a.enabled) continue;
    if (Number(a.snoozeUntil) > 0 && nowMs >= Number(a.snoozeUntil)) { fireAlarm(a); return; }
    if (a.time !== hhmm) continue;
    if (Array.isArray(a.days) && a.days.length && !a.days.includes(now.getDay())) continue;
    if (a.lastFired === stamp) continue;
    fireAlarm(a);
    return;
  }
}

if (alarmRingBell) alarmRingBell.innerHTML = icon('bell', 36, 1.9);
alarmStopBtn.addEventListener('click', (event) => { event.stopPropagation(); stopAlarmRing(); });
alarmSnoozeBtn.addEventListener('click', (event) => { event.stopPropagation(); snoozeAlarmRing(); });
alarmScrim.addEventListener('click', (event) => { event.stopPropagation(); });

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
  appDock.classList.remove('is-visible');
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
  initialFace: state.activeStack || enabledIds()[0] || state.stacks[0]?.id || 'home',
  dockEl,
  getDurationMs: (id) => effectiveDurationMs(id),
  onChange: (id, meta) => applyFace(id, meta),
  onStateChange: () => {},
  onLongPress: () => openManager(),
  onLaunchpad: null,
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

let lastAppActivityAt = 0;
const APP_IDLE_CLOSE_MS = 30000;

function handleUserActivity(source) {
  lastAppActivityAt = performance.now();
  if (state.ui.fullscreen) requestAppFullscreen();
  if (night && night.active) night.wake(source === 'key' ? 'key' : 'touch');
  if (!cameraAutoTried && night && night.cameraState === 'idle' && (state.night.mode === 'auto' || state.ui.autoBrightness) && source === 'pointer' && !night.wasCameraDenied()) {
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
islandLive.addEventListener('click', (event) => {
  event.stopPropagation();
  const live = getLiveActivity();
  if (!live) return;
  if (live.kind === 'timer') openApp('clock', null, { tab: 'timer' });
  else if (live.kind === 'alarm') openApp('clock', null, { tab: 'alarms' });
  else if (live.kind === 'event') openApp('calendar', null);
  else openApp('reminders', null);
});

/* ==========================================================================
   Music full-screen player (expanded Dynamic Island)
   ========================================================================== */
let musicLibOpen = false;
let musicDragging = false;

function renderMusicLibrary() {
  const tracks = sound.tracks;
  musicLibrary.innerHTML = `
    <div class="music-lib__head">
      <div><strong>Your music</strong><small>${tracks.length} track${tracks.length === 1 ? '' : 's'} · saved on this device</small></div>
      <button class="music-lib__add ripple-host" type="button" data-music-upload>${icon('plus', 15, 2.4)} Add audio</button>
    </div>
    ${tracks.length ? `<div class="music-lib__list">${tracks.map((track, i) => `
      <div class="music-track-row${i === sound.index ? ' is-current' : ''}" role="button" tabindex="0" data-track-index="${i}" aria-pressed="${i === sound.index ? 'true' : 'false'}">
        <img src="${escapeHTML(track.cover)}" alt="" loading="lazy" decoding="async">
        <span class="music-track-row__text"><strong>${escapeHTML(track.title)}</strong><small>${escapeHTML(track.artist)}</small></span>
        <span class="music-track-row__dur">${track.duration ? formatClock(track.duration) : '—'}</span>
        <button class="music-track-row__x ripple-host" type="button" data-track-del="${escapeHTML(track.id)}" aria-label="Remove ${escapeHTML(track.title)}">${icon('close', 13, 2.4)}</button>
      </div>`).join('')}</div>` : `<div class="music-lib__empty">${icon('music', 30, 1.6)}<strong>No music yet</strong><small>Add MP3, WAV, FLAC, M4A, OGG, OPUS, AAC or any other audio file from your device.</small></div>`}`;
}

function toggleMusicLibrary(open) {
  musicLibOpen = !!open;
  if (musicLibOpen) renderMusicLibrary();
  musicLibrary.classList.toggle('is-open', musicLibOpen);
  musicLibrary.setAttribute('aria-hidden', musicLibOpen ? 'false' : 'true');
  musicLibraryBtn.classList.toggle('is-active', musicLibOpen);
}

function renderMusicProgress(st) {
  const ratio = clamp01(st.ratio || 0);
  musicFill.style.transform = `scaleX(${ratio.toFixed(4)})`;
  musicKnob.style.left = `${(ratio * 100).toFixed(2)}%`;
  musicElapsed.textContent = formatClock(st.position || 0);
  musicRemaining.textContent = `-${formatClock(Math.max(0, (st.duration || 0) - (st.position || 0)))}`;
  musicSlider.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
  musicSlider.setAttribute('aria-valuetext', `${formatClock(st.position || 0)} of ${formatClock(st.duration || 0)}`);
}

function renderMusic(st) {
  const track = st.track;
  const playing = !!st.playing;
  musicEl.classList.toggle('is-empty', !track);
  musicEl.classList.toggle('is-playing', playing);
  musicEl.classList.toggle('is-muted', !!st.muted);
  if (track) {
    musicEl.style.setProperty('--music-art', track.art);
    if (musicCover.getAttribute('src') !== track.cover) {
      musicCover.src = track.cover;
      musicBgImg.src = track.cover;
    }
    musicCover.alt = `${track.title} cover art`;
    musicTitle.textContent = track.title;
    musicArtist.textContent = track.artist;
  } else {
    musicCover.removeAttribute('src');
    musicBgImg.removeAttribute('src');
    musicTitle.textContent = 'Nothing playing';
    musicArtist.textContent = st.error || 'Add a song from your device to start listening.';
  }
  musicPlayBtn.innerHTML = icon(playing ? 'pause' : 'play', 44);
  musicPlayBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  musicPlayBtn.disabled = !track && !st.tracks.length;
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
  // Capture the island pill so the quick player grows out of it.
  const r = islandEl.classList.contains('is-visible') ? islandEl.getBoundingClientRect() : null;
  if (r && r.width > 0) {
    musicEl.style.setProperty('--music-from-x', `${r.left.toFixed(1)}px`);
    musicEl.style.setProperty('--music-from-y', `${r.top.toFixed(1)}px`);
    musicEl.style.setProperty('--music-from-w', `${r.width.toFixed(1)}px`);
    musicEl.style.setProperty('--music-from-h', `${r.height.toFixed(1)}px`);
  } else {
    musicEl.style.removeProperty('--music-from-x');
    musicEl.style.removeProperty('--music-from-y');
    musicEl.style.removeProperty('--music-from-w');
    musicEl.style.removeProperty('--music-from-h');
  }
  app.dataset.music = 'open';
  musicEl.setAttribute('aria-hidden', 'false');
  const st = sound.getState();
  const openLib = !st.track;
  renderMusic(st);
  renderIsland();
  toggleMusicLibrary(openLib);
  syncRotationPause();
  window.clearTimeout(chromeTimer);
  chromeTimer = 0;
  dockEl.classList.remove('is-visible');
  appDock.classList.remove('is-visible');
  window.clearTimeout(islandTimer);
  if (r && r.width > 0 && !prefersReducedMotion()) {
    const sx = r.width / Math.max(1, window.innerWidth);
    const sy = r.height / Math.max(1, window.innerHeight);
    try {
      musicEl.animate([
        { transform: `translate(${r.left.toFixed(1)}px, ${r.top.toFixed(1)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`, borderRadius: `${Math.round(r.height / 2)}px`, opacity: 0.6 },
        { transform: 'translate(0, 0) scale(1, 1)', borderRadius: '0px', opacity: 1 },
      ], { duration: 620, easing: 'cubic-bezier(0.05, 0.7, 0.1, 1)' });
    } catch (_) { /* ignore */ }
  }
  window.requestAnimationFrame(() => { try { musicEl.focus({ preventScroll: true }); } catch (_) { /* ignore */ } });
}

function blurInside(el) {
  const active = document.activeElement;
  if (el && active && el.contains(active) && typeof active.blur === 'function') active.blur();
}

function closeMusic() {
  if (!musicOpen()) return;
  app.dataset.music = 'closed';
  blurInside(musicEl);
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
  musicLibraryBtn.innerHTML = icon('layers', 24);
  musicOpenAppBtn.innerHTML = icon('music', 22);
  const fileInput = document.createElement('input');
  fileInput.id = 'music-file-input';
  fileInput.type = 'file';
  fileInput.accept = 'audio/*,.mp3,.wav,.m4a,.flac,.ogg,.opus,.aac,.wma,.aiff,.aif,.alac,.mp4,.webm,.oga,.mka';
  fileInput.multiple = true;
  fileInput.hidden = true;
  musicEl.appendChild(fileInput);
  renderMusicLibrary();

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
    if (event.target.closest('[data-music-upload]')) { fileInput.click(); return; }
    const del = event.target.closest('[data-track-del]');
    if (del) { event.stopPropagation(); sound.removeTrack(del.dataset.trackDel); return; }
    const row = event.target.closest('[data-track-index]');
    if (!row) return;
    sound.prime();
    sound.select(Number(row.dataset.trackIndex), { autoplay: true });
    toggleMusicLibrary(false);
  });
  musicLibrary.addEventListener('keydown', (event) => {
    const row = event.target.closest('[data-track-index]');
    if (!row || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    sound.prime();
    sound.select(Number(row.dataset.trackIndex), { autoplay: true });
    toggleMusicLibrary(false);
  });
  fileInput.addEventListener('change', async () => {
    const files = Array.from(fileInput.files || []);
    fileInput.value = '';
    if (!files.length) return;
    sound.prime();
    const res = await sound.addFiles(files);
    if (res.firstIndex >= 0) sound.select(res.firstIndex, { autoplay: false });
    renderMusicLibrary();
    if (musicOpen()) renderMusic(sound.getState());
  });
  musicLibraryBtn.addEventListener('click', () => toggleMusicLibrary(!musicLibOpen));
  musicMuteBtn.addEventListener('click', () => sound.setMuted(!sound.muted));
  musicOpenAppBtn.addEventListener('click', () => { closeMusic(); openApp('music', musicOpenAppBtn); });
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
  if (musicLibOpen) renderMusicLibrary();
  if (isControlOpen()) syncControlCenter();
  if (activeApp === 'music') appController?.refresh?.();
});
sound.onTick = (st) => { if (musicOpen()) renderMusicProgress(st); };

/* ==========================================================================
   Face Manager: previews, finite carousel, variants, swipe-up delete, hold+reorder
   ========================================================================== */
const manager = {
  index: 0,
  lifted: false,
  reordering: null,
  pointer: null,
  dragX: 0,
  nudgeDir: 0,
};
let nudgeTimer = 0;

/** Real preview: a static clone of the actual mounted stack face. */
const PREVIEW_MARKUP_BY_VARIANT = new Set(['calendar', 'reminders', 'game-center']);
function realPreviewHTML(type, variant) {
  const controller = controllers.get(type);
  if (!controller || !controller.el) return '';
  const wanted = normalizeVariant(type, variant);
  let temp = null;
  try {
    let source = controller.el;
    // Some stacks change their DOM structure with the style (not just a CSS
    // class), so mount that exact style once to get an accurate preview.
    if (PREVIEW_MARKUP_BY_VARIANT.has(type) && source.dataset.variant !== wanted) {
      temp = mountFace(type, { ...ctx, variant: wanted });
      source = temp.el;
    }
    const clone = source.cloneNode(true);
    clone.classList.remove('is-active', 'is-swapping');
    clone.removeAttribute('style');
    clone.setAttribute('aria-hidden', 'true');
    clone.dataset.variant = wanted;
    clone.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
    clone.querySelectorAll('button, a, input, textarea, select, [tabindex]').forEach((node) => {
      node.setAttribute('tabindex', '-1');
      if ('disabled' in node) node.disabled = true;
    });
    return `<div class="fmp-real" data-preview-type="${escapeHTML(type)}" aria-hidden="true">${clone.outerHTML}</div>`;
  } catch (err) {
    console.warn('[preview] real preview failed', err);
    return '';
  } finally {
    try { temp?.destroy?.(); } catch (_) { /* ignore */ }
  }
}

function previewHTML(type, variant) {
  const real = realPreviewHTML(type, variant);
  if (real) return real;
  return legacyPreviewHTML(type, variant);
}

/* Real previews render the live full-screen face at viewport size, then scale
   it down to the preview box so every stack preview matches the real stack. */
function syncRealPreviewScale(scope = document) {
  scope.querySelectorAll('.fmp-real').forEach((el) => {
    if (!el.__fmpObs) {
      el.__fmpObs = true;
      try { realPreviewRO.observe(el); } catch (_) { /* ignore */ }
    }
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (w > 0 && h > 0) {
      const scale = Math.max(w / Math.max(1, window.innerWidth), h / Math.max(1, window.innerHeight));
      el.style.setProperty('--fmp-scale', scale.toFixed(4));
    }
  });
}
const realPreviewRO = typeof ResizeObserver === 'function'
  ? new ResizeObserver((entries) => {
    entries.forEach(({ target }) => {
      const w = target.clientWidth;
      const h = target.clientHeight;
      if (w > 0 && h > 0) {
        const scale = Math.max(w / Math.max(1, window.innerWidth), h / Math.max(1, window.innerHeight));
        target.style.setProperty('--fmp-scale', scale.toFixed(4));
      }
    });
  })
  : null;
window.addEventListener('resize', () => syncRealPreviewScale(document));

function legacyPreviewHTML(type, variant) {
  const meta = FACE_META[type] || FACE_META.home;
  const now = new Date();
  const h12 = now.getHours() % 12 || 12;
  const mm = pad2(now.getMinutes());
  const ampm = now.getHours() >= 12 ? 'PM' : 'AM';
  const dateShort = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  if (type === 'analog') {
    const sec = now.getSeconds() * 6;
    const min = now.getMinutes() * 6 + now.getSeconds() * 0.1;
    const hr = (now.getHours() % 12) * 30 + now.getMinutes() * 0.5;
    return `
      <div class="fmp fmp--analog" data-variant="${escapeHTML(variant || 'classic')}">
        <div class="fmp-analog__dial">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="47" class="sf-dial"/>
            ${[0, 15, 30, 45].map((a) => `<line x1="50" y1="7" x2="50" y2="14" class="sf-tick is-major" transform="rotate(${a} 50 50)"/>`).join('')}
            <line class="sf-hand sf-hour" x1="50" y1="54" x2="50" y2="27" style="transform:rotate(${hr}deg)"/>
            <line class="sf-hand sf-min" x1="50" y1="56" x2="50" y2="17" style="transform:rotate(${min}deg)"/>
            <line class="sf-hand sf-sec" x1="50" y1="58" x2="50" y2="13" style="transform:rotate(${sec}deg)"/>
            <circle cx="50" cy="50" r="2.8" class="sf-pin"/>
          </svg>
        </div>
        <div class="fmp-analog__text"><strong>${h12}:${mm}</strong><small>${ampm}</small><span>${dateShort}</span></div>
      </div>`;
  }
  if (type === 'digital') {
    return `<div class="fmp fmp--digital" data-variant="${escapeHTML(variant || 'modern')}"><span class="sf-kicker">Local time</span><div class="fmp-digital__time"><strong>${h12}:${mm}</strong><small>${ampm}</small></div><span class="fmp-digital__date">${dateShort}</span></div>`;
  }
  if (type === 'modular' || type === 'calendar' || type === 'reminders' || type === 'notes' || type === 'game-center') {
    const cur = weather.data?.current;
    const cond = cur ? weatherCondition(cur.code, cur.isDay) : null;
    const temp = cur ? `${convertTemp(cur.temp, state.units?.temp === 'C' ? 'C' : 'F')}°` : '--°';
    if (type === 'modular') {
      const compact = variant === 'compact';
      return `
        <div class="fmp fmp--modular${compact ? ' fmp--modular-compact' : ''}" data-variant="${escapeHTML(variant || 'widgets')}">
          <span class="fmp-mod fmp-mod--time"><strong>${h12}:${mm}</strong><small>${ampm}</small></span>
          ${compact ? '' : `<span class="fmp-mod"><small>${dateShort.split(',')[0]}</small><strong>${now.getDate()}</strong></span>`}
          <span class="fmp-mod"><small>${cond ? escapeHTML(cond.label) : 'Weather'}</small><strong>${temp}</strong></span>
          <span class="fmp-mod"><small>Reminders</small><strong>${(state.reminders || []).filter((r) => !r.done).length}</strong></span>
        </div>`;
    }
    if (type === 'calendar') {
      const ev = (state.calendar?.events || []).filter((e) => e.date === todayIso(now)).slice(0, 3);
      if (variant === 'agenda') {
        return `<div class="fmp fmp--calendar fmp--calendar-agenda" data-variant="agenda"><div class="fmp-cal__head"><span class="sf-kicker">${icon('calendar', 12)} ${now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}</span><strong>${ev.length ? `${ev.length} event${ev.length === 1 ? '' : 's'}` : 'Free day'}</strong></div><div class="fmp-list fmp-list--agenda">${ev.length ? ev.map((e) => `<span><i>${escapeHTML(e.time || 'All day')}</i><b>${escapeHTML(e.title)}</b></span>`).join('') : '<span><b>No events today</b></span>'}</div></div>`;
      }
      return `<div class="fmp fmp--calendar" data-variant="${escapeHTML(variant || 'day')}"><div class="fmp-cal__date"><small>${now.toLocaleDateString([], { weekday: 'long' })}</small><strong>${now.getDate()}</strong><span>${now.toLocaleDateString([], { month: 'long' })}</span></div><div class="fmp-list">${ev.length ? ev.slice(0, 2).map((e) => `<span><i>${escapeHTML(e.time || 'All day')}</i><b>${escapeHTML(e.title)}</b></span>`).join('') : '<span><b>No events today</b></span>'}</div></div>`;
    }
    if (type === 'reminders') {
      const rem = (state.reminders || []).filter((r) => !r.done).slice(0, 3);
      if (variant === 'focus') {
        return `<div class="fmp fmp--reminders fmp--reminders-focus" data-variant="focus"><span class="sf-kicker">${icon('bell', 12)} ${rem.length ? `${rem.length} open` : 'Reminders'}</span><strong class="fmp-rem__big">${rem.length ? escapeHTML(rem[0].text) : 'All clear'}</strong><small>${rem.length > 1 ? `${rem.length - 1} more waiting` : 'One open reminder'}</small></div>`;
      }
      return `<div class="fmp fmp--reminders" data-variant="${escapeHTML(variant || 'list')}"><span class="sf-kicker">Reminders</span>${rem.length ? rem.map((r) => `<span class="fmp-rem__row"><i></i><b>${escapeHTML(r.text)}</b></span>`).join('') : '<span class="fmp-rem__row"><i></i><b>All clear</b></span>'}</div>`;
    }
    if (type === 'notes') {
      const note = (state.notes || [])[0];
      return `<div class="fmp fmp--notes${variant === 'paper' ? ' fmp--notes-paper' : ''}" data-variant="${escapeHTML(variant || 'card')}"><span class="sf-kicker">Latest note</span><strong>${escapeHTML(note?.title || (note ? 'Untitled note' : 'No notes yet'))}</strong><p>${escapeHTML((note?.body || '').replace(/\s+/g, ' ').trim().slice(0, 84) || 'Notes you write appear here.')}</p></div>`;
    }
    const g = state.games || {};
    const st = g.stats || {};
    if (variant === 'stats') {
      const played = Math.max(0, Number(st.played) || 0);
      const rate = played ? Math.round(((Number(st.wins) || 0) / played) * 100) : 0;
      return `<div class="fmp fmp--gamecenter fmp--gamecenter-stats" data-variant="stats"><span class="sf-kicker">${icon('trophy', 12)} Game Center</span><div class="fmp-gc__row"><span><b>${st.wins || 0}</b><small>Wins</small></span><span><b>${played}</b><small>Played</small></span><span><b>${(g.achievements || []).length}</b><small>Trophies</small></span></div><div class="fmp-gc__meter"><i style="width:${rate}%"></i></div></div>`;
    }
    return `<div class="fmp fmp--gamecenter" data-variant="${escapeHTML(variant || 'trophies')}"><span class="fmp-gc__trophy">${icon('trophy', 30, 1.7)}</span><strong>${st.wins || 0} wins</strong><small>${(g.achievements || []).length} trophies · ${st.played || 0} games played</small></div>`;
  }
  if (type === 'home') {
    return `
      <div class="fmp fmp--home" data-variant="${escapeHTML(variant || 'card')}">
        <span class="sf-kicker">${icon('home', 13)} Ambient Home</span>
        <strong class="fmp-home__time">${h12}:${mm} <small>${ampm}</small></strong>
        <span class="fmp-home__date">${dateShort}</span>
        <div class="fmp-home__tiles" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      </div>`;
  }
  if (type === 'photo') {
    const snap = photos.snapshot();
    const item = snap.current || snap.items[0];
    const minimal = variant === 'minimal';
    const fx = Number.isFinite(Number(item?.focusX)) ? Number(item.focusX) : 0.5;
    const fy = Number.isFinite(Number(item?.focusY)) ? Number(item.focusY) : 0.5;
    const zoom = Number(item?.zoom) || 1.05;
    return `
      <div class="fmp fmp--photo${minimal ? ' fmp--photo-min' : ''}" style="background:${item ? `url('${escapeHTML(item.src)}') center / cover no-repeat` : 'linear-gradient(150deg,#1a2233,#0a0e16)'}">
        <span class="fmp-photo__img" aria-hidden="true" style="${item ? `background-image:url('${escapeHTML(item.src)}');background-position:${(fx * 100).toFixed(1)}% ${(fy * 100).toFixed(1)}%;transform:scale(${zoom.toFixed(3)})` : ''}"></span>
        <span class="fmp-photo__shade"></span>
        <div class="fmp-photo__clock">
          ${minimal
            ? `<b>${now.getHours() % 12 || 12}:${pad2(now.getMinutes())}</b><small>${now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}</small>`
            : `<b>${now.getHours() % 12 || 12}</b><b>${pad2(now.getMinutes())}<small>${now.getHours() >= 12 ? 'PM' : 'AM'}</small></b><span>${now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}</span>`}
        </div>
      </div>`;
  }
  if (type === 'weather') {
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
        ${weatherSceneHTML(scene)}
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
    const stack = stackById(id);
    if (!stack) return '';
    const variant = normalizeVariant(stack.type, stack.variant);
    const active = id === currentFace;
    const meta = FACE_META[stack.type] || FACE_META.home;
    return `
      <div class="fm-card" data-fm-face="${escapeHTML(id)}" data-stack-type="${escapeHTML(stack.type)}">
        <div class="fm-card__inner">
          ${previewHTML(stack.type, variant)}
          <span class="fm-card__icon" aria-hidden="true">${icon(meta.icon, 20, 2)}</span>
          <span class="fm-card__check" aria-label="Active stack">${icon('check', 13, 2.8)}</span>
          <span class="fm-card__name">${escapeHTML(stackTitle(stack))}</span>
        </div>
      </div>`;
  }).join('');
  syncRealPreviewScale(fmTrack);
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
    // Every card follows the finger so the whole carousel glides instead of snapping.
    const drag = manager.dragX;
    const progress = Math.min(1, Math.abs(drag) / Math.max(1, fmStage.getBoundingClientRect().width * 0.5));
    const sideScale = abs === 1 ? 0.8 + progress * 0.16 : 0.64 + progress * 0.1;
    card.style.transform = `translate(-50%, -50%) translate3d(calc(${offset * 86}% + ${drag.toFixed(1)}px), 0, 0) rotate(${(offset * 4.5).toFixed(2)}deg) scale(${current ? 1 - progress * 0.04 : sideScale})`;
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
  const selectedStack = stackById(selectedId);
  fmName.textContent = selectedStack ? stackTitle(selectedStack) : 'Stack';
  fmTrack.classList.toggle('is-lifted', manager.lifted && !manager.reordering);
  fmTrack.classList.toggle('is-reordering', !!manager.reordering);
  fmTrack.classList.toggle('is-nudge-left', manager.nudgeDir === -1);
  fmTrack.classList.toggle('is-nudge-right', manager.nudgeDir === 1);

  if (manager.reordering) {
    fmTypes.innerHTML = `<span class="fm-reorder-hint">${icon('layers', 14)} Reordering stacks</span>`;
    fmDelete.classList.remove('is-visible');
    fmDelete.disabled = true;
    layoutReorderCards();
    return;
  }

  fmTypes.innerHTML = selectedStack
    ? `<button class="fm-edit-btn ripple-host" type="button" data-fm-edit>${icon('sliders', 15)}<span>Edit ${escapeHTML(stackTitle(selectedStack))}</span>${icon('chevronRight', 14)}</button>`
    : '';

  const canDelete = ids.length > 1;
  fmDelete.classList.toggle('is-visible', manager.lifted && canDelete);
  fmDelete.disabled = !canDelete;
  fmDelete.querySelector('span').textContent = canDelete ? `Delete ${selectedStack ? stackTitle(selectedStack) : 'stack'}` : 'Keep at least one stack';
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
  // Keep the existing cards: their CSS transition carries them smoothly to the new slot.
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

function openManager(startId = currentFace, { dropIn = false } = {}) {
  if (isManagerOpen() || isLaunchpadOpen() || activeApp || musicOpen() || frameOpen() || isControlOpen()) return;
  const ids = enabledIds();
  manager.index = Math.max(0, ids.indexOf(startId));
  manager.lifted = false;
  manager.reordering = null;
  manager.pointer = null;
  manager.dragX = 0;
  app.dataset.manager = 'open';
  managerEl.setAttribute('aria-hidden', 'false');
  buildManagerCards();
  renderManager();
  if (dropIn) {
    fmTrack.classList.remove('is-drop-in');
    void fmTrack.offsetWidth;
    fmTrack.classList.add('is-drop-in');
    window.setTimeout(() => fmTrack.classList.remove('is-drop-in'), 900);
  }
  syncRotationPause();
  window.clearTimeout(chromeTimer);
  chromeTimer = 0;
  dockEl.classList.remove('is-visible');
  appDock.classList.remove('is-visible');
  window.clearTimeout(islandTimer);
  renderIsland();
  window.requestAnimationFrame(() => { try { fmDone.focus({ preventScroll: true }); } catch (_) { /* ignore */ } });
}

function closeManager(skipResume = false) {
  if (!isManagerOpen()) return;
  window.clearTimeout(nudgeTimer);
  manager.lifted = false;
  manager.reordering = null;
  manager.pointer = null;
  manager.dragX = 0;
  fmTrack.classList.remove('is-reordering', 'is-lifted', 'is-nudge-left', 'is-nudge-right');
  app.dataset.manager = 'closed';
  blurInside(managerEl);
  managerEl.setAttribute('aria-hidden', 'true');
  if (skipResume) { renderIsland(); return; }
  resumeAfterOverlay();
}

function deleteManagerFace() {
  const ids = enabledIds();
  const id = ids[manager.index];
  if (!id || ids.length <= 1) return;
  const removedIndex = manager.index;
  state.stacks = state.stacks.filter((s) => s.id !== id);
  persist();
  const remaining = enabledIds();
  const keep = remaining.includes(currentFace) ? currentFace : remaining[Math.min(removedIndex, remaining.length - 1)];
  manager.lifted = false;
  rotation.setFaces(rotationFaceDefs(), { currentId: keep });
  if (rotation.currentId !== currentFace) applyFace(rotation.currentId, { source: 'manager' });
  restartPhotoTicker();
  manager.index = Math.max(0, remaining.indexOf(rotation.currentId));
  buildManagerCards();
  renderManager();
}

fmDone.addEventListener('click', () => closeManager());
fmCustomize.addEventListener('click', () => {
  openApp('customizer', fmCustomize);
});
fmAdd.addEventListener('click', () => {
  if (manager.reordering) return;
  openStackEditor();
});

fmTypes.addEventListener('click', (event) => {
  if (!event.target.closest('[data-fm-edit]') || manager.reordering) return;
  const id = enabledIds()[manager.index];
  if (id) openStackEditor(id);
});

function enterReorder(cardId, pointerId, clientX) {
  if (!enabledIds().includes(cardId)) return;
  const order = enabledIds();
  manager.reordering = { order, dragId: cardId, pointerId, x: clientX, changed: false };
  manager.lifted = false;
  manager.dragX = 0;
  manager.pointer = null;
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
  state.stacks = order.map((id) => stackById(id)).filter(Boolean);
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
  if (!isManagerOpen()) return;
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
    lastX: event.clientX,
    lastT: performance.now(),
    vx: 0,
    cardId,
    axis: null,
    moved: false,
    holdTimer: 0,
  };
  manager.pointer = p;
  try { fmStage.setPointerCapture(event.pointerId); } catch (_) { /* ignore */ }
  manager.dragX = 0;
  fmTrack.classList.remove('is-dragging');
  fmTrack.querySelectorAll('.fm-card').forEach((c) => c.classList.remove('is-dragging-card'));
  if (ids.length > 1) {
    p.holdTimer = window.setTimeout(() => {
      if (manager.pointer !== p || p.moved || manager.lifted) return;
      if (!isManagerOpen()) return;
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
  const nowT = performance.now();
  const dt = Math.max(1, nowT - p.lastT);
  p.vx = (event.clientX - p.lastX) / dt;
  p.lastX = event.clientX;
  p.lastT = nowT;
  const dx = event.clientX - p.x;
  const dy = event.clientY - p.y;
  if (!p.moved && Math.hypot(dx, dy) > 7) {
    p.moved = true;
    window.clearTimeout(p.holdTimer);
    p.holdTimer = 0;
    p.axis = Math.abs(dx) >= Math.abs(dy) * 0.9 ? 'x' : 'y';
  }
  if (p.moved && p.axis === 'x' && !manager.lifted) {
    const ids = enabledIds();
    const atEdge = (manager.index === 0 && dx > 0) || (manager.index === ids.length - 1 && dx < 0);
    const w = fmStage.getBoundingClientRect().width || 600;
    const raw = dx * (atEdge ? 0.2 : 0.62);
    manager.dragX = clampNumber(raw, -w * 0.5, w * 0.5);
    fmTrack.classList.add('is-dragging');
    const cur = fmTrack.querySelector('.fm-card.is-current');
    if (cur) cur.classList.add('is-dragging-card');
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
  if (!isManagerOpen()) return;
  const ids = enabledIds();
  const dx = event.clientX - p.x;
  const dy = event.clientY - p.y;
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  manager.dragX = 0;
  fmTrack.classList.remove('is-dragging');

  if (!p.moved || (adx < 10 && ady < 10)) {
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

  if (ady >= adx * 1.05) {
    if (dy < -38) {
      if (ids.length > 1) {
        manager.lifted = true;
        renderManager();
      } else {
        nudgeManager(0);
        renderManager();
      }
    } else if (dy > 38) {
      if (manager.lifted) { manager.lifted = false; renderManager(); }
      else layoutZoomCards();
    } else {
      layoutZoomCards();
    }
    return;
  }

  // Use the release velocity so a light flick carries the carousel with the finger.
  const projected = dx + clampNumber(p.vx, -1.4, 1.4) * 130;
  const stageW = fmStage.getBoundingClientRect().width || 600;
  const threshold = Math.min(96, Math.max(46, stageW * 0.14));
  if (adx >= 12 && Math.abs(projected) >= threshold) {
    manager.lifted = false;
    const dir = (projected < 0 ? 1 : -1);
    const nextIndex = manager.index + dir;
    if (nextIndex < 0 || nextIndex > ids.length - 1) {
      layoutZoomCards();
      nudgeManager(dir);
    } else {
      setManagerIndex(nextIndex);
    }
  } else {
    layoutZoomCards();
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
    fmTrack.classList.remove('is-dragging');
    layoutZoomCards();
  }
});
fmDelete.addEventListener('click', deleteManagerFace);

/* ==========================================================================
   Pinned dock + Launchpad (fly-out, search, drag pinning)
   ========================================================================== */
let dockDragAt = -1e9;
let pinDrag = null;
let lpCloseAnim = 0;
let lpEnterTimer = 0;
let lpResizeTimer = 0;

function prefersReducedMotion() {
  return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function launchpadButtonHTML() {
  return `<button class="dock-app dock-app--launchpad ripple-host" type="button" data-dock-launchpad aria-label="Open Launchpad" aria-pressed="false"><span class="dock-app__icon"><img src="apps/icons/launchpad.png" alt="" draggable="false"></span></button>`;
}

// The launchpad button shows its temporary background only while the launchpad is open.
function syncDockActive() {
  const btn = appDock.querySelector('[data-dock-launchpad]');
  if (!btn) return;
  const on = isLaunchpadOpen();
  btn.classList.toggle('is-active', on);
  btn.setAttribute('aria-pressed', String(on));
}

function captureDock() {
  const rects = new Map();
  appDock.querySelectorAll('[data-dock-app]').forEach((el) => rects.set(el.dataset.dockApp, el.getBoundingClientRect()));
  const lp = appDock.querySelector('[data-dock-launchpad]');
  if (lp) rects.set('__launchpad', lp.getBoundingClientRect());
  const ret = appDock.querySelector('[data-dock-return]');
  if (ret) rects.set('__return', ret.getBoundingClientRect());
  return { rects, pinnedCount: appDock.querySelectorAll('[data-dock-app]').length };
}

function appNotifColor(id) {
  return NOTIF_COLORS[id] || APP_MAP[id]?.accent || 'var(--md-sys-color-primary)';
}

function appHasNotification(id) {
  return (state.notifications || []).some((n) => n.app === id || (id === 'settings' && n.app === 'system'));
}

function notifDotHTML(id) {
  if (!appHasNotification(id)) return '';
  return `<span class="notif-dot" part="dot" style="--dot-color:${escapeHTML(appNotifColor(id))}" aria-hidden="true"></span>`;
}

function syncNotificationDots() {
  const syncOne = (btn, iconWrap, id) => {
    if (!btn || !iconWrap || !id) return;
    const has = appHasNotification(id);
    let dot = iconWrap.querySelector(':scope > .notif-dot');
    if (has && !dot) {
      iconWrap.insertAdjacentHTML('beforeend', notifDotHTML(id));
    } else if (!has && dot) {
      dot.remove();
    }
  };
  appDock.querySelectorAll('[data-dock-app]').forEach((btn) => syncOne(btn, btn.querySelector('.dock-app__icon'), btn.dataset.dockApp));
  launchpadGrid.querySelectorAll('.lp-app').forEach((btn) => syncOne(btn, btn.querySelector('.lp-app__icon'), btn.dataset.appId));
}

function dockIconHTML(id, extraClass = '') {
  const def = APP_MAP[id];
  if (!def) return '';
  return `<button class="dock-app ripple-host ${extraClass}" type="button" data-dock-app="${escapeHTML(id)}" aria-label="Open ${escapeHTML(def.name)}" title="${escapeHTML(def.name)}"><span class="dock-app__icon"><img src="apps/icons/${escapeHTML(id)}.png" alt="" draggable="false">${notifDotHTML(id)}</span></button>`;
}

function returnButtonHTML() {
  return `<button class="dock-app dock-app--return ripple-host" type="button" data-dock-return aria-label="Close HorizonOS" title="Close HorizonOS"><span class="dock-app__icon"><img src="apps/icons/return.png" alt="" draggable="false"></span></button>`;
}

// Rebuild the dock. With `prev` (from captureDock) the change animates: a new
// pin pops in, an unpinned icon lifts away, and the rest slide to new slots.
// With no pinned apps the divider disappears and the dock is just the square
// launchpad button.
function buildDock(opts = {}) {
  const pinned = state.dock.filter((id) => APP_MAP[id] && id !== 'return').slice(0, 5);
  const prev = opts.prev || null;
  const animate = !!prev && !prefersReducedMotion();
  if (animate && opts.leavingId && prev.rects.has(opts.leavingId)) {
    const r = prev.rects.get(opts.leavingId);
    const leaver = document.createElement('span');
    leaver.className = 'dock-leaver';
    leaver.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;`;
    leaver.innerHTML = `<img src="apps/icons/${escapeHTML(opts.leavingId)}.png" alt="">`;
    document.body.appendChild(leaver);
    try {
      const anim = leaver.animate([
        { transform: 'translateY(0) scale(1) rotate(0deg)', opacity: 1 },
        { transform: 'translateY(-14px) scale(1.18) rotate(-8deg)', opacity: 0.95, offset: 0.38 },
        { transform: 'translateY(-34px) scale(0.2) rotate(-26deg)', opacity: 0 },
      ], { duration: 360, easing: 'cubic-bezier(0.4, 0, 0.7, 0.3)' });
      const drop = () => leaver.remove();
      anim.finished.then(drop, drop);
    } catch (_) { leaver.remove(); }
  }
  appDock.classList.toggle('is-empty', pinned.length === 0);
  appDock.innerHTML = `${pinned.length ? `<div class="dock-pinned">${pinned.map((id) => dockIconHTML(id)).join('')}</div><span class="dock-sep" aria-hidden="true"></span>` : ''}${launchpadButtonHTML()}<span class="dock-sep dock-sep--return" aria-hidden="true"></span>${returnButtonHTML()}`;
  syncDockActive();
  syncNotificationDots();
  if (!animate) return;
  const hadSep = prev.pinnedCount > 0 && !!appDock.querySelector('.dock-sep:not(.dock-sep--return)');
  appDock.querySelectorAll('.dock-app').forEach((el) => {
    const key = el.dataset.dockApp || (el.hasAttribute('data-dock-return') ? '__return' : '__launchpad');
    const old = prev.rects.get(key);
    const now = el.getBoundingClientRect();
    if (!old) {
      if (el.dataset.dockApp) {
        el.classList.add('is-entering');
        el.addEventListener('animationend', () => el.classList.remove('is-entering'), { once: true });
      }
      return;
    }
    const dx = old.left - now.left;
    const dy = old.top - now.top;
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
      try {
        el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }], { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      } catch (_) { /* no WAAPI */ }
    }
  });
  const sep = appDock.querySelector('.dock-sep:not(.dock-sep--return)');
  if (sep && !hadSep) {
    sep.classList.add('is-entering');
    sep.addEventListener('animationend', () => sep.classList.remove('is-entering'), { once: true });
  }
}

// Launchpad order: grouped by genre, with Return always the very last app.
const APP_GENRE_ORDER = [
  'home', 'clock', 'calendar', 'reminders', 'weather', 'news',
  'camera', 'photos', 'picture-frame', 'music',
  'games', 'game-center',
  'notes', 'app-store', 'tips',
  'settings', 'customizer',
];

function sortedApps() {
  const rank = new Map(APP_GENRE_ORDER.map((id, i) => [id, i]));
  return APPS.filter((a) => a.id !== 'return').sort((a, b) => {
    const ra = rank.has(a.id) ? rank.get(a.id) : 500;
    const rb = rank.has(b.id) ? rank.get(b.id) : 500;
    if (ra !== rb) return ra - rb;
    return a.name.localeCompare(b.name);
  });
}

function filteredApps(query = '') {
  const q = String(query || '').trim().toLowerCase();
  const list = sortedApps();
  if (!q) return list;
  return list.filter((a) => a.name.toLowerCase().includes(q) || String(a.blurb || '').toLowerCase().includes(q));
}

const PIN_PATH = 'M16 9V4h1c.55 0 1-.45 1-1s-.45-1-1-1H7c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3z';

function pinBadgeHTML() {
  return `<svg class="lp-app__pin" viewBox="0 0 24 24" aria-hidden="true"><path d="${PIN_PATH}"/></svg>`;
}

/* Launchpad notification panel (left side, pushes the app grid right). */
let lpNotifSwipe = null;
let lpNotifSwipedAt = -1e9;

function notifAppIcon(appId) {
  const id = APP_MAP[appId] ? appId : 'settings';
  return `apps/icons/${id}.png`;
}

function renderLaunchpadNotifications() {
  if (!lpNotifs) return;
  const notifs = (state.notifications || []).slice(0, 12);
  lpNotifs.hidden = notifs.length === 0;
  launchpadEl.classList.toggle('has-notifs', notifs.length > 0);
  if (!notifs.length) { lpNotifs.innerHTML = ''; return; }
  const now = Date.now();
  lpNotifs.innerHTML = `
    <div class="lp-notifs__head"><span class="app-eyebrow">${icon('bell', 13)} Notifications</span><small>${notifs.length}</small></div>
    <div class="lp-notifs__list hide-scrollbar">
      ${notifs.map((n) => `
        <div class="lp-notif" role="button" tabindex="0" data-lp-notif="${escapeHTML(n.id)}" data-lp-notif-app="${escapeHTML(n.app)}" style="--notif-accent:${escapeHTML(appNotifColor(n.app))}">
          <span class="lp-notif__icon"><img src="${escapeHTML(notifAppIcon(n.app))}" alt="" draggable="false"></span>
          <span class="lp-notif__text">
            <strong>${escapeHTML(n.title || 'Notification')}</strong>
            <small>${escapeHTML(n.body || '')}</small>
            <em>${escapeHTML(APP_MAP[n.app]?.name || 'HorizonOS')} · ${escapeHTML(timeAgoLabel(n.ts, now))}</em>
          </span>
          <button class="lp-notif__x ripple-host" type="button" data-lp-notif-dismiss="${escapeHTML(n.id)}" aria-label="Dismiss ${escapeHTML(n.title || 'notification')}">${icon('close', 13, 2.5)}</button>
        </div>`).join('')}
    </div>`;
}

function dismissNotification(id, { animateEl = null } = {}) {
  if (id === UPDATE_NOTIF_ID) updateNotifSkipped = true;
  const remove = () => {
    state.notifications = (state.notifications || []).filter((n) => n.id !== id);
    persist();
    syncNotificationDots();
    if (isLaunchpadOpen()) { renderLaunchpadNotifications(); layoutLaunchpad(); }
    if (isControlOpen()) syncControlCenter();
  };
  if (animateEl) {
    animateEl.classList.add('is-dismissing');
    window.setTimeout(remove, 200);
  } else remove();
}

function openNotificationTarget(id) {
  const n = (state.notifications || []).find((it) => it.id === id);
  if (!n) return;
  const appId = APP_MAP[n.app] ? n.app : (n.app === 'system' ? 'settings' : null);
  if (!appId) return;
  const origin = launchpadGrid.querySelector(`[data-app-id="${appId}"] .lp-app__icon`) || launchpadEl.querySelector(`[data-lp-notif="${CSS.escape(id)}"] .lp-notif__icon`);
  dismissNotification(id);
  closeLaunchpad(true);
  openApp(appId, origin, null);
}

function buildLaunchpad(query = lpSearch.value) {
  const list = filteredApps(query);
  launchpadGrid.innerHTML = list.map((a) => {
    const pinned = state.dock.includes(a.id);
    return `
    <button class="lp-app ripple-host${pinned ? ' is-pinned' : ''}" type="button" data-app-id="${escapeHTML(a.id)}" aria-label="Open ${escapeHTML(a.name)}${pinned ? ', pinned to dock' : ''}">
      <span class="lp-app__icon"><img src="apps/icons/${escapeHTML(a.id)}.png" alt="" draggable="false" decoding="async">${notifDotHTML(a.id)}</span>
      <span class="lp-app__label">${pinned ? pinBadgeHTML() : ''}<span class="lp-app__name">${escapeHTML(a.name)}</span></span>
    </button>`;
  }).join('');
  lpEmpty.hidden = list.length > 0;
  lpSearchClear.hidden = !query;
  layoutLaunchpad();
}

// Update pin badges in place (no grid rebuild) so pinning pops the pin in
// beside the name and unpinning twists it away.
function syncLaunchpadPins(leavingIds = []) {
  launchpadGrid.querySelectorAll('.lp-app').forEach((el) => {
    const id = el.dataset.appId;
    const pinned = state.dock.includes(id);
    el.classList.toggle('is-pinned', pinned);
    const label = el.querySelector('.lp-app__label');
    const name = label?.querySelector('.lp-app__name')?.textContent || APP_MAP[id]?.name || id;
    el.setAttribute('aria-label', `Open ${name}${pinned ? ', pinned to dock' : ''}`);
    if (!label) return;
    const pin = label.querySelector('.lp-app__pin');
    if (pinned) {
      if (!pin) {
        label.insertAdjacentHTML('afterbegin', pinBadgeHTML());
        const fresh = label.querySelector('.lp-app__pin');
        fresh.classList.add('is-new');
        fresh.addEventListener('animationend', () => fresh.classList.remove('is-new'), { once: true });
      } else {
        pin.classList.remove('is-leaving');
      }
    } else if (pin) {
      if (leavingIds.includes(id)) {
        pin.classList.remove('is-new');
        pin.classList.add('is-leaving');
        pin.addEventListener('animationend', () => { if (!state.dock.includes(id)) pin.remove(); }, { once: true });
      } else {
        pin.remove();
      }
    }
  });
}

// Fixed 5-column x 4-row launchpad grid. The script never rearranges cells; it
// only picks the icon size that fits the cells (and drops labels when the
// keyboard leaves too little height). Return is always the last app/cell.
const LP_COLS = 5;
const LP_ROWS = 4;
function layoutLaunchpad() {
  const items = Array.from(launchpadGrid.querySelectorAll('.lp-app'));
  const n = items.length;
  const px = uiScale;
  const kbOpen = softKb.classList.contains('is-open') && isLaunchpadOpen();
  const kbH = kbOpen ? softKb.offsetHeight + 8 * px : 0;
  launchpadEl.style.setProperty('--lp-kb', `${Math.round(kbH)}px`);
  // Reserve a strip along the bottom for the dock (the grid sits above it).
  let dockSpace = 0;
  if (!kbOpen && appDock.classList.contains('is-visible')) {
    const ds = getComputedStyle(appDock);
    const dockBottom = parseFloat(ds.bottom) || 0;
    const dockH = appDock.offsetHeight;
    if (dockH > 0) dockSpace = Math.round(dockBottom + dockH + 4 * px);
  }
  launchpadEl.style.setProperty('--lp-dock', `${dockSpace}px`);
  if (!n) {
    launchpadGrid.classList.remove('is-tight');
    return;
  }
  const gridW = lpGridWrap.clientWidth;
  const gridH = launchpadGrid.clientHeight;
  if (gridW < 20 || gridH < 20) return;
  const query = lpSearch.value.trim();
  const rows = query ? Math.max(1, Math.min(LP_ROWS, Math.ceil(n / LP_COLS))) : LP_ROWS;
  const gapX = Math.max(6 * px, Math.min(24 * px, gridW * 0.022));
  const gapY = Math.max(3 * px, Math.min(16 * px, gridH * 0.028));
  const fullCellW = (gridW - gapX * (LP_COLS - 1)) / LP_COLS;
  const cellH = (gridH - gapY * (rows - 1)) / rows;
  const labelEl = items[0].querySelector('.lp-app__label');
  const labelFont = labelEl ? (parseFloat(getComputedStyle(labelEl).fontSize) || 11 * px) : 11 * px;
  const labelReserve = labelFont * 1.18 + 4 * px + 2;
  const maxIcon = 128 * px;
  // Height decides the icon size on wide screens. The grid is then narrowed so
  // the five columns hug the icons instead of spreading across the whole screen.
  const heightIcon = Math.min(cellH - labelReserve, maxIcon);
  const tight = heightIcon < 30 * px;
  let cellW;
  let icon;
  if (tight) {
    icon = Math.min(fullCellW - 8 * px, cellH - 6 * px, maxIcon);
    cellW = Math.min(fullCellW, Math.max(58 * px, icon + 16 * px));
  } else {
    cellW = Math.min(fullCellW, Math.max(104 * px, heightIcon + 30 * px));
    icon = Math.min(cellW - 8 * px, heightIcon);
  }
  const usedW = cellW * LP_COLS + gapX * (LP_COLS - 1);
  launchpadGrid.classList.toggle('is-tight', tight);
  launchpadGrid.style.setProperty('--lp-grid-w', `${Math.max(0, Math.floor(usedW))}px`);
  launchpadGrid.style.setProperty('--lp-cols', String(LP_COLS));
  launchpadGrid.style.setProperty('--lp-rows', String(rows));
  launchpadGrid.style.setProperty('--lp-gap-x', `${gapX.toFixed(2)}px`);
  launchpadGrid.style.setProperty('--lp-gap-y', `${gapY.toFixed(2)}px`);
  launchpadGrid.style.setProperty('--lp-icon', `${Math.max(12, Math.floor(icon))}px`);
}

// Re-run once the dock's own size transition has settled after a resize.
window.addEventListener('resize', () => {
  if (!isLaunchpadOpen()) return;
  layoutLaunchpad();
  window.clearTimeout(lpResizeTimer);
  lpResizeTimer = window.setTimeout(() => { if (isLaunchpadOpen()) layoutLaunchpad(); }, 360);
});

function prepareLaunchpadFlyIn() {
  const sr = launchpadEl.getBoundingClientRect();
  const cx = sr.left + sr.width / 2;
  const cy = sr.top + sr.height * 0.54;
  launchpadGrid.querySelectorAll('.lp-app').forEach((el, i) => {
    const r = el.getBoundingClientRect();
    const dx = cx - (r.left + r.width / 2);
    const dy = cy - (r.top + r.height / 2);
    el.style.setProperty('--fly-x', `${dx.toFixed(1)}px`);
    el.style.setProperty('--fly-y', `${dy.toFixed(1)}px`);
    el.style.setProperty('--fly-delay', `${Math.min(260, i * 16)}ms`);
  });
}

function openLaunchpad() {
  if (overlayOpen() || isLaunchpadOpen()) return;
  syncRotationPause();
  window.clearTimeout(chromeTimer);
  chromeTimer = 0;
  dockEl.classList.remove('is-visible');
  appDock.classList.add('is-visible');
  window.clearTimeout(islandTimer);
  window.clearTimeout(lpCloseAnim);
  window.clearTimeout(lpEnterTimer);
  lpSearch.value = '';
  app.dataset.launchpad = 'open';
  launchpadEl.setAttribute('aria-hidden', 'false');
  launchpadEl.classList.remove('is-entering');
  buildDock();
  renderLaunchpadNotifications();
  buildLaunchpad('');
  renderIsland();
  void launchpadEl.offsetWidth;
  if (!prefersReducedMotion()) {
    prepareLaunchpadFlyIn();
    void launchpadEl.offsetWidth;
    launchpadEl.classList.add('is-entering');
    lpEnterTimer = window.setTimeout(() => launchpadEl.classList.remove('is-entering'), 980);
  }
  window.requestAnimationFrame(() => {
    syncDockActive();
    layoutLaunchpad();
    syncNotificationDots();
    const first = launchpadGrid.querySelector('.lp-app');
    if (first) { try { first.focus({ preventScroll: true }); } catch (_) { /* ignore */ } }
  });
}

function closeLaunchpad(skipResume = false) {
  if (!isLaunchpadOpen()) return;
  window.clearTimeout(lpCloseAnim);
  window.clearTimeout(lpEnterTimer);
  app.dataset.launchpad = 'closing';
  lpNotifSwipe = null;
  window.clearTimeout(lpCloseAnim);
  lpCloseAnim = window.setTimeout(() => {
    if (app.dataset.launchpad === 'closing') {
      app.dataset.launchpad = 'closed';
      blurInside(launchpadEl);
      launchpadEl.setAttribute('aria-hidden', 'true');
      launchpadEl.classList.remove('is-entering');
      launchpadGrid.querySelectorAll('.lp-app').forEach((el) => { el.style.removeProperty('--fly-x'); el.style.removeProperty('--fly-y'); el.style.removeProperty('--fly-delay'); });
    }
  }, prefersReducedMotion() ? 40 : 320);
  syncDockActive();
  closeSoftKeyboard();
  cancelPinDrag();
  // Once the fade + blur out has finished, let the island come back.
  window.setTimeout(() => { if (app.dataset.launchpad === 'closed') renderIsland(); }, prefersReducedMotion() ? 70 : 340);
  if (skipResume) { renderIsland(); return; }
  resumeAfterOverlay();
}

// Drop any in-flight pin drag (ghost, lift, drop ring) without changing state.
function cancelPinDrag() {
  const d = pinDrag;
  pinDrag = null;
  if (!d) return;
  window.clearTimeout(d.holdTimer);
  d.ghost?.remove();
  d.el?.classList.remove('is-lifted');
  appDock.querySelectorAll('.is-drop-before').forEach((el) => el.classList.remove('is-drop-before'));
  appDock.querySelectorAll('.dock-pinned [data-dock-app]').forEach((el) => { el.style.transform = ''; });
  dockDrop.classList.remove('is-active', 'is-unpin');
  document.body.classList.remove('is-pinning');
}

function toggleLaunchpad() {
  if (isLaunchpadOpen()) closeLaunchpad();
  else openLaunchpad();
}

function setDockFromEvent(clientX, clientY) {
  if (!pinDrag) return { overDock: false, unpin: false };
  const rect = appDock.getBoundingClientRect();
  const overDock = clientX >= rect.left - 26 && clientX <= rect.right + 26 && clientY >= rect.top - 30 && clientY <= rect.bottom + 36;
  const unpin = pinDrag.from === 'dock' && !overDock && isLaunchpadOpen() && Math.hypot(clientX - pinDrag.x, clientY - pinDrag.y) > 34;
  dockDrop.classList.toggle('is-active', overDock);
  dockDrop.classList.toggle('is-unpin', unpin);
  if (overDock) {
    const r = appDock.getBoundingClientRect();
    dockDrop.style.left = `${Math.round(r.left)}px`;
    dockDrop.style.top = `${Math.round(r.top)}px`;
    dockDrop.style.width = `${Math.round(r.width)}px`;
    dockDrop.style.height = `${Math.round(r.height)}px`;
  }
  return { overDock, unpin };
}

function startPinDrag() {
  if (!pinDrag || pinDrag.started) return;
  pinDrag.started = true;
  const def = APP_MAP[pinDrag.appId];
  const ghost = document.createElement('div');
  ghost.className = 'dock-ghost';
  ghost.innerHTML = `<span class="dock-ghost__icon"><img src="apps/icons/${escapeHTML(pinDrag.appId)}.png" alt=""></span><span>${escapeHTML(def?.name || '')}</span>`;
  document.body.appendChild(ghost);
  pinDrag.ghost = ghost;
  document.body.classList.add('is-pinning');
  pinDrag.el?.classList.add('is-lifted');
  try { navigator.vibrate?.(8); } catch (_) { /* optional */ }
}

function movePinDrag(event) {
  const d = pinDrag;
  if (!d || d.id !== event.pointerId) return;
  if (!d.started) {
    if (d.from === 'dock' && Math.hypot(event.clientX - d.x, event.clientY - d.y) > 10) {
      window.clearTimeout(d.holdTimer);
      startPinDrag();
    } else if (d.from === 'launchpad') {
      return;
    }
  }
  if (!d.started) return;
  if (d.ghost) d.ghost.style.transform = `translate(${event.clientX}px, ${event.clientY}px) translate(-50%, -115%)`;
  const res = setDockFromEvent(event.clientX, event.clientY);
  d.overDock = res.overDock;
  d.unpin = res.unpin;
  if (d.ghost) d.ghost.classList.toggle('is-unpin', !!res.unpin);
  if (d.ghost) d.ghost.classList.toggle('is-over', !!res.overDock);
  // Show where the app will land while dragging over the dock, and slide the
  // other icons aside live so the reorder is visible before the drop.
  const pinnedEls = Array.from(appDock.querySelectorAll('.dock-pinned [data-dock-app]'));
  pinnedEls.forEach((el) => { el.classList.remove('is-drop-before'); el.style.transform = ''; });
  d.insertIndex = pinnedEls.length;
  if (res.overDock) {
    for (let i = 0; i < pinnedEls.length; i++) {
      const r = pinnedEls[i].getBoundingClientRect();
      if (event.clientX < r.left + r.width / 2) {
        d.insertIndex = i;
        if (pinnedEls[i].dataset.dockApp !== d.appId) pinnedEls[i].classList.add('is-drop-before');
        break;
      }
    }
    const sample = pinnedEls[0]?.getBoundingClientRect();
    const slot = (sample?.width || 0) + 2 * uiScale;
    const cur = d.from === 'dock' ? state.dock.indexOf(d.appId) : -1;
    pinnedEls.forEach((el, i) => {
      if (el.dataset.dockApp === d.appId) return;
      let shift = 0;
      if (cur >= 0) {
        if (cur < i && d.insertIndex > i) shift = -slot;
        else if (cur > i && d.insertIndex <= i) shift = slot;
      } else if (i >= d.insertIndex) shift = slot;
      if (shift) el.style.transform = `translateX(${shift.toFixed(1)}px)`;
    });
  }
}

function endPinDrag(event) {
  const d = pinDrag;
  if (!d || d.id !== event.pointerId) return;
  window.clearTimeout(d.holdTimer);
  if (!d.started) { pinDrag = null; return; }
  dockDragAt = performance.now();
  const res = setDockFromEvent(event.clientX, event.clientY);
  cancelPinDrag();
  const id = d.appId;
  const prev = captureDock();
  const leaving = [];
  let changed = false;
  if (res.overDock) {
    if (!state.dock.includes(id)) {
      let at = Number.isInteger(d.insertIndex) ? d.insertIndex : state.dock.length;
      const evicted = [];
      if (state.dock.length >= 5) {
        const last = state.dock[state.dock.length - 1];
        state.dock.pop();
        if (last) evicted.push(last);
        if (at > state.dock.length) at = state.dock.length;
      }
      state.dock.splice(Math.max(0, Math.min(at, state.dock.length)), 0, id);
      leaving.push(...evicted);
      changed = true;
    } else if (d.from === 'dock') {
      const cur = state.dock.indexOf(id);
      let target = Number.isInteger(d.insertIndex) ? d.insertIndex : cur;
      if (cur < target) target -= 1;
      target = Math.max(0, Math.min(target, state.dock.length - 1));
      if (target !== cur) {
        state.dock.splice(cur, 1);
        state.dock.splice(target, 0, id);
        changed = true;
      }
    }
  } else if (res.unpin) {
    if (state.dock.includes(id)) {
      state.dock = state.dock.filter((x) => x !== id);
      leaving.push(id);
      changed = true;
    }
  }
  if (!changed) return;
  persist();
  applyUiPrefs();
  buildDock({ prev, leavingId: leaving[0] || null });
  syncLaunchpadPins(leaving);
}

function onPinDown(event) {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  const launchBtn = event.target.closest('[data-dock-launchpad]');
  if (launchBtn) return;
  const dockBtn = event.target.closest('[data-dock-app]');
  const lpBtn = !dockBtn && event.target.closest('.lp-app');
  if (!dockBtn && !lpBtn) return;
  const appId = dockBtn ? dockBtn.dataset.dockApp : lpBtn.dataset.appId;
  if (!APP_MAP[appId]) return;
  pinDrag = {
    appId, from: dockBtn ? 'dock' : 'launchpad', el: dockBtn || lpBtn, id: event.pointerId,
    x: event.clientX, y: event.clientY, started: false, overDock: false, unpin: false, ghost: null,
    holdTimer: window.setTimeout(() => { if (pinDrag && pinDrag.id === event.pointerId) startPinDrag(); }, 300),
  };
  try { (dockBtn || lpBtn).setPointerCapture?.(event.pointerId); } catch (_) { /* ignore */ }
}

appDock.addEventListener('pointerdown', onPinDown);
launchpadGrid.addEventListener('pointerdown', onPinDown);
window.addEventListener('pointermove', movePinDrag, { passive: true });
window.addEventListener('pointerup', endPinDrag);
window.addEventListener('pointercancel', endPinDrag);
[appDock, launchpadGrid].forEach((el) => {
  el.addEventListener('touchmove', (event) => { if (pinDrag?.started) event.preventDefault(); }, { passive: false });
  el.addEventListener('contextmenu', (event) => event.preventDefault());
});
// Once a pin drag has started, keep the browser from claiming the touch as a scroll.
window.addEventListener('touchmove', (event) => {
  if (pinDrag?.started && event.cancelable) event.preventDefault();
}, { passive: false, capture: true });

appDock.addEventListener('click', (event) => {
  if (performance.now() - dockDragAt < 300) { event.preventDefault(); event.stopPropagation(); return; }
  const returnBtn = event.target.closest('[data-dock-return]');
  if (returnBtn) { openReturnPrompt(); return; }
  const launchBtn = event.target.closest('[data-dock-launchpad]');
  if (launchBtn) { toggleLaunchpad(); return; }
  const appBtn = event.target.closest('[data-dock-app]');
  if (appBtn) openApp(appBtn.dataset.dockApp, appBtn.querySelector('.dock-app__icon') || appBtn);
});

launchpadEl.addEventListener('click', (event) => {
  if (performance.now() - dockDragAt < 320) return;
  if (performance.now() - lpNotifSwipedAt < 280) return;
  if (event.target.closest('#lp-search-clear')) {
    lpSearch.value = '';
    buildLaunchpad('');
    return;
  }
  const dismiss = event.target.closest('[data-lp-notif-dismiss]');
  if (dismiss) {
    const el = dismiss.closest('.lp-notif');
    dismissNotification(dismiss.dataset.lpNotifDismiss, { animateEl: el });
    return;
  }
  const notif = event.target.closest('[data-lp-notif]');
  if (notif) { openNotificationTarget(notif.dataset.lpNotif); return; }
  const appBtn = event.target.closest('[data-app-id]');
  if (appBtn) {
    openApp(appBtn.dataset.appId, appBtn.querySelector('.lp-app__icon') || appBtn);
    return;
  }
});

lpSearch.addEventListener('input', () => buildLaunchpad(lpSearch.value));
lpSearch.addEventListener('focus', () => openSoftKeyboard(lpSearch));
lpSearch.addEventListener('pointerdown', () => openSoftKeyboard(lpSearch));

// Swipe a launchpad notification to the left to dismiss it. The launchpad
// itself has no swipe-down close gesture.
lpNotifs.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  if (event.target.closest('.lp-notif__x')) return;
  const card = event.target.closest('.lp-notif');
  if (!card) return;
  lpNotifSwipe = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, locked: null, card };
  card.classList.add('is-swiping');
  try { card.setPointerCapture?.(event.pointerId); } catch (_) { /* ignore */ }
});
window.addEventListener('pointermove', (event) => {
  const s = lpNotifSwipe;
  if (!s || s.id !== event.pointerId) return;
  const dx = event.clientX - s.x;
  const dy = event.clientY - s.y;
  if (!s.locked) {
    if (Math.hypot(dx, dy) < 6) return;
    s.locked = Math.abs(dx) > Math.abs(dy) * 0.8 ? 'x' : 'y';
    if (s.locked === 'y') { s.card.classList.remove('is-swiping'); lpNotifSwipe = null; return; }
  }
  s.dx = Math.min(0, dx);
  s.card.style.transform = `translateX(${s.dx.toFixed(1)}px)`;
  s.card.style.opacity = String(Math.max(0.25, 1 + s.dx / 260));
}, { passive: true });
function endLpNotifSwipe(event) {
  const s = lpNotifSwipe;
  if (!s || s.id !== event.pointerId) return;
  lpNotifSwipe = null;
  s.card.classList.remove('is-swiping');
  s.card.style.transform = '';
  s.card.style.opacity = '';
  if (s.locked === 'x' && s.dx < -64) {
    lpNotifSwipedAt = performance.now();
    dismissNotification(s.card.dataset.lpNotif, { animateEl: s.card });
  }
}
window.addEventListener('pointerup', endLpNotifSwipe);
window.addEventListener('pointercancel', endLpNotifSwipe);
lpNotifs.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const card = event.target.closest('.lp-notif');
  if (!card || event.target.closest('button')) return;
  event.preventDefault();
  openNotificationTarget(card.dataset.lpNotif);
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
  anims: [],
  lastOrigin: null,
};

function cancelAppAnims() {
  while (appRuntime.anims.length) {
    const anim = appRuntime.anims.pop();
    try { anim.cancel(); } catch (_) { /* ignore */ }
  }
}

function appFlatColor(def) {
  return `color-mix(in srgb, ${def?.accent || '#5b8def'} 16%, #0d1016)`;
}

function clearAppTimers() {
  while (appRuntime.timers.length) window.clearTimeout(appRuntime.timers.pop());
  window.clearTimeout(appRuntime.transition);
  appRuntime.transition = 0;
  cancelAppAnims();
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
  delete appSurface.dataset.dragY;
  appWindow.classList.remove('is-revealed');
  appWindow.style.transition = '';
  appWindow.style.transform = '';
  appWindow.style.opacity = '';
  appSplash.classList.remove('is-gone', 'is-centered', 'is-stuck', 'is-doing');
  try { appSplash.getAnimations?.().forEach((a) => { try { a.cancel(); } catch (_) { /* ignore */ } }); } catch (_) { /* ignore */ }
  appSplash.style.transition = '';
  appSplash.style.opacity = '';
  appSplash.style.transform = '';
  appSplash.style.filter = '';
  appSplash.setAttribute('aria-hidden', 'true');
  if (appRuntime.splashAnim) {
    try { appRuntime.splashAnim.cancel(); } catch (_) { /* ignore */ }
    appRuntime.splashAnim = null;
  }
  // The closing app must never leave its icon behind in the middle of the screen.
  appSplashIconWrap.style.transform = '';
  appSplashIconWrap.style.opacity = '';
  appSplashIconWrap.style.borderRadius = '';
  appSplashIconWrap.getAnimations?.().forEach((a) => { try { a.cancel(); } catch (_) { /* ignore */ } });
  appSplashIcon.src = '';
  appSplashName.textContent = '';
  appSplashNote.textContent = '';
  appHomePill.classList.remove('is-active');
}

function finishAppClose(skipResume = false) {
  clearAppTimers();
  cancelAppAnims();
  try { appSplashIconWrap.getAnimations?.().forEach((a) => a.cancel()); } catch (_) { /* ignore */ }
  if (appController && typeof appController.destroy === 'function') {
    try { appController.destroy(); } catch (err) { console.warn('[app] destroy failed', err); }
  }
  appController = null;
  activeApp = null;
  appOptionsData = {};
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
  if (skipResume || appRuntime.closing || prefersReducedMotion()) {
    finishAppClose(skipResume);
    return;
  }
  // The app centers, morphs into its icon and fades while the stack zooms back.
  appRuntime.closing = true;
  cancelAppAnims();
  try { appSplashIconWrap.getAnimations?.().forEach((a) => a.cancel()); } catch (_) { /* ignore */ }
  appSplash.classList.add('is-gone');
  const W = window.innerWidth;
  const H = window.innerHeight;
  const targetSize = Math.max(64, Math.min(132 * uiScale, H * 0.3));
  const sx = targetSize / W;
  const sy = targetSize / H;
  const tx = W / 2 - targetSize / 2;
  const ty = H / 2 - targetSize / 2;
  const surf = appSurface;
  surf.style.transformOrigin = '0 0';
  let anim = null;
  try {
    anim = surf.animate([
      { transform: 'translate(0px, 0px) scale(1, 1)', borderRadius: '0px', opacity: 1, filter: 'blur(0px)' },
      { transform: `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`, borderRadius: `${Math.round(targetSize * 0.24)}px`, opacity: 0, filter: 'blur(1.5px)' },
    ], { duration: 360, easing: 'cubic-bezier(0.32, 0, 0.2, 1)', fill: 'both' });
  } catch (_) { /* no WAAPI */ }
  // Hide the stack app state right away so the background zooms back smoothly.
  appStage.classList.add('is-closing');
  window.clearTimeout(appRuntime.transition);
  appRuntime.transition = window.setTimeout(() => {
    appRuntime.transition = 0;
    try { anim?.cancel(); } catch (_) { /* ignore */ }
    finishAppClose();
  }, 360);
}

function openApp(id, originEl = null, options = null) {
  const def = getApp(id);
  if (!def) return;
  lastAppActivityAt = performance.now();

  let originRect = null;
  if (originEl && typeof originEl.getBoundingClientRect === 'function') {
    const r = originEl.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) originRect = { left: r.left, top: r.top, width: r.width, height: r.height };
  } else {
    const dockBtn = appDock.querySelector(`[data-dock-app="${id}"] .dock-app__icon`);
    if (dockBtn) {
      const r = dockBtn.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) originRect = { left: r.left, top: r.top, width: r.width, height: r.height };
    }
  }
  appOptionsData = options && typeof options === 'object' ? { ...options } : {};

  // Leaving another app directly (Widget Board quick apps).
  if (isEditorOpen()) closeStackEditor(true);
  if (activeApp) finishAppClose(true);
  if (isControlOpen()) closeControlCenter(true);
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

  // Splash content is only used by apps that keep a launch screen (App Store).
  const sticky = !!def.stickySplash;
  appSplashIcon.src = `apps/icons/${id}.png`;
  appSplashIcon.alt = '';
  appSplashName.textContent = def.name;
  appSplashNote.textContent = sticky ? (def.splashNote || def.blurb || 'Not available yet') : '';
  const targetSize = Math.max(76, Math.min(148 * uiScale, window.innerHeight * 0.31));
  appSplashIconWrap.style.width = `${Math.round(targetSize)}px`;
  appSplashIconWrap.style.height = `${Math.round(targetSize)}px`;
  appStage.style.setProperty('--app-flat', appFlatColor(def));
  appRuntime.lastOrigin = originRect;

  syncRotationPause();
  window.clearTimeout(chromeTimer);
  chromeTimer = 0;
  dockEl.classList.remove('is-visible');
  appDock.classList.remove('is-visible');
  window.clearTimeout(islandTimer);
  renderIsland();

  if (sticky) {
    appSplash.setAttribute('aria-hidden', 'false');
    appSplash.classList.add('is-stuck', 'is-centered');
    appWindow.setAttribute('aria-hidden', 'true');
    appStage.classList.add('is-stuck');
    return;
  }

  // No splash page. The app lifts off its icon, stretches to full screen, and
  // the UI masks in over the app's flat background colour.
  appSplash.setAttribute('aria-hidden', 'true');
  appSplash.classList.add('is-gone');
  appWindow.setAttribute('aria-hidden', 'false');
  const W = window.innerWidth;
  const H = window.innerHeight;
  const from = originRect || {
    left: W / 2 - targetSize / 2, top: H / 2 - targetSize / 2, width: targetSize, height: targetSize,
  };
  const sx = from.width / W;
  const sy = from.height / H;
  appSurface.style.transformOrigin = '0 0';
  appSurface.style.borderRadius = `${Math.round(from.width * 0.24)}px`;
  if (!prefersReducedMotion()) {
    try {
      const lift = appSurface.animate([
        { transform: `translate(${from.left.toFixed(1)}px, ${from.top.toFixed(1)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`, borderRadius: `${Math.round(from.width * 0.24)}px` },
        { transform: 'translate(0px, 0px) scale(1.012, 1.012)', borderRadius: '18px', offset: 0.72 },
        { transform: 'translate(0px, 0px) scale(1, 1)', borderRadius: '0px' },
      ], { duration: 680, easing: 'cubic-bezier(0.05, 0.7, 0.1, 1)', fill: 'both' });
      appRuntime.anims.push(lift);
      const wash = appBackdrop.animate([
        { opacity: 0 }, { opacity: 1 },
      ], { duration: 460, delay: 80, easing: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'both' });
      appRuntime.anims.push(wash);
      const ui = appWindow.animate([
        { opacity: 0, clipPath: 'inset(10% 8% 10% 8% round 34px)', transform: 'scale(1.015)' },
        { opacity: 1, clipPath: 'inset(0% 0% 0% 0% round 0px)', transform: 'scale(1)' },
      ], { duration: 640, delay: 170, easing: 'cubic-bezier(0.05, 0.7, 0.1, 1)', fill: 'both' });
      appRuntime.anims.push(ui);
    } catch (_) { /* no WAAPI */ }
  }
  appStage.classList.add('is-revealing');
  appWindow.classList.add('is-revealed');
  appHomePill.classList.add('is-active');
  appTimer(() => {
    cancelAppAnims();
    appSurface.style.transform = '';
    appSurface.style.borderRadius = '';
    appWindow.style.opacity = '';
    appWindow.style.clipPath = '';
    appWindow.style.transform = '';
    appSplash.classList.remove('is-gone');
    try { appWindow.focus({ preventScroll: true }); } catch (_) { /* ignore */ }
  }, prefersReducedMotion() ? 30 : 840);
}

function finishSwipeClose() {
  if (!activeApp || appRuntime.closing) return;
  appRuntime.drag = null;
  appStage.classList.remove('is-dragging');
  appSurface.style.transition = '';
  appSurface.style.transform = '';
  appSurface.style.opacity = '';
  appSurface.style.borderRadius = '';
  appSurface.style.transformOrigin = '';
  delete appSurface.dataset.dragY;
  appWindow.style.transition = '';
  appWindow.style.transform = '';
  appWindow.style.opacity = '';
  closeApp();
}

function appBeginDrag(event) {
  if (!activeApp || appRuntime.closing) return;
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  const onPill = !!event.target.closest('#app-home-pill');
  const nearBottom = event.clientY >= window.innerHeight - 46 * Math.max(0.85, Math.min(uiScale, 1.3));
  if (!onPill && !nearBottom) return;
  if (!onPill && event.target.closest('input, textarea, select, [role="slider"]')) return;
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
    window.clearTimeout(appRuntime.transition);
    appSurface.style.transition = 'none';
    appSplash.classList.add('is-gone');
  }
  appRuntime.clickGuardUntil = performance.now() + 380;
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
  appRuntime.clickGuardUntil = performance.now() + 380;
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
  appWindow.style.transition = '';
  appWindow.style.transform = '';
  appWindow.style.opacity = '';
  window.clearTimeout(appRuntime.transition);
  appRuntime.transition = window.setTimeout(() => {
    appRuntime.transition = 0;
    appSurface.style.transition = '';
  }, 440);
}

// A swipe that starts on a button must not also count as a button tap.
document.addEventListener('click', (event) => {
  if (performance.now() < (appRuntime.clickGuardUntil || 0) && activeApp) {
    event.preventDefault();
    event.stopPropagation();
  }
}, true);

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
  let photoStack = state.stacks.find((s) => s.type === 'photo');
  if (!photoStack) {
    photoStack = { id: nextStackId('photo'), type: 'photo', variant: 'stacked', title: '' };
    state.stacks.push(photoStack);
    persist();
    rotation.setFaces(rotationFaceDefs(), { currentId: rotation.currentId });
  }
  if (rotation) rotation.goTo(photoStack.id, { source: 'api' });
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
  try { sfx.stopAll(); } catch (_) { /* ignore */ }
  if (frameOpen()) closePictureFrame();
  if (activeApp) finishAppClose(true);
}

/* Return is a shell button, not an app: it asks before closing HorizonOS. */
function openReturnPrompt() {
  if (returnPromptOpen() || returnClosedOpen()) return;
  closeSoftKeyboard();
  app.dataset.return = 'prompt';
  returnPromptEl.setAttribute('aria-hidden', 'false');
  window.clearTimeout(chromeTimer);
  chromeTimer = 0;
  syncRotationPause();
  renderIsland();
  window.requestAnimationFrame(() => { try { document.getElementById('return-cancel')?.focus({ preventScroll: true }); } catch (_) { /* ignore */ } });
}

function closeReturnPrompt() {
  if (!returnPromptOpen()) return;
  app.dataset.return = 'idle';
  blurInside(returnPromptEl);
  returnPromptEl.setAttribute('aria-hidden', 'true');
  if (isLaunchpadOpen()) { renderIsland(); return; }
  resumeAfterOverlay();
  renderIsland();
}

function confirmReturn() {
  if (!returnPromptOpen()) return;
  returnPromptEl.setAttribute('aria-hidden', 'true');
  if (isLaunchpadOpen()) closeLaunchpad(true);
  if (isManagerOpen()) closeManager(true);
  if (musicOpen()) closeMusic();
  prepareReturn();
  try { window.close(); } catch (_) { /* browser may block closing */ }
  window.setTimeout(() => {
    app.dataset.return = 'closed';
    returnClosedEl.setAttribute('aria-hidden', 'false');
    window.clearTimeout(chromeTimer);
    chromeTimer = 0;
    dockEl.classList.remove('is-visible');
    appDock.classList.remove('is-visible');
    renderIsland();
  }, 160);
}

function reopenFromClosed() {
  returnClosedEl.setAttribute('aria-hidden', 'true');
  app.dataset.return = 'closed';
  window.location.reload();
}

/* ==========================================================================
   System update: save, download, restart, splash
   ========================================================================== */
let updateInstalling = false;
let updateNotifSkipped = false;

function updateInfo() {
  const available = state.system?.version !== APP_VERSION;
  return {
    available,
    current: state.system?.version || BASE_VERSION,
    latest: APP_VERSION,
    installing: updateInstalling,
    connected: network.isConnected(),
    network: network.getInfo(),
  };
}

function ensureUpdateNotification() {
  if (!updateInfo().available || updateNotifSkipped) return;
  if (state.system.pendingSplash === APP_VERSION) return;
  if ((state.notifications || []).some((n) => n.id === UPDATE_NOTIF_ID)) return;
  state.notifications.unshift({
    id: UPDATE_NOTIF_ID,
    app: 'settings',
    title: 'System update available',
    body: `HorizonOS v${APP_VERSION} is ready to install. Open Settings to update.`,
    ts: Date.now(),
  });
  state.notifications = state.notifications.slice(0, 30);
  persist();
  syncNotificationDots();
  if (isLaunchpadOpen()) { renderLaunchpadNotifications(); layoutLaunchpad(); }
}

function setUpdateProgress(percent, title, note) {
  const p = Math.max(0, Math.min(100, Math.round(percent)));
  const fill = updateProgressEl.querySelector('#up-fill');
  const pct = updateProgressEl.querySelector('#up-percent');
  const t = updateProgressEl.querySelector('#up-title');
  const n = updateProgressEl.querySelector('#up-note');
  if (fill) fill.style.width = `${p}%`;
  if (pct) pct.textContent = `${p}%`;
  if (title && t) t.textContent = title;
  if (note && n) n.textContent = note;
}

function showUpdateProgress(show) {
  if (!updateProgressEl) return;
  updateProgressEl.classList.toggle('is-open', !!show);
  updateProgressEl.setAttribute('aria-hidden', show ? 'false' : 'true');
}

function showUpdateSplash() {
  if (!updateSplashEl) return;
  updateSplashEl.classList.remove('is-leaving');
  updateSplashEl.classList.add('is-open');
  updateSplashEl.setAttribute('aria-hidden', 'false');
  window.clearTimeout(chromeTimer);
  chromeTimer = 0;
  dockEl.classList.remove('is-visible');
  appDock.classList.remove('is-visible');
  renderIsland();
}

function hideUpdateSplash() {
  if (!updateSplashEl || !updateSplashEl.classList.contains('is-open')) return;
  updateSplashEl.classList.add('is-leaving');
  window.setTimeout(() => {
    updateSplashEl.classList.remove('is-open', 'is-leaving');
    updateSplashEl.setAttribute('aria-hidden', 'true');
    resumeAfterOverlay();
    renderIsland();
  }, prefersReducedMotion() ? 30 : 360);
}

function maybeShowUpdateSplash() {
  if (state.system?.pendingSplash === APP_VERSION) {
    state.system.version = APP_VERSION;
    state.system.pendingSplash = '';
    // Remove the update notification now that the update is installed.
    state.notifications = (state.notifications || []).filter((n) => n.id !== UPDATE_NOTIF_ID);
    persist();
    window.setTimeout(() => showUpdateSplash(), 80);
    return true;
  }
  ensureUpdateNotification();
  return false;
}

async function startSystemUpdate() {
  const info = updateInfo();
  if (info.installing) return { ok: false, reason: 'busy' };
  if (!info.available) return { ok: false, reason: 'latest' };
  if (!network.isConnected()) {
    pushNotification('settings', 'Update needs Wi-Fi', `Connect to Wi-Fi or turn Wi-Fi on to download HorizonOS v${APP_VERSION}.`, { silent: true });
    return { ok: false, reason: 'offline' };
  }
  updateInstalling = true;
  closeSoftKeyboard();
  window.clearTimeout(chromeTimer);
  chromeTimer = 0;
  dockEl.classList.remove('is-visible');
  appDock.classList.remove('is-visible');
  setUpdateProgress(0, 'Updating HorizonOS', 'Saving your data…');
  showUpdateProgress(true);
  renderIsland();
  await new Promise((r) => window.setTimeout(r, 380));
  // 1. Save everything.
  persist();
  setUpdateProgress(24, 'Updating HorizonOS', 'Saving your data…');
  await new Promise((r) => window.setTimeout(r, 420));
  // 2. Download the update package.
  setUpdateProgress(32, 'Downloading update', `Downloading HorizonOS v${APP_VERSION}…`);
  const download = fetch('./manifest.json', { cache: 'no-store' }).catch(() => null);
  for (let p = 36; p <= 78; p += 6) {
    setUpdateProgress(p, 'Downloading update', `Downloading HorizonOS v${APP_VERSION}…`);
    await new Promise((r) => window.setTimeout(r, 110));
  }
  await download;
  setUpdateProgress(84, 'Almost ready', 'Preparing to restart…');
  await new Promise((r) => window.setTimeout(r, 300));
  // 3. Restart and activate.
  setUpdateProgress(92, 'Restarting HorizonOS', 'Activating the update…');
  await new Promise((r) => window.setTimeout(r, 480));
  setUpdateProgress(100, 'Restarting HorizonOS', 'Activation complete');
  state.system.version = APP_VERSION;
  state.system.pendingSplash = APP_VERSION;
  state.notifications = (state.notifications || []).filter((n) => n.id !== UPDATE_NOTIF_ID);
  persist();
  await new Promise((r) => window.setTimeout(r, 260));
  try { window.location.reload(); } catch (_) { /* reload blocked */ }
  // If the browser does not reload (for example in a sandboxed preview), show the splash directly.
  window.setTimeout(() => {
    updateInstalling = false;
    showUpdateProgress(false);
    if (!maybeShowUpdateSplash()) showUpdateSplash();
  }, 1300);
  return { ok: true };
}

/* ==========================================================================
   Shared actions: refresh, caches, notifications, fullscreen
   ========================================================================== */
async function refreshAllData() {
  if (!network.isConnected()) {
    pushNotification('system', 'Wi-Fi is off', 'Turn Wi-Fi on to refresh weather and news.', { silent: true });
    if (activeApp) appController?.refresh?.();
    return;
  }
  await Promise.allSettled([weather.load({ force: true }), news.load({ force: true })]);
  if (activeApp) appController?.refresh?.();
  pushNotification('system', 'Synced', 'Weather and news are up to date.');
}

async function clearAppCaches() {
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch (_) { /* ignore */ }
  return true;
}

function pushNotification(appId, title, body, opts = {}) {
  const n = {
    id: opts.id ? String(opts.id) : `n-${Date.now().toString(36)}-${Math.floor(Math.random() * 999)}`,
    app: String(appId || 'system'),
    title: String(title || 'Notification').slice(0, 80),
    body: String(body || '').slice(0, 200),
    ts: Date.now(),
  };
  state.notifications = (state.notifications || []).filter((it) => it.id !== n.id);
  state.notifications.unshift(n);
  state.notifications = state.notifications.slice(0, 30);
  persist();
  syncNotificationDots();
  if (isLaunchpadOpen()) renderLaunchpadNotifications();
  if (isControlOpen()) syncControlCenter();
  if (!opts.silent) {
    const id = String(appId || 'system');
    const cat = id === 'calendar' ? 'calendar' : id === 'reminders' ? 'reminders' : id === 'news' ? 'news' : 'alert';
    try { sfx.playAlert(cat); } catch (_) { /* audio blocked */ }
  }
  try { if (navigator.vibrate && !state.ui.dnd) navigator.vibrate(14); } catch (_) { /* optional */ }
  return n;
}

/* Category alerts: due Calendar events, timed Reminders, and new top News stories. */
let lastDueCheck = 0;
function checkDueAlerts() {
  const now = Date.now();
  if (now - lastDueCheck < 5000) return;
  lastDueCheck = now;
  const d = new Date(now);
  const iso = todayIso(d);
  const nowMin = d.getHours() * 60 + d.getMinutes();
  let changed = false;
  for (const ev of state.calendar?.events || []) {
    if (!ev || ev.alerted || ev.date !== iso || !ev.time) continue;
    const [h, m] = String(ev.time).split(':').map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) continue;
    const due = h * 60 + m;
    if (nowMin >= due && nowMin - due <= 1) {
      ev.alerted = true;
      changed = true;
      pushNotification('calendar', 'Calendar', `${ev.title} · ${ev.time}`);
    }
  }
  for (const r of state.reminders || []) {
    if (!r || r.done || r.alerted) continue;
    const at = Number(r.remindAt) || 0;
    if (at && now >= at && now - at < 10 * 60 * 1000) {
      r.alerted = true;
      changed = true;
      pushNotification('reminders', 'Reminders', r.text || 'Reminder');
    }
  }
  if (changed) persist();
}

let newsTopSeen = null;
let newsAlertPrimed = false;
function watchNewsAlerts(data) {
  const items = Array.isArray(data?.items) ? data.items : [];
  const top = items[0];
  const id = top ? String(top.id || top.title || '') : '';
  // Offline fallback cards are not breaking news.
  if (!id || /^sample-/.test(id) || /offline/i.test(String(top.source || ''))) return;
  if (!newsAlertPrimed) { newsAlertPrimed = true; newsTopSeen = id; return; }
  if (newsTopSeen && id !== newsTopSeen) pushNotification('news', 'News', top.title || 'New top story');
  newsTopSeen = id;
}

let fsTriedAt = -1e9;
function requestAppFullscreen() {
  if (!state.ui.fullscreen || document.fullscreenElement) return;
  const now = performance.now();
  if (now - fsTriedAt < 2500) return;
  fsTriedAt = now;
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req) return;
  try {
    const p = req.call(el, { navigationUI: 'hide' });
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch (_) { /* not allowed here */ }
  try { const p = screen.orientation?.lock?.('landscape'); if (p && p.catch) p.catch(() => {}); } catch (_) { /* ignore */ }
  try { const p = navigator.keyboard?.lock?.(); if (p && p.catch) p.catch(() => {}); } catch (_) { /* ignore */ }
}

function exitAppFullscreen() {
  try {
    if (document.fullscreenElement && document.exitFullscreen) {
      const p = document.exitFullscreen();
      if (p && p.catch) p.catch(() => {});
    }
  } catch (_) { /* ignore */ }
}

/* ==========================================================================
   Stack Editor — pick a category, preset, style and name, then add
   ========================================================================== */
const SE_CATS = [
  { id: 'all', label: 'All', icon: 'grid', types: STACK_TYPE_IDS },
  { id: 'essentials', label: 'Essentials', icon: 'sparkle', types: ['home', 'photo', 'weather', 'news'] },
  { id: 'clocks', label: 'Clocks', icon: 'clock', types: ['analog', 'digital', 'modular'] },
  { id: 'planner', label: 'Planner', icon: 'calendar', types: ['calendar', 'reminders', 'notes'] },
  { id: 'play', label: 'Play', icon: 'trophy', types: ['game-center'] },
];
const se = { tab: 'type', cat: 'all', type: 'analog', variant: 'classic', title: '', editId: null };

function seCatTypes() {
  return (SE_CATS.find((c) => c.id === se.cat) || SE_CATS[0]).types;
}

function openStackEditor(stackId = null) {
  if (isEditorOpen() || manager.reordering) return;
  manager.lifted = false;
  manager.dragX = 0;
  renderManager();
  const editing = stackId ? stackById(stackId) : null;
  se.editId = editing ? editing.id : null;
  se.cat = 'all';
  if (editing) {
    se.tab = 'style';
    se.type = editing.type;
    se.variant = normalizeVariant(editing.type, editing.variant);
    se.title = editing.title || '';
  } else {
    se.tab = 'type';
    if (!STACK_TYPE_IDS.includes(se.type)) se.type = 'analog';
    se.variant = normalizeVariant(se.type, se.variant);
    se.title = '';
  }
  app.dataset.editor = 'open';
  stackEditorEl.setAttribute('aria-hidden', 'false');
  renderStackEditor();
  renderIsland();
}

function closeStackEditor(skipManager = false) {
  if (!isEditorOpen()) return;
  app.dataset.editor = 'closed';
  blurInside(stackEditorEl);
  stackEditorEl.setAttribute('aria-hidden', 'true');
  closeSoftKeyboard();
  if (!skipManager && isManagerOpen()) { buildManagerCards(); renderManager(); }
  renderIsland();
}

function renderStackEditor() {
  const meta = FACE_META[se.type] || FACE_META.home;
  const count = state.stacks.length;
  const atMax = count >= MAX_FACES;
  seIcon.innerHTML = icon(meta.icon, 20, 2);
  seTitle.textContent = se.title.trim() || (se.editId ? 'Edit stack' : `New ${FACE_TITLES[se.type] || 'stack'}`);
  stackEditorEl.querySelectorAll('[data-se-tab]').forEach((b) => {
    const on = b.dataset.seTab === se.tab;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  seCats.innerHTML = SE_CATS.map((c) => `
    <button class="se-cat ripple-host${c.id === se.cat ? ' is-active' : ''}" type="button" data-se-cat="${c.id}" aria-pressed="${c.id === se.cat}">
      <span>${icon(c.icon, 16)}</span><small>${c.label}</small>
    </button>`).join('');
  const variant = normalizeVariant(se.type, se.variant);
  seStage.innerHTML = `
    <div class="se-preview-wrap">
      <div class="se-preview${se.tab === 'style' ? ' is-swapping' : ''}" id="se-preview">${previewHTML(se.type, variant)}</div>
      <div class="se-preview__meta"><strong>${escapeHTML(se.title.trim() || FACE_TITLES[se.type] || 'Stack')}</strong><small>${escapeHTML(meta.tag)}</small></div>
    </div>`;
  if (se.tab === 'type') {
    const types = seCatTypes();
    seCustom.innerHTML = `
      <div class="se-custom__head"><span class="app-eyebrow">${icon('layers', 13)} Stack type</span><small>${types.length} preset${types.length === 1 ? '' : 's'}</small></div>
      <div class="se-list hide-scrollbar">
        ${types.map((type) => {
          const m = FACE_META[type] || FACE_META.home;
          return `<button class="se-type-row ripple-host${type === se.type ? ' is-active' : ''}" type="button" data-se-type="${type}" aria-pressed="${type === se.type}">
            <span class="se-type-row__thumb" style="background:${m.bg}">${icon(m.icon, 20, 1.9)}</span>
            <span class="se-type-row__text"><strong>${escapeHTML(FACE_TITLES[type] || type)}</strong><small>${escapeHTML(m.tag)}</small></span>
            <span class="se-type-row__check">${icon(type === se.type ? 'check' : 'plus', 14, 2.4)}</span>
          </button>`;
        }).join('')}
      </div>`;
  } else if (se.tab === 'style') {
    const variants = FACE_VARIANTS[se.type] || [];
    seCustom.innerHTML = `
      <div class="se-custom__head"><span class="app-eyebrow">${icon('palette', 13)} Style</span><small>${variants.length} look${variants.length === 1 ? '' : 's'}</small></div>
      <div class="se-list hide-scrollbar">
        ${variants.map((v) => `
          <button class="se-style-row ripple-host${v.id === variant ? ' is-active' : ''}" type="button" data-se-variant="${escapeHTML(v.id)}" aria-pressed="${v.id === variant}">
            <span class="se-style-row__art">${previewHTML(se.type, v.id)}</span>
            <span class="se-style-row__text"><strong>${escapeHTML(v.label)}</strong><small>${escapeHTML(FACE_TITLES[se.type] || '')} · ${escapeHTML(v.label)}</small></span>
            <span class="se-type-row__check">${icon(v.id === variant ? 'check' : 'plus', 14, 2.4)}</span>
          </button>`).join('')}
      </div>`;
  } else {
    seCustom.innerHTML = `
      <div class="se-custom__head"><span class="app-eyebrow">${icon('edit', 13)} Details</span><small>${count} / ${MAX_FACES} stacks used</small></div>
      <div class="se-details hide-scrollbar">
        <label class="se-field"><span>Stack name</span>
          <input id="se-name" type="text" inputmode="none" autocomplete="off" maxlength="30" placeholder="${escapeHTML(FACE_TITLES[se.type] || 'Stack')}" value="${escapeHTML(se.title)}" aria-label="Stack name">
        </label>
        <div class="se-info-card">
          <div><small>Type</small><strong>${escapeHTML(FACE_TITLES[se.type] || '')}</strong></div>
          <div><small>Style</small><strong>${escapeHTML((FACE_VARIANTS[se.type] || []).find((v) => v.id === variant)?.label || 'Default')}</strong></div>
          <div><small>Rotation</small><strong>${state.rotationDuration}s per stack</strong></div>
        </div>
        <p class="se-detail-note">${escapeHTML(meta.tag)}. You can change the type, style, and name at any time.</p>
      </div>`;
    const input = seCustom.querySelector('#se-name');
    if (input) input.addEventListener('input', () => {
      se.title = input.value;
      const metaName = seStage.querySelector('.se-preview__meta strong');
      if (metaName) metaName.textContent = se.title.trim() || FACE_TITLES[se.type] || 'Stack';
      seTitle.textContent = se.title.trim() || (se.editId ? 'Edit stack' : `New ${FACE_TITLES[se.type] || 'stack'}`);
    });
  }
  seAdd.disabled = atMax && !se.editId;
  seAdd.textContent = se.editId ? 'Save changes' : atMax ? 'Limit reached' : 'Add stack';
  syncRealPreviewScale(stackEditorEl);
  try {
    seStage.firstElementChild?.animate([{ opacity: 0, transform: 'translateY(8px) scale(0.985)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(0.05, 0.7, 0.1, 1)' });
  } catch (_) { /* ignore */ }
}

function editorSelectType(type) {
  if (!STACK_TYPE_IDS.includes(type)) return;
  se.type = type;
  se.variant = defaultVariantFor(type);
  se.title = '';
  renderStackEditor();
}

function addStackFromEditor() {
  if (se.editId) {
    const stack = stackById(se.editId);
    if (!stack) { closeStackEditor(); return; }
    const wasCurrent = currentFace === stack.id;
    stack.type = se.type;
    stack.variant = normalizeVariant(se.type, se.variant);
    stack.title = se.title.trim().slice(0, 30);
    persist();
    rotation.setFaces(rotationFaceDefs(), { currentId: currentFace });
    closeStackEditor(true);
    const ids = enabledIds();
    manager.index = Math.max(0, ids.indexOf(stack.id));
    buildManagerCards();
    renderManager();
    if (wasCurrent) applyFace(stack.id, { source: 'editor', force: true });
    else if (rotation.currentId !== currentFace) applyFace(rotation.currentId, { source: 'editor' });
    const card = fmTrack.querySelector(`.fm-card[data-fm-face="${stack.id}"]`);
    if (card) {
      card.classList.add('is-arriving');
      window.setTimeout(() => card.classList.remove('is-arriving'), 850);
    }
    return;
  }
  if (state.stacks.length >= MAX_FACES) {
    stackEditorEl.classList.remove('is-shake');
    void stackEditorEl.offsetWidth;
    stackEditorEl.classList.add('is-shake');
    return;
  }
  const id = nextStackId(se.type);
  const stack = { id, type: se.type, variant: normalizeVariant(se.type, se.variant), title: se.title.trim().slice(0, 30) };
  state.stacks.push(stack);
  persist();
  rotation.setFaces(rotationFaceDefs(), { currentId: id });
  applyFace(id, { source: 'editor' });
  closeStackEditor(true);
  const ids = enabledIds();
  manager.index = Math.max(0, ids.indexOf(id));
  manager.lifted = false;
  buildManagerCards();
  renderManager();
  // The new stack drops into its place while the other cards make room.
  const card = fmTrack.querySelector(`.fm-card[data-fm-face="${id}"]`);
  if (card) {
    card.classList.add('is-arriving');
    window.setTimeout(() => card.classList.remove('is-arriving'), 850);
  }
  fmTrack.classList.remove('is-drop-in');
  void fmTrack.offsetWidth;
  fmTrack.classList.add('is-drop-in');
  window.setTimeout(() => fmTrack.classList.remove('is-drop-in'), 900);
  try { currentStack()?.id === id && renderIsland(); } catch (_) { /* ignore */ }
}

stackEditorEl.addEventListener('click', (event) => {
  const tab = event.target.closest('[data-se-tab]');
  if (tab) { se.tab = tab.dataset.seTab; renderStackEditor(); return; }
  const cat = event.target.closest('[data-se-cat]');
  if (cat) {
    se.cat = cat.dataset.seCat;
    const types = seCatTypes();
    if (!types.includes(se.type)) { se.type = types[0]; se.variant = defaultVariantFor(se.type); se.title = ''; }
    renderStackEditor();
    return;
  }
  const typeBtn = event.target.closest('[data-se-type]');
  if (typeBtn) { editorSelectType(typeBtn.dataset.seType); return; }
  const variantBtn = event.target.closest('[data-se-variant]');
  if (variantBtn) { se.variant = normalizeVariant(se.type, variantBtn.dataset.seVariant); renderStackEditor(); return; }
});
seCancel.addEventListener('click', () => closeStackEditor());
seAdd.addEventListener('click', addStackFromEditor);

/* ==========================================================================
   Control Center — pull down from the top edge
   ========================================================================== */
let ccOpenAt = -1e9;
let ccCloseDrag = null;

function ccDateLabel() {
  const now = new Date();
  return `${now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })} · ${now.getHours() % 12 || 12}:${pad2(now.getMinutes())} ${now.getHours() >= 12 ? 'PM' : 'AM'}`;
}

function ccMediaHTML() {
  const st = sound.getState();
  const active = st.playing || st.position > 0.4;
  if (!active) {
    return `<div class="cc-media cc-media--idle"><span class="cc-media__art cc-media__art--idle">${icon('music', 22)}</span><div class="cc-media__text"><strong>Nothing playing</strong><small>Open Music to add songs</small></div><button class="cc-pill-btn ripple-host" type="button" data-cc-shortcut="musicapp">${icon('music', 15)} Music</button></div>`;
  }
  return `
    <div class="cc-media">
      <span class="cc-media__art"><img src="${escapeHTML(st.track.cover)}" alt=""></span>
      <div class="cc-media__text"><strong>${escapeHTML(st.track.title)}</strong><small>${escapeHTML(st.track.artist)}${st.muted ? ' · Muted' : ''}</small></div>
      <div class="cc-media__bars" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      <button class="cc-round-btn ripple-host" type="button" data-cc-media="toggle" aria-label="${st.playing ? 'Pause' : 'Play'}">${icon(st.playing ? 'pause' : 'play', 18)}</button>
      <button class="cc-round-btn ripple-host" type="button" data-cc-media="open" aria-label="Open player">${icon('media', 18)}</button>
    </div>`;
}

function ccLiveItems() {
  const items = [];
  const now = Date.now();
  if (state.timer?.running) {
    items.push({ kind: 'timer', icon: 'timer', title: state.timer.label || 'Timer', sub: `${formatClock(Math.max(0, Math.ceil((state.timer.endsAt - now) / 1000)))} left`, app: 'clock', tab: 'timer' });
  }
  const alarm = nextAlarmInfo();
  if (alarm) {
    const d = alarm.when;
    const h = d.getHours() % 12 || 12;
    items.push({ kind: 'alarm', icon: 'alarm', title: alarm.alarm.label || 'Alarm', sub: `Next alarm · ${h}:${pad2(d.getMinutes())} ${d.getHours() >= 12 ? 'PM' : 'AM'}`, app: 'clock', tab: 'alarms' });
  }
  const iso = todayIso();
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const events = (state.calendar?.events || []).filter((e) => e.date === iso && e.time).sort((a, b) => a.time.localeCompare(b.time)).filter((e) => { const [h, m] = e.time.split(':').map(Number); return h * 60 + m >= nowMin; }).slice(0, 2);
  events.forEach((e) => {
    const [h, m] = e.time.split(':').map(Number);
    items.push({ kind: 'event', icon: 'calendar', title: e.title, sub: `${h % 12 || 12}:${pad2(m)} ${h >= 12 ? 'PM' : 'AM'} · Upcoming event`, app: 'calendar' });
  });
  (state.reminders || []).filter((r) => !r.done).slice(0, 2).forEach((r) => {
    items.push({ kind: 'reminder', icon: 'bell', title: r.text, sub: 'Open reminder', app: 'reminders' });
  });
  return items;
}

function renderControlCenter() {
  if (!ccBody) return;
  const ui = state.ui;
  ccBody.innerHTML = `
    <header class="cc-head">
      <div><span class="cc-eyebrow">Control Center</span><h2 id="cc-datetime">${escapeHTML(ccDateLabel())}</h2></div>
      <button class="cc-done ripple-host" type="button" data-cc-close>Done</button>
    </header>
    <div class="cc-top">
      <div class="cc-tiles" data-cc-tiles></div>
      <div class="cc-sliders">
        <div class="cc-slider-row"><span class="cc-slider-ico">${icon('brightness', 17)}</span><div class="cc-slider-main"><div class="cc-slider-head"><small>Brightness</small><b data-m3s-out="brightness">${Math.round(ui.brightness * 100)}%</b></div>${m3Slider({ key: 'brightness', value: ui.brightness, min: 0.25, max: 1, step: 0.05, format: 'percent', ariaLabel: 'Brightness' })}</div></div>
        <div class="cc-slider-row"><span class="cc-slider-ico">${icon('volume', 17)}</span><div class="cc-slider-main"><div class="cc-slider-head"><small>Media volume</small><b data-m3s-out="volume">${Math.round(ui.volume * 100)}%</b></div>${m3Slider({ key: 'volume', value: ui.volume, min: 0, max: 1, step: 0.05, format: 'percent', ariaLabel: 'Media volume' })}</div></div>
        <div class="cc-slider-row"><span class="cc-slider-ico">${icon('alarm', 17)}</span><div class="cc-slider-main"><div class="cc-slider-head"><small>Alarm volume</small><b data-m3s-out="alarmVolume">${Math.round(ui.alarmVolume * 100)}%</b></div>${m3Slider({ key: 'alarmVolume', value: ui.alarmVolume, min: 0, max: 1, step: 0.05, format: 'percent', ariaLabel: 'Alarm volume' })}</div></div>
      </div>
    </div>
    <div data-cc-media-box></div>
    <div class="cc-shortcuts">
      <button class="cc-shortcut ripple-host" type="button" data-cc-shortcut="alarms"><span>${icon('alarm', 20)}</span><strong>Alarms</strong></button>
      <button class="cc-shortcut ripple-host" type="button" data-cc-shortcut="home"><span>${icon('home', 20)}</span><strong>Home</strong></button>
      <button class="cc-shortcut ripple-host" type="button" data-cc-shortcut="frame"><span>${icon('frame', 20)}</span><strong>Picture Frame</strong></button>
      <button class="cc-shortcut ripple-host" type="button" data-cc-shortcut="musicapp"><span>${icon('music', 20)}</span><strong>Music</strong></button>
    </div>`;
  ccSeen = { tiles: new Set(), live: new Set(), notifs: new Set() };
  syncControlCenter();
}

/* In-place Control Center updates: only the parts that changed are touched, new
   rows slide in, and rows that move are nudged with a FLIP animation. */
let ccSeen = { tiles: new Set(), live: new Set(), notifs: new Set() };

function patchKeyedList(container, items, renderItem, { keyAttr = 'data-key', freshClass = 'is-new', seen = null } = {}) {
  if (!container) return;
  const prevTops = new Map();
  const prevEls = new Map();
  Array.from(container.children).forEach((el) => {
    const k = el.getAttribute(keyAttr);
    if (k) { prevEls.set(k, el); prevTops.set(k, el.getBoundingClientRect().top); }
  });
  const keys = new Set(items.map((it) => String(it.key)));
  prevEls.forEach((el, k) => { if (!keys.has(k)) el.remove(); });
  const desired = [];
  items.forEach((it) => {
    const k = String(it.key);
    const html = renderItem(it);
    let el = prevEls.get(k);
    let isFresh = false;
    if (!el || el.dataset.sig !== html) {
      const tmp = document.createElement('template');
      tmp.innerHTML = html.trim();
      const next = tmp.content.firstElementChild;
      if (!next) return;
      next.setAttribute(keyAttr, k);
      next.dataset.sig = html;
      if (el) el.replaceWith(next); else isFresh = true;
      el = next;
    }
    if (isFresh) {
      const already = seen ? seen.has(k) : false;
      if (!already) el.classList.add(freshClass);
      if (seen) seen.add(k);
    }
    desired.push(el);
  });
  desired.forEach((el, i) => {
    const cur = container.children[i] || null;
    if (cur !== el) container.insertBefore(el, cur);
  });
  while (container.children.length > desired.length) container.lastElementChild.remove();
  Array.from(container.children).forEach((el) => {
    const k = el.getAttribute(keyAttr);
    const before = prevTops.get(k);
    if (before === undefined) return;
    const dy = before - el.getBoundingClientRect().top;
    if (Math.abs(dy) > 0.5 && el.animate) {
      try {
        el.animate([{ transform: `translateY(${dy.toFixed(1)}px)` }, { transform: 'translateY(0)' }], { duration: 280, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
      } catch (_) { /* ignore */ }
    }
  });
}

function ccTiles() {
  const ui = state.ui;
  const darkOn = state.theme.scheme === 'dark';
  const nightOn = !!ui.nightMode || !!(night && night.active);
  return [
    { key: 'wifi', id: 'wifi', icon: 'wifi', title: 'Wi-Fi', sub: ui.wifi ? (network.getInfo().connected ? network.getInfo().detail : network.getInfo().label) : 'Off', on: !!ui.wifi },
    { key: 'mute', id: 'mute', icon: ui.mute ? 'micOff' : 'mic', title: 'Mute', sub: ui.mute ? 'Mic muted' : 'Off', on: !!ui.mute },
    { key: 'dnd', id: 'dnd', icon: 'moon', title: 'Do Not Disturb', sub: ui.dnd ? 'On' : 'Off', on: !!ui.dnd },
    { key: 'dark', id: 'dark', icon: darkOn ? 'moon' : 'sun', title: darkOn ? 'Dark' : 'Light', sub: darkOn ? 'Dark mode on' : 'Light mode on', on: darkOn },
    { key: 'night', id: 'night', icon: 'moon', title: 'Night mode', sub: nightOn ? 'On' : 'Off', on: nightOn },
  ];
}

function syncControlCenter({ freshNotifId = '' } = {}) {
  if (!ccBody) return;
  const tilesBox = ccBody.querySelector('[data-cc-tiles]');
  if (tilesBox) patchKeyedList(tilesBox, ccTiles(), (t) => `<button class="cc-tile ripple-host${t.on ? ' is-on' : ''}" type="button" data-cc-toggle="${t.id}" aria-pressed="${t.on}"><span class="cc-tile__icon">${icon(t.icon, 20)}</span><span class="cc-tile__text"><strong>${escapeHTML(t.title)}</strong><small>${escapeHTML(t.sub)}</small></span></button>`, { seen: ccSeen.tiles });
  const mediaBox = ccBody.querySelector('[data-cc-media-box]');
  if (mediaBox) {
    const mediaHTML = ccMediaHTML();
    if (mediaBox.dataset.sig !== mediaHTML) {
      const had = !!mediaBox.firstElementChild;
      mediaBox.dataset.sig = mediaHTML;
      mediaBox.innerHTML = mediaHTML;
      if (had && mediaBox.firstElementChild) mediaBox.firstElementChild.classList.add('is-new');
    }
  }
  const live = ccLiveItems();
  const liveList = ccBody.querySelector('[data-cc-live-list]');
  patchKeyedList(liveList, live.map((it) => ({ ...it, key: `${it.kind}:${it.title}:${it.app}` })), (it) => `<button class="cc-row ripple-host" type="button" data-cc-live="${it.kind}" data-cc-app="${it.app}" data-cc-tab="${it.tab || ''}"><span class="cc-row__icon">${icon(it.icon, 18)}</span><span class="cc-row__text"><strong>${escapeHTML(it.title)}</strong><small>${escapeHTML(it.sub)}</small></span><span class="cc-row__arrow">${icon('chevronRight', 15)}</span></button>`, { seen: ccSeen.live });
  const liveEmpty = ccBody.querySelector('[data-cc-live-empty]');
  if (liveEmpty) liveEmpty.hidden = live.length > 0;
  const liveCount = ccBody.querySelector('[data-cc-live-count]');
  if (liveCount) liveCount.textContent = String(live.length);
  const notifs = state.notifications || [];
  const now = Date.now();
  const notifList = ccBody.querySelector('[data-cc-notif-list]');
  patchKeyedList(notifList, notifs.map((n) => ({ ...n, key: n.id })), (n) => `<div class="cc-row cc-row--notif${n.id === freshNotifId ? ' is-fresh' : ''}"><span class="cc-row__icon">${icon(n.app === 'clock' ? 'alarm' : n.app === 'system' ? 'refresh' : 'bell', 18)}</span><span class="cc-row__text"><strong>${escapeHTML(n.title)}</strong><small>${escapeHTML(n.body)} · ${escapeHTML(timeAgoLabel(n.ts, now))}</small></span><button class="cc-row__x ripple-host" type="button" data-cc-dismiss="${escapeHTML(n.id)}" aria-label="Dismiss notification">${icon('close', 13)}</button></div>`, { seen: ccSeen.notifs });
  const notifEmpty = ccBody.querySelector('[data-cc-notif-empty]');
  if (notifEmpty) notifEmpty.hidden = notifs.length > 0;
  const clearBtn = ccBody.querySelector('[data-cc-clear-notifs]');
  if (clearBtn) clearBtn.hidden = !notifs.length;
  const notifCount = ccBody.querySelector('[data-cc-notif-count]');
  if (notifCount && notifs.length) notifCount.textContent = String(notifs.length);
  const dt = ccBody.querySelector('#cc-datetime');
  if (dt) dt.textContent = ccDateLabel();
}

function timeAgoLabel(ts, now = Date.now()) {
  const m = Math.floor(Math.max(0, now - Number(ts || 0)) / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h} hr ago` : `${Math.floor(h / 24)} d ago`;
}

function openControlCenter() {
  if (isControlOpen() || isEditorOpen() || isManagerOpen()) return;
  app.dataset.control = 'open';
  controlEl.setAttribute('aria-hidden', 'false');
  ccOpenAt = performance.now();
  closeSoftKeyboard();
  renderControlCenter();
  syncRotationPause();
  window.clearTimeout(chromeTimer);
  chromeTimer = 0;
  dockEl.classList.remove('is-visible');
  appDock.classList.remove('is-visible');
  window.clearTimeout(islandTimer);
  renderIsland();
}

function closeControlCenter(skipResume = false) {
  if (!isControlOpen()) return;
  app.dataset.control = 'closed';
  controlEl.setAttribute('aria-hidden', 'true');
  controlEl.style.removeProperty('--cc-pull');
  controlEl.classList.remove('is-dragging');
  ccCloseDrag = null;
  // Clear any drag transform after the closed state is applied so the panel
  // slides up instead of jumping back to the top first.
  window.requestAnimationFrame(() => { ccPanel.style.transform = ''; });
  // Changes made in Control Center are reflected in any open Settings panel.
  syncUiControls();
  if (activeApp === 'settings') appController?.refresh?.();
  if (skipResume) { renderIsland(); return; }
  if (activeApp) { syncRotationPause(); renderIsland(); return; }
  resumeAfterOverlay();
}

ccBody.addEventListener('click', (event) => {
  if (event.target.closest('[data-cc-close]')) { closeControlCenter(); return; }
  const toggle = event.target.closest('[data-cc-toggle]');
  if (toggle) {
    const key = toggle.dataset.ccToggle;
    if (key === 'wifi') setUiPref('wifi', !state.ui.wifi);
    else if (key === 'mute') setUiPref('mute', !state.ui.mute);
    else if (key === 'dnd') setUiPref('dnd', !state.ui.dnd);
    else if (key === 'night') setUiPref('nightMode', !(state.ui.nightMode || (night && night.active)));
    else if (key === 'dark') {
      if (state.theme.scheme === 'dark') setScheme('light');
      else setScheme('dark');
    }
    syncControlCenter();
    renderIsland();
    return;
  }
  const media = event.target.closest('[data-cc-media]');
  if (media) {
    if (media.dataset.ccMedia === 'toggle') { sound.prime(); sound.toggle(); }
    else { closeControlCenter(true); openMusic(); }
    return;
  }
  const shortcut = event.target.closest('[data-cc-shortcut]');
  if (shortcut) {
    const kind = shortcut.dataset.ccShortcut;
    if (kind === 'music') { closeControlCenter(true); openMusic(); return; }
    closeControlCenter(true);
    if (kind === 'alarms') openApp('clock', null, { tab: 'alarms' });
    else if (kind === 'home') openApp('home', null);
    else if (kind === 'frame') startPictureFrame();
    else if (kind === 'musicapp') openApp('music', null);
    return;
  }
  const liveRow = event.target.closest('[data-cc-live]');
  if (liveRow) {
    const appId = liveRow.dataset.ccApp;
    const tab = liveRow.dataset.ccTab;
    closeControlCenter(true);
    openApp(appId, null, tab ? { tab } : null);
    return;
  }
  const dismiss = event.target.closest('[data-cc-dismiss]');
  if (dismiss) {
    state.notifications = state.notifications.filter((n) => n.id !== dismiss.dataset.ccDismiss);
    persist(); syncControlCenter(); return;
  }
  if (event.target.closest('[data-cc-clear-notifs]')) {
    state.notifications = []; persist(); syncControlCenter(); return;
  }
});
ccScrim.addEventListener('click', () => closeControlCenter());

// M3 sliders inside Control Center (delegated on ccBody, survives re-renders).
const ccSliderDetach = attachM3Sliders(ccBody, (key, value, phase) => {
  if (key === 'brightness') {
    state.ui.brightness = Math.min(1, Math.max(0.25, value));
    if (phase === 'end') persist();
    applyUiPrefs();
  } else if (key === 'volume') {
    state.ui.volume = value;
    sound.volume = Math.max(0.05, value);
    if (phase === 'end') persist();
    applyUiPrefs();
  } else if (key === 'alarmVolume') {
    state.ui.alarmVolume = value;
    if (phase === 'end') persist();
  }
  syncUiControls(key);
});

// Drag the panel up to close it.
ccHandle.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  ccCloseDrag = { id: event.pointerId, y: event.clientY, dy: 0 };
  try { ccHandle.setPointerCapture(event.pointerId); } catch (_) { /* ignore */ }
});
ccHandle.addEventListener('pointerdown', () => {
  controlEl.classList.add('is-dragging');
});
window.addEventListener('pointermove', (event) => {
  if (!ccCloseDrag || ccCloseDrag.id !== event.pointerId) return;
  const dy = Math.min(0, event.clientY - ccCloseDrag.y);
  ccCloseDrag.dy = dy;
  // Keep the -50% X centering while dragging; only move vertically.
  ccPanel.style.transform = `translate(-50%, ${(dy * 0.85).toFixed(1)}px)`;
}, { passive: true });
window.addEventListener('pointerup', (event) => {
  if (!ccCloseDrag || ccCloseDrag.id !== event.pointerId) return;
  const dy = ccCloseDrag.dy;
  ccCloseDrag = null;
  controlEl.classList.remove('is-dragging');
  if (dy < -54) {
    // Keep the inline transform so the close animation starts from here.
    closeControlCenter();
  } else {
    ccPanel.style.transform = '';
  }
});

// Pull down from the top edge to open Control Center.
let ccPull = null;
window.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  if (isControlOpen() || isEditorOpen() || isManagerOpen()) return;
  if (event.clientY > 34 * Math.max(0.85, uiScale)) return;
  ccPull = { id: event.pointerId, x: event.clientX, y: event.clientY, started: false };
}, true);
window.addEventListener('pointermove', (event) => {
  const p = ccPull;
  if (!p || p.id !== event.pointerId) return;
  const dx = event.clientX - p.x;
  const dy = event.clientY - p.y;
  if (!p.started && dy > 8 && dy > Math.abs(dx) * 1.15) {
    p.started = true;
    controlEl.classList.add('is-pulling');
    window.clearTimeout(chromeTimer);
  }
  if (p.started) {
    controlEl.style.setProperty('--cc-pull', `${Math.min(window.innerHeight * 0.8, dy * 0.9).toFixed(1)}px`);
  }
}, { passive: true });
function endCcPull(event) {
  const p = ccPull;
  if (!p || p.id !== event.pointerId) return;
  ccPull = null;
  if (!p.started) return;
  const dy = event.clientY - p.y;
  controlEl.classList.remove('is-pulling');
  controlEl.style.removeProperty('--cc-pull');
  if (dy > 58) openControlCenter();
}
window.addEventListener('pointerup', endCcPull);
window.addEventListener('pointercancel', endCcPull);

/* ==========================================================================
   HorizonOS software keyboard — Material You keys for every text field
   ========================================================================== */
const KB_LETTERS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
];
const KB_SYMBOLS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['-', '/', ':', ';', '(', ')', '$', '&', '@'],
  ['.', ',', '?', '!', "'", '"', '#'],
];
let kbTarget = null;
let kbHideTimer = 0;
let kbShift = false;
let kbCaps = false;
let kbMode = 'abc';
let kbLastShiftAt = 0;

function isTextTarget(el) {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.dataset.nativeKb !== undefined) return false;
  if (el.tagName === 'TEXTAREA') return true;
  if (el.tagName !== 'INPUT') return false;
  const type = (el.getAttribute('type') || 'text').toLowerCase();
  return ['text', 'search', 'email', 'url', 'tel'].includes(type);
}

function renderSoftKeyboard() {
  const rows = kbMode === 'abc' ? KB_LETTERS : KB_SYMBOLS;
  const upper = kbMode === 'abc' && (kbShift || kbCaps);
  const keyHTML = (k) => `<button class="kb-key ripple-host" type="button" tabindex="-1" data-k="${escapeHTML(k)}">${escapeHTML(upper ? k.toUpperCase() : k)}</button>`;
  const modKey = (k, cls, inner, label) => `<button class="kb-key kb-key--mod ${cls} ripple-host" type="button" tabindex="-1" data-k="${k}" aria-label="${label}">${inner}</button>`;
  softKb.innerHTML = `
    <div class="kb-bar">
      <div class="kb-sugs" data-kb-sugs></div>
    </div>
    <div class="kb-rows">
      <div class="kb-row kb-row--1">${rows[0].map(keyHTML).join('')}</div>
      <div class="kb-row kb-row--2">
        ${kbMode === 'abc' ? modKey('shift', `kb-key--shift${upper ? ' is-active' : ''}${kbCaps ? ' is-caps' : ''}`, icon('shift', 17, 2.2), kbCaps ? 'Caps lock on' : 'Shift') : ''}
        ${rows[1].map(keyHTML).join('')}
        ${modKey('back', 'kb-key--back', icon('backspace', 19, 1.9), 'Backspace')}
      </div>
      <div class="kb-row kb-row--3">
        ${modKey('mode', 'kb-key--mode', kbMode === 'abc' ? '?123' : 'ABC', 'Switch symbols')}
        ${rows[2].map(keyHTML).join('')}
        ${modKey('enter', 'kb-key--enter', icon('enter', 18, 2.1), 'Enter')}
      </div>
      <div class="kb-row kb-row--4">
        ${modKey('done', 'kb-key--done', icon('chevronDown', 18, 2.3), 'Close keyboard')}
        <button class="kb-key kb-key--space ripple-host" type="button" tabindex="-1" data-k="space" aria-label="Space">space</button>
        ${modKey('sym', 'kb-key--sym', '.com', 'Insert .com')}
        ${modKey('@', 'kb-key--at', '@', 'At sign')}
      </div>
    </div>`;
  kbUpdateSuggestions();
}

function kbTokenInfo() {
  const el = kbTarget;
  if (!el || !el.isConnected) return { token: '', start: 0, end: 0 };
  const raw = el.value || '';
  const pos = typeof el.selectionEnd === 'number' ? el.selectionEnd : raw.length;
  const before = raw.slice(0, pos);
  const m = /([A-Za-z']+)$/.exec(before);
  if (!m) return { token: '', start: pos, end: pos };
  return { token: m[1], start: pos - m[1].length, end: pos };
}

function kbUpdateSuggestions() {
  const box = softKb.querySelector('[data-kb-sugs]');
  if (!box) return;
  const info = kbTokenInfo();
  const sugs = info.token ? barSuggestions(info.token, 3) : [];
  const sig = `${info.token}|${sugs.map((s) => `${s.kind}:${s.value}`).join(',')}`;
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig;
  if (!sugs.length) {
    const hint = !kbTarget ? '' : info.token ? (isWord(info.token) ? 'No suggestions' : 'Keep typing…') : 'Spelling and suggestions appear here';
    box.innerHTML = `<span class="kb-sug-hint">${hint}</span>`;
    return;
  }
  box.innerHTML = sugs.map((s) => `<button class="kb-sug ripple-host${s.kind === 'fix' ? ' kb-sug--fix' : ''}" type="button" tabindex="-1" data-sug="${escapeHTML(s.value)}">${s.kind === 'fix' ? `${icon('sparkle', 12)} ` : ''}${escapeHTML(s.label)}</button>`).join('');
}

function kbUpdateMods() {
  const upper = kbMode === 'abc' && (kbShift || kbCaps);
  softKb.querySelectorAll('.kb-key[data-k]').forEach((btn) => {
    const k = btn.dataset.k;
    if (kbMode === 'abc' && k.length === 1 && /[a-z]/i.test(k)) btn.textContent = upper ? k.toUpperCase() : k;
  });
  const shiftBtn = softKb.querySelector('[data-k="shift"]');
  if (shiftBtn) {
    shiftBtn.classList.toggle('is-active', upper);
    shiftBtn.classList.toggle('is-caps', kbCaps);
    shiftBtn.setAttribute('aria-label', kbCaps ? 'Caps lock on' : upper ? 'Shift on' : 'Shift');
    shiftBtn.setAttribute('aria-pressed', String(upper));
  }
}

/* Shift turns itself on at the start of a field and after . ! ? */
function kbAutoShift() {
  if (kbMode !== 'abc' || kbCaps || kbShift) return;
  const el = kbTarget;
  if (!el) return;
  const raw = el.value || '';
  const pos = typeof el.selectionEnd === 'number' ? el.selectionEnd : raw.length;
  const before = raw.slice(0, pos);
  if (before.length === 0 || /(^|[.!?]\s+|\n)\s*$/.test(before)) {
    kbShift = true;
    kbUpdateMods();
  }
}

function kbAfterEdit() {
  kbUpdateSuggestions();
  kbAutoShift();
}

function openSoftKeyboard(target) {
  if (!target) return;
  window.clearTimeout(kbHideTimer);
  kbTarget = target;
  try { target.readOnly = true; target.setAttribute('inputmode', 'none'); } catch (_) { /* ignore */ }
  kbShift = false;
  kbCaps = false;
  kbMode = 'abc';
  kbLastShiftAt = 0;
  renderSoftKeyboard();
  kbAutoShift();
  // Publish the keyboard height so modal cards can shrink and scroll above it.
  const kbH = Math.round(softKb.getBoundingClientRect().height) || 180;
  document.documentElement.style.setProperty('--kb-h', `${kbH}px`);
  softKb.classList.add('is-open');
  softKb.setAttribute('aria-hidden', 'false');
  document.body.classList.add('kb-open');
  if (isLaunchpadOpen()) layoutLaunchpad();
  // Keep the focused field above the keyboard by scrolling its own card/panel.
  kbRevealField(target, kbH);
  window.setTimeout(() => { if (kbTarget === target) kbRevealField(target, kbH); }, 360);
}

/** Scroll the focused field's card/panel so it sits above the soft keyboard. */
function kbRevealField(target, kbH) {
  try {
    const kb = kbH || softKb.getBoundingClientRect().height || 180;
    const limit = window.innerHeight - kb - 14;
    const r = target.getBoundingClientRect();
    if (r.bottom <= limit) return;
    let sc = target.parentElement;
    while (sc && sc !== document.body) {
      const oy = getComputedStyle(sc).overflowY;
      if (/(auto|scroll)/.test(oy) && sc.scrollHeight > sc.clientHeight + 2) break;
      sc = sc.parentElement;
    }
    if (sc && sc !== document.body) sc.scrollTop += (r.bottom - limit) + 14;
    else target.scrollIntoView({ block: 'center', behavior: 'smooth' });
  } catch (_) { /* ignore */ }
}

function closeSoftKeyboard() {
  window.clearTimeout(kbHideTimer);
  const target = kbTarget;
  if (target && target.isConnected) {
    // Give the field back its normal input state so it works with a hardware
    // keyboard and can open Horizon Keys again on the next tap.
    try { target.readOnly = false; target.removeAttribute('inputmode'); } catch (_) { /* ignore */ }
  }
  softKb.classList.remove('is-open');
  softKb.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('kb-open');
  document.documentElement.style.removeProperty('--kb-h');
  kbTarget = null;
  kbLastShiftAt = 0;
  if (isLaunchpadOpen()) layoutLaunchpad();
}

function kbInsert(text) {
  const el = kbTarget;
  if (!el || !el.isConnected) { closeSoftKeyboard(); return; }
  const raw = el.value || '';
  const start = typeof el.selectionStart === 'number' ? el.selectionStart : raw.length;
  const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : raw.length;
  let out = raw.slice(0, start) + text + raw.slice(end);
  const max = el.maxLength > 0 ? el.maxLength : 100000;
  if (out.length > max) out = out.slice(0, max);
  el.value = out;
  const pos = Math.min(out.length, start + text.length);
  try { el.setSelectionRange(pos, pos); } catch (_) { /* ignore */ }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  // A single shift capitalizes one letter, then turns itself off (caps lock stays).
  if (/[a-z]/i.test(text) && kbShift && !kbCaps) { kbShift = false; kbUpdateMods(); }
  kbAfterEdit();
}

function kbReplaceToken(info, text) {
  const el = kbTarget;
  if (!el || !el.isConnected) { closeSoftKeyboard(); return; }
  const raw = el.value || '';
  let out = raw.slice(0, info.start) + text + raw.slice(info.end);
  const max = el.maxLength > 0 ? el.maxLength : 100000;
  if (out.length > max) out = out.slice(0, max);
  el.value = out;
  const pos = Math.min(out.length, info.start + text.length);
  try { el.setSelectionRange(pos, pos); } catch (_) { /* ignore */ }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  if (kbShift && !kbCaps) { kbShift = false; kbUpdateMods(); }
  kbAfterEdit();
}

function kbAcceptSuggestion(value) {
  if (!value) return;
  const info = kbTokenInfo();
  kbReplaceToken(info, value + ' ');
}

/* Space commits the current word: valid and unknown words stay as typed, typos
   are corrected, and partial words complete to the top suggestion. */
function kbSpace() {
  const info = kbTokenInfo();
  if (info.token) {
    const pick = commitToken(info.token);
    if (pick && pick !== info.token) { kbReplaceToken(info, pick + ' '); return; }
  }
  kbInsert(' ');
}

function kbBackspace() {
  const el = kbTarget;
  if (!el || !el.isConnected) { closeSoftKeyboard(); return; }
  const raw = el.value || '';
  const start = typeof el.selectionStart === 'number' ? el.selectionStart : raw.length;
  const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : raw.length;
  if (start === end && start === 0) return;
  const from = start === end ? start - 1 : start;
  el.value = raw.slice(0, from) + raw.slice(end);
  try { el.setSelectionRange(from, from); } catch (_) { /* ignore */ }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  kbAfterEdit();
}

function kbEnter() {
  const el = kbTarget;
  if (!el) return;
  if (el.tagName === 'TEXTAREA') {
    const raw = el.value || '';
    const start = typeof el.selectionStart === 'number' ? el.selectionStart : raw.length;
    const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : raw.length;
    el.value = raw.slice(0, start) + '\n' + raw.slice(end);
    try { el.setSelectionRange(start + 1, start + 1); } catch (_) { /* ignore */ }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    kbAfterEdit();
    return;
  }
  if (el === lpSearch) {
    const first = launchpadGrid.querySelector('.lp-app');
    if (first) first.click();
    return;
  }
  if (el.form && typeof el.form.requestSubmit === 'function') {
    el.form.requestSubmit();
    return;
  }
  const form = el.closest('form');
  if (form) {
    const submit = form.querySelector('button[type="submit"], input[type="submit"]');
    if (submit) submit.click();
    return;
  }
  try { el.setSelectionRange(el.value.length, el.value.length); } catch (_) { /* ignore */ }
}

softKb.addEventListener('click', (event) => {
  const doneKey = event.target.closest('[data-k="done"]');
  if (!doneKey) return;
  event.preventDefault();
  event.stopPropagation();
  sfx.keyClick(false, 'mod');
  closeSoftKeyboard();
});
softKb.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  const sug = event.target.closest('[data-sug]');
  if (sug) {
    sfx.keyClick(false, 'mod');
    kbAcceptSuggestion(sug.dataset.sug);
    return;
  }
  const key = event.target.closest('[data-k]');
  if (!key) return;
  const k = key.dataset.k;
  // Done closes on click so the keyboard stays under the finger for the whole
  // tap; closing on pointerdown let the tap fall through to the grid behind it.
  if (k === 'done') return;
  const kind = k === 'space' ? 'space' : k === 'back' ? 'back' : k === 'enter' ? 'enter' : (k === 'shift' || k === 'mode' || k === 'sym' || k === '@') ? 'mod' : 'letter';
  sfx.keyClick(false, kind);
  if (k === 'shift') {
    const now = performance.now();
    if (now - kbLastShiftAt < 330) { kbCaps = !kbCaps; kbShift = kbCaps; kbLastShiftAt = 0; }
    else { kbLastShiftAt = now; if (kbCaps) { kbCaps = false; kbShift = false; } else kbShift = !kbShift; }
    kbUpdateMods();
    return;
  }
  if (k === 'mode') {
    if (kbMode === 'abc') { kbMode = 'sym'; kbCaps = false; kbShift = false; }
    else kbMode = 'abc';
    renderSoftKeyboard();
    kbAutoShift();
    return;
  }
  if (k === 'back') { kbBackspace(); return; }
  if (k === 'enter') { kbEnter(); return; }
  if (k === 'space') { kbSpace(); return; }
  if (k === 'sym') { kbInsert('.com'); return; }
  kbInsert(kbMode === 'abc' && (kbShift || kbCaps) ? k.toUpperCase() : k);
});

// Tap outside the keyboard (and its text field) to close it.
document.addEventListener('pointerdown', (event) => {
  if (!softKb.classList.contains('is-open')) return;
  const t = event.target;
  if (!(t instanceof Element)) return;
  if (t.closest('#soft-keyboard')) return;
  if (t.closest('input, textarea, [contenteditable="true"]')) return;
  if (kbTarget && (t === kbTarget || kbTarget.contains?.(t))) return;
  closeSoftKeyboard();
}, true);

// Route every text field through Horizon Keys instead of the system keyboard.
document.addEventListener('focusin', (event) => {
  const el = event.target;
  if (!isTextTarget(el)) return;
  if (!el.closest('#app-window, #stack-editor, #control-center, #launchpad')) return;
  if (el === lpSearch) return;
  openSoftKeyboard(el);
});
document.addEventListener('focusout', (event) => {
  if (event.target !== kbTarget) return;
  window.setTimeout(() => {
    if (!kbTarget || kbTarget !== event.target) return;
    if (document.activeElement !== kbTarget && !softKb.contains(document.activeElement)) closeSoftKeyboard();
  }, 140);
});
// After Done, the field keeps focus, so a new tap on it fires no focusin.
// Open Horizon Keys again from the pointer press instead.
document.addEventListener('pointerdown', (event) => {
  if (softKb.classList.contains('is-open')) return;
  const t = event.target instanceof Element ? event.target.closest('input, textarea') : null;
  if (!t || !isTextTarget(t) || t === lpSearch) return;
  if (!t.closest('#app-window, #stack-editor, #control-center, #launchpad')) return;
  window.setTimeout(() => {
    if (!softKb.classList.contains('is-open') && document.activeElement === t) openSoftKeyboard(t);
  }, 0);
}, true);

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
  const fx = Number.isFinite(Number(item.focusX)) ? Number(item.focusX) : 0.5;
  const fy = Number.isFinite(Number(item.focusY)) ? Number(item.focusY) : 0.5;
  layer.style.background = item.gradient || '';
  layer.style.setProperty('--pf-src', `url("${new URL(String(item.src), document.baseURI).href.replace(/"/g, '%22')}")`);
  layer.style.setProperty('--pf-zoom', (Number(item.zoom) || 1.05).toFixed(3));
  layer.style.zIndex = '2';
  if (img.getAttribute('src') !== item.src) img.src = item.src;
  img.style.objectPosition = `${(fx * 100).toFixed(1)}% ${(fy * 100).toFixed(1)}%`;
  img.style.transformOrigin = `${(fx * 100).toFixed(1)}% ${(fy * 100).toFixed(1)}%`;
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
  if (!snap.items.length) {
    app.dataset.frame = 'closed';
    frameEl.setAttribute('aria-hidden', 'true');
    pushNotification('photos', 'No photos yet', 'Add photos in the Photos app to use Picture Frame.', { silent: true });
    resumeAfterOverlay();
    return;
  }
  frameIndex = clampNumber(snap.currentIndex || 0, 0, Math.max(0, snap.items.length - 1));
  pfCurrentId = null;
  syncRotationPause();
  window.clearTimeout(chromeTimer);
  chromeTimer = 0;
  dockEl.classList.remove('is-visible');
  appDock.classList.remove('is-visible');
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
    if (activeApp === 'customizer' || activeApp === 'settings') appController?.refresh?.();
  },
  onLight: (info) => handleAmbientLight(info),
});
night.setLightSensing(!!state.ui.autoBrightness);
night.setSettings({ mode: state.night.mode, start: state.night.start, end: state.night.end });
night.start();
handleNightChange({ active: night.active, awake: night.awake, source: night.source });

async function initCameraSensing() {
  if (!night || (state.night.mode !== 'auto' && !state.ui.autoBrightness) || night.wasCameraDenied()) return;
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
  checkDueAlerts();
  checkAlarmDue();
  // Close the open app and return home after 30 seconds without interaction.
  if (activeApp && !alarmState.active && !timerFinal.ringing && !appRuntime.closing && lastAppActivityAt && performance.now() - lastAppActivityAt > APP_IDLE_CLOSE_MS) {
    closeApp();
  }
  const now = new Date();
  if (nightTimeEl) nightTimeEl.textContent = `${now.getHours() % 12 || 12}:${pad2(now.getMinutes())} ${now.getHours() >= 12 ? 'PM' : 'AM'}`;
  if (nightDateEl) nightDateEl.textContent = now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  if (lpClock) lpClock.textContent = `${now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} · ${now.getHours() % 12 || 12}:${pad2(now.getMinutes())} ${now.getHours() >= 12 ? 'PM' : 'AM'}`;
  if (frameOpen()) tickFrameClock();
  const ccDate = document.getElementById('cc-datetime');
  if (ccDate) ccDate.textContent = ccDateLabel();
  // Keep the live-activity pill counting down without replaying the island morph.
  if (islandEl.classList.contains('is-visible') && (islandEl.dataset.mode === 'live' || islandEl.dataset.mode.includes('+live'))) {
    const live = getLiveActivity();
    if (live) {
      if (islandLiveTitle.textContent !== live.title) islandLiveTitle.textContent = live.title;
      if (islandLiveSub.textContent !== live.sub) islandLiveSub.textContent = live.sub;
    }
  }
  // Tick the idle clock pill once a minute.
  if (islandIdle.classList.contains('is-current')) {
    const label = islandClockLabel(now);
    if (islandIdleTime.textContent !== label) islandIdleTime.textContent = label;
  }
}

/* Real-time music visualizer bars in the Dynamic Island (Web Audio analyser).
   The rAF loop runs only while music is playing and the island music view is on
   screen — no idle animation frames. */
const vizBars = Array.from(islandBars.querySelectorAll('i'));
let vizIdleDone = false;
var vizRaf = 0; // var: renderIsland() can touch this before its declaration while the module loads
function vizTick() {
  vizRaf = 0;
  const st = sound.getState();
  const playing = st.playing && !st.muted;
  if (playing && islandEl.classList.contains('is-music-playing')) {
    const levels = sound.getLevels(vizBars.length);
    const now = performance.now();
    vizBars.forEach((bar, i) => {
      const wobble = 0.12 + 0.1 * Math.sin(now / 180 + i * 1.7);
      bar.style.transform = `scaleY(${Math.max(0.1, Math.min(1, levels[i] * 1.25 + wobble)).toFixed(3)})`;
    });
    vizIdleDone = false;
    vizRaf = window.requestAnimationFrame(vizTick);
  } else if (!vizIdleDone) {
    // Settle the bars back down so a paused or finished song never leaves them stuck.
    vizBars.forEach((bar) => { bar.style.transform = 'scaleY(0.28)'; });
    vizIdleDone = true;
  }
}
function syncVizLoop() {
  if (!vizRaf && sound.getState().playing && islandEl.classList.contains('is-music-playing')) {
    vizRaf = window.requestAnimationFrame(vizTick);
  }
}

/* ==========================================================================
   Hold the current stack anywhere to open the Stack Switcher
   ========================================================================== */
let stageHold = null;
let stageHoldFiredAt = -1e9;
const stageEl = document.getElementById('stage');
stageEl.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  if (overlayOpen() || (night && night.active && !night.awake)) return;
  const p = { id: event.pointerId, x: event.clientX, y: event.clientY, timer: 0 };
  p.timer = window.setTimeout(() => {
    if (stageHold !== p) return;
    stageHold = null;
    stageHoldFiredAt = performance.now();
    try { if (sensors) sensors._suppressClickUntil = performance.now() + 500; } catch (_) { /* ignore */ }
    try { navigator.vibrate?.(10); } catch (_) { /* optional */ }
    openManager(currentFace);
  }, 520);
  stageHold = p;
});
window.addEventListener('pointermove', (event) => {
  if (stageHold && stageHold.id === event.pointerId && Math.hypot(event.clientX - stageHold.x, event.clientY - stageHold.y) > 10) {
    window.clearTimeout(stageHold.timer);
    stageHold = null;
  }
}, { passive: true });
const cancelStageHold = (event) => {
  if (stageHold && stageHold.id === event.pointerId) { window.clearTimeout(stageHold.timer); stageHold = null; }
};
window.addEventListener('pointerup', cancelStageHold);
window.addEventListener('pointercancel', cancelStageHold);
document.addEventListener('click', (event) => {
  if (performance.now() - stageHoldFiredAt < 500) { event.preventDefault(); event.stopPropagation(); }
}, true);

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
    if (alarmState.active) { stopAlarmRing(); return; }
    if (returnPromptOpen()) { closeReturnPrompt(); return; }
    if (returnClosedOpen()) return;
    hideUpdateSplash();
    if (softKb.classList.contains('is-open')) { closeSoftKeyboard(); return; }
    if (isEditorOpen()) { closeStackEditor(); return; }
    if (isControlOpen()) { closeControlCenter(); return; }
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
function bindUpdateAndReturnControls() {
  document.getElementById('return-cancel')?.addEventListener('click', closeReturnPrompt);
  document.getElementById('return-confirm')?.addEventListener('click', confirmReturn);
  document.getElementById('return-reopen')?.addEventListener('click', reopenFromClosed);
  returnPromptEl?.addEventListener('click', (event) => { if (event.target === returnPromptEl) closeReturnPrompt(); });
  document.getElementById('update-splash-close')?.addEventListener('click', hideUpdateSplash);
}

buildMusicStatic();
applyUiPrefs();
bindUpdateAndReturnControls();
sound.init().catch(() => {});
maybeShowUpdateSplash();
// Global guards: no browser context menu, long-press callout, or drag ghost on OS chrome.
document.addEventListener('contextmenu', (event) => {
  const t = event.target;
  if (t instanceof Element && t.closest('input, textarea, [contenteditable="true"]')) return;
  event.preventDefault();
});
document.addEventListener('dragstart', (event) => {
  const t = event.target;
  if (t instanceof Element && t.closest('input, textarea, [contenteditable="true"]')) return;
  event.preventDefault();
});
syncUiControls();
lpSearchIcon.innerHTML = icon('search', 16);
syncPrimaryTimer();
buildDock();
buildLaunchpad('');
renderIsland();
tickTimers();
tickClocks();
window.setInterval(tickClocks, 1000);
window.setInterval(tickTimers, 200);

// Tapping the empty stage or face (not controls) can request true fullscreen once.
document.addEventListener('pointerdown', () => { if (state.ui.fullscreen) requestAppFullscreen(); }, { capture: true, passive: true });

sensors = new SmartSensors({
  onActivity: (source) => handleUserActivity(source),
  onSwipe: (direction) => handleSwipeGesture(direction),
  onWakeLock: () => {},
});

weather.load().catch(() => {});
news.load().catch(() => {});
if (news && typeof news.subscribe === 'function') news.subscribe(watchNewsAlerts);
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
