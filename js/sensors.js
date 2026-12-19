/**
 * sensors.js
 * HorizonOS V1 — screen wake lock, touch / key activity, horizontal swipe
 * gestures, and the NightMode controller (camera light + motion sensing with
 * a schedule fallback when no camera is available).
 */

const SWIPE_EXCLUDE = [
  'input',
  'textarea',
  'select',
  '[data-no-swipe]',
  '[role="slider"]',
  '.face-manager',
  '.fm-add-panel',
  '.launchpad',
  '.app-stage',
  '.music-overlay',
  '.picture-frame',
  '.night-veil',
  '#rotation-dock',
  '#dynamic-island',
  '.glass-interactive',
].join(', ');

const SWIPE_MIN_PX = 56;
const SWIPE_MAX_MS = 900;

export class SmartSensors {
  constructor({
    stage = document.getElementById('stage'),
    onActivity = null,
    onSwipe = null,
    onWakeLock = null,
  } = {}) {
    this.stage = stage;
    this.onActivity = typeof onActivity === 'function' ? onActivity : () => {};
    this.onSwipe = typeof onSwipe === 'function' ? onSwipe : () => {};
    this.onWakeLock = typeof onWakeLock === 'function' ? onWakeLock : () => {};
    this.wakeLock = null;
    this.wakeLockPending = false;
    this._pointer = null;
    this._suppressClickUntil = 0;

    this._bind();
    this.requestWakeLock();
  }

  /* ----------------------------------------------------------- wake lock */

  async requestWakeLock() {
    if (!('wakeLock' in navigator) || !navigator.wakeLock || typeof navigator.wakeLock.request !== 'function') {
      return false;
    }
    if (this.wakeLock && !this.wakeLock.released) return true;
    if (this.wakeLockPending) return false;
    this.wakeLockPending = true;
    try {
      const sentinel = await navigator.wakeLock.request('screen');
      this.wakeLock = sentinel;
      this.onWakeLock(true);
      sentinel.addEventListener('release', () => {
        if (this.wakeLock === sentinel) {
          this.wakeLock = null;
          this.onWakeLock(false);
        }
      });
      return true;
    } catch (_) {
      this.onWakeLock(false);
      return false;
    } finally {
      this.wakeLockPending = false;
    }
  }

  destroy() {
    document.removeEventListener('pointerdown', this._onPointerDown, true);
    document.removeEventListener('keydown', this._onKeyDown, true);
    document.removeEventListener('wheel', this._onWheel, { capture: true, passive: true });
    document.removeEventListener('click', this._onClickCapture, true);
    document.removeEventListener('visibilitychange', this._onVisibility);
    this._unbindStage();
  }

  /* ------------------------------------------------------------ internal */

  _bind() {
    this._onPointerDown = (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      this.requestWakeLock();
      this.onActivity('pointer', event);
    };
    this._onKeyDown = (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      this.requestWakeLock();
      this.onActivity('key', event);
    };
    this._onWheel = () => {
      this.requestWakeLock();
      this.onActivity('wheel');
    };
    this._onClickCapture = (event) => {
      if (performance.now() < this._suppressClickUntil) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    this._onVisibility = () => {
      if (document.visibilityState === 'visible') {
        this.requestWakeLock();
      }
    };

    document.addEventListener('pointerdown', this._onPointerDown, true);
    document.addEventListener('keydown', this._onKeyDown, true);
    document.addEventListener('wheel', this._onWheel, { capture: true, passive: true });
    document.addEventListener('click', this._onClickCapture, true);
    document.addEventListener('visibilitychange', this._onVisibility);

    this._onSwipeStart = (event) => this._startSwipe(event);
    this._onSwipeMove = (event) => this._moveSwipe(event);
    this._onSwipeEnd = (event) => this._endSwipe(event);
    if (this.stage) {
      this.stage.addEventListener('pointerdown', this._onSwipeStart);
      window.addEventListener('pointermove', this._onSwipeMove, { passive: true });
      window.addEventListener('pointerup', this._onSwipeEnd);
      window.addEventListener('pointercancel', this._onSwipeEnd);
    }
  }

  _unbindStage() {
    if (this.stage) this.stage.removeEventListener('pointerdown', this._onSwipeStart);
    window.removeEventListener('pointermove', this._onSwipeMove);
    window.removeEventListener('pointerup', this._onSwipeEnd);
    window.removeEventListener('pointercancel', this._onSwipeEnd);
  }

  _startSwipe(event) {
    if (!this.stage) return;
    if (event.pointerType === 'mouse' && event.button !== 0) {
      this._pointer = null;
      return;
    }
    const target = event.target;
    if (!(target instanceof Element) || !this.stage.contains(target)) {
      this._pointer = null;
      return;
    }
    // Swipes may start on buttons and links inside a stack; a real swipe
    // suppresses the follow-up click instead of failing to start the swipe.
    if (target.closest(SWIPE_EXCLUDE)) {
      this._pointer = null;
      return;
    }
    this._pointer = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      t: performance.now(),
    };
    this._suppressClickUntil = 0;
  }

  _moveSwipe(event) {
    const p = this._pointer;
    if (!p || p.id !== event.pointerId) return;
    if (event.pointerType === 'touch' && Math.abs(event.clientY - p.y) > 70) {
      this._pointer = null;
    }
  }

  _endSwipe(event) {
    const p = this._pointer;
    if (!p || p.id !== event.pointerId) return;
    this._pointer = null;
    if (event.type === 'pointercancel') return;
    const dx = event.clientX - p.x;
    const dy = event.clientY - p.y;
    const elapsed = performance.now() - p.t;
    const horizontal = Math.abs(dx) >= SWIPE_MIN_PX && Math.abs(dx) > Math.abs(dy) * 1.35;
    const quick = elapsed <= SWIPE_MAX_MS;
    if (!horizontal || !quick) return;
    this._suppressClickUntil = performance.now() + 380;
    this.onSwipe(dx < 0 ? 'next' : 'prev');
  }
}

/* ==========================================================================
   NightMode — camera light + motion sensing with schedule fallback
   ========================================================================== */

const SAMPLE_MS = 2500;
const DARK_ENTER_LUMA = 36;
const DARK_EXIT_LUMA = 64;
const MOTION_DELTA = 6.5;
const WAKE_MS = 10000;
const CAMERA_DENIED_KEY = 'horizonos-camera-denied';

const validTime = (value, fallback) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || '')) ? String(value) : fallback);

export class NightMode {
  constructor({ onChange = null, onStatus = null, onLight = null } = {}) {
    this.onChange = typeof onChange === 'function' ? onChange : () => {};
    this.onStatus = typeof onStatus === 'function' ? onStatus : () => {};
    this.onLight = typeof onLight === 'function' ? onLight : null;
    this.lightSensing = false;

    this.mode = 'auto'; // 'auto' | 'on' | 'off'
    this.startTime = '21:00';
    this.endTime = '07:00';

    this.active = false;
    this.awake = false;
    this.source = 'schedule';
    this.awakeUntil = 0;
    this.awakeReason = '';

    this.cameraState = 'idle'; // idle | requesting | active | blocked | unsupported
    this.cameraError = '';
    this.cameraReady = false;
    this.cameraDark = false;
    this.darkSamples = 0;
    this.lightSamples = 0;
    this.prevLuma = null;
    this.lastLuma = null;
    this.lastMotion = 0;

    this.video = null;
    this.stream = null;
    this.canvas = null;
    this.ctx = null;
    this.sampleTimer = 0;
    this.scheduleTimer = 0;
    this.awakeTimer = 0;
    this.started = false;
  }

  /* -------------------------------------------------------------- public */

  setSettings({ mode, start, end } = {}) {
    if (mode === 'auto' || mode === 'on' || mode === 'off') this.mode = mode;
    if (start !== undefined) this.startTime = validTime(start, this.startTime);
    if (end !== undefined) this.endTime = validTime(end, this.endTime);
    // Night mode Off releases the camera unless auto brightness still needs the light sensor.
    if (this.mode === 'off' && !this.lightSensing && (this.stream || this.video || this.sampleTimer)) {
      this._stopCamera();
      this._status();
    }
    this._evaluate('settings');
  }

  /** Auto brightness keeps the light sensor (camera) on even when night mode is Off. */
  setLightSensing(on) {
    this.lightSensing = !!on;
    if (this.mode === 'off' && !this.lightSensing && (this.stream || this.video || this.sampleTimer)) {
      this._stopCamera();
      this._status();
    }
    this._evaluate('settings');
  }

  start() {
    if (this.started) return;
    this.started = true;
    this.scheduleTimer = window.setInterval(() => this._evaluate('tick'), 5000);
    this._evaluate('start');
  }

  /** Try to start the camera light sensor. Call from a user gesture when possible. */
  async enableCamera() {
    if (this.cameraState === 'active' || this.cameraState === 'requesting') return this.cameraState;
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      this.cameraState = 'unsupported';
      this._status();
      return this.cameraState;
    }
    this.cameraState = 'requesting';
    this.cameraError = '';
    this._status();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 192 }, height: { ideal: 144 } },
      });
      this.stream = stream;
      const video = document.createElement('video');
      video.muted = true;
      video.defaultMuted = true;
      video.playsInline = true;
      video.setAttribute('playsinline', '');
      video.setAttribute('aria-hidden', 'true');
      video.autoplay = true;
      video.style.cssText = 'position:fixed;left:-4px;top:-4px;width:2px;height:2px;opacity:0.01;pointer-events:none;z-index:-1;';
      video.srcObject = stream;
      document.body.appendChild(video);
      this.video = video;
      try { await video.play(); } catch (_) { /* autoplay may still resume later */ }
      this.canvas = document.createElement('canvas');
      this.canvas.width = 32;
      this.canvas.height = 24;
      this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
      this.cameraState = 'active';
      this.cameraReady = false;
      this.cameraDark = false;
      this.darkSamples = 0;
      this.lightSamples = 0;
      this.prevLuma = null;
      try { localStorage.removeItem(CAMERA_DENIED_KEY); } catch (_) { /* ignore */ }
      window.clearInterval(this.sampleTimer);
      this.sampleTimer = window.setInterval(() => this._sample(), SAMPLE_MS);
      this._status();
      this._evaluate('camera');
      return 'active';
    } catch (err) {
      const name = (err && err.name) || 'Error';
      this.cameraError = name;
      this.cameraState = ['NotFoundError', 'OverconstrainedError', 'NotSupportedError', 'TypeError'].includes(name) ? 'unsupported' : 'blocked';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        try { localStorage.setItem(CAMERA_DENIED_KEY, '1'); } catch (_) { /* ignore */ }
      }
      this.cameraReady = false;
      this.stream = null;
      this._status();
      this._evaluate('camera-fallback');
      return this.cameraState;
    }
  }

  _inSchedule(now = new Date()) {
    const [sh, sm] = this.startTime.split(':').map(Number);
    const [eh, em] = this.endTime.split(':').map(Number);
    const a = sh * 60 + sm;
    const b = eh * 60 + em;
    const cur = now.getHours() * 60 + now.getMinutes();
    if (![a, b, cur].every(Number.isFinite)) return false;
    if (a === b) return true;
    if (a < b) return cur >= a && cur < b;
    return cur >= a || cur < b;
  }

  wake(reason = 'touch') {
    if (!this.active) return;
    const wasAwake = this.awake;
    this.awake = true;
    this.awakeReason = reason;
    this.awakeUntil = Date.now() + WAKE_MS;
    window.clearTimeout(this.awakeTimer);
    this.awakeTimer = window.setTimeout(() => {
      if (!this.awake) return;
      this.awake = false;
      this.awakeUntil = 0;
      this._emit('awake-timeout');
    }, WAKE_MS);
    if (!wasAwake) this._emit('wake');
  }

  sleep() {
    if (!this.awake) return;
    window.clearTimeout(this.awakeTimer);
    this.awake = false;
    this.awakeUntil = 0;
    this._emit('sleep');
  }

  wasCameraDenied() {
    try { return localStorage.getItem(CAMERA_DENIED_KEY) === '1'; } catch (_) { return false; }
  }

  _stopCamera() {
    window.clearInterval(this.sampleTimer);
    this.sampleTimer = 0;
    if (this.stream) {
      try { this.stream.getTracks().forEach((track) => track.stop()); } catch (_) { /* ignore */ }
    }
    if (this.video) {
      try { this.video.srcObject = null; this.video.remove(); } catch (_) { /* ignore */ }
    }
    this.stream = null;
    this.video = null;
    this.canvas = null;
    this.ctx = null;
    this.cameraState = 'idle';
    this.cameraError = '';
    this.cameraReady = false;
    this.cameraDark = false;
    this.darkSamples = 0;
    this.lightSamples = 0;
    this.prevLuma = null;
    this.lastLuma = null;
    this.lastMotion = 0;
  }

  destroy() {
    window.clearInterval(this.scheduleTimer);
    window.clearTimeout(this.awakeTimer);
    this._stopCamera();
  }

  /* ------------------------------------------------------------ internal */

  _evaluate(reason = 'tick') {
    let nextActive = this.active;
    let source = this.source;
    if (this.mode === 'off') {
      nextActive = false;
      source = 'manual';
    } else if (this.mode === 'on') {
      nextActive = true;
      source = 'manual';
    } else if (this.cameraState === 'active' && this.cameraReady) {
      nextActive = this.cameraDark;
      source = 'camera';
    } else {
      nextActive = this._inSchedule();
      source = 'schedule';
    }
    const activeChanged = nextActive !== this.active;
    const sourceChanged = source !== this.source;
    this.source = source;
    if (activeChanged) {
      this.active = nextActive;
      if (!nextActive) {
        window.clearTimeout(this.awakeTimer);
        this.awake = false;
        this.awakeUntil = 0;
      }
      this._emit(reason);
    } else if (sourceChanged && this.active) {
      this._emit(reason);
    }
  }

  _emit(reason) {
    this.onChange({
      active: this.active,
      awake: this.awake && this.active,
      source: this.source,
      reason,
      cameraState: this.cameraState,
      awakeUntil: this.awakeUntil,
    });
  }

  _status() {
    this.onStatus({
      cameraState: this.cameraState,
      cameraError: this.cameraError,
      active: this.active,
      awake: this.awake,
      source: this.source,
    });
    if (this.cameraState !== 'active') {
      // Switching away from the camera: recompute with schedule fallback.
      this.cameraReady = false;
      this._evaluate('status');
    }
  }

  _sample() {
    const video = this.video;
    const ctx = this.ctx;
    if (!video || !ctx) return;
    if (video.readyState < 2) {
      try { video.play().catch(() => {}); } catch (_) { /* ignore */ }
      return;
    }
    try {
      ctx.drawImage(video, 0, 0, 32, 24);
    } catch (_) {
      return;
    }
    let data;
    try {
      data = ctx.getImageData(0, 0, 32, 24).data;
    } catch (_) {
      return;
    }
    const count = 32 * 24;
    const lum = new Float32Array(count);
    let sum = 0;
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const l = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      lum[p] = l;
      sum += l;
    }
    const luma = sum / count;
    let motion = 0;
    if (this.prevLuma && this.prevLuma.length === count) {
      let delta = 0;
      for (let p = 0; p < count; p++) delta += Math.abs(lum[p] - this.prevLuma[p]);
      motion = delta / count;
    }
    this.prevLuma = lum;
    this.lastLuma = Math.round(luma);
    this.lastMotion = Math.round(motion * 10) / 10;
    if (this.lightSensing && this.onLight) {
      try { this.onLight({ luma, motion, dark: this.cameraDark }); } catch (_) { /* ignore */ }
    }
    const first = !this.cameraReady;
    this.cameraReady = true;

    if (luma < DARK_ENTER_LUMA) {
      this.darkSamples += 1;
      this.lightSamples = 0;
    } else if (luma > DARK_EXIT_LUMA) {
      this.lightSamples += 1;
      this.darkSamples = 0;
    }
    if (!this.cameraDark && this.darkSamples >= 2) this.cameraDark = true;
    else if (this.cameraDark && this.lightSamples >= 3) this.cameraDark = false;

    if (this.active && this.source === 'camera' && this.cameraDark && motion >= MOTION_DELTA) {
      this.wake('camera');
    }
    this._evaluate(first ? 'camera-first' : 'camera');
  }
}

export default SmartSensors;
