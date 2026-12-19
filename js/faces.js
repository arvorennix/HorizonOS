/**
 * faces.js
 * HorizonOS V1 — the ambient faces (Home, Photo Frame, Weather, News),
 * face variants, the Open-Meteo weather service, the news service, the
 * IndexedDB photo store, and the built-in Web Audio soundscape engine.
 */

/* ==========================================================================
   Shared helpers
   ========================================================================== */
export const FACE_ORDER = ['home', 'photo', 'weather', 'news', 'analog', 'digital', 'modular', 'calendar', 'reminders', 'notes', 'game-center'];

export const FACE_DEFS = [
  { id: 'home', label: 'Home', title: 'Home' },
  { id: 'photo', label: 'Photos', title: 'Photo Frame' },
  { id: 'weather', label: 'Weather', title: 'Weather' },
  { id: 'news', label: 'News', title: 'News' },
  { id: 'analog', label: 'Analog', title: 'Analog Clock' },
  { id: 'digital', label: 'Digital', title: 'Digital Clock' },
  { id: 'modular', label: 'Modular', title: 'Modular' },
  { id: 'calendar', label: 'Calendar', title: 'Calendar' },
  { id: 'reminders', label: 'Reminders', title: 'Reminders' },
  { id: 'notes', label: 'Notes', title: 'Notes' },
  { id: 'game-center', label: 'Game Center', title: 'Game Center' },
];

/** Stack styles. Every stack card can switch between these variants. */
export const FACE_VARIANTS = {
  home: [
    { id: 'card', label: 'Card' },
    { id: 'minimal', label: 'Minimal' },
  ],
  photo: [
    { id: 'stacked', label: 'Stacked' },
    { id: 'minimal', label: 'Minimal' },
  ],
  weather: [
    { id: 'glass', label: 'Glass' },
    { id: 'immersive', label: 'Immersive' },
    { id: 'compact', label: 'Compact' },
  ],
  news: [
    { id: 'hero', label: 'Hero' },
    { id: 'headlines', label: 'Headlines' },
  ],
  analog: [
    { id: 'classic', label: 'Classic' },
    { id: 'minimal', label: 'Minimal' },
    { id: 'bold', label: 'Bold' },
  ],
  digital: [
    { id: 'modern', label: 'Modern' },
    { id: 'mono', label: 'Mono' },
    { id: 'soft', label: 'Soft' },
  ],
  modular: [
    { id: 'widgets', label: 'Widgets' },
    { id: 'compact', label: 'Compact' },
  ],
  calendar: [
    { id: 'day', label: 'Day' },
    { id: 'agenda', label: 'Agenda' },
  ],
  reminders: [
    { id: 'list', label: 'List' },
    { id: 'focus', label: 'Focus' },
  ],
  notes: [
    { id: 'card', label: 'Card' },
    { id: 'paper', label: 'Paper' },
  ],
  'game-center': [
    { id: 'trophies', label: 'Trophies' },
    { id: 'stats', label: 'Stats' },
  ],
};

export function defaultVariantFor(faceId) {
  return FACE_VARIANTS[faceId]?.[0]?.id || 'default';
}

export function normalizeVariant(faceId, value) {
  const list = FACE_VARIANTS[faceId] || [];
  return list.some((v) => v.id === value) ? value : defaultVariantFor(faceId);
}

/** Internal weather data stays in Celsius; display converts to the chosen unit (F by default). */
export function convertTemp(celsius, unit = 'F') {
  const c = Number(celsius);
  if (!Number.isFinite(c)) return 0;
  return unit === 'C' ? Math.round(c) : Math.round((c * 9) / 5 + 32);
}

export function tempUnitLabel(unit = 'F') {
  return unit === 'C' ? '°C' : '°F';
}

export function escapeHTML(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const pad2 = (n) => String(n).padStart(2, '0');
const clampNum = (v, min, max) => Math.min(max, Math.max(min, v));
const num = (v, fallback = 0) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : fallback;
};

const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatLongDate(date) {
  return `${WEEKDAYS_LONG[date.getDay()]}, ${MONTHS_LONG[date.getMonth()]} ${date.getDate()}`;
}

function formatShortDate(date) {
  const h = date.getHours() % 12 || 12;
  return `${WEEKDAYS_SHORT[date.getDay()]}, ${MONTHS_SHORT[date.getMonth()]} ${date.getDate()}`;
}

function format12Hour(date, { seconds = false } = {}) {
  const h = date.getHours() % 12 || 12;
  const m = pad2(date.getMinutes());
  const s = seconds ? `:${pad2(date.getSeconds())}` : '';
  return `${h}:${m}${s} ${date.getHours() >= 12 ? 'PM' : 'AM'}`;
}

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function agendaCountdown(target, now) {
  const diffMs = target.getTime() - now.getTime();
  if (diffMs <= 0) return 'now';
  const mins = Math.round(diffMs / 60000);
  if (sameDay(target, now)) {
    if (mins < 1) return 'now';
    if (mins < 60) return `in ${mins}m`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `in ${h}h ${m}m` : `in ${h}h`;
  }
  const dayDiff = Math.round((new Date(target.getFullYear(), target.getMonth(), target.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
  if (dayDiff === 1) return 'Tomorrow';
  return WEEKDAYS_SHORT[target.getDay()];
}

/* ==========================================================================
   Inline icons
   ========================================================================== */
const ICONS = {
  play: `<path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.2-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" fill="currentColor" stroke="none"/>`,
  pause: `<rect x="6.5" y="5" width="4" height="14" rx="1.3" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="4" height="14" rx="1.3" fill="currentColor" stroke="none"/>`,
  prev: `<path d="M6 5.5v13"/><path d="M19 6.5v11a.9.9 0 0 1-1.4.75L9 12.75a.9.9 0 0 1 0-1.5l8.6-5.5A.9.9 0 0 1 19 6.5Z" fill="currentColor" stroke="none" stroke-linejoin="round"/>`,
  next: `<path d="M18 5.5v13"/><path d="M5 6.5v11a.9.9 0 0 0 1.4.75L15 12.75a.9.9 0 0 0 0-1.5L6.4 5.75A.9.9 0 0 0 5 6.5Z" fill="currentColor" stroke="none" stroke-linejoin="round"/>`,
  shuffle: `<path d="M3 7h3.5c2 0 3.3 1 4.4 2.7l2.2 3.6c1.1 1.7 2.4 2.7 4.4 2.7H21"/><path d="M3 17h3.5c1.7 0 2.9-.7 3.9-2"/><path d="M14.6 9c1-1.4 2.2-2 4-2H21"/><path d="m18 4 3 3-3 3"/><path d="m18 14 3 3-3 3"/>`,
  calendar: `<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>`,
  clock: `<circle cx="12" cy="12" r="8.6"/><path d="M12 7.4V12l3.1 1.9"/>`,
  timer: `<circle cx="12" cy="13.2" r="7.6"/><path d="M12 9.4v3.8l2.4 1.5M9.5 2.8h5M12 2.8v2.8M18.2 6.2l1.6-1.6"/>`,
  droplet: `<path d="M12 3.2c3 3.7 5.9 7 5.9 10.5a5.9 5.9 0 0 1-11.8 0C6.1 10.2 9 6.9 12 3.2Z"/>`,
  wind: `<path d="M3 8.5h10.2a2.8 2.8 0 1 0-2.8-2.8"/><path d="M3 12.5h15.2a2.9 2.9 0 1 1-2.9 2.9"/><path d="M3 16.5h7.4a2.5 2.5 0 1 1-2.5 2.5"/>`,
  umbrella: `<path d="M3.5 12.2a8.5 8.5 0 0 1 17 0Z"/><path d="M12 12.2v6.3a2.1 2.1 0 0 0 4.2 0"/><path d="M12 3.7V2.6"/>`,
  thermometer: `<path d="M10 13.8V6a2 2 0 1 1 4 0v7.8a4.2 4.2 0 1 1-4 0Z"/><path d="M12 9.5v6.2"/>`,
  bulb: `<path d="M9.2 17.3h5.6M10 20.5h4"/><path d="M12 3.2a6.1 6.1 0 0 0-3.8 10.9c.7.6 1.1 1.4 1.1 2.3v.9h5.4v-.9c0-.9.4-1.7 1.1-2.3A6.1 6.1 0 0 0 12 3.2Z"/>`,
  lamp: `<path d="M8 4h8l4.5 8.5h-17Z"/><path d="M12 12.5V19M8 20.5h8"/>`,
  minus: `<path d="M5 12h14"/>`,
  plus: `<path d="M12 5v14M5 12h14"/>`,
  close: `<path d="M6 6l12 12M18 6 6 18"/>`,
  check: `<path d="m5 12.5 4.4 4.5L19 7"/>`,
  moon: `<path d="M20.4 14.2A8.6 8.6 0 0 1 9.8 3.6a8.7 8.7 0 1 0 10.6 10.6Z"/>`,
  sun: `<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.3M12 18.9v2.3M2.8 12h2.3M18.9 12h2.3M5.5 5.5l1.6 1.6M16.9 16.9l1.6 1.6M18.5 5.5l-1.6 1.6M7.1 16.9l-1.6 1.6"/>`,
  flame: `<path d="M12 21c3.7 0 6.3-2.4 6.3-5.9 0-4.3-4.2-6.3-4.4-11.1-2.6 1.5-4.6 3.9-4.6 6.6 0 1.2.3 1.9.3 2.6 0 1-.8 1.7-1.7 1.7-.7 0-1.3-.3-1.7-.9-.6 1-.7 2.1-.7 3.2C7.5 18.6 9.3 21 12 21Z"/>`,
  wave: `<path d="M3 8.5c2.2 0 2.2-2 4.5-2s2.3 2 4.5 2 2.2-2 4.5-2 2.3 2 4.5 2"/><path d="M3 13c2.2 0 2.2-2 4.5-2s2.3 2 4.5 2 2.2-2 4.5-2 2.3 2 4.5 2"/><path d="M3 17.5c2.2 0 2.2-2 4.5-2s2.3 2 4.5 2 2.2-2 4.5-2 2.3 2 4.5 2"/>`,
  palette: `<path d="M12 3a9 9 0 1 0 0 18h1.4a2.1 2.1 0 0 0 1.5-3.6 2 2 0 0 1 1.5-3.4H18a3 3 0 0 0 3-3.2A9 9 0 0 0 12 3Z"/><circle cx="7.8" cy="11.4" r="1.1" fill="currentColor" stroke="none"/><circle cx="10.6" cy="7.6" r="1.1" fill="currentColor" stroke="none"/><circle cx="15.1" cy="8.3" r="1.1" fill="currentColor" stroke="none"/>`,
  photo: `<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="8.6" cy="9.6" r="1.6"/><path d="m4.5 17 4.4-4.2 3.4 3.2 3-2.8 4.2 3.8"/>`,
  speed: `<path d="M4.5 16.5a8.5 8.5 0 1 1 15 0"/><path d="M12 13.5 15.6 9"/><circle cx="12" cy="14" r="1.4" fill="currentColor" stroke="none"/>`,
  upload: `<path d="M12 16V4.5M7.5 9 12 4.5 16.5 9"/><path d="M4.5 15.5v2.3a2.2 2.2 0 0 0 2.2 2.2h10.6a2.2 2.2 0 0 0 2.2-2.2v-2.3"/>`,
  trash: `<path d="M4.5 7h15M9.5 7V4.8h5V7M6.8 7l.8 12.1a1.8 1.8 0 0 0 1.8 1.7h5.2a1.8 1.8 0 0 0 1.8-1.7L17.2 7"/><path d="M10 11v6M14 11v6"/>`,
  shield: `<path d="M12 3.2 5 5.8v5.5c0 4.2 3 7.6 7 9.5 4-1.9 7-5.3 7-9.5V5.8Z"/><path d="m9 12 2.2 2.2L15.2 10"/>`,
  sparkle: `<path d="M11 3.5 12.8 8.7 18 10.5l-5.2 1.8L11 17.5l-1.8-5.2L4 10.5l5.2-1.8Z"/><path d="M18.5 15.2 19.4 17.6 21.8 18.5l-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9Z"/>`,
  wifi: `<path d="M3.5 9.2a12.7 12.7 0 0 1 17 0M6.3 12.3a8.6 8.6 0 0 1 11.4 0M9.1 15.4a4.4 4.4 0 0 1 5.8 0"/><circle cx="12" cy="18.6" r="1.2" fill="currentColor" stroke="none"/>`,
  mapPin: `<path d="M12 21s6.5-5.7 6.5-10.6a6.5 6.5 0 0 0-13 0C5.5 15.3 12 21 12 21Z"/><circle cx="12" cy="10.3" r="2.3"/>`,
  cloud: `<path d="M7 18.5h10.5a4 4 0 0 0 .7-7.9A6.2 6.2 0 0 0 6.3 9.8 4.4 4.4 0 0 0 7 18.5Z"/>`,
  leaf: `<path d="M5 19c0-8 5-13 14-13 0 9-5 13-12 13"/><path d="m5 19 9.5-8.5"/>`,
  refresh: `<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4.5V9h-4.5"/>`,
  arrowRight: `<path d="M5 12h14M13 6l6 6-6 6"/>`,
  music: `<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>`,
  info: `<circle cx="12" cy="12" r="8.6"/><path d="M12 11v5.2M12 7.8v.2"/>`,
  home: `<path d="M4 11.2 12 4l8 7.2"/><path d="M6 9.8V19a1.3 1.3 0 0 0 1.3 1.3h9.4A1.3 1.3 0 0 0 18 19V9.8"/><path d="M10 20.3v-5.2h4v5.2"/>`,
  media: `<circle cx="12" cy="12" r="8.6"/><path d="m10 8.6 5.4 3.4-5.4 3.4Z" fill="currentColor" stroke="none"/>`,
  smart: `<path d="M4 11.2 12 4l8 7.2"/><path d="M6 9.8V19a1.3 1.3 0 0 0 1.3 1.3h9.4A1.3 1.3 0 0 0 18 19V9.8"/><circle cx="12" cy="13.5" r="2" fill="currentColor" stroke="none"/><path d="M12 8.2v1.4M12 17.4v1.4M7.6 13.5h1.4M15 13.5h1.4"/>`,
  weather: `<circle cx="9" cy="9" r="3.2"/><path d="M9 3.4v1.4M3.4 9h1.4M5 5l1 1M13 5l-1 1"/><path d="M9.5 18.5h7a3.2 3.2 0 0 0 .6-6.3 4.8 4.8 0 0 0-9.1-1 3.7 3.7 0 0 0 1.5 7.3Z"/>`,
  news: `<rect x="3.5" y="5" width="14" height="14.5" rx="2.6"/><path d="M17.5 8.5H19a1.5 1.5 0 0 1 1.5 1.5v7a2 2 0 0 1-2 2H6M7 9h7M7 12.3h7M7 15.6h4.5"/>`,
  lock: `<rect x="5" y="10.5" width="14" height="10" rx="3.2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>`,
  volume: `<path d="M4 9.5v5h3.4l4.6 3.8V5.7L7.4 9.5Z"/><path d="M15.5 9a4.3 4.3 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>`,
  volumeX: `<path d="M4 9.5v5h3.4l4.6 3.8V5.7L7.4 9.5Z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>`,
  mic: `<rect x="9" y="3.2" width="6" height="10.6" rx="3"/><path d="M5.5 11.4a6.5 6.5 0 0 0 13 0M12 17.9v2.9M8.8 20.8h6.4"/>`,
  micOff: `<rect x="9" y="3.2" width="6" height="10.6" rx="3"/><path d="M5.5 11.4a6.5 6.5 0 0 0 10.6 4.9M18.5 11.4a6.5 6.5 0 0 1-.6 2.6M12 17.9v2.9M8.8 20.8h6.4"/><path d="m4.2 3.8 15.6 15.6"/>`,
  broadcast: `<circle cx="12" cy="12" r="2.1" fill="currentColor" stroke="none"/><path d="M8.3 15.7a5.3 5.3 0 0 1 0-7.4M15.7 8.3a5.3 5.3 0 0 1 0 7.4M5.5 18.5a9.3 9.3 0 0 1 0-13M18.5 5.5a9.3 9.3 0 0 1 0 13"/>`,
  sliders: `<path d="M5 7h9M18.5 7H20M5 12h2.5M12 12h7M5 17h7M16 17h3"/><circle cx="16" cy="7" r="2"/><circle cx="9.5" cy="12" r="2"/><circle cx="14" cy="17" r="2"/>`,
  chevronLeft: `<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>`,
  chevronRight: `<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>`,
  camera: `<path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.2-2h5.4l1.2 2h1.6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5Z"/><circle cx="12" cy="12.3" r="3.2"/>`,
  frame: `<rect x="3.5" y="5" width="17" height="14" rx="3"/><path d="M3.5 15.5 8.5 11l3.6 3.3 2.8-2.4 5.6 4.6"/><circle cx="8.6" cy="9.2" r="1.2"/>`,
  link: `<path d="M13.5 6H18v4.5M18 6l-7.4 7.4"/><path d="M10 8H7.5A2.5 2.5 0 0 0 5 10.5v6A2.5 2.5 0 0 0 7.5 19h6a2.5 2.5 0 0 0 2.5-2.5V14"/>`,
  globe: `<circle cx="12" cy="12" r="8.6"/><path d="M3.5 12h17M12 3.4c2.6 2.5 3.9 5.4 3.9 8.6s-1.3 6.1-3.9 8.6c-2.6-2.5-3.9-5.4-3.9-8.6s1.3-6.1 3.9-8.6Z"/>`,
  edit: `<path d="M4.5 19.5h4.2L19.4 8.8a2.2 2.2 0 0 0-3.1-3.1L5.6 16.4Z"/><path d="m14.8 7.2 2.9 2.9"/>`,
  bell: `<path d="M6.2 16.8V11a5.8 5.8 0 0 1 11.6 0v5.8l1.7 2H4.5Z"/><path d="M10 20.2a2.2 2.2 0 0 0 4 0"/>`,
  stop: `<rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" stroke="none"/>`,
  square: `<rect x="5" y="5" width="14" height="14" rx="3.5"/>`,
  grid: `<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>`,
  gamepad: `<path d="M7.2 7.5h9.6a4.2 4.2 0 0 1 4 5l-.7 3.2a2.5 2.5 0 0 1-4.4 1l-1.6-1.9h-4.2l-1.6 1.9a2.5 2.5 0 0 1-4.4-1l-.7-3.2a4.2 4.2 0 0 1 4-5Z"/><path d="M8 10.5v4M6 12.5h4M15.5 11h.1M18 13.5h.1"/>`,
  terminal: `<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="m7.5 9.5 3 2.5-3 2.5M12.5 15h4"/>`,
  store: `<path d="M4.5 9.5 6 4.5h12l1.5 5"/><path d="M4.5 9.5a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0"/><path d="M5.5 12v7a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5v-7"/>`,
  return: `<path d="M9 7 4.5 11.5 9 16"/><path d="M4.5 11.5H14a5.5 5.5 0 0 1 0 11h-2"/>`,
  layers: `<path d="m12 3.8 8.5 4.4L12 12.6 3.5 8.2Z"/><path d="m3.5 12.2 8.5 4.4 8.5-4.4M3.5 16.2l8.5 4.4 8.5-4.4"/>`,
  scan: `<path d="M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5"/><path d="M4 12h16"/>`,
  heart: `<path d="M12 20.2S4 15.4 4 9.6a4.4 4.4 0 0 1 8-2.5 4.4 4.4 0 0 1 8 2.5c0 5.8-8 10.6-8 10.6Z"/>`,
  star: `<path d="m12 3.6 2.6 5.4 5.9.8-4.3 4.2 1 5.9-5.2-2.8L6.8 20l1-5.9-4.3-4.2 5.9-.8Z"/>`,
  trophy: `<path d="M7 4h10v5a5 5 0 0 1-10 0Z"/><path d="M7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5A3.5 3.5 0 0 1 16.5 11M12 14v3.5M8.5 20.5h7M10 17.5h4"/>`,
  brightness: `<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"/>`,
  expand: `<path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"/>`,
  alarm: `<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4.2l2.7 1.6M5 4.5 3 6.5M19 4.5l2 2M7 20l-1.5 1.5M17 20l1.5 1.5"/>`,
  keyboard: `<rect x="2.8" y="6" width="18.4" height="12" rx="2.6"/><path d="M6.5 10h.1M10 10h.1M13.5 10h.1M17 10h.1M6.5 13.5h.1M17.5 13.5h.1M9.5 14h5"/>`,
  rotate: `<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4.5V9h-4.5"/>`,
  focus: `<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8.4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2"/>`,
  bluetooth: `<path d="m7 7 10 10-5 4V3l5 4L7 17"/>`,
  battery: `<rect x="3" y="7.5" width="16" height="9" rx="2.5"/><path d="M21.5 10.5v3M6.5 10.5v3M10 10.5v3M13.5 10.5v3"/>`,
  sunrise: `<path d="M3.5 18.5h17M6.5 15.5a5.5 5.5 0 0 1 11 0M12 3v4M5.2 8.2l1.6 1.6M18.8 8.2l-1.6 1.6M2.5 21h19"/>`,
  sunset: `<path d="M3.5 18.5h17M6.5 15.5a5.5 5.5 0 0 1 11 0M12 3v4M5.2 8.2l1.6 1.6M18.8 8.2l-1.6 1.6M2.5 21h19"/><path d="m9.5 6.5 2.5-3 2.5 3"/>`,
  compass: `<circle cx="12" cy="12" r="8.6"/><path d="m15.5 8.5-2.1 4.9-4.9 2.1 2.1-4.9Z"/>`,
  eye: `<path d="M2.8 12S6.2 5.8 12 5.8 21.2 12 21.2 12 17.8 18.2 12 18.2 2.8 12 2.8 12Z"/><circle cx="12" cy="12" r="2.8"/>`,
  flip: `<path d="M4.5 9.5A7.5 7.5 0 0 1 18 6.8l1.5 2.7M19.5 14.5A7.5 7.5 0 0 1 6 17.2l-1.5-2.7"/><path d="M19.5 4.5v5h-5M4.5 19.5v-5h5"/>`,
  flame2: `<path d="M12 21c3.7 0 6.3-2.4 6.3-5.9 0-4.3-4.2-6.3-4.4-11.1-2.6 1.5-4.6 3.9-4.6 6.6 0 1.2.3 1.9.3 2.6 0 1-.8 1.7-1.7 1.7-.7 0-1.3-.3-1.7-.9-.6 1-.7 2.1-.7 3.2C7.5 18.6 9.3 21 12 21Z"/>`,
  shift: `<path d="M12 3.6 4.4 11.9h4.3V19h6.6v-7.1h4.3Z"/>`,
  backspace: `<path d="M9.2 5.5h9.9A1.9 1.9 0 0 1 21 7.4v9.2a1.9 1.9 0 0 1-1.9 1.9H9.2L3 12Z"/><path d="m11.6 9.6 4.8 4.8M16.4 9.6l-4.8 4.8"/>`,
  enter: `<path d="M19 5v7.2a3.2 3.2 0 0 1-3.2 3.2H6"/><path d="m9.6 11.6-3.6 3.6 3.6 3.6"/>`,
  chevronDown: `<path d="m5.6 9.2 6.4 6.4 6.4-6.4"/>`,
};

export function icon(name, size = 20, strokeWidth = 1.8) {
  const body = ICONS[name] || ICONS.sparkle;
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}

/* ==========================================================================
   Weather codes & animated M3-style weather glyphs
   ========================================================================== */
const WMO = {
  0: ['Clear sky', 'sun'],
  1: ['Mainly clear', 'sun'],
  2: ['Partly cloudy', 'partly'],
  3: ['Overcast', 'cloud'],
  45: ['Fog', 'fog'],
  48: ['Freezing fog', 'fog'],
  51: ['Light drizzle', 'drizzle'],
  53: ['Drizzle', 'drizzle'],
  55: ['Dense drizzle', 'drizzle'],
  56: ['Freezing drizzle', 'sleet'],
  57: ['Freezing drizzle', 'sleet'],
  61: ['Light rain', 'rain'],
  63: ['Rain', 'rain'],
  65: ['Heavy rain', 'rain'],
  66: ['Freezing rain', 'sleet'],
  67: ['Freezing rain', 'sleet'],
  71: ['Light snow', 'snow'],
  73: ['Snow', 'snow'],
  75: ['Heavy snow', 'snow'],
  77: ['Snow grains', 'snow'],
  80: ['Light showers', 'rain'],
  81: ['Rain showers', 'rain'],
  82: ['Heavy showers', 'rain'],
  85: ['Snow showers', 'snow'],
  86: ['Heavy snow showers', 'snow'],
  95: ['Thunderstorm', 'thunder'],
  96: ['Thunderstorm, hail', 'thunder'],
  99: ['Thunderstorm, hail', 'thunder'],
};

export function weatherCondition(code, isDay = true) {
  const entry = WMO[Number(code)] || ['Partly cloudy', 'partly'];
  let kind = entry[1];
  if (!isDay) {
    if (kind === 'sun') kind = 'night';
    else if (kind === 'partly') kind = 'partly-night';
  }
  return { label: entry[0], kind };
}

const CLOUD_PATH = 'M18 42h28a9.5 9.5 0 0 0 1.8-18.8A14.5 14.5 0 0 0 19.2 22.2 10 10 0 0 0 18 42Z';

function sunGroup(cx, cy, r, rayIn, rayOut) {
  let lines = '';
  for (let i = 0; i < 8; i++) {
    const a = (i * 45 * Math.PI) / 180;
    const x1 = (cx + Math.cos(a) * rayIn).toFixed(1);
    const y1 = (cy + Math.sin(a) * rayIn).toFixed(1);
    const x2 = (cx + Math.cos(a) * rayOut).toFixed(1);
    const y2 = (cy + Math.sin(a) * rayOut).toFixed(1);
    lines += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  }
  return `<g class="w-sun-rays" style="transform-origin:${cx}px ${cy}px">${lines}</g><circle class="w-sun-core" cx="${cx}" cy="${cy}" r="${r}"/>`;
}

export function weatherIcon(kind, className = 'wicon') {
  let body = '';
  switch (kind) {
    case 'sun':
      body = sunGroup(32, 32, 10.5, 17.5, 23);
      break;
    case 'night':
      body = `<path class="w-moon" d="M41 10A21 21 0 1 0 53 42 17 17 0 0 1 41 10Z"/><circle class="w-moon" cx="19" cy="17" r="1.6"/><circle class="w-moon" cx="49" cy="15" r="1.2"/>`;
      break;
    case 'partly':
      body = `${sunGroup(23, 23, 7.5, 12, 16.5)}<path class="w-cloud" d="${CLOUD_PATH}" transform="translate(7 8) scale(.86)"/>`;
      break;
    case 'partly-night':
      body = `<path class="w-moon" d="M32 9a15.5 15.5 0 1 0 10 27.5A12.5 12.5 0 0 1 32 9Z"/><path class="w-cloud" d="${CLOUD_PATH}" transform="translate(8 9) scale(.84)"/>`;
      break;
    case 'fog':
      body = `<path class="w-cloud" d="${CLOUD_PATH}" transform="translate(0 -7) scale(.94)"/><g class="w-fog-line"><line x1="12" y1="40" x2="48" y2="40"/><line x1="17" y1="47" x2="52" y2="47"/><line x1="11" y1="54" x2="38" y2="54"/></g>`;
      break;
    case 'drizzle':
      body = `<path class="w-cloud" d="${CLOUD_PATH}" transform="translate(0 -6)"/><line class="w-drop" x1="24" y1="43" x2="22" y2="47"/><line class="w-drop" x1="33" y1="43" x2="31" y2="48"/><line class="w-drop" x1="42" y1="43" x2="40" y2="47"/>`;
      break;
    case 'rain':
      body = `<path class="w-cloud" d="${CLOUD_PATH}" transform="translate(0 -6)"/><line class="w-drop" x1="23" y1="43" x2="20" y2="51"/><line class="w-drop" x1="33" y1="43" x2="30" y2="52"/><line class="w-drop" x1="43" y1="43" x2="40" y2="51"/>`;
      break;
    case 'sleet':
      body = `<path class="w-cloud" d="${CLOUD_PATH}" transform="translate(0 -6)"/><line class="w-drop" x1="24" y1="43" x2="21" y2="51"/><line class="w-drop" x1="35" y1="43" x2="32" y2="51"/><circle class="w-flake" cx="43" cy="48" r="2.5"/>`;
      break;
    case 'snow':
      body = `<path class="w-cloud" d="${CLOUD_PATH}" transform="translate(0 -6)"/><circle class="w-flake" cx="24" cy="47" r="2.5"/><circle class="w-flake" cx="33" cy="52" r="2.2"/><circle class="w-flake" cx="42" cy="46" r="2.6"/>`;
      break;
    case 'thunder':
      body = `<path class="w-cloud" d="${CLOUD_PATH}" transform="translate(0 -7)"/><path class="w-bolt" d="M35 42l-8 10h6.5l-2.5 9 10-13h-6.5l3-6Z"/>`;
      break;
    case 'cloud':
    default:
      body = `<path class="w-cloud--back" d="${CLOUD_PATH}" transform="translate(9 5) scale(.8)"/><path class="w-cloud" d="${CLOUD_PATH}" transform="translate(-2 -3) scale(.9)"/>`;
      break;
  }
  return `<svg class="${className}" viewBox="0 0 64 64" aria-hidden="true" focusable="false">${body}</svg>`;
}

/* ==========================================================================
   WeatherService — Open-Meteo + geolocation + offline cache
   ========================================================================== */
const WEATHER_CACHE_KEY = 'horizonos-weather-v1';

function normalizeAqiValue(raw) {
  const v = Number(raw?.current?.us_aqi);
  return Number.isFinite(v) ? Math.round(v) : null;
}

export function aqiDescriptor(value) {
  const v = Number(value);
  if (!Number.isFinite(v)) return 'Air quality';
  if (v <= 50) return 'Good';
  if (v <= 100) return 'Moderate';
  if (v <= 150) return 'Sensitive groups';
  if (v <= 200) return 'Unhealthy';
  if (v <= 300) return 'Very unhealthy';
  return 'Hazardous';
}
const WEATHER_TTL_MS = 10 * 60 * 1000;
const FALLBACK_POSITION = { lat: 37.323, lon: -122.032, name: 'Cupertino, CA', fallback: true };

function weatherConditionFromTime(iso) {
  const m = /T(\d{2})/.exec(iso || '');
  const hour = m ? Number(m[1]) : new Date().getHours();
  return hour >= 6 && hour < 18;
}

function formatHourShort(iso) {
  const m = /T(\d{2}):(\d{2})/.exec(iso || '');
  if (m) {
    const h = Number(m[1]);
    const h12 = h % 12 || 12;
    return `${h12} ${h >= 12 ? 'PM' : 'AM'}`;
  }
  return '--';
}

function formatUpdatedLabel(iso) {
  const m = /T(\d{2}):(\d{2})/.exec(iso || '');
  if (!m) return 'Updated just now';
  const h = Number(m[1]);
  const h12 = h % 12 || 12;
  return `Updated ${h12}:${m[2]} ${h >= 12 ? 'PM' : 'AM'}`;
}

function dateLabelFromIso(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(iso);
  return { weekday: WEEKDAYS_SHORT[d.getDay()], weekdayLong: WEEKDAYS_LONG[d.getDay()], month: MONTHS_SHORT[d.getMonth()], day: d.getDate() };
}

function localIsoStamp(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function normalizeOpenMeteo(raw, fallbackName = 'Current location') {
  const c = raw?.current || {};
  const h = raw?.hourly || {};
  const d = raw?.daily || {};
  const curTime = String(c.time || localIsoStamp(new Date()));
  const curCode = num(c.weather_code, 0);
  const hourKey = curTime.slice(0, 13);
  const times = Array.isArray(h.time) ? h.time : [];
  let startIdx = times.findIndex((t) => String(t).slice(0, 13) >= hourKey);
  if (startIdx < 0) startIdx = 0;

  const hourly = [];
  for (let k = 0; k < 24; k++) {
    const i = startIdx + k;
    if (i >= times.length) break;
    hourly.push({
      time: times[i],
      label: k === 0 ? 'Now' : formatHourShort(times[i]),
      temp: Math.round(num(h.temperature_2m?.[i], num(c.temperature_2m, 0))),
      code: num(h.weather_code?.[i], curCode),
      precip: Math.round(num(h.precipitation_probability?.[i], 0)),
      isDay: h.is_day ? num(h.is_day[i], 1) === 1 : true,
    });
  }

  const dayTimes = Array.isArray(d.time) ? d.time : [];
  const allDays = dayTimes.map((t, i) => ({
    time: t,
    code: num(d.weather_code?.[i], 0),
    max: Math.round(num(d.temperature_2m_max?.[i], 0)),
    min: Math.round(num(d.temperature_2m_min?.[i], 0)),
    precip: Math.round(num(d.precipitation_probability_max?.[i], 0)),
    uv: Math.round(num(d.uv_index_max?.[i], 0)),
    sunrise: d.sunrise?.[i] || '',
    sunset: d.sunset?.[i] || '',
  }));
  const daily = allDays.slice(1, 6);

  return {
    location: { name: fallbackName },
    live: true,
    source: 'Open-Meteo',
    updatedAt: curTime,
    current: {
      temp: Math.round(num(c.temperature_2m, 0)),
      apparent: Math.round(num(c.apparent_temperature, num(c.temperature_2m, 0))),
      humidity: Math.round(num(c.relative_humidity_2m, 0)),
      wind: Math.round(num(c.wind_speed_10m, 0)),
      windDir: Math.round(num(c.wind_direction_10m, 0)),
      windGust: Math.round(num(c.wind_gusts_10m, num(c.wind_speed_10m, 0))),
      precip: num(c.precipitation, 0),
      cloud: Math.round(num(c.cloud_cover, 0)),
      pressure: Math.round(num(c.pressure_msl, 1013)),
      code: curCode,
      isDay: num(c.is_day, 1) === 1,
    },
    today: allDays[0] ? {
      min: allDays[0].min,
      max: allDays[0].max,
      sunrise: allDays[0].sunrise,
      sunset: allDays[0].sunset,
      uv: allDays[0].uv,
      precip: allDays[0].precip,
    } : null,
    hourly,
    daily,
    airQuality: { aqi: null },
  };
}

export function buildPlaceholderWeather(now = new Date()) {
  const hourly = [];
  for (let k = 0; k < 24; k++) {
    const t = new Date(now.getTime() + k * 3600000);
    const hour = t.getHours();
    const isDay = hour >= 6 && hour < 18;
    hourly.push({
      time: localIsoStamp(t),
      label: k === 0 ? 'Now' : formatHourShort(localIsoStamp(t)),
      temp: 21 + Math.round(Math.sin(((hour - 6) / 24) * Math.PI * 2) * 3),
      code: k % 7 < 2 ? 2 : (k % 7 < 4 ? 1 : (k % 7 === 4 ? 61 : 0)),
      precip: k % 7 === 4 ? 35 : (k % 7 === 2 ? 15 : 0),
      isDay,
    });
  }
  const codes = [2, 1, 3, 61, 0];
  const highs = [22, 24, 20, 18, 23];
  const lows = [13, 14, 12, 11, 13];
  const daily = [];
  for (let k = 1; k <= 5; k++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k);
    daily.push({
      time: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
      code: codes[k - 1],
      max: highs[k - 1],
      min: lows[k - 1],
      precip: [15, 10, 35, 70, 5][k - 1],
      uv: [5, 6, 3, 2, 6][k - 1],
      sunrise: '',
      sunset: '',
    });
  }
  const sunDate = (h, m) => `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}T${pad2(h)}:${pad2(m)}`;
  return {
    location: { name: 'Cupertino, CA' },
    live: false,
    source: 'offline',
    updatedAt: localIsoStamp(now),
    current: { temp: 21, apparent: 21, humidity: 58, wind: 9, windDir: 240, windGust: 15, precip: 0, cloud: 42, pressure: 1016, code: 2, isDay: true },
    today: { min: 13, max: 23, sunrise: sunDate(7, 12), sunset: sunDate(16, 54), uv: 5, precip: 15 },
    hourly,
    daily,
    airQuality: { aqi: 42 },
  };
}

export class WeatherService {
  constructor({ cacheKey = WEATHER_CACHE_KEY, onUpdate = null } = {}) {
    this.cacheKey = cacheKey;
    this.listeners = new Set();
    this.onUpdate = typeof onUpdate === 'function' ? onUpdate : null;
    this.data = null;
    this.pending = null;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    if (this.data) {
      try { fn(this.data); } catch (err) { console.error(err); }
    }
    return () => this.listeners.delete(fn);
  }

  _emit() {
    if (this.onUpdate) {
      try { this.onUpdate(this.data); } catch (err) { console.error(err); }
    }
    for (const fn of this.listeners) {
      try { fn(this.data); } catch (err) { console.error(err); }
    }
  }

  _readCache() {
    try {
      const raw = localStorage.getItem(this.cacheKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.data || !parsed.fetchedAt) return null;
      return parsed;
    } catch (_) {
      return null;
    }
  }

  _writeCache(data) {
    try {
      localStorage.setItem(this.cacheKey, JSON.stringify({ fetchedAt: data.fetchedAt, data }));
    } catch (_) {
      /* storage may be full or unavailable; the in-memory copy still works */
    }
  }

  async load({ force = false } = {}) {
    const cached = this._readCache();
    const now = Date.now();
    if (!force && this.data && now - this.data.fetchedAt < WEATHER_TTL_MS) return this.data;

    if (!this.data && cached) {
      this.data = { ...cached.data, fetchedAt: cached.fetchedAt };
      this._emit();
    }
    if (cached && !force && now - cached.fetchedAt < WEATHER_TTL_MS) {
      this.data = { ...cached.data, fetchedAt: cached.fetchedAt };
      this._emit();
      return this.data;
    }
    if (this.pending) return this.pending;

    this.pending = this._fetchFresh()
      .then((data) => {
        this.data = data;
        this._writeCache(data);
        this._emit();
        return data;
      })
      .catch((err) => {
        console.warn('[weather] Live weather unavailable, using fallback.', err);
        if (this.data) return this.data;
        const placeholder = buildPlaceholderWeather();
        this.data = placeholder;
        this._emit();
        return placeholder;
      })
      .finally(() => {
        this.pending = null;
      });
    return this.pending;
  }

  async _fetchFresh() {
    const pos = await this._getPosition();
    const [raw, aqiRaw] = await Promise.all([
      this._fetchOpenMeteo(pos.lat, pos.lon),
      this._fetchAirQuality(pos.lat, pos.lon).catch(() => null),
    ]);
    let name = pos.name;
    if (!name) name = await this._reverseGeocodeName(pos.lat, pos.lon);
    if (!name) name = 'Current location';
    const data = normalizeOpenMeteo(raw, name);
    data.airQuality = { aqi: normalizeAqiValue(aqiRaw) };
    data.fetchedAt = Date.now();
    return data;
  }

  async _fetchAirQuality(lat, lon) {
    const params = new URLSearchParams({
      latitude: Number(lat).toFixed(4),
      longitude: Number(lon).toFixed(4),
      current: 'us_aqi',
      timezone: 'auto',
    });
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6500);
    try {
      const res = await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?${params.toString()}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return null;
      return await res.json();
    } finally {
      window.clearTimeout(timer);
    }
  }

  _getPosition() {
    return new Promise((resolve) => {
      if (!('geolocation' in navigator) || !window.isSecureContext) {
        resolve({ ...FALLBACK_POSITION });
        return;
      }
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(safety);
        resolve(value);
      };
      const safety = window.setTimeout(() => finish({ ...FALLBACK_POSITION }), 6500);
      try {
        navigator.geolocation.getCurrentPosition(
          (p) => finish({ lat: p.coords.latitude, lon: p.coords.longitude, name: null, fallback: false }),
          () => finish({ ...FALLBACK_POSITION }),
          { enableHighAccuracy: false, timeout: 5500, maximumAge: 10 * 60 * 1000 },
        );
      } catch (_) {
        finish({ ...FALLBACK_POSITION });
      }
    });
  }

  async _fetchOpenMeteo(lat, lon) {
    const params = new URLSearchParams({
      latitude: Number(lat).toFixed(4),
      longitude: Number(lon).toFixed(4),
      current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m',
      hourly: 'temperature_2m,weather_code,precipitation_probability,is_day',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max,uv_index_max',
      timezone: 'auto',
      forecast_days: '6',
      wind_speed_unit: 'kmh',
    });
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8500);
    try {
      const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`Open-Meteo responded ${res.status}`);
      return await res.json();
    } finally {
      window.clearTimeout(timer);
    }
  }

  async _reverseGeocodeName(lat, lon) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3200);
    try {
      const res = await fetch(
        `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${Number(lat).toFixed(4)}&longitude=${Number(lon).toFixed(4)}&localityLanguage=en`,
        { signal: controller.signal },
      );
      if (!res.ok) return null;
      const j = await res.json();
      const city = j.city || j.locality || j.principalSubdivision || '';
      const region = j.principalSubdivisionCode || j.countryCode || '';
      if (!city) return null;
      return region ? `${city}, ${region}` : city;
    } catch (_) {
      return null;
    } finally {
      window.clearTimeout(timer);
    }
  }
}

/* ==========================================================================
   PhotoStore — offline artworks + IndexedDB user uploads
   ========================================================================== */
const PHOTO_DB = 'horizonos-media';
const PHOTO_STORE = 'photos';
const MAX_UPLOAD_DIM = 1920;
let uploadCounter = 0;

const BUILTIN_ART = [
  {
    id: 'art-aurora',
    name: 'Aurora Ridge',
    src: 'assets/art/aurora.svg',
    builtin: true,
    takenAt: '2025-07-14T08:12:00',
    gradient: 'linear-gradient(135deg, #071d2b 0%, #0f5a5e 38%, #4fb38a 68%, #d7c27a 100%)',
  },
  {
    id: 'art-dusk',
    name: 'Dusk Mesa',
    src: 'assets/art/dusk.svg',
    builtin: true,
    takenAt: '2025-09-02T19:26:00',
    gradient: 'linear-gradient(135deg, #2a1436 0%, #8e2f5b 42%, #e0684b 74%, #f7c27a 100%)',
  },
  {
    id: 'art-coast',
    name: 'Coastline Calm',
    src: 'assets/art/coast.svg',
    builtin: true,
    takenAt: '2025-06-21T17:45:00',
    gradient: 'linear-gradient(135deg, #0c2f4a 0%, #1f6f95 44%, #6fc2c8 76%, #f4d8b0 100%)',
  },
];

/** Format a photo capture timestamp (number or ISO-ish string) for the Picture Frame. */
export function formatPhotoDate(value) {
  if (value === null || value === undefined || value === '') return '';
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return '';
  const h = d.getHours() % 12 || 12;
  const m = pad2(d.getMinutes());
  return `${MONTHS_LONG[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()} · ${h}:${m} ${d.getHours() >= 12 ? 'PM' : 'AM'}`;
}

/** Parse "YYYY:MM:DD HH:MM:SS" (EXIF) into a local timestamp. */
function parseExifStamp(str) {
  const m = /^(\d{4})[:"-](\d{2})[:"-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(String(str || ''));
  if (!m) return null;
  const y = Number(m[1]); const mo = Number(m[2]); const d = Number(m[3]);
  const h = Number(m[4]); const mi = Number(m[5]); const s = Number(m[6]);
  if (y < 1990 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null;
  const date = new Date(y, mo - 1, d, h, mi, s);
  return Number.isFinite(date.getTime()) ? date.getTime() : null;
}

/** Read the capture date from JPEG EXIF (DateTimeOriginal, DateTimeDigitized, DateTime). */
async function readExifDate(file) {
  try {
    if (!/^image\/(jpeg|jpg)$/i.test(file.type || '')) return null;
    if (typeof file.slice !== 'function') return null;
    const buf = await file.slice(0, 512 * 1024).arrayBuffer();
    const view = new DataView(buf);
    if (view.byteLength < 16 || view.getUint16(0) !== 0xFFD8) return null;
    let offset = 2;
    while (offset + 4 <= view.byteLength) {
      const marker = view.getUint16(offset);
      if ((marker & 0xFF00) !== 0xFF00) break;
      if (marker === 0xFFDA || marker === 0xFFD9) break;
      const len = view.getUint16(offset + 2);
      if (len < 2) break;
      const isExif = marker === 0xFFE1 && len >= 8 && offset + 10 <= view.byteLength && view.getUint32(offset + 4) === 0x45786966;
      if (isExif) {
        const tiff = offset + 10;
        const little = view.getUint16(tiff) === 0x4949;
        const get16 = (o) => view.getUint16(o, little);
        const get32 = (o) => view.getUint32(o, little);
        if (get16(tiff + 2) !== 0x002A) return null;
        const readAscii = (entry) => {
          const chars = get32(entry + 4);
          const start = tiff + get32(entry + 8);
          if (chars < 19 || start + 19 > view.byteLength) return '';
          let str = '';
          for (let k = 0; k < 19; k++) str += String.fromCharCode(view.getUint8(start + k));
          return str;
        };
        const ifd0 = tiff + get32(tiff + 4);
        if (ifd0 + 2 > view.byteLength) return null;
        const count0 = get16(ifd0);
        let exifIfd = 0;
        let fallback = null;
        for (let i = 0; i < count0; i++) {
          const e = ifd0 + 2 + i * 12;
          if (e + 12 > view.byteLength) break;
          const tag = get16(e);
          if (tag === 0x8769) exifIfd = tiff + get32(e + 8);
          else if (tag === 0x0132 && fallback === null) fallback = parseExifStamp(readAscii(e));
        }
        if (exifIfd && exifIfd + 2 <= view.byteLength) {
          const count = get16(exifIfd);
          let digitized = null;
          for (let i = 0; i < count; i++) {
            const e = exifIfd + 2 + i * 12;
            if (e + 12 > view.byteLength) break;
            const tag = get16(e);
            if (tag === 0x9003) {
              const original = parseExifStamp(readAscii(e));
              if (original) return original;
            } else if (tag === 0x9004 && digitized === null) {
              digitized = parseExifStamp(readAscii(e));
            }
          }
          if (digitized) return digitized;
        }
        return fallback;
      }
      offset += 2 + len;
    }
  } catch (_) { /* not readable as EXIF */ }
  return null;
}

/** Some camera files carry the capture time in the name instead of EXIF. */
function dateFromFilename(name) {
  const m = /(19\d{2}|20\d{2})[-_.]?(\d{2})[-_.]?(\d{2})[-_ T.]?(\d{2})[-_.:]?(\d{2})[-_.:]?(\d{2})/.exec(String(name || ''));
  if (!m) return null;
  const y = Number(m[1]); const mo = Number(m[2]); const d = Number(m[3]);
  const h = Number(m[4]); const mi = Number(m[5]); const s = Number(m[6]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null;
  const date = new Date(y, mo - 1, d, h, mi, s);
  return Number.isFinite(date.getTime()) ? date.getTime() : null;
}

/**
 * Smart crop: find where the subject sits in the photo so the photo stack
 * can zoom and position each photo nicely. Uses contrast, saturation, skin
 * tones and a gentle center bias.
 */
function analyzeFocus(sourceCanvas) {
  try {
    const w = 48;
    const h = 48;
    const tiny = document.createElement('canvas');
    tiny.width = w; tiny.height = h;
    const tctx = tiny.getContext('2d', { willReadFrequently: true });
    tctx.drawImage(sourceCanvas, 0, 0, w, h);
    const img = tctx.getImageData(0, 0, w, h).data;
    const lum = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      lum[i] = 0.299 * img[i * 4] + 0.587 * img[i * 4 + 1] + 0.114 * img[i * 4 + 2];
    }
    let sumW = 0; let sumX = 0; let sumY = 0; let peak = 0.0001;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        const gx = Math.abs(lum[i + 1] - lum[i - 1]);
        const gy = Math.abs(lum[i + w] - lum[i - w]);
        const edge = Math.min(255, gx + gy) / 255;
        const r = img[i * 4]; const g = img[i * 4 + 1]; const b = img[i * 4 + 2];
        const mx = Math.max(r, g, b); const mn = Math.min(r, g, b);
        const sat = mx ? (mx - mn) / mx : 0;
        const skin = (r > 95 && g > 40 && b > 20 && r > g && r > b && (mx - mn) > 15) ? 0.4 : 0;
        const cx = (x / (w - 1) - 0.5) * 2; const cy = (y / (h - 1) - 0.5) * 2;
        const center = Math.max(0.25, 1 - Math.hypot(cx, cy * 0.9) * 0.55);
        const weight = (edge * 1.6 + sat * 0.5 + skin + 0.03) * center;
        if (weight > peak) peak = weight;
        sumW += weight; sumX += weight * (x / (w - 1)); sumY += weight * (y / (h - 1));
      }
    }
    if (!sumW) return { focusX: 0.5, focusY: 0.5, zoom: 1.05 };
    const rawX = sumX / sumW; const rawY = sumY / sumW;
    // Keep the focal point away from extreme edges so the crop stays flattering.
    const focusX = Math.min(0.78, Math.max(0.22, rawX));
    const focusY = Math.min(0.78, Math.max(0.22, rawY));
    const offCenter = Math.min(1, Math.hypot(rawX - 0.5, rawY - 0.5) * 2);
    const zoom = 1.05 + Math.min(0.07, peak * 0.09 + offCenter * 0.025);
    return { focusX, focusY, zoom: Math.round(zoom * 1000) / 1000 };
  } catch (_) {
    return { focusX: 0.5, focusY: 0.5, zoom: 1.05 };
  }
}

function readAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('File read failed'));
    reader.readAsDataURL(file);
  });
}

function loadFileImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Image decode failed'));
    };
    img.src = url;
  });
}

async function compressImageFile(file) {
  try {
    const img = await loadFileImage(file);
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) throw new Error('Empty image');
    const scale = Math.min(1, MAX_UPLOAD_DIM / Math.max(w, h));
    const cw = Math.max(1, Math.round(w * scale));
    const ch = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0b0b0b';
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, 0, 0, cw, ch);
    const focus = analyzeFocus(canvas);
    return { dataUrl: canvas.toDataURL('image/jpeg', 0.86), width: cw, height: ch, ...focus };
  } catch (_) {
    const dataUrl = await readAsDataURL(file);
    return { dataUrl, width: 0, height: 0, focusX: 0.5, focusY: 0.5, zoom: 1.05 };
  }
}

export class PhotoStore {
  constructor({ dbName = PHOTO_DB, storeName = PHOTO_STORE, onChange = null } = {}) {
    this.dbName = dbName;
    this.storeName = storeName;
    this.onChange = typeof onChange === 'function' ? onChange : null;
    this.builtins = BUILTIN_ART.map((art) => ({ ...art }));
    this.uploads = [];
    this.items = [...this.builtins];
    this.currentIndex = 0;
    this.listeners = new Set();
    this.ready = this._loadUploads();
  }

  /* ------------------------------------------------------------ subscribe */

  subscribe(fn) {
    this.listeners.add(fn);
    try { fn(this.snapshot(), { reason: 'init' }); } catch (err) { console.error(err); }
    return () => this.listeners.delete(fn);
  }

  snapshot() {
    return {
      items: this.items,
      currentIndex: this.currentIndex,
      current: this.items[this.currentIndex] || null,
      uploads: this.uploads,
    };
  }

  _emit(reason = 'update') {
    const snap = this.snapshot();
    if (this.onChange) {
      try { this.onChange(snap, { reason }); } catch (err) { console.error(err); }
    }
    for (const fn of this.listeners) {
      try { fn(snap, { reason }); } catch (err) { console.error(err); }
    }
  }

  /* -------------------------------------------------------------- IndexedDB */

  _openDB() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = indexedDB.open(this.dbName, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(this.storeName)) {
          db.createObjectStore(this.storeName, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    });
  }

  async _dbGetAll() {
    const db = await this._openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.storeName, 'readonly');
      const req = tx.objectStore(this.storeName).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
  }

  async _dbPut(record) {
    const db = await this._openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.storeName, 'readwrite');
      tx.objectStore(this.storeName).put(record);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
      tx.onabort = () => { db.close(); reject(tx.error || new Error('Transaction aborted')); };
    });
  }

  async _dbDelete(id) {
    const db = await this._openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.storeName, 'readwrite');
      tx.objectStore(this.storeName).delete(id);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }

  async _loadUploads() {
    try {
      const records = await this._dbGetAll();
      this.uploads = records
        .filter((r) => r && r.id && r.dataUrl)
        .map((r) => ({
          id: r.id,
          name: r.name || 'Uploaded photo',
          src: r.dataUrl,
          builtin: false,
          upload: true,
          addedAt: r.addedAt || 0,
          takenAt: r.takenAt || r.addedAt || 0,
          width: Number(r.width) || 0,
          height: Number(r.height) || 0,
          focusX: Number.isFinite(Number(r.focusX)) ? Number(r.focusX) : 0.5,
          focusY: Number.isFinite(Number(r.focusY)) ? Number(r.focusY) : 0.5,
          zoom: Number(r.zoom) || 1.05,
          gradient: 'linear-gradient(135deg, #1b1b1f, #3a3a44)',
        }))
        .sort((a, b) => a.addedAt - b.addedAt);
      this._rebuild({ reason: 'hydrate' });
    } catch (err) {
      console.warn('[photos] Could not read saved uploads.', err);
    }
  }

  /* ---------------------------------------------------------------- controls */

  restoreIndex(index) {
    if (!Number.isFinite(Number(index))) return;
    const n = Math.max(0, Math.round(Number(index)));
    this._restoreTarget = n;
    this.currentIndex = clampNum(n, 0, this.items.length - 1);
  }

  _rebuild({ preferredId = null, preferredIndex = null, reason = 'update' } = {}) {
    const prevId = this.items[this.currentIndex]?.id || null;
    const prevIndex = this.currentIndex;
    this.items = [...this.builtins, ...this.uploads];
    if (reason === 'hydrate' && this._restoreTarget != null) {
      preferredIndex = this._restoreTarget;
      this._restoreTarget = null;
    }
    if (!this.items.length) {
      this.currentIndex = 0;
      this._emit(reason);
      return;
    }
    let idx = -1;
    if (preferredId) idx = this.items.findIndex((it) => it.id === preferredId);
    if (idx < 0 && preferredIndex != null) idx = clampNum(preferredIndex, 0, this.items.length - 1);
    if (idx < 0 && prevId) idx = this.items.findIndex((it) => it.id === prevId);
    if (idx < 0) idx = clampNum(prevIndex, 0, this.items.length - 1);
    this.currentIndex = idx;
    this._emit(reason);
  }

  setCurrent(index, { reason = 'manual' } = {}) {
    if (!this.items.length) return;
    const len = this.items.length;
    const next = ((Math.round(index) % len) + len) % len;
    if (next === this.currentIndex && reason === 'manual') {
      this._emit(reason);
      return;
    }
    this.currentIndex = next;
    this._emit(reason);
  }

  next(reason = 'manual') {
    if (this.items.length < 2) return;
    this.setCurrent(this.currentIndex + 1, { reason });
  }

  prev(reason = 'manual') {
    if (this.items.length < 2) return;
    this.setCurrent(this.currentIndex - 1, { reason });
  }

  shuffle() {
    if (this.items.length < 2) return;
    let next = this.currentIndex;
    while (next === this.currentIndex) next = Math.floor(Math.random() * this.items.length);
    this.setCurrent(next, { reason: 'shuffle' });
  }

  focus(id, reason = 'focus') {
    const idx = this.items.findIndex((it) => it.id === id);
    if (idx >= 0) this.setCurrent(idx, { reason });
  }

  async addFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f && typeof f.type === 'string' && f.type.startsWith('image/'));
    if (!files.length) return { added: 0, firstId: null };
    let firstId = null;
    let added = 0;
    for (const file of files) {
      try {
        const { dataUrl, width, height, focusX, focusY, zoom } = await compressImageFile(file);
        const exifAt = await readExifDate(file);
        const nameAt = dateFromFilename(file.name);
        const takenAt = exifAt || nameAt || (Number.isFinite(file.lastModified) && file.lastModified > 0 ? file.lastModified : Date.now());
        uploadCounter += 1;
        const record = {
          id: `up-${Date.now().toString(36)}-${uploadCounter}`,
          name: (file.name || 'Uploaded photo').replace(/\.[^.]+$/, '').slice(0, 48) || 'Uploaded photo',
          dataUrl,
          addedAt: Date.now() + added,
          takenAt,
          width,
          height,
          focusX,
          focusY,
          zoom,
        };
        try {
          await this._dbPut(record);
        } catch (err) {
          console.warn('[photos] IndexedDB save failed; keeping photo for this session.', err);
        }
        this.uploads.push({
          id: record.id,
          name: record.name,
          src: record.dataUrl,
          builtin: false,
          upload: true,
          addedAt: record.addedAt,
          takenAt: record.takenAt,
          width: record.width,
          height: record.height,
          focusX: record.focusX,
          focusY: record.focusY,
          zoom: record.zoom,
          gradient: 'linear-gradient(135deg, #1b1b1f, #3a3a44)',
        });
        if (!firstId) firstId = record.id;
        added += 1;
      } catch (err) {
        console.warn('[photos] Skipped a file.', err);
      }
    }
    if (added > 0) {
      this._rebuild({ preferredId: firstId, reason: 'upload' });
    }
    return { added, firstId };
  }

  async removeUpload(id) {
    const target = this.uploads.find((u) => u.id === id);
    if (!target) return false;
    try {
      await this._dbDelete(id);
    } catch (err) {
      console.warn('[photos] IndexedDB delete failed.', err);
    }
    this.uploads = this.uploads.filter((u) => u.id !== id);
    this._rebuild({ preferredIndex: Math.min(this.currentIndex, this.builtins.length + this.uploads.length - 1), reason: 'remove' });
    return true;
  }
}

/* ==========================================================================
   Agenda seed data for the Up Next card
   ========================================================================== */
const AGENDA_TEMPLATES = [
  { hour: 9, minute: 30, title: 'Morning stand-up', location: 'Studio huddle', kind: 'event' },
  { hour: 13, minute: 0, title: 'Design review', location: 'Meeting room 2', kind: 'event' },
  { hour: 16, minute: 30, title: 'School pickup', location: 'Maple Grove', kind: 'reminder' },
  { hour: 19, minute: 0, title: 'Dinner with Sam', location: 'Kitchen table', kind: 'event' },
  { hour: 21, minute: 30, title: 'Wind-down routine', location: 'Reminder', kind: 'reminder' },
];

export function seedEvents(now = new Date()) {
  const items = [];
  for (const tpl of AGENDA_TEMPLATES) {
    for (let offset = 0; offset <= 1; offset++) {
      const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, tpl.hour, tpl.minute, 0, 0);
      if (at.getTime() > now.getTime() + 30 * 1000) {
        items.push({ ...tpl, at });
        break;
      }
    }
  }
  return items.sort((a, b) => a.at - b.at);
}

/* ==========================================================================
   SoundscapeEngine — built-in generative Web Audio soundscapes
   ========================================================================== */
const SOUNDSCAPES = [
  {
    id: 'drift', title: 'Weightless Drift', artist: 'Horizon Soundscapes', glyph: 'moon', duration: 168,
    cover: 'assets/art/cover-drift.svg',
    art: 'linear-gradient(135deg, #1b3a57 0%, #4a7f9c 48%, #dfb88a 100%)',
    bars: ['#7ad7ff', '#8c9dff', '#f5a6d6', '#ffd27a', '#7bf0c8'],
    padNotes: [48, 55, 59, 62, 66], oscType: 'triangle', filter: 1150, lfoRate: 0.11, sweep: true,
    noise: { type: 'lowpass', freq: 460, gain: 0.014, swell: 0.07 },
  },
  {
    id: 'rain', title: 'Rain on Glass', artist: 'Nocturne Field', glyph: 'droplet', duration: 192,
    cover: 'assets/art/cover-rain.svg',
    art: 'linear-gradient(135deg, #1f2d3a 0%, #4c6778 52%, #9bb1bd 100%)',
    bars: ['#8fd3ff', '#7fa8ff', '#c7b3ff', '#9be8d8', '#d9e6f2'],
    padNotes: [41, 48, 56, 60, 63], oscType: 'sine', filter: 900, lfoRate: 0.09, sweep: true,
    noise: { type: 'highpass', freq: 1250, q: 0.4, gain: 0.03, swell: 0.13 },
  },
  {
    id: 'ember', title: 'Ember & Cedar', artist: 'Hearthlight', glyph: 'flame', duration: 156,
    cover: 'assets/art/cover-ember.svg',
    art: 'linear-gradient(135deg, #371815 0%, #9a452c 52%, #eaa767 100%)',
    bars: ['#ffb36b', '#ff8a6b', '#ffd27a', '#f59bb0', '#ffc59a'],
    padNotes: [38, 45, 53, 60, 64], oscType: 'triangle', filter: 760, lfoRate: 0.13, sweep: false,
    noise: { type: 'lowpass', freq: 340, gain: 0.05, swell: 0.27 },
  },
  {
    id: 'tide', title: 'Slow Tide', artist: 'Aural Coast', glyph: 'wave', duration: 180,
    cover: 'assets/art/cover-tide.svg',
    art: 'linear-gradient(135deg, #0e3a49 0%, #2b7d8b 52%, #b4dccd 100%)',
    bars: ['#6fe3df', '#7fb8ff', '#a4f0c4', '#ffe08a', '#9ed8ff'],
    padNotes: [40, 47, 52, 56, 63], oscType: 'sine', filter: 920, lfoRate: 0.08, sweep: true,
    noise: { type: 'lowpass', freq: 620, gain: 0.045, swell: 0.085 },
  },
];

function formatMediaTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${pad2(s % 60)}`;
}

export class SoundscapeEngine {
  constructor({ onUpdate = null } = {}) {
    this.tracks = SOUNDSCAPES;
    this.index = 0;
    this.playing = false;
    this.position = 0;
    this.basePos = 0;
    this.baseTs = 0;
    this.ctx = null;
    this.master = null;
    this.analyser = null;
    this._levels = null;
    this.trackInput = null;
    this.trackNodes = [];
    this._noise = null;
    this._ticker = 0;
    this.muted = false;
    this.volume = 0.9;
    this.onTick = null;
    this.onUpdate = typeof onUpdate === 'function' ? onUpdate : null;
    this.listeners = new Set();
    this._setupMediaSession();
  }

  /** Real output levels (0..1) from the live audio graph. Returns zeros while paused. */
  getLevels(count = 5) {
    const out = new Array(count).fill(0);
    if (!this.playing || this.muted || !this.analyser || !this._levels) return out;
    try {
      this.analyser.getByteFrequencyData(this._levels);
      const n = this._levels.length;
      for (let i = 0; i < count; i++) {
        const a = Math.floor((i / count) * n * 0.72);
        const b = Math.max(a + 1, Math.floor(((i + 1) / count) * n * 0.72));
        let sum = 0;
        for (let k = a; k < b; k++) sum += this._levels[k];
        const avg = sum / Math.max(1, b - a) / 255;
        out[i] = Math.min(1, Math.max(0, avg * 1.35));
      }
    } catch (_) { /* analyser not ready */ }
    return out;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    try { fn(this.getState()); } catch (err) { console.error(err); }
    return () => this.listeners.delete(fn);
  }

  getState() {
    const track = this.tracks[this.index];
    const live = this.playing
      ? Math.min(track.duration, this.basePos + (performance.now() - this.baseTs) / 1000)
      : this.position;
    const pos = clampNum(live, 0, track.duration);
    return {
      index: this.index,
      track,
      playing: this.playing,
      muted: this.muted,
      position: pos,
      duration: track.duration,
      ratio: track.duration ? pos / track.duration : 0,
    };
  }

  /* ----------------------------------------------------------- audio graph */

  ensureContext() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.78;
      this.master.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this._levels = new Uint8Array(this.analyser.frequencyBinCount);
    } catch (err) {
      console.warn('[audio] Web Audio unavailable.', err);
      this.ctx = null;
      this.master = null;
      return null;
    }
    return this.ctx;
  }

  /** Call from a user gesture so later timer chimes are allowed to sound. */
  prime() {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  _noiseBuffer(ctx) {
    if (this._noise) return this._noise;
    const length = Math.floor(ctx.sampleRate * 2.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = 0.97 * last + 0.03 * white;
      data[i] = white * 0.7 + last * 2.2;
    }
    this._noise = buffer;
    return buffer;
  }

  _buildNodes(ctx, track) {
    const t = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.value = 0.0001;
    out.connect(this.master);
    const nodes = [];

    // Warm evolving pad.
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = track.filter;
    filter.Q.value = 0.6;
    filter.connect(out);
    const padGain = ctx.createGain();
    padGain.gain.value = 0.07;
    padGain.connect(filter);
    const noteCount = track.padNotes.length;
    track.padNotes.forEach((midi, i) => {
      const freq = 440 * Math.pow(2, (midi - 69) / 12);
      for (let d = 0; d < 2; d++) {
        const osc = ctx.createOscillator();
        osc.type = track.oscType === 'sine' ? 'sine' : (i % 2 ? 'sine' : 'triangle');
        osc.frequency.value = freq;
        osc.detune.value = (d === 0 ? -1 : 1) * (4 + i * 1.3);
        const voiceGain = ctx.createGain();
        voiceGain.gain.value = 0.5 / noteCount;
        osc.connect(voiceGain);
        voiceGain.connect(padGain);
        const lfo = ctx.createOscillator();
        lfo.frequency.value = track.lfoRate + i * 0.014 + d * 0.006;
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = 0.2 / noteCount;
        lfo.connect(lfoGain);
        lfoGain.connect(voiceGain.gain);
        osc.start(t);
        lfo.start(t);
        nodes.push(osc, lfo, voiceGain, lfoGain);
      }
    });
    nodes.push(filter, padGain);

    if (track.sweep) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.045;
      const lg = ctx.createGain();
      lg.gain.value = track.filter * 0.32;
      lfo.connect(lg);
      lg.connect(filter.frequency);
      lfo.start(t);
      nodes.push(lfo, lg);
    }

    // Textural noise bed (rain, fire, surf, air).
    if (track.noise) {
      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuffer(ctx);
      src.loop = true;
      const nf = ctx.createBiquadFilter();
      nf.type = track.noise.type;
      nf.frequency.value = track.noise.freq;
      nf.Q.value = track.noise.q ?? 0.5;
      const ng = ctx.createGain();
      ng.gain.value = track.noise.gain;
      src.connect(nf);
      nf.connect(ng);
      ng.connect(out);
      if (track.noise.swell) {
        const lfo = ctx.createOscillator();
        lfo.frequency.value = track.noise.swell;
        const lg = ctx.createGain();
        lg.gain.value = track.noise.gain * 0.7;
        lfo.connect(lg);
        lg.connect(ng.gain);
        lfo.start(t);
        nodes.push(lfo, lg);
      }
      src.start(t);
      nodes.push(src, nf, ng);
    }

    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(1, t + 0.6);
    this.trackInput = out;
    this.trackNodes = nodes;
  }

  _teardownNodes(fade = 0.25) {
    const input = this.trackInput;
    const nodes = this.trackNodes;
    this.trackInput = null;
    this.trackNodes = [];
    if (!input) return;
    const ctx = this.ctx;
    try {
      if (ctx) {
        const t = ctx.currentTime;
        input.gain.cancelScheduledValues(t);
        input.gain.setValueAtTime(Math.max(0.0001, input.gain.value), t);
        input.gain.linearRampToValueAtTime(0.0001, t + fade);
      }
    } catch (_) { /* ignore */ }
    window.setTimeout(() => {
      nodes.forEach((node) => {
        try { if (typeof node.stop === 'function') node.stop(); } catch (_) { /* already stopped */ }
        try { node.disconnect(); } catch (_) { /* ignore */ }
      });
      try { input.disconnect(); } catch (_) { /* ignore */ }
    }, Math.round(fade * 1000) + 90);
  }

  /* -------------------------------------------------------------- controls */

  play() {
    if (this.playing) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (this.position >= this.tracks[this.index].duration - 0.1) this.position = 0;
    this._teardownNodes(0.05);
    this._buildNodes(ctx, this.tracks[this.index]);
    this.basePos = this.position;
    this.baseTs = performance.now();
    this.playing = true;
    this._startTicker();
    this._emit();
  }

  pause() {
    if (!this.playing) return;
    const st = this.getState();
    this.position = st.position >= st.duration ? 0 : st.position;
    this.playing = false;
    this._stopTicker();
    this._teardownNodes(0.25);
    this._emit();
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  setMuted(flag) {
    this.muted = !!flag;
    if (this.master && this.ctx) {
      try {
        const t = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(t);
        this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, t, 0.03);
      } catch (_) { /* ignore */ }
    }
    this._emit();
  }

  select(index, { autoplay = this.playing } = {}) {
    const len = this.tracks.length;
    const next = ((Math.round(index) % len) + len) % len;
    this._teardownNodes(autoplay ? 0.18 : 0.05);
    this.index = next;
    this.position = 0;
    this.basePos = 0;
    this.baseTs = performance.now();
    if (autoplay) {
      const ctx = this.ensureContext();
      if (ctx) {
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        this._buildNodes(ctx, this.tracks[next]);
        this.playing = true;
        this._startTicker();
      } else {
        this.playing = false;
      }
    } else {
      this.playing = false;
      this._stopTicker();
    }
    this._emit();
  }

  next() {
    this.select(this.index + 1, { autoplay: this.playing });
  }

  prev() {
    this.select(this.index - 1, { autoplay: this.playing });
  }

  seek(ratio) {
    const track = this.tracks[this.index];
    const pos = clampNum(Number(ratio) || 0, 0, 1) * track.duration;
    this.position = pos;
    if (this.playing) {
      this.basePos = pos;
      this.baseTs = performance.now();
    }
    this._emit();
  }

  /** Three-note bell used when a quick timer finishes. */
  chime() {
    const ctx = this.prime();
    if (!ctx) return;
    const now = ctx.currentTime;
    [880, 1108.73, 1318.51].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      const start = now + i * 0.13;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.2, start + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 1.05);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 1.1);
    });
  }

  destroy() {
    this._stopTicker();
    this.playing = false;
    this._teardownNodes(0.02);
          try { if (this.ctx) this.ctx.close(); } catch (_) { /* ignore */ }
    this.ctx = null;
    this.analyser = null;
    this._levels = null;
  }

  _startTicker() {
    this._stopTicker();
    this._ticker = window.setInterval(() => this._tick(), 200);
  }

  _stopTicker() {
    if (this._ticker) {
      window.clearInterval(this._ticker);
      this._ticker = 0;
    }
  }

  _tick() {
    if (!this.playing) return;
    const st = this.getState();
    if (typeof this.onTick === 'function') {
      try { this.onTick(st); } catch (err) { console.error(err); }
    }
    if (st.position >= st.duration - 0.05) {
      this.select(this.index + 1, { autoplay: true });
    }
  }

  _emit() {
    const st = this.getState();
    if (this.onUpdate) {
      try { this.onUpdate(st); } catch (err) { console.error(err); }
    }
    for (const fn of this.listeners) {
      try { fn(st); } catch (err) { console.error(err); }
    }
    this._syncMediaSession(st);
  }

  _setupMediaSession() {
    if (!('mediaSession' in navigator)) return;
    try {
      const ms = navigator.mediaSession;
      ms.setActionHandler('play', () => this.play());
      ms.setActionHandler('pause', () => this.pause());
      ms.setActionHandler('nexttrack', () => this.next());
      ms.setActionHandler('previoustrack', () => this.prev());
    } catch (_) { /* optional API */ }
  }

  _syncMediaSession(st) {
    if (!('mediaSession' in navigator)) return;
    try {
      if ('MediaMetadata' in window) {
        navigator.mediaSession.metadata = new window.MediaMetadata({
          title: st.track.title,
          artist: st.track.artist,
          album: 'HorizonOS Soundscapes',
        });
      }
      navigator.mediaSession.playbackState = st.playing ? 'playing' : 'paused';
    } catch (_) { /* optional API */ }
  }
}

/* ==========================================================================
   1. Ambient Home face — clock, quick tiles and live status pills
   ========================================================================== */
function createHomeFace(ctx = {}) {
  const el = document.createElement('section');
  el.className = 'face face--home';
  el.dataset.face = 'home';
  el.dataset.variant = normalizeVariant('home', ctx.variant);
  el.setAttribute('aria-label', 'Ambient Home');
  el.innerHTML = `
    <div class="face-inner sf-inner sf-home">
      <div class="sf-home__panel">
        <div class="sf-home__main">
          <div class="sf-home__clock">
            <span class="sf-kicker">${icon('home', 14)} Ambient Home</span>
            <div class="sf-home__time"><strong data-hm>--:--</strong><small data-ap></small></div>
            <span class="sf-home__date" data-hd>&nbsp;</span>
          </div>
          <div class="sf-home__tiles">
            <button class="sf-home-tile" type="button" data-act="frame"><span>${icon('photo', 18)}</span><b>Picture Frame</b><small data-pcount>Photos</small></button>
            <button class="sf-home-tile" type="button" data-act="music"><span>${icon('music', 18)}</span><b>Music</b><small data-music>Soundscapes</small></button>
            <button class="sf-home-tile" type="button" data-act="weather"><span>${icon('cloud', 18)}</span><b>Weather</b><small data-weather>Forecast</small></button>
            <button class="sf-home-tile" type="button" data-act="alarms"><span>${icon('alarm', 18)}</span><b>Alarms</b><small data-alarms>Clock</small></button>
          </div>
        </div>
        <div class="sf-home__pills">
          <span class="sf-home-pill" data-alarm-pill>${icon('alarm', 13)}<b>No alarms</b></span>
          <span class="sf-home-pill" data-timer-pill hidden>${icon('timer', 13)}<b>Timer</b></span>
        </div>
      </div>
    </div>`;

  const refs = {
    hm: el.querySelector('[data-hm]'),
    ap: el.querySelector('[data-ap]'),
    hd: el.querySelector('[data-hd]'),
    pcount: el.querySelector('[data-pcount]'),
    music: el.querySelector('[data-music]'),
    weather: el.querySelector('[data-weather]'),
    alarms: el.querySelector('[data-alarms]'),
    alarmPill: el.querySelector('[data-alarm-pill] b'),
    timerPill: el.querySelector('[data-timer-pill]'),
    timerText: el.querySelector('[data-timer-pill] b'),
  };

  const renderClock = () => {
    const now = new Date();
    const h12 = now.getHours() % 12 || 12;
    refs.hm.textContent = `${h12}:${pad2(now.getMinutes())}`;
    refs.ap.textContent = now.getHours() >= 12 ? 'PM' : 'AM';
    refs.hd.textContent = `${WEEKDAYS_LONG[now.getDay()]}, ${MONTHS_LONG[now.getMonth()]} ${now.getDate()}`;
  };
  const renderLive = () => {
    const state = ctx.state || {};
    const now = Date.now();
    const alarms = (state.alarms || []).filter((a) => a.enabled !== false && a.on !== false);
    let nextAlarm = null;
    for (const a of alarms) {
      const [h, m] = String(a.time || '07:00').split(':').map(Number);
      const d = new Date();
      d.setHours(h || 0, m || 0, 0, 0);
      if (d.getTime() <= now) d.setDate(d.getDate() + 1);
      if (!nextAlarm || d < nextAlarm.at) nextAlarm = { at: d, a };
    }
    if (refs.alarmPill) refs.alarmPill.textContent = nextAlarm ? `Next alarm ${String(nextAlarm.a.time || '').padStart(5, '0')}` : 'No alarms';
    if (refs.alarms) refs.alarms.textContent = nextAlarm ? `Next ${String(nextAlarm.a.time || '').padStart(5, '0')}` : 'Clock';
    const timer = state.timer || {};
    const left = timer.running ? Math.max(0, (timer.endsAt || 0) - now) : (timer.remainingMs || 0);
    if (refs.timerPill) {
      const show = timer.running && left > 0;
      refs.timerPill.hidden = !show;
      if (show) {
        const total = Math.ceil(left / 1000);
        refs.timerText.textContent = `Timer ${Math.floor(total / 60)}:${pad2(total % 60)}`;
      }
    }
    if (refs.pcount) {
      const snap = ctx.photos?.snapshot?.();
      const total = snap?.items?.length ?? (state.photos || []).length;
      refs.pcount.textContent = `${total} photo${total === 1 ? '' : 's'}`;
    }
    if (refs.weather) {
      const cur = ctx.weather?.data?.current;
      if (cur) {
        const u = state.units?.temp === 'C' ? 'C' : 'F';
        refs.weather.textContent = `${convertTemp(cur.temp, u)}°${u}`;
      }
    }
    const musicPlaying = ctx.sound?.state?.playing;
    if (refs.music) refs.music.textContent = musicPlaying ? (ctx.sound.state.track?.title || 'Playing') : 'Soundscapes';
  };

  el.addEventListener('click', (e) => {
    const btn = e.target.closest('.sf-home-tile');
    if (!btn) return;
    e.stopPropagation();
    const act = btn.dataset.act;
    if (act === 'frame') ctx.host?.startPictureFrame?.();
    else if (act === 'music') ctx.host?.openApp?.('music');
    else if (act === 'weather') ctx.host?.openApp?.('weather');
    else if (act === 'alarms') ctx.host?.openClock?.('alarms');
  });

  const timer = setInterval(() => { renderClock(); renderLive(); }, 1000);
  renderClock();
  renderLive();
  return {
    id: 'home',
    el,
    setActive() { renderClock(); renderLive(); },
    setVariant(next) { el.dataset.variant = normalizeVariant('home', next); },
    destroy() { clearInterval(timer); },
  };
}

/* ==========================================================================
   2. Photo Frame face — full-bleed photo with a stacked clock, no background
   ========================================================================== */
function createPhotoFace(ctx) {
  const el = document.createElement('section');
  el.className = 'face face--photo';
  el.dataset.face = 'photo';
  el.dataset.variant = normalizeVariant('photo', ctx.variant);
  el.setAttribute('aria-label', 'Photo Frame');
  el.innerHTML = `
    <div class="photo-stage">
      <div class="photo-layer" data-layer="0"><img alt="" draggable="false" decoding="async"></div>
      <div class="photo-layer" data-layer="1"><img alt="" draggable="false" decoding="async"></div>
      <div class="photo-scrim" aria-hidden="true"></div>
    </div>
    <div class="photo-overlay">
      <div class="photo-clock-stack" role="timer" aria-label="Local time">
        <span class="photo-clock-line photo-clock-line--hours" data-hours>10</span>
        <span class="photo-clock-line photo-clock-line--minutes"><span data-minutes>24</span><span class="photo-clock-ampm" data-ampm>AM</span></span>
        <span class="photo-clock-date" data-date>&nbsp;</span>
      </div>
    </div>`;

  const layers = Array.from(el.querySelectorAll('.photo-layer'));
  const imgs = layers.map((layer) => layer.querySelector('img'));
  const refs = {
    hours: el.querySelector('[data-hours]'),
    minutes: el.querySelector('[data-minutes]'),
    ampm: el.querySelector('[data-ampm]'),
    date: el.querySelector('[data-date]'),
  };
  let front = 0;
  let currentId = null;
  let currentSrc = null;
  let kbFlip = 1;
  let lastMinuteKey = '';
  let photosUnsub = null;

  function restartKenBurns(img) {
    if (!img) return;
    img.style.animation = 'none';
    void img.offsetWidth;
    kbFlip *= -1;
    img.style.setProperty('--kb-x', `${(0.9 + Math.random() * 0.8) * kbFlip}%`);
    img.style.setProperty('--kb-y', `${(0.5 + Math.random() * 0.5) * kbFlip}%`);
    img.style.animation = '';
  }

  function showPhoto(snap, { animate = true } = {}) {
    const item = snap.current;
    if (!item) return;
    const same = currentId === item.id && currentSrc === item.src;
    if (same) return;
    const initial = currentId === null;
    const targetIdx = initial || !animate ? front : 1 - front;
    const layer = layers[targetIdx];
    const img = imgs[targetIdx];
    const fx = Number.isFinite(Number(item.focusX)) ? Number(item.focusX) : 0.5;
    const fy = Number.isFinite(Number(item.focusY)) ? Number(item.focusY) : 0.5;
    const zoom = Number(item.zoom) || 1.05;
    layer.style.background = item.gradient || '';
    layer.style.setProperty('--photo-src', `url("${new URL(String(item.src), document.baseURI).href.replace(/"/g, '%22')}")`);
    layer.style.setProperty('--photo-zoom', zoom.toFixed(3));
    layer.style.zIndex = '2';
    img.alt = item.name || 'Photo';
    img.style.objectPosition = `${(fx * 100).toFixed(1)}% ${(fy * 100).toFixed(1)}%`;
    img.style.transformOrigin = `${(fx * 100).toFixed(1)}% ${(fy * 100).toFixed(1)}%`;
    img.src = item.src;
    restartKenBurns(img);
    layer.classList.add('is-current');
    const otherIdx = 1 - targetIdx;
    layers[otherIdx].classList.remove('is-current');
    layers[otherIdx].style.zIndex = '1';
    front = targetIdx;
    currentId = item.id;
    currentSrc = item.src;
  }

  function tickClock(force = false) {
    const now = new Date();
    const h = String(now.getHours() % 12 || 12);
    const m = pad2(now.getMinutes());
    if (refs.hours.textContent !== h) refs.hours.textContent = h;
    if (refs.minutes.textContent !== m) refs.minutes.textContent = m;
    refs.ampm.textContent = now.getHours() >= 12 ? 'PM' : 'AM';
    const key = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}-${now.getMinutes()}`;
    if (force || key !== lastMinuteKey) {
      lastMinuteKey = key;
      refs.date.textContent = `${WEEKDAYS_LONG[now.getDay()]}, ${MONTHS_SHORT[now.getMonth()]} ${now.getDate()}`;
    }
  }

  tickClock(true);
  photosUnsub = ctx.photos.subscribe((snap, meta) => {
    showPhoto(snap, { animate: meta?.reason !== 'init' && meta?.reason !== 'hydrate' });
  });
  const clockTimer = window.setInterval(() => tickClock(false), 1000);

  return {
    id: 'photo',
    el,
    setActive(isActive) {
      if (isActive) {
        if (currentId !== null) restartKenBurns(imgs[front]);
        tickClock(false);
      }
    },
    setVariant(next) { el.dataset.variant = normalizeVariant('photo', next); },
    destroy() {
      window.clearInterval(clockTimer);
      if (photosUnsub) photosUnsub();
    },
  };
}

/* ==========================================================================
   3. Weather face — animated realistic scene + tinted frosted glass cards
   ========================================================================== */
export function weatherSceneFor(cond, isDay) {
  if (!cond) return 'partly-day';
  switch (cond.kind) {
    case 'sun': return isDay ? 'clear-day' : 'clear-night';
    case 'partly': return 'partly-day';
    case 'partly-night': return 'partly-night';
    case 'cloud': return isDay ? 'cloudy' : 'cloudy-night';
    case 'rain': return 'rain';
    case 'drizzle': return 'drizzle';
    case 'sleet':
    case 'snow': return 'snow';
    case 'thunder': return 'thunder';
    case 'fog': return 'fog';
    case 'night': return 'clear-night';
    default: return isDay ? 'partly-day' : 'partly-night';
  }
}

/** Full animated background scene, reused by the Weather face and Weather app. */
export function weatherSceneHTML(scene = 'partly-day') {
  return `
    <div class="weather-scene" data-scene="${escapeHTML(scene)}" aria-hidden="true">
      <div class="ws-sky"></div>
      <div class="ws-stars"></div>
      <div class="ws-sun"><span class="ws-sun__rays"></span><span class="ws-sun__glow"></span><span class="ws-sun__disc"></span></div>
      <div class="ws-moon"></div>
      <div class="ws-clouds"><i class="ws-cloud ws-cloud--1"></i><i class="ws-cloud ws-cloud--2"></i><i class="ws-cloud ws-cloud--3"></i><i class="ws-cloud ws-cloud--4"></i><i class="ws-cloud ws-cloud--5"></i></div>
      <div class="ws-rain ws-rain--back"></div>
      <div class="ws-rain ws-rain--front"></div>
      <div class="ws-snow"></div>
      <div class="ws-fog"><i></i><i></i><i></i></div>
      <div class="ws-flash"></div>
      <div class="ws-vignette"></div>
      <div class="ws-tint"></div>
    </div>`;
}

function createWeatherFace(ctx) {
  const el = document.createElement('section');
  el.className = 'face face--weather';
  el.dataset.face = 'weather';
  el.dataset.variant = normalizeVariant('weather', ctx.variant);
  el.setAttribute('aria-label', 'Weather and forecast');
  el.innerHTML = `
    ${weatherSceneHTML()}
    <div class="face-inner weather-inner">
      <div class="weather-top">
        <div class="weather-place">
          <span class="weather-place__pin" aria-hidden="true">${icon('mapPin', 15)}</span>
          <strong data-place>Locating…</strong>
          <small data-updated>Loading forecast</small>
        </div>
        <div class="weather-top__right">
          <span class="weather-live-chip" data-live>Live</span>
          <div class="weather-clock" aria-label="Local time"><span data-clock>--:--</span><small data-ampm></small></div>
        </div>
      </div>
      <div class="weather-main">
        <div class="weather-primary">
          <div class="weather-cond">
            <span class="weather-cond__icon" data-cond-icon>${weatherIcon('partly')}</span>
            <div class="weather-cond__text">
              <span class="weather-condition" data-condition>Loading…</span>
              <small class="weather-hl" data-hl>&nbsp;</small>
            </div>
          </div>
          <div class="weather-temp"><span data-temp>--</span><span class="weather-temp__deg" data-unit-label>°F</span></div>
        </div>
        <div class="weather-metrics">
          <div class="weather-metric glass-tint">
            <span class="weather-metric__icon" aria-hidden="true">${icon('umbrella', 17)}</span>
            <strong data-rain>--%</strong>
            <small>Rain · 6 hr</small>
          </div>
          <div class="weather-metric glass-tint">
            <span class="weather-metric__icon" aria-hidden="true">${icon('wind', 17)}</span>
            <strong data-wind>--</strong>
            <small>Wind km/h</small>
          </div>
          <div class="weather-metric glass-tint">
            <span class="weather-metric__icon" aria-hidden="true">${icon('droplet', 17)}</span>
            <strong data-humidity>--%</strong>
            <small>Humidity</small>
          </div>
          <div class="weather-metric glass-tint">
            <span class="weather-metric__icon" aria-hidden="true">${icon('leaf', 17)}</span>
            <strong data-aqi>--</strong>
            <small data-aqi-label>Air quality</small>
          </div>
        </div>
      </div>
      <div class="weather-panels">
        <section class="glass-tint weather-hourly" aria-label="Hourly forecast">
          <div class="weather-card-head">
            <span class="card-eyebrow">${icon('clock', 13)} Next hours</span>
            <span class="weather-card-head__meta" data-hourly-meta>Hourly · °F</span>
          </div>
          <div class="weather-hourly__strip" data-hourly></div>
        </section>
        <section class="glass-tint weather-daily" aria-label="Five day outlook">
          <div class="weather-card-head">
            <span class="card-eyebrow">${icon('calendar', 13)} 5-day outlook</span>
            <span class="weather-card-head__meta" data-range-meta>&nbsp;</span>
          </div>
          <div class="weather-daily__rows" data-daily></div>
        </section>
      </div>
    </div>`;

  const q = (sel) => el.querySelector(sel);
  const refs = {
    scene: q('.weather-scene'),
    place: q('[data-place]'),
    updated: q('[data-updated]'),
    live: q('[data-live]'),
    clock: q('[data-clock]'),
    ampm: q('[data-ampm]'),
    condIcon: q('[data-cond-icon]'),
    condition: q('[data-condition]'),
    hl: q('[data-hl]'),
    temp: q('[data-temp]'),
    rain: q('[data-rain]'),
    wind: q('[data-wind]'),
    humidity: q('[data-humidity]'),
    aqi: q('[data-aqi]'),
    aqiLabel: q('[data-aqi-label]'),
    hourly: q('[data-hourly]'),
    daily: q('[data-daily]'),
    rangeMeta: q('[data-range-meta]'),
    unitLabel: q('[data-unit-label]'),
    hourlyMeta: q('[data-hourly-meta]'),
  };
  let active = false;
  let latestData = ctx.weather.data || null;
  const getUnit = () => (ctx.state?.units?.temp === 'C' ? 'C' : 'F');

  function tickClock() {
    const now = new Date();
    const h = now.getHours() % 12 || 12;
    refs.clock.textContent = `${h}:${pad2(now.getMinutes())}`;
    refs.ampm.textContent = now.getHours() >= 12 ? 'PM' : 'AM';
  }

  function renderHourly(hourly, unit) {
    if (!hourly?.length) {
      refs.hourly.innerHTML = '';
      return;
    }
    refs.hourly.innerHTML = hourly.slice(0, 6).map((h, i) => {
      const cond = weatherCondition(h.code, h.isDay !== false);
      return `
        <div class="hour-pill${i === 0 ? ' is-now' : ''}" title="${escapeHTML(cond.label)} at ${escapeHTML(h.label)}">
          <span class="hour-pill__label">${escapeHTML(h.label)}</span>
          ${weatherIcon(cond.kind)}
          <span class="hour-pill__temp">${convertTemp(h.temp, unit)}°</span>
          <span class="hour-pill__precip">${icon('droplet', 9)}${Math.round(h.precip)}%</span>
        </div>`;
    }).join('');
  }

  function renderDaily(daily, unit) {
    if (!daily?.length) {
      refs.daily.innerHTML = '';
      return;
    }
    const lows = Math.min(...daily.map((d) => convertTemp(d.min, unit)));
    const highs = Math.max(...daily.map((d) => convertTemp(d.max, unit)));
    const span = Math.max(1, highs - lows);
    refs.rangeMeta.textContent = `L ${lows}° · H ${highs}°`;
    refs.daily.innerHTML = daily.slice(0, 5).map((day, i) => {
      const cond = weatherCondition(day.code, true);
      const label = dateLabelFromIso(day.time);
      const lo = convertTemp(day.min, unit);
      const hi = convertTemp(day.max, unit);
      const left = clampNum(((lo - lows) / span) * 100, 0, 94);
      const width = clampNum(((hi - lo) / span) * 100, 7, 100 - left);
      return `
        <div class="day-row${i === 0 ? ' is-today' : ''}" title="${escapeHTML(label.weekdayLong)}: ${escapeHTML(cond.label)}, ${lo}° to ${hi}°">
          <span class="day-row__name">${label.weekday}</span>
          ${weatherIcon(cond.kind)}
          <span class="day-row__low">${lo}°</span>
          <span class="day-range"><span class="day-range__fill" style="left:${left.toFixed(1)}%;width:${width.toFixed(1)}%"></span></span>
          <span class="day-row__high">${hi}°</span>
        </div>`;
    }).join('');
  }

  function updateWeather(data) {
    if (!data || !data.current) return;
    latestData = data;
    const cur = data.current;
    const cond = weatherCondition(cur.code, cur.isDay);
    const hourly = data.hourly || [];
    const rainChance = hourly.length ? Math.max(...hourly.slice(0, 6).map((h) => Number(h.precip) || 0)) : 0;
    const today = data.today;
    const aqi = data.airQuality ? data.airQuality.aqi : null;
    const unit = getUnit();
    const hi = today ? convertTemp(today.max, unit) : null;
    const lo = today ? convertTemp(today.min, unit) : null;

    refs.scene.dataset.scene = weatherSceneFor(cond, cur.isDay);
    refs.place.textContent = data.location?.name || 'Current location';
    refs.updated.textContent = data.live ? `${formatUpdatedLabel(data.updatedAt)} · Open-Meteo` : 'Offline sample · live data unavailable';
    const online = navigator.onLine !== false;
    refs.live.textContent = data.live ? (online ? 'Live' : 'Cached') : 'Offline';
    refs.live.classList.toggle('is-offline', !data.live || !online);
    refs.condIcon.innerHTML = weatherIcon(cond.kind);
    refs.condition.textContent = cond.label;
    const feels = convertTemp(cur.apparent, unit);
    refs.hl.textContent = today ? `H ${hi}°  L ${lo}°  ·  Feels ${feels}°` : `Feels like ${feels}°`;
    refs.temp.textContent = String(convertTemp(cur.temp, unit));
    refs.unitLabel.textContent = tempUnitLabel(unit);
    refs.hourlyMeta.textContent = `Hourly · ${tempUnitLabel(unit)}`;
    refs.rain.textContent = `${Math.round(cur.precip > 0 && rainChance === 0 ? 100 : rainChance)}%`;
    refs.wind.textContent = String(Math.round(cur.wind));
    refs.humidity.textContent = `${Math.round(cur.humidity)}%`;
    refs.aqi.textContent = Number.isFinite(Number(aqi)) && aqi !== null ? String(aqi) : '--';
    refs.aqiLabel.textContent = aqi === null || aqi === undefined ? 'Air quality' : aqiDescriptor(aqi);
    renderHourly(hourly, unit);
    renderDaily(data.daily, unit);
  }

  const unsub = ctx.weather.subscribe(updateWeather);
  tickClock();
  const clockTimer = window.setInterval(() => tickClock(), 20000);

  return {
    id: 'weather',
    el,
    setActive(isActive) {
      active = !!isActive;
      tickClock();
    },
    setVariant(next) { el.dataset.variant = normalizeVariant('weather', next); },
    refresh() { if (latestData) updateWeather(latestData); tickClock(); },
    destroy() {
      window.clearInterval(clockTimer);
      if (unsub) unsub();
    },
  };
}

/* ==========================================================================
   4. News — live headlines with offline fallback
   ========================================================================== */
const NEWS_CACHE_KEY = 'horizonos-news-v1';
const NEWS_TTL_MS = 15 * 60 * 1000;
const NEWS_PRIMARY_URL = 'https://api.rss2json.com/v1/api.json?rss_url=https%3A%2F%2Ffeeds.bbci.co.uk%2Fnews%2Frss.xml&count=12';
const NEWS_FALLBACK_URL = 'https://ok.surf/api/v1/cors/news-feed';

function decodeEntities(value) {
  return String(value ?? '').replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, code) => {
    const lower = String(code).toLowerCase();
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…' };
    if (named[lower] !== undefined) return named[lower];
    if (lower.startsWith('#x')) {
      const n = parseInt(lower.slice(2), 16);
      return Number.isFinite(n) ? String.fromCodePoint(n) : match;
    }
    if (lower.startsWith('#')) {
      const n = parseInt(lower.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : match;
    }
    return match;
  });
}

function plainText(value) {
  return decodeEntities(String(value ?? '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function parseNewsDate(value) {
  if (!value) return Date.now();
  const s = String(value);
  const iso = /[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s.replace(' ', 'T') : `${s.replace(' ', 'T')}Z`;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : Date.now();
}

function normalizeRss2Json(raw) {
  if (!raw || raw.status !== 'ok' || !Array.isArray(raw.items)) return [];
  return raw.items.map((it, i) => {
    const content = String(it.content || '');
    const imgMatch = /<img[^>]+src=["']([^"']+)["']/i.exec(content);
    return {
      id: `rss-${i}-${String(it.guid || it.link || it.title || '').slice(-28)}`,
      title: plainText(it.title),
      summary: plainText(it.description).slice(0, 240),
      source: plainText(raw.feed?.title) || 'BBC News',
      link: it.link || '',
      image: it.thumbnail || it.enclosure?.link || (imgMatch ? imgMatch[1] : ''),
      publishedAt: parseNewsDate(it.pubDate),
      category: 'Top stories',
    };
  }).filter((it) => it.title).slice(0, 10);
}

function normalizeOkSurf(raw) {
  if (!raw || typeof raw !== 'object') return [];
  const order = ['World', 'US', 'Technology', 'Business', 'Science', 'Health', 'Entertainment', 'Sports'];
  const cats = Object.keys(raw).sort((a, b) => {
    const ia = order.indexOf(a) < 0 ? 99 : order.indexOf(a);
    const ib = order.indexOf(b) < 0 ? 99 : order.indexOf(b);
    return ia - ib;
  });
  const columns = cats.map((cat) => (Array.isArray(raw[cat]) ? raw[cat].slice(0, 3).map((it) => ({ cat, it })) : []));
  const out = [];
  for (let round = 0; round < 3 && out.length < 12; round++) {
    for (const col of columns) {
      const entry = col[round];
      if (!entry || !entry.it || !entry.it.title) continue;
      out.push({
        id: `ok-${entry.cat}-${round}`,
        title: plainText(entry.it.title),
        summary: '',
        source: plainText(entry.it.source) || 'Google News',
        link: entry.it.link || '',
        image: entry.it.og || '',
        publishedAt: Date.now() - out.length * 22 * 60 * 1000,
        category: entry.cat === 'US' ? 'US news' : entry.cat,
      });
    }
  }
  return out.slice(0, 10);
}

function buildSampleNews(now = Date.now()) {
  const items = [
    { title: 'This device is offline', summary: 'New stories load here automatically when the connection returns.', category: 'Status', source: 'Offline' },
    { title: 'Saved weather, photos, music, and notes stay available', summary: 'The last forecast and everything saved on this device keep working without a connection.', category: 'Offline', source: 'Offline' },
    { title: 'Live headlines load from BBC News and other sources', summary: 'Stories appear as soon as this device has an internet connection.', category: 'News', source: 'Offline' },
  ];
  return {
    items: items.map((it, i) => ({
      id: `sample-${i}`,
      title: it.title,
      summary: it.summary,
      source: it.source,
      link: '',
      image: '',
      publishedAt: now - i * 3600 * 1000,
      category: it.category,
    })),
    source: 'Offline',
    live: false,
    fetchedAt: now,
  };
}

async function fetchJsonWithTimeout(url, ms = 8000) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    window.clearTimeout(timer);
  }
}

export class NewsService {
  constructor({ cacheKey = NEWS_CACHE_KEY } = {}) {
    this.cacheKey = cacheKey;
    this.listeners = new Set();
    this.data = null;
    this.pending = null;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    if (this.data) {
      try { fn(this.data); } catch (err) { console.error(err); }
    }
    return () => this.listeners.delete(fn);
  }

  _emit() {
    for (const fn of this.listeners) {
      try { fn(this.data); } catch (err) { console.error(err); }
    }
  }

  _readCache() {
    try {
      const raw = localStorage.getItem(this.cacheKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.data || !parsed.fetchedAt) return null;
      return parsed;
    } catch (_) {
      return null;
    }
  }

  _writeCache(data) {
    try {
      localStorage.setItem(this.cacheKey, JSON.stringify({ fetchedAt: data.fetchedAt, data }));
    } catch (_) { /* storage full or unavailable */ }
  }

  async load({ force = false } = {}) {
    const cached = this._readCache();
    const now = Date.now();
    if (!force && this.data && now - this.data.fetchedAt < NEWS_TTL_MS) return this.data;
    if (!this.data && cached) {
      this.data = { ...cached.data, fetchedAt: cached.fetchedAt };
      this._emit();
    }
    if (cached && !force && now - cached.fetchedAt < NEWS_TTL_MS) {
      this.data = { ...cached.data, fetchedAt: cached.fetchedAt };
      this._emit();
      return this.data;
    }
    if (this.pending) return this.pending;
    this.pending = this._fetchFresh()
      .then((data) => {
        this.data = data;
        this._writeCache(data);
        this._emit();
        return data;
      })
      .catch((err) => {
        console.warn('[news] Live headlines unavailable, using fallback.', err);
        if (this.data) return this.data;
        this.data = buildSampleNews();
        this._emit();
        return this.data;
      })
      .finally(() => {
        this.pending = null;
      });
    return this.pending;
  }

  async _fetchFresh() {
    const fetchedAt = Date.now();
    try {
      const raw = await fetchJsonWithTimeout(NEWS_PRIMARY_URL, 8000);
      const items = normalizeRss2Json(raw);
      if (items.length >= 3) return { items, source: 'BBC News', live: true, fetchedAt };
    } catch (err) {
      console.warn('[news] Primary feed failed.', err);
    }
    try {
      const raw = await fetchJsonWithTimeout(NEWS_FALLBACK_URL, 8000);
      const items = normalizeOkSurf(raw);
      if (items.length >= 3) return { items, source: 'Google News', live: true, fetchedAt };
    } catch (err) {
      console.warn('[news] Fallback feed failed.', err);
    }
    throw new Error('News feeds unavailable');
  }
}

function timeAgo(ts, now = Date.now()) {
  const diff = Math.max(0, now - Number(ts || 0));
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'Yesterday' : `${days} days ago`;
}

function createNewsFace(ctx) {
  const el = document.createElement('section');
  el.className = 'face face--news';
  el.dataset.face = 'news';
  el.dataset.variant = normalizeVariant('news', ctx.variant);
  el.setAttribute('aria-label', 'News headlines');
  el.innerHTML = `
    <div class="face-inner news-inner">
      <header class="news-head">
        <div class="news-head__titles">
          <span class="news-eyebrow">${icon('news', 13)} Top stories</span>
          <h2 class="news-heading">Today’s headlines</h2>
        </div>
        <div class="news-head__meta">
          <span class="news-source-chip" data-source>Loading…</span>
          <span class="news-clock" data-clock>--:--</span>
        </div>
      </header>
      <div class="news-layout">
        <article class="glass-card news-hero" data-hero>
          <div class="news-hero__media" data-hero-media>
            <img data-hero-img alt="" decoding="async" referrerpolicy="no-referrer">
            <span class="news-hero__fallback" data-hero-fallback aria-hidden="true">${icon('news', 46, 1.4)}</span>
          </div>
          <div class="news-hero__body">
            <div class="news-hero__chips">
              <span class="news-chip news-chip--source" data-hero-source>—</span>
              <span class="news-chip" data-hero-cat>—</span>
              <span class="news-chip" data-hero-time>—</span>
            </div>
            <h3 class="news-hero__title" data-hero-title>Loading today’s stories…</h3>
            <p class="news-hero__summary" data-hero-summary></p>
            <div class="news-hero__foot">
              <span class="news-dots" data-dots aria-hidden="true"></span>
              <a class="news-read" data-hero-link href="#" target="_blank" rel="noopener noreferrer">Read story ${icon('link', 12)}</a>
            </div>
          </div>
        </article>
        <div class="news-list" data-list aria-label="More top stories"></div>
      </div>
    </div>`;

  const q = (sel) => el.querySelector(sel);
  const refs = {
    source: q('[data-source]'),
    clock: q('[data-clock]'),
    hero: q('[data-hero]'),
    media: q('[data-hero-media]'),
    img: q('[data-hero-img]'),
    fallback: q('[data-hero-fallback]'),
    heroSource: q('[data-hero-source]'),
    heroCat: q('[data-hero-cat]'),
    heroTime: q('[data-hero-time]'),
    heroTitle: q('[data-hero-title]'),
    heroSummary: q('[data-hero-summary]'),
    dots: q('[data-dots]'),
    link: q('[data-hero-link]'),
    list: q('[data-list]'),
  };

  let active = false;
  let activeIndex = 0;
  let stories = [];
  let cycleTimer = 0;
  let clockTimer = 0;
  let unsub = null;

  function tickClock() {
    const now = new Date();
    refs.clock.textContent = `${now.getHours() % 12 || 12}:${pad2(now.getMinutes())} ${now.getHours() >= 12 ? 'PM' : 'AM'}`;
  }

  function renderHero() {
    const item = stories[activeIndex];
    if (!item) return;
    refs.heroTitle.textContent = item.title;
    refs.heroSummary.textContent = item.summary || 'Open the source to read the full story.';
    refs.heroSource.textContent = item.source || 'News';
    refs.heroCat.textContent = item.category || 'Top stories';
    refs.heroTime.textContent = timeAgo(item.publishedAt);
    refs.hero.style.setProperty('--news-hue', String((activeIndex * 57 + 200) % 360));
    const hasImg = !!item.image;
    refs.img.classList.remove('is-loaded');
    refs.media.classList.remove('has-image');
    refs.img.removeAttribute('src');
    if (hasImg) {
      const loader = new Image();
      loader.decoding = 'async';
      loader.referrerPolicy = 'no-referrer';
      loader.onload = () => {
        if (stories[activeIndex] !== item) return;
        refs.img.src = item.image;
        refs.img.classList.add('is-loaded');
        refs.media.classList.add('has-image');
      };
      loader.onerror = () => {
        if (stories[activeIndex] !== item) return;
        refs.media.classList.remove('has-image');
      };
      loader.src = item.image;
    }
    if (item.link) {
      refs.link.href = item.link;
      refs.link.classList.remove('is-disabled');
      refs.link.removeAttribute('aria-disabled');
      refs.link.removeAttribute('tabindex');
    } else {
      refs.link.href = '#';
      refs.link.classList.add('is-disabled');
      refs.link.setAttribute('aria-disabled', 'true');
      refs.link.setAttribute('tabindex', '-1');
    }
    refs.dots.innerHTML = stories.map((_, i) => `<i class="${i === activeIndex ? 'is-active' : ''}"></i>`).join('');
    Array.from(refs.list.querySelectorAll('.news-row')).forEach((row, i) => {
      row.classList.toggle('is-active', i === activeIndex);
      row.setAttribute('aria-current', i === activeIndex ? 'true' : 'false');
    });
  }

  function renderList() {
    if (!stories.length) {
      refs.list.innerHTML = '';
      return;
    }
    refs.list.innerHTML = stories.map((it, i) => `
      <button class="news-row ripple-host${i === activeIndex ? ' is-active' : ''}" type="button" data-news-index="${i}" aria-label="Show story: ${escapeHTML(it.title)}">
        <span class="news-row__num">${pad2(i + 1)}</span>
        <span class="news-row__text">
          <strong>${escapeHTML(it.title)}</strong>
          <small>${escapeHTML(it.source || 'News')} · ${escapeHTML(timeAgo(it.publishedAt))}</small>
        </span>
      </button>`).join('');
  }

  function renderAll() {
    const data = ctx.news.data || buildSampleNews();
    const limit = el.dataset.variant === 'headlines' ? 6 : 4;
    stories = (data.items || []).slice(0, limit);
    if (stories.length === 0) stories = buildSampleNews().items.slice(0, limit);
    if (activeIndex >= stories.length) activeIndex = 0;
    const online = navigator.onLine !== false;
    refs.source.textContent = data.live ? `${data.source || 'Live news'} · ${online ? 'Live' : 'Cached'}` : 'Offline';
    refs.source.classList.toggle('is-offline', !data.live || !online);
    renderHero();
    renderList();
    restartCycle();
  }

  function restartCycle() {
    window.clearInterval(cycleTimer);
    cycleTimer = 0;
    if (!active || stories.length < 2) return;
    cycleTimer = window.setInterval(() => {
      if (!active || stories.length < 2) return;
      activeIndex = (activeIndex + 1) % stories.length;
      renderHero();
      Array.from(refs.list.querySelectorAll('.news-row')).forEach((row, i) => {
        row.classList.toggle('is-active', i === activeIndex);
      });
    }, 8000);
  }

  refs.list.addEventListener('click', (event) => {
    const row = event.target.closest('[data-news-index]');
    if (!row) return;
    const idx = Number(row.dataset.newsIndex);
    if (!Number.isFinite(idx) || idx < 0 || idx >= stories.length) return;
    activeIndex = idx;
    renderHero();
    restartCycle();
  });

  refs.link.addEventListener('click', (event) => {
    if (refs.link.classList.contains('is-disabled')) event.preventDefault();
  });

  tickClock();
  clockTimer = window.setInterval(() => { if (active) { tickClock(); refs.heroTime.textContent = timeAgo(stories[activeIndex]?.publishedAt); } }, 30000);
  unsub = ctx.news.subscribe(() => renderAll());

  return {
    id: 'news',
    el,
    setActive(isActive) {
      active = !!isActive;
      if (active) {
        tickClock();
        renderHeroIfNeeded();
        restartCycle();
      } else {
        window.clearInterval(cycleTimer);
        cycleTimer = 0;
      }
    },
    setVariant(next) {
      el.dataset.variant = normalizeVariant('news', next);
      activeIndex = 0;
      stories = [];
      renderAll();
    },
    destroy() {
      window.clearInterval(cycleTimer);
      window.clearInterval(clockTimer);
      if (unsub) unsub();
    },
  };

  function renderHeroIfNeeded() {
    if (ctx.news.data && stories.length) {
      refs.heroTime.textContent = timeAgo(stories[activeIndex]?.publishedAt);
    }
  }
}

/* ==========================================================================
   Face factory
   ========================================================================== */
function createDataFace(type, ctx) {
  const el = document.createElement('section');
  el.className = `face face--stack face--${type}`;
  el.dataset.face = type;
  el.dataset.variant = normalizeVariant(type, ctx.variant);
  el.setAttribute('aria-label', FACE_DEFS.find((d) => d.id === type)?.title || 'Stack');
  let active = false;
  let variant = normalizeVariant(type, ctx.variant);
  const state = ctx.state || {};
  const unit = () => (state.units?.temp === 'C' ? 'C' : 'F');

  const render = () => {
    const now = new Date();
    const h12 = now.getHours() % 12 || 12;
    const mm = pad2(now.getMinutes());
    const ampm = now.getHours() >= 12 ? 'PM' : 'AM';
    const dateLong = `${WEEKDAYS_LONG[now.getDay()]}, ${MONTHS_LONG[now.getMonth()]} ${now.getDate()}`;
    const iso = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
    el.dataset.variant = variant;
    let body = '';
    if (type === 'analog') {
      let ticks = '';
      for (let i = 0; i < 60; i++) {
        const major = i % 5 === 0;
        const a = (i * 6 * Math.PI) / 180;
        const r1 = major ? 40 : 43.5;
        ticks += `<line x1="${(50 + Math.sin(a) * r1).toFixed(2)}" y1="${(50 - Math.cos(a) * r1).toFixed(2)}" x2="${(50 + Math.sin(a) * 46).toFixed(2)}" y2="${(50 - Math.cos(a) * 46).toFixed(2)}" class="sf-tick${major ? ' is-major' : ''}"/>`;
      }
      body = `
        <div class="sf-analog-wrap">
          <div class="sf-analog">
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r="48" class="sf-dial"/>
              ${ticks}
              <line class="sf-hand sf-hour" x1="50" y1="54" x2="50" y2="27"/>
              <line class="sf-hand sf-min" x1="50" y1="56" x2="50" y2="17"/>
              <line class="sf-hand sf-sec" x1="50" y1="58" x2="50" y2="13"/>
              <circle cx="50" cy="50" r="2.8" class="sf-pin"/>
            </svg>
          </div>
          <div class="sf-analog-side"><strong>${h12}:${mm}</strong><small>${ampm}</small><span>${dateLong}</span></div>
        </div>`;
    } else if (type === 'digital') {
      body = `
        <div class="sf-digital">
          <span class="sf-kicker">${icon('clock', 14)} Local time</span>
          <div class="sf-digital__time"><strong data-sf-time>${h12}:${mm}</strong><small>${ampm}</small></div>
          <span class="sf-digital__date">${dateLong}</span>
        </div>`;
    } else if (type === 'modular') {
      const cur = ctx.weather?.data?.current;
      const cond = cur ? weatherCondition(cur.code, cur.isDay) : null;
      const temp = cur ? `${convertTemp(cur.temp, unit())}°${unit()}` : '--°';
      const ev = (state.calendar?.events || []).filter((e) => e.date === iso).sort((a, b) => (a.time || '').localeCompare(b.time || ''))[0];
      const rem = (state.reminders || []).find((r) => !r.done);
      body = `
        <div class="sf-modular sf-modular--${variant}">
          <div class="sf-mod sf-mod--time"><strong>${h12}:${mm}</strong><small>${ampm}</small></div>
          <div class="sf-mod sf-mod--date"><span>${WEEKDAYS_SHORT[now.getDay()]}</span><strong>${now.getDate()}</strong><small>${MONTHS_SHORT[now.getMonth()]}</small></div>
          <div class="sf-mod sf-mod--weather"><span>${cond ? weatherIcon(cond.kind, 'wicon') : ''}<small>${cond ? cond.label : 'Weather'}</small></span><strong>${temp}</strong></div>
          <div class="sf-mod sf-mod--next"><span>${icon(ev ? 'calendar' : 'bell', 14)} <small>${ev ? (ev.time ? ev.time + ' · ' : '') + ev.title : (rem ? rem.text : 'All clear')}</small></span><strong>${ev ? 'Up next' : 'Reminders'}</strong></div>
        </div>`;
    } else if (type === 'calendar') {
      const events = (state.calendar?.events || []).filter((e) => e.date === iso).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
      if (variant === 'agenda') {
        body = `
          <div class="sf-cal sf-cal--agenda">
            <div class="sf-cal__agenda-head">
              <span class="sf-kicker">${icon('calendar', 13)} ${WEEKDAYS_LONG[now.getDay()]} · ${MONTHS_LONG[now.getMonth()]} ${now.getDate()}</span>
              <strong>${events.length ? `${events.length} event${events.length === 1 ? '' : 's'}` : 'Free day'}</strong>
            </div>
            <div class="sf-cal__agenda-list">
              ${events.length ? events.slice(0, 5).map((e) => `<span class="sf-cal__agenda-row"><i>${e.time || 'All day'}</i><b>${escapeHTML(e.title)}</b></span>`).join('') : '<span class="sf-cal__empty">No events today</span>'}
            </div>
          </div>`;
      } else {
        body = `
          <div class="sf-cal">
            <div class="sf-cal__date"><small>${WEEKDAYS_LONG[now.getDay()]}</small><strong>${now.getDate()}</strong><span>${MONTHS_LONG[now.getMonth()]}</span></div>
            <div class="sf-cal__list">
              <span class="sf-kicker">${icon('calendar', 13)} Today</span>
              ${events.length ? events.slice(0, 4).map((e) => `<span class="sf-cal__row"><i>${e.time || 'All day'}</i><b>${escapeHTML(e.title)}</b></span>`).join('') : '<span class="sf-cal__empty">No events today</span>'}
            </div>
          </div>`;
      }
    } else if (type === 'reminders') {
      const open = (state.reminders || []).filter((r) => !r.done);
      if (variant === 'focus') {
        body = `
          <div class="sf-rem sf-rem--focus">
            <span class="sf-kicker">${icon('bell', 13)} ${open.length ? `${open.length} open` : 'Reminders'}</span>
            <strong class="sf-rem__big">${open.length ? escapeHTML(open[0].text) : 'All clear'}</strong>
            <small class="sf-rem__more">${open.length > 1 ? `${open.length - 1} more reminder${open.length > 2 ? 's' : ''} waiting` : (open.length ? 'One open reminder' : 'No open reminders')}</small>
          </div>`;
      } else {
        body = `
          <div class="sf-rem">
            <span class="sf-kicker">${icon('bell', 13)} Reminders</span>
            <strong class="sf-rem__count">${open.length ? open[0].text : 'All clear'}</strong>
            ${open.length > 1 ? open.slice(1, 4).map((r) => `<span class="sf-rem__row"><i></i>${escapeHTML(r.text)}</span>`).join('') : `<span class="sf-rem__row sf-rem__row--muted"><i></i>${open.length ? 'Nothing else open' : 'No open reminders'}</span>`}
          </div>`;
      }
    } else if (type === 'notes') {
      const note = (state.notes || [])[0];
      body = `
        <div class="sf-note sf-note--${variant}">
          <span class="sf-kicker">${icon('edit', 13)} Latest note</span>
          <strong>${escapeHTML(note?.title || (note ? 'Untitled note' : 'No notes yet'))}</strong>
          <p>${escapeHTML((note?.body || '').replace(/\s+/g, ' ').trim().slice(0, 180) || (note ? 'This note is empty.' : 'Notes you write appear here.'))}</p>
        </div>`;
    } else if (type === 'game-center') {
      const g = state.games || {};
      const stats = g.stats || {};
      const scores = g.scores || {};
      const ach = Array.isArray(g.achievements) ? g.achievements : [];
      const played = Math.max(0, Number(stats.played) || 0);
      const rate = played ? Math.round(((Number(stats.wins) || 0) / played) * 100) : 0;
      body = variant === 'stats' ? `
        <div class="sf-gc sf-gc--stats">
          <span class="sf-kicker">${icon('trophy', 13)} Game Center · Stats</span>
          <div class="sf-gc__main">
            <div><strong>${stats.wins || 0}</strong><small>Wins</small></div>
            <div><strong>${played}</strong><small>Played</small></div>
            <div><strong>${ach.length}</strong><small>Trophies</small></div>
          </div>
          <div class="sf-gc__meter"><i style="width:${rate}%"></i></div>
          <small class="sf-gc__rate">${rate}% win rate${scores.game2048Best ? ` · 2048 best ${scores.game2048Best}` : ''}</small>
        </div>` : `
        <div class="sf-gc">
          <span class="sf-kicker">${icon('trophy', 13)} Game Center</span>
          <div class="sf-gc__main">
            <div><strong>${stats.wins || 0}</strong><small>Wins</small></div>
            <div><strong>${stats.played || 0}</strong><small>Played</small></div>
            <div><strong>${ach.length}</strong><small>Trophies</small></div>
          </div>
          <div class="sf-gc__best"><span>Top scores</span><b>${scores.game2048Best || '--'}</b><b>${scores.mathBest || '--'}</b><b>${scores.memoryBest ? scores.memoryBest + 'mv' : '--'}</b></div>
        </div>`;
    }
    el.innerHTML = `<div class="face-inner sf-inner" data-sf="${type}">${body}</div>`;
    if (type === 'analog') updateAnalog();
  };

  const updateAnalog = () => {
    const now = new Date();
    const set = (sel, deg) => {
      const n = el.querySelector(sel);
      if (n) n.style.transform = `rotate(${deg}deg)`;
    };
    set('.sf-sec', now.getSeconds() * 6 + now.getMilliseconds() * 0.006);
    set('.sf-min', now.getMinutes() * 6 + now.getSeconds() * 0.1);
    set('.sf-hour', (now.getHours() % 12) * 30 + now.getMinutes() * 0.5);
  };

  render();
  const timer = window.setInterval(() => {
    if (!active) return;
    if (type === 'analog') updateAnalog();
    else {
      const t = el.querySelector('[data-sf-time]');
      const now = new Date();
      const h12 = now.getHours() % 12 || 12;
      const next = `${h12}:${pad2(now.getMinutes())}`;
      if (t && t.textContent !== next) { t.textContent = next; if (type === 'modular' || type === 'calendar' || type === 'reminders' || type === 'notes' || type === 'game-center') render(); }
    }
  }, 1000);
  const unsubs = [];
  if (ctx.weather?.subscribe) unsubs.push(ctx.weather.subscribe(() => { if (active) render(); }));
  return {
    id: type,
    el,
    setActive(isActive) { active = !!isActive; if (active) render(); },
    setVariant(next) { variant = normalizeVariant(type, next); render(); },
    refresh() { render(); },
    destroy() { window.clearInterval(timer); unsubs.forEach((u) => { try { u(); } catch (_) { /* ignore */ } }); },
  };
}

export function mountFace(id, ctx = {}) {
  switch (id) {
    case 'photo': return createPhotoFace(ctx);
    case 'weather': return createWeatherFace(ctx);
    case 'news': return createNewsFace(ctx);
    case 'home': return createHomeFace(ctx);
    case 'analog':
    case 'digital':
    case 'modular':
    case 'calendar':
    case 'reminders':
    case 'notes':
    case 'game-center':
      return createDataFace(id, ctx);
    default:
      return createHomeFace(ctx);
  }
}

export { SOUNDSCAPES };
