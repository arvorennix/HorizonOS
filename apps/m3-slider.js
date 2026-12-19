/**
 * apps/m3-slider.js — Material You (M3 Expressive) slider used by Settings,
 * Customizer and other apps.
 *
 * Markup: <div class="m3s" data-m3s data-key="brightness" data-min="0"
 *   data-max="1" data-step="0.05" data-value="0.9" data-format="percent"
 *   role="slider" tabindex="0" aria-label="Brightness">
 *   <span class="m3s__track"><span class="m3s__fill"></span>
 *   <span class="m3s__stop"></span><span class="m3s__thumb"></span></span>
 * </div>
 */

export function formatM3Value(format, value) {
  const v = Number(value) || 0;
  switch (format) {
    case 'percent': return `${Math.round(v * 100)}%`;
    case 'int': return String(Math.round(v));
    case 'seconds': return `${Math.round(v)} sec`;
    case 'speed': return `${v.toFixed(2)}×`;
    case 'scale': return `${Math.round(v * 100)}%`;
    case 'temp': return `${Math.round(v)}°`;
    default: return String(Math.round(v * 100) / 100);
  }
}

export function clampM3(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function snapM3(value, min, step) {
  const s = Number(step) > 0 ? Number(step) : 0.01;
  const snapped = min + Math.round((value - min) / s) * s;
  return Math.round(snapped * 10000) / 10000;
}

/** HTML for one Material 3 slider (without label row). */
export function m3Slider({
  key, value = 0.5, min = 0, max = 1, step = 0.05, format = 'percent', label = '', disabled = false, ariaLabel = '',
}) {
  const v = clampM3(Number(value), Number(min), Number(max));
  const ratio = (v - Number(min)) / Math.max(0.0001, Number(max) - Number(min));
  return `<div class="m3s${disabled ? ' is-disabled' : ''}" data-m3s data-key="${key}" data-min="${min}" data-max="${max}" data-step="${step}" data-format="${format}" data-value="${v}" role="slider" tabindex="${disabled ? -1 : 0}" aria-label="${ariaLabel || label || key}" aria-valuemin="${min}" aria-valuemax="${max}" aria-valuenow="${v}" aria-valuetext="${formatM3Value(format, v)}" aria-disabled="${disabled ? 'true' : 'false'}" style="--v:${ratio.toFixed(4)}">
    <span class="m3s__track" aria-hidden="true">
      <span class="m3s__fill"></span>
      <span class="m3s__stop"></span>
      <span class="m3s__thumb"></span>
    </span>
  </div>`;
}

/** Paint one slider element from a numeric value. */
export function paintM3Slider(el, value) {
  if (!el) return;
  const min = Number(el.dataset.min);
  const max = Number(el.dataset.max);
  const step = Number(el.dataset.step);
  const v = snapM3(clampM3(Number(value), min, max), min, step);
  const ratio = (v - min) / Math.max(0.0001, max - min);
  el.dataset.value = String(v);
  el.style.setProperty('--v', ratio.toFixed(4));
  el.setAttribute('aria-valuenow', String(v));
  el.setAttribute('aria-valuetext', formatM3Value(el.dataset.format, v));
}

/** Update every readout that shows this slider key inside root. */
export function syncM3Outputs(root, key, value) {
  if (!root) return;
  const slider = root.querySelector(`.m3s[data-key="${key}"]`);
  const format = slider ? slider.dataset.format : 'percent';
  root.querySelectorAll(`[data-m3s-out="${key}"]`).forEach((out) => {
    const fmt = out.dataset.m3sFormat || format;
    if (out.tagName === 'INPUT' || out.tagName === 'TEXTAREA') return;
    out.textContent = formatM3Value(fmt, value);
  });
}

/**
 * Attach delegated pointer + keyboard handling to a container.
 * onChange(key, value, phase) — phase is 'start' | 'input' | 'end'.
 * Live callbacks never need a re-render (values paint themselves).
 */
export function attachM3Sliders(container, onChange) {
  if (!container) return () => {};
  let active = null; // { el, key, pointerId }
  let lastValue = 0;

  const valueFromX = (el, clientX) => {
    const track = el.querySelector('.m3s__track') || el;
    const rect = track.getBoundingClientRect();
    const min = Number(el.dataset.min);
    const max = Number(el.dataset.max);
    const step = Number(el.dataset.step);
    const ratio = clampM3((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    return snapM3(min + ratio * (max - min), min, step);
  };

  const apply = (el, value, phase) => {
    paintM3Slider(el, value);
    const v = Number(el.dataset.value);
    lastValue = v;
    const key = el.dataset.key;
    syncM3Outputs(container, key, v);
    try { onChange(key, v, phase); } catch (err) { console.error('[m3s]', err); }
  };

  const onDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const el = event.target.closest && event.target.closest('.m3s');
    if (!el || !container.contains(el) || el.classList.contains('is-disabled')) return;
    event.preventDefault();
    active = { el, key: el.dataset.key, pointerId: event.pointerId };
    el.classList.add('is-dragging');
    try { el.setPointerCapture(event.pointerId); } catch (_) { /* ignore */ }
    apply(el, valueFromX(el, event.clientX), 'start');
  };

  const onMove = (event) => {
    if (!active || event.pointerId !== active.pointerId) return;
    const el = active.el;
    if (!el.isConnected) return;
    apply(el, valueFromX(el, event.clientX), 'input');
  };

  const onUp = (event) => {
    if (!active || event.pointerId !== active.pointerId) return;
    const el = active.el;
    active = null;
    el.classList.remove('is-dragging');
    try { el.releasePointerCapture(event.pointerId); } catch (_) { /* ignore */ }
    if (el.isConnected) apply(el, lastValue, 'end');
  };

  const onKey = (event) => {
    const el = event.target.closest && event.target.closest('.m3s');
    if (!el || !container.contains(el) || el.classList.contains('is-disabled')) return;
    const min = Number(el.dataset.min);
    const max = Number(el.dataset.max);
    const step = Number(el.dataset.step) > 0 ? Number(el.dataset.step) : (max - min) / 20;
    const cur = Number(el.dataset.value);
    let next = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = cur + step * (event.shiftKey ? 4 : 1);
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = cur - step * (event.shiftKey ? 4 : 1);
    else if (event.key === 'PageUp') next = cur + step * 5;
    else if (event.key === 'PageDown') next = cur - step * 5;
    else if (event.key === 'Home') next = min;
    else if (event.key === 'End') next = max;
    if (next === null) return;
    event.preventDefault();
    event.stopPropagation();
    apply(el, clampM3(next, min, max), 'end');
  };

  container.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  container.addEventListener('keydown', onKey);

  return () => {
    container.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    container.removeEventListener('keydown', onKey);
  };
}
