/**
 * rotation-engine.js
 * HorizonOS V1 — ambient face cycler.
 *
 * - Smooth automatic cycling with a requestAnimationFrame progress clock.
 * - Touch/interaction pauses progression for exactly 5 seconds, then resumes.
 * - Lock to one face; unlock resumes cycling from the start.
 * - Progress resets to 0 on every face change.
 * - Segmented progress dock; hold the dock for the face switcher, swipe up
 *   on the dock to open the launchpad.
 */

export const DEFAULT_DURATION = 60;
export const MIN_DURATION = 25;
export const MAX_DURATION = 180;
export const INTERACTION_PAUSE_MS = 5000;
export const LONG_PRESS_MS = 520;

export function clampDuration(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return DEFAULT_DURATION;
  const stepped = Math.round(n / 5) * 5;
  return Math.min(MAX_DURATION, Math.max(MIN_DURATION, stepped));
}

function normalizeFaces(faces) {
  const list = Array.isArray(faces) && faces.length
    ? faces.map((face) => (typeof face === 'string' ? { id: face, label: face, title: face } : face))
    : [{ id: 'home', label: 'Home', title: 'Ambient Home' }];
  return list.map((f) => ({ id: f.id, label: f.label || f.id, title: f.title || f.label || f.id }));
}

export class RotationEngine {
  constructor({
    faces = [],
    duration = DEFAULT_DURATION,
    initialFace = null,
    dockEl = null,
    onChange = null,
    onStateChange = null,
    onLongPress = null,
    onLaunchpad = null,
    getDurationMs = null,
  } = {}) {
    this.faces = normalizeFaces(faces);
    this.faceIds = this.faces.map((face) => face.id);
    this.duration = clampDuration(duration);
    this.index = Math.max(0, initialFace ? this.faceIds.indexOf(initialFace) : 0);
    if (initialFace && this.faceIds.indexOf(initialFace) < 0) this.index = 0;

    this.dockEl = dockEl || document.getElementById('rotation-dock');
    this.onChange = typeof onChange === 'function' ? onChange : () => {};
    this.onStateChange = typeof onStateChange === 'function' ? onStateChange : () => {};
    this.onLongPress = typeof onLongPress === 'function' ? onLongPress : null;
    this.onLaunchpad = typeof onLaunchpad === 'function' ? onLaunchpad : null;
    this.getDurationMs = typeof getDurationMs === 'function' ? getDurationMs : null;

    this.paused = false;
    this.pauseReason = null; // 'touch' | 'ui' | 'night' | 'lock'
    this.locked = false;
    this.progress = 0;
    this._raf = 0;
    this._lastTs = 0;
    this._pauseTimer = 0;
    this._longTimer = 0;
    this._longStart = null;
    this._longFiredAt = -1e9;
    this._launchFiredAt = -1e9;
    this._dockGesture = null;
    this._segEls = [];

    this._buildDock();
    this._bind();
    this._renderDock();
    this._updateFill();
    this._tick = this._tick.bind(this);
    this._raf = requestAnimationFrame(this._tick);
  }

  /* ---------------------------------------------------------------- public */

  get currentId() {
    return this.faceIds[this.index];
  }

  get faceCount() {
    return this.faces.length;
  }

  _durationMs() {
    if (this.getDurationMs) {
      const v = this.getDurationMs(this.currentId);
      if (Number.isFinite(v) && v > 0) return v;
    }
    return this.duration * 1000;
  }

  getState() {
    return {
      index: this.index,
      face: this.currentId,
      duration: this.duration,
      effectiveDurationMs: this._durationMs(),
      locked: this.locked,
      paused: this.paused,
      reason: this.pauseReason,
      progress: this.progress,
    };
  }

  /** Navigate to a face. Progress always restarts at 0. */
  goTo(target, { source = 'manual' } = {}) {
    const idx = typeof target === 'number' ? target : this.faceIds.indexOf(target);
    if (idx < 0 || idx >= this.faceIds.length) return;
    const changed = idx !== this.index;
    this.index = idx;
    this.progress = 0;
    this._lastTs = performance.now();
    this._renderDock();
    this._updateFill();
    this._emitState();
    if (changed) {
      this.onChange(this.currentId, { source, index: idx });
    } else if (source === 'dock' || source === 'swipe' || source === 'card') {
      this.onChange(this.currentId, { source, index: idx, same: true });
    }
  }

  /** Next enabled face (resets progress). */
  next(source = 'auto') {
    const next = (this.index + 1) % this.faceIds.length;
    this.goTo(next, { source });
  }

  prev(source = 'auto') {
    const next = (this.index - 1 + this.faceIds.length) % this.faceIds.length;
    this.goTo(next, { source });
  }

  /**
   * Pause rotation. 'touch' pauses for 5 seconds and then resumes.
   * 'ui' and 'night' are held until the caller resumes.
   */
  pause(reason = 'touch') {
    if (this.locked) return;
    if (reason === 'touch') {
      if (this.paused && this.pauseReason && this.pauseReason !== 'touch') return;
      this.paused = true;
      this.pauseReason = 'touch';
      window.clearTimeout(this._pauseTimer);
      this._pauseTimer = window.setTimeout(() => {
        if (this.paused && this.pauseReason === 'touch') this.resume();
      }, INTERACTION_PAUSE_MS);
      this._renderDock();
      this._emitState();
      return;
    }
    window.clearTimeout(this._pauseTimer);
    this._pauseTimer = 0;
    const wasPaused = this.paused;
    this.paused = true;
    this.pauseReason = reason;
    if (!wasPaused) this._renderDock();
    this._emitState();
  }

  noteActivity() {
    if (this.locked) return;
    this.pause('touch');
  }

  resume() {
    window.clearTimeout(this._pauseTimer);
    this._pauseTimer = 0;
    if (this.locked) return;
    if (!this.paused && this.pauseReason === null) {
      this._lastTs = performance.now();
      return;
    }
    this.paused = false;
    this.pauseReason = null;
    this._lastTs = performance.now();
    this._renderDock();
    this._emitState();
  }

  hold(reason = 'ui') {
    this.pause(reason);
  }

  releaseHold(reason = 'ui') {
    if (this.paused && this.pauseReason === reason) this.resume();
  }

  lock() {
    if (this.locked) return;
    window.clearTimeout(this._pauseTimer);
    this._pauseTimer = 0;
    this.locked = true;
    this.paused = false;
    this.pauseReason = 'lock';
    this._lastTs = performance.now();
    this._renderDock();
    this._emitState();
  }

  unlock() {
    if (!this.locked) return;
    this.locked = false;
    this.paused = false;
    this.pauseReason = null;
    this.progress = 0;
    this._lastTs = performance.now();
    this._renderDock();
    this._updateFill();
    this._emitState();
  }

  handleSwipe(direction) {
    if (this.locked) return;
    const step = direction === 'prev' || direction === -1 ? -1 : 1;
    const next = (this.index + step + this.faceIds.length) % this.faceIds.length;
    this.goTo(next, { source: 'swipe' });
  }

  setDuration(seconds) {
    const next = clampDuration(seconds);
    this.duration = next;
    this.progress = 0;
    this._lastTs = performance.now();
    this._updateFill();
    this._emitState();
  }

  /** Replace the rotation list (enabled faces), keeping the current face if possible. */
  setFaces(faces, { currentId = this.currentId } = {}) {
    this.faces = normalizeFaces(faces);
    this.faceIds = this.faces.map((f) => f.id);
    let idx = this.faceIds.indexOf(currentId);
    if (idx < 0) idx = 0;
    this.index = idx;
    this.progress = 0;
    this._lastTs = performance.now();
    this._buildDock();
    this._renderDock();
    this._updateFill();
    this._emitState();
  }

  getFaceAt(index) {
    return this.faces[index] || null;
  }

  destroy() {
    cancelAnimationFrame(this._raf);
    window.clearTimeout(this._pauseTimer);
    window.clearTimeout(this._longTimer);
    if (this.dockEl) {
      this.dockEl.removeEventListener('click', this._onDockClick);
      this.dockEl.removeEventListener('pointerdown', this._onDockDown);
      this.dockEl.removeEventListener('contextmenu', this._onCtx);
    }
    window.removeEventListener('pointermove', this._onDockMove);
    window.removeEventListener('pointerup', this._onDockUp);
    window.removeEventListener('pointercancel', this._onDockUp);
    document.removeEventListener('visibilitychange', this._onVisibility);
  }

  /* --------------------------------------------------------------- internal */

  _buildDock() {
    if (!this.dockEl) return;
    this.dockEl.innerHTML = '';
    this._segEls = this.faces.map((face) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rot-seg ripple-host';
      btn.dataset.face = face.id;
      btn.setAttribute('aria-label', `${face.title || face.label} face`);
      const track = document.createElement('span');
      track.className = 'rot-seg__track';
      const fill = document.createElement('span');
      fill.className = 'rot-seg__fill';
      track.appendChild(fill);
      btn.appendChild(track);
      this.dockEl.appendChild(btn);
      return { btn, fill };
    });
  }

  _bind() {
    this._onCtx = (event) => event.preventDefault();
    this._onDockClick = (event) => {
      if (performance.now() - this._longFiredAt < 700) return;
      if (performance.now() - this._launchFiredAt < 700) return;
      const btn = event.target.closest('.rot-seg');
      if (!btn || !this.dockEl.contains(btn)) return;
      const idx = this.faceIds.indexOf(btn.dataset.face);
      if (idx >= 0) this.goTo(idx, { source: 'dock' });
    };
    this._onDockDown = (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (!this.onLongPress && !this.onLaunchpad) return;
      this._longStart = { x: event.clientX, y: event.clientY, id: event.pointerId };
      this._dockGesture = null;
      window.clearTimeout(this._longTimer);
      if (this.onLongPress) {
        this._longTimer = window.setTimeout(() => {
          if (!this._longStart || this._dockGesture) return;
          this._longStart = null;
          this._longFiredAt = performance.now();
          try { if (navigator.vibrate) navigator.vibrate(12); } catch (_) { /* optional */ }
          this.onLongPress();
        }, LONG_PRESS_MS);
      }
    };
    this._onDockMove = (event) => {
      const start = this._longStart;
      if (!start || start.id !== event.pointerId) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (!this._dockGesture && dy < -28 && Math.abs(dy) > Math.abs(dx) * 1.2) {
        this._dockGesture = 'launchpad';
        window.clearTimeout(this._longTimer);
        this._longTimer = 0;
      }
      if (this._dockGesture === 'launchpad') {
        if (this.dockEl) {
          this.dockEl.classList.add('is-pulling');
          this.dockEl.style.setProperty('--dock-pull', `${Math.max(-14, dy * 0.22).toFixed(1)}px`);
        }
        return;
      }
      // A mostly vertical upward drag is never cancelled — it is the start of
      // the launchpad swipe. Any other drag past 14px cancels the press.
      if (Math.hypot(dx, dy) > 14 && !(dy < 0 && Math.abs(dy) > Math.abs(dx) * 0.6)) {
        window.clearTimeout(this._longTimer);
        this._longTimer = 0;
        this._longStart = null;
        this._resetDockPull();
      }
    };
    this._onDockUp = (event) => {
      const start = this._longStart;
      const gesture = this._dockGesture;
      window.clearTimeout(this._longTimer);
      this._longTimer = 0;
      this._longStart = null;
      this._dockGesture = null;
      const wasPulling = !!(this.dockEl && this.dockEl.classList.contains('is-pulling'));
      this._resetDockPull();
      if (!start || !gesture || gesture !== 'launchpad' || !wasPulling) return;
      const dy = (event && typeof event.clientY === 'number') ? event.clientY - start.y : -100;
      if (dy <= -32 && this.onLaunchpad) {
        this._launchFiredAt = performance.now();
        try { if (navigator.vibrate) navigator.vibrate(8); } catch (_) { /* optional */ }
        this.onLaunchpad();
      }
    };
    this._resetDockPull = () => {
      if (!this.dockEl) return;
      this.dockEl.classList.remove('is-pulling');
      this.dockEl.style.removeProperty('--dock-pull');
    };
    this._onVisibility = () => {
      this._lastTs = performance.now();
    };
    if (this.dockEl) {
      this.dockEl.addEventListener('click', this._onDockClick);
      this.dockEl.addEventListener('pointerdown', this._onDockDown);
      this.dockEl.addEventListener('contextmenu', this._onCtx);
      window.addEventListener('pointermove', this._onDockMove, { passive: true });
      window.addEventListener('pointerup', this._onDockUp);
      window.addEventListener('pointercancel', this._onDockUp);
    }
    document.addEventListener('visibilitychange', this._onVisibility);
  }

  _renderDock() {
    if (this.dockEl) {
      this.dockEl.classList.toggle('is-paused', this.paused && !this.locked);
      this.dockEl.classList.toggle('is-locked', this.locked);
      this.dockEl.classList.toggle('rotation-dock--many', this._segEls.length > 5);
    }
    this._segEls.forEach(({ btn }, i) => {
      const active = i === this.index;
      btn.classList.toggle('is-active', active);
      if (active) btn.setAttribute('aria-current', 'true');
      else btn.removeAttribute('aria-current');
    });
  }

  _updateFill() {
    this._segEls.forEach(({ fill }, i) => {
      if (!fill) return;
      if (i === this.index && !this.locked) {
        const p = Math.max(0, Math.min(1, this.progress));
        fill.style.transform = `scaleX(${p.toFixed(4)})`;
      } else {
        fill.style.transform = 'scaleX(0)';
      }
    });
  }

  _emitState() {
    this.onStateChange(this.getState());
  }

  _advance() {
    const previous = this.currentId;
    this.index = (this.index + 1) % this.faces.length;
    this.progress = 0;
    this._lastTs = performance.now();
    this._renderDock();
    this._updateFill();
    this._emitState();
    this.onChange(this.currentId, { source: 'timer', index: this.index, previous });
  }

  _tick(ts) {
    const previousTs = this._lastTs;
    this._lastTs = ts;
    const dt = previousTs ? Math.min(ts - previousTs, 250) : 0;
    if (!this.paused && !this.locked && !document.hidden && dt > 0) {
      const total = this._durationMs();
      if (total > 0) {
        this.progress += dt / total;
        if (this.progress >= 1) {
          this._advance();
        } else {
          this._updateFill();
        }
      }
    }
    this._raf = requestAnimationFrame(this._tick);
  }
}

export default RotationEngine;
