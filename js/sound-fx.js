/**
 * sound-fx.js
 * HorizonOS V1 — alert sounds, ringtones, and soft keyboard clicks.
 * Sound files live in sounds/Notifications (alerts) and sounds/Ringtones.
 * The .wav copies are generated from the .caf originals so every browser
 * can play them.
 */

export const ALERT_SOUNDS = [
  'Brilliant', 'Cheer', 'Flutter', 'Globe', 'Moment',
  'Quad', 'Resonate', 'Scoop', 'Timekeeper', 'Tinker',
];

export const RINGTONE_SOUNDS = [
  'Focus', 'Jingle', 'Nighthawk', 'Pebbles', 'Rattle',
  'Transmit', 'Twirl', 'Windup', 'Wonder',
];

export const DEFAULT_SOUNDS = {
  alert: 'Globe',
  calendar: 'Globe',
  reminders: 'Globe',
  news: 'Globe',
  timer: 'Rattle',
  alarm: 'Rattle',
  keyboard: true,
};

export const ALERT_KINDS = ['alert', 'calendar', 'reminders', 'news'];
export const RING_KINDS = ['timer', 'alarm'];

export function pickAlertName(name, fallback = DEFAULT_SOUNDS.alert) {
  return ALERT_SOUNDS.includes(name) ? name : fallback;
}

export function pickRingtoneName(name, fallback = DEFAULT_SOUNDS.alarm) {
  return RINGTONE_SOUNDS.includes(name) ? name : fallback;
}

const clamp01 = (v) => Math.min(1, Math.max(0, Number(v) || 0));

export class SoundFX {
  constructor({ getSettings } = {}) {
    this.getSettings = typeof getSettings === 'function' ? getSettings : () => ({ ui: {}, sounds: {} });
    this.oneShot = null;
    this.ring = null;
    this.ringSynth = 0;
    this.ac = null;
    this._ringAudio = null;
  }

  _cfg() {
    const s = this.getSettings() || {};
    return { ui: s.ui || {}, sounds: { ...DEFAULT_SOUNDS, ...(s.sounds || {}) } };
  }

  _url(folder, name) {
    return `sounds/${folder}/${encodeURIComponent(name)}.wav`;
  }

  _ctx() {
    if (this.ac) return this.ac;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { this.ac = new AC(); } catch (_) { this.ac = null; }
    return this.ac;
  }

  stopOneShot() {
    if (!this.oneShot) return;
    try { this.oneShot.pause(); } catch (_) { /* ignore */ }
    try { this.oneShot.removeAttribute('src'); } catch (_) { /* ignore */ }
    this.oneShot = null;
  }

  stopRing() {
    window.clearInterval(this.ringSynth);
    this.ringSynth = 0;
    if (this.ring) {
      try { this.ring.pause(); } catch (_) { /* ignore */ }
      this.ring = null;
    }
    if (this._ringAudio) {
      try { this._ringAudio.pause(); } catch (_) { /* ignore */ }
      this._ringAudio = null;
    }
  }

  stopAll() {
    this.stopOneShot();
    this.stopRing();
  }

  /** Short synth fallback when a sound file cannot play. */
  _chime(freqs = [660, 880], duration = 0.34) {
    const ac = this._ctx();
    if (!ac) return;
    try { if (ac.state === 'suspended') ac.resume(); } catch (_) { /* ignore */ }
    const { ui } = this._cfg();
    const vol = Math.max(0.02, clamp01(ui.volume)) * 0.22;
    freqs.forEach((freq, i) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = ac.currentTime + i * 0.15;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(gain).connect(ac.destination);
      osc.start(t);
      osc.stop(t + duration + 0.03);
    });
  }

  _playFile(folder, name, volume, { loop = false, fallback = true } = {}) {
    try {
      if (loop) this.stopRing(); else this.stopOneShot();
      const audio = new Audio(this._url(folder, name));
      audio.preload = 'auto';
      audio.loop = !!loop;
      audio.volume = clamp01(volume);
      if (loop) this.ring = audio; else this.oneShot = audio;
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          if (loop) this._startRingFallback(); else if (fallback) this._chime();
        });
      }
      return audio;
    } catch (_) {
      if (loop) this._startRingFallback(); else if (fallback) this._chime();
      return null;
    }
  }

  _startRingFallback() {
    if (this.ringSynth) return;
    const ring = () => {
      this._chime([880, 1175, 880], 0.3);
      try { if (navigator.vibrate) navigator.vibrate(180); } catch (_) { /* optional */ }
    };
    ring();
    this.ringSynth = window.setInterval(ring, 1500);
  }

  /** Play the alert sound for a notification category. Respects Do Not Disturb. */
  playAlert(kind = 'alert') {
    const { ui, sounds } = this._cfg();
    if (ui.dnd) return;
    const key = ALERT_KINDS.includes(kind) ? kind : 'alert';
    const name = pickAlertName(sounds[key]);
    this._playFile('Notifications', name, Math.max(0.15, clamp01(ui.volume)));
  }

  /** Preview a specific sound key from Settings. */
  preview(key) {
    const { ui, sounds } = this._cfg();
    if (RING_KINDS.includes(key)) {
      const name = pickRingtoneName(sounds[key]);
      this.stopAll();
      this._playFile('Ringtones', name, clamp01(ui.alarmVolume), { loop: false });
      return;
    }
    const k = ALERT_KINDS.includes(key) ? key : 'alert';
    this.stopOneShot();
    this._playFile('Notifications', pickAlertName(sounds[k]), Math.max(0.15, clamp01(ui.volume)), { loop: false });
  }

  /** Ring an alarm or timer until stopRing() is called. */
  startRing(kind = 'alarm') {
    const { ui, sounds } = this._cfg();
    const key = kind === 'timer' ? 'timer' : 'alarm';
    const name = pickRingtoneName(sounds[key]);
    this.stopOneShot();
    this._playFile('Ringtones', name, clamp01(ui.alarmVolume), { loop: true });
  }

  /** Soft keyboard key click (synthesized — no files needed). */
  keyClick() {
    const { ui, sounds } = this._cfg();
    if (!sounds.keyboard || ui.dnd) return;
    const ac = this._ctx();
    if (!ac) return;
    try { if (ac.state === 'suspended') ac.resume(); } catch (_) { /* ignore */ }
    const vol = Math.max(0.01, clamp01(ui.volume)) * 0.09;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1250 + Math.random() * 180, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.035);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    osc.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.07);
  }
}
