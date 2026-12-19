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
    if (ui.dnd || ui.mute) return;
    const key = ALERT_KINDS.includes(kind) ? kind : 'alert';
    const name = pickAlertName(sounds[key]);
    this._playFile('Notifications', name, Math.max(0.15, clamp01(ui.volume)));
  }

  /** Preview a specific sound key (or a named sound) from Settings. */
  preview(key, name) {
    const { ui, sounds } = this._cfg();
    if (key === 'keyboard') { this.keyClick(true); return; }
    if (RING_KINDS.includes(key)) {
      const pick = pickRingtoneName(name || sounds[key]);
      this.stopAll();
      this._playFile('Ringtones', pick, clamp01(ui.alarmVolume), { loop: false });
      return;
    }
    const k = ALERT_KINDS.includes(key) ? key : 'alert';
    this.stopOneShot();
    this._playFile('Notifications', pickAlertName(name || sounds[k]), Math.max(0.15, clamp01(ui.volume)), { loop: false });
  }

  /** Ring an alarm or timer until stopRing() is called. */
  startRing(kind = 'alarm') {
    const { ui, sounds } = this._cfg();
    const key = kind === 'timer' ? 'timer' : 'alarm';
    const name = pickRingtoneName(sounds[key]);
    this.stopOneShot();
    this._playFile('Ringtones', name, clamp01(ui.alarmVolume), { loop: true });
  }

  /**
   * Keyboard tap sound: a short filtered tap (noise burst) plus a tiny
   * low "thock" body. Each key category has its own timbre. No pitch sweeps.
   * kind: letter | space | mod | back | enter
   */
  keyClick(force = false, kind = 'letter') {
    const { ui, sounds } = this._cfg();
    if ((!sounds.keyboard && !force) || ((ui.dnd || ui.mute) && !force)) return;
    const ac = this._ctx();
    if (!ac) return;
    try { if (ac.state === 'suspended') ac.resume(); } catch (_) { /* ignore */ }
    const vol = Math.max(0.01, clamp01(ui.volume)) * (force ? 1.25 : 0.95);
    const PRESETS = {
      letter: { tone: 196, toneVol: 0.5, toneDur: 0.04, noise: 0.03, nFreq: 1900, nQ: 1.1, nVol: 0.5 },
      space: { tone: 128, toneVol: 0.72, toneDur: 0.07, noise: 0.05, nFreq: 1050, nQ: 0.8, nVol: 0.4 },
      mod: { tone: 300, toneVol: 0.36, toneDur: 0.03, noise: 0.02, nFreq: 2900, nQ: 1.5, nVol: 0.42 },
      back: { tone: 160, toneVol: 0.6, toneDur: 0.036, noise: 0.028, nFreq: 1450, nQ: 0.9, nVol: 0.58 },
      enter: { tone: 252, toneVol: 0.62, toneDur: 0.055, noise: 0.032, nFreq: 2200, nQ: 1.1, nVol: 0.4 },
    };
    const p = PRESETS[kind] || PRESETS.letter;
    const t = ac.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;
    try {
      if (!this._noiseBuf) {
        const len = Math.floor(ac.sampleRate * 0.12);
        const buf = ac.createBuffer(1, len, ac.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this._noiseBuf = buf;
      }
      // Tap: band-passed noise burst, like a tablet tap.
      const src = ac.createBufferSource();
      src.buffer = this._noiseBuf;
      const filt = ac.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = p.nFreq * jitter;
      filt.Q.value = p.nQ;
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0, t);
      ng.gain.linearRampToValueAtTime(vol * p.nVol * 0.62, t + 0.003);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + p.noise);
      src.connect(filt).connect(ng).connect(ac.destination);
      src.start(t);
      src.stop(t + p.noise + 0.02);
      // Body: a very short low thock.
      const osc = ac.createOscillator();
      const og = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.tone * jitter, t);
      og.gain.setValueAtTime(0, t);
      og.gain.linearRampToValueAtTime(vol * p.toneVol * 0.5, t + 0.004);
      og.gain.exponentialRampToValueAtTime(0.0001, t + p.toneDur);
      osc.connect(og).connect(ac.destination);
      osc.start(t);
      osc.stop(t + p.toneDur + 0.02);
    } catch (_) { /* ignore */ }
  }
}
