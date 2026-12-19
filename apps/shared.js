/**
 * apps/shared.js — shared helpers for every HorizonOS app module.
 * Every app keeps its own code in apps/<app-id>/app.js.
 */
import {
  icon,
  escapeHTML,
  weatherIcon,
  weatherCondition,
  aqiDescriptor,
  formatPhotoDate,
  weatherSceneFor,
  weatherSceneHTML,
  convertTemp,
  tempUnitLabel,
} from '../js/faces.js';

export {
  icon,
  escapeHTML,
  weatherIcon,
  weatherCondition,
  aqiDescriptor,
  formatPhotoDate,
  weatherSceneFor,
  weatherSceneHTML,
  convertTemp,
  tempUnitLabel,
};

export const pad2 = (n) => String(n).padStart(2, '0');
export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
export const uid = (prefix = 'id') => `${prefix}-${Date.now().toString(36)}-${Math.floor(Math.random() * 46656).toString(36)}`;

export function localISO(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function addDays(date, n) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n, 12, 0, 0, 0);
}

export function fmtMediaTime(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${pad2(m)}:${pad2(sec)}` : `${m}:${pad2(sec)}`;
}

export function shortClock(date = new Date()) {
  const h = date.getHours() % 12 || 12;
  return `${h}:${pad2(date.getMinutes())} ${date.getHours() >= 12 ? 'PM' : 'AM'}`;
}

export function timeAgo(ts, now = Date.now()) {
  const diff = Math.max(0, now - Number(ts || 0));
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'Yesterday' : `${days} days ago`;
}

/** Shared app top bar: app icon, title, subtitle, optional actions. */
export function appbar(app, subtitle = '', actions = '') {
  return `
    <header class="appbar">
      <div class="appbar__id">
        <img class="appbar__icon" src="apps/icons/${escapeHTML(app.id)}.png" alt="">
        <div class="appbar__titles">
          <h1>${escapeHTML(app.name)}</h1>
          ${subtitle ? `<p>${subtitle}</p>` : ''}
        </div>
      </div>
      ${actions ? `<div class="appbar__actions">${actions}</div>` : ''}
    </header>`;
}

/** Segmented control markup. */
export function segmented(name, options, current, actionAttr = 'data-seg') {
  return `<div class="app-seg" role="group" aria-label="${escapeHTML(name)}">
    ${options.map((o) => `<button class="app-seg__btn ripple-host" type="button" ${actionAttr}="${escapeHTML(o.id)}" aria-pressed="${o.id === current}">${escapeHTML(o.label)}</button>`).join('')}
  </div>`;
}

/** Animated Material switch row. */
export function switchRow(action, actionValue, title, subtitle, checked) {
  return `
    <button class="app-switch-row ripple-host" type="button" role="switch" ${action}="${escapeHTML(actionValue)}" aria-checked="${checked ? 'true' : 'false'}">
      <span class="app-switch-row__text"><strong>${escapeHTML(title)}</strong>${subtitle ? `<small>${escapeHTML(subtitle)}</small>` : ''}</span>
      <span class="app-switch" aria-hidden="true"><i></i></span>
    </button>`;
}

/** Format degrees for a value stored in Celsius. */
export function deg(celsius, unit, withUnit = false) {
  return `${convertTemp(celsius, unit)}°${withUnit ? unit : ''}`;
}

export function windArrow(degVal) {
  const d = Number(degVal);
  if (!Number.isFinite(d)) return '';
  return `<span class="wind-arrow" style="transform:rotate(${Math.round(d)}deg)" aria-hidden="true">↑</span>`;
}

export function weatherAppSummary(data) {
  if (!data?.current) return null;
  const cur = data.current;
  const cond = weatherCondition(cur.code, cur.isDay);
  return { cur, cond, scene: weatherSceneFor(cond, cur.isDay) };
}

export function emptyState(glyph, title, text) {
  return `<div class="app-empty"><span class="app-empty__icon">${glyph}</span><strong>${escapeHTML(title)}</strong><p>${escapeHTML(text)}</p></div>`;
}
