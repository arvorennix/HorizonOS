/**
 * music-engine.js
 * One music engine for the whole OS: the Music app, the Dynamic Island, the
 * expanded quick player, Control Center and the Home stack all read from here.
 * Files are stored as blobs in IndexedDB so playback survives app closes.
 */

const DB_NAME = 'horizonos-music';
const STORE = 'tracks';
const LS_INDEX = 'horizonos-music-index';

function openMusicDB() {
  return new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Could not open music library'));
    } catch (err) { reject(err); }
  });
}

function dbTx(db, mode, fn) {
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE, mode);
      const store = tx.objectStore(STORE);
      const out = fn(store);
      tx.oncomplete = () => resolve(out && out.result !== undefined ? out.result : out);
      tx.onerror = () => reject(tx.error || new Error('Music database error'));
      tx.onabort = () => reject(tx.error || new Error('Music database aborted'));
    } catch (err) { reject(err); }
  });
}

function hashString(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function coverFor(id, title) {
  const h = hashString(`${id}:${title}`);
  const palettes = [
    ['#ff8d6b', '#7b3ff2', '#1a1333'], ['#38bdf8', '#2563eb', '#0b1530'],
    ['#34d399', '#0f766e', '#06201c'], ['#fbbf24', '#f97316', '#2a1406'],
    ['#f472b6', '#9333ea', '#220d2e'], ['#a3e635', '#16a34a', '#0b1f0b'],
  ];
  const p = palettes[h % palettes.length];
  const rot = (h % 4) * 35;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p[0]}"/><stop offset="0.55" stop-color="${p[1]}"/><stop offset="1" stop-color="${p[2]}"/></linearGradient><radialGradient id="r" cx="0.25" cy="0.2" r="0.8"><stop offset="0" stop-color="#fff" stop-opacity="0.5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="400" height="400" fill="url(#g)"/><rect width="400" height="400" fill="url(#r)"/><g transform="rotate(${rot} 200 200)" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="18"><circle cx="200" cy="200" r="120"/><circle cx="200" cy="200" r="70"/></g><g transform="translate(200 200)" fill="#fff" opacity="0.95"><path d="M-38 44V-52l92-18v94" fill="none" stroke="#fff" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="-56" cy="46" rx="26" ry="20"/><ellipse cx="36" cy="26" rx="26" ry="20"/></g></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function gradientFor(id, title) {
  const h = hashString(`${id}:${title}`);
  const hues = [[18, 280], [200, 230], [160, 120], [42, 14], [325, 275], [86, 150]];
  const [a, b] = hues[h % hues.length];
  return `linear-gradient(135deg, hsl(${a} 82% 60%) 0%, hsl(${b} 72% 38%) 52%, hsl(${(b + 40) % 360} 48% 14%) 100%)`;
}

function cleanTitle(filename) {
  const base = String(filename || 'Untitled').replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
  return base.slice(0, 90) || 'Untitled';
}

export class MusicEngine {
  constructor() {
    this.db = null;
    this.list = [];
    this.index = -1;
    this.muted = false;
    this.loaded = false;
    this.onTick = null;
    this._subs = new Set();
    this._tickTimer = 0;
    this._wantPlay = false;
    this._error = '';
    this.audio = new Audio();
    this.audio.preload = 'metadata';
    this.audio.muted = false;
    try { this.audio.volume = 0.6; } catch (_) { /* ignore */ }
    this._ctx = null;
    this._analyser = null;
    this._freq = null;
    try { this._storedIndex = Number(localStorage.getItem(LS_INDEX)); } catch (_) { this._storedIndex = -1; }

    this.audio.addEventListener('play', () => { this._startTicker(); this.emit(); });
    this.audio.addEventListener('playing', () => { this._startTicker(); this.emit(); });
    this.audio.addEventListener('pause', () => { this._stopTicker(); this.emit(); });
    this.audio.addEventListener('volumechange', () => { this.emit(); });
    this.audio.addEventListener('loadedmetadata', () => {
      const t = this.current;
      if (t && Number.isFinite(this.audio.duration)) {
        t.duration = this.audio.duration;
        if (this.db && t.id) { try { dbTx(this.db, 'readwrite', (s) => s.put(this._record(t))).catch(() => {}); } catch (_) { /* ignore */ } }
      }
      this.emit();
    });
    this.audio.addEventListener('error', () => {
      if (this.current) {
        this._error = `This device could not decode “${this.current.title}”. Try MP3, M4A, WAV, OGG or FLAC.`;
        this._wantPlay = false;
        this.emit();
      }
    });
    this.audio.addEventListener('ended', () => {
      if (this.list.length > 1) this.next();
      else { this.audio.currentTime = 0; this._wantPlay = false; this.emit(); }
    });
  }

  get tracks() { return this.list; }
  get current() { return this.index >= 0 && this.index < this.list.length ? this.list[this.index] : null; }
  get playing() { return !this.audio.paused && !this.audio.ended && !!this.current; }
  get state() { return this.getState(); }
  get volume() { return this.audio.volume; }
  set volume(v) {
    const n = Math.min(1, Math.max(0, Number(v) || 0));
    try { this.audio.volume = n; } catch (_) { /* ignore */ }
  }

  async init() {
    if (this.loaded) return;
    this.loaded = true;
    try {
      this.db = await openMusicDB();
      const records = await dbTx(this.db, 'readonly', (s) => s.getAll());
      const rows = (Array.isArray(records) ? records : []).sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
      this.list = rows.filter((r) => r && r.blob).map((r) => this._track(r));
      if (this.list.length) {
        const idx = Number.isInteger(this._storedIndex) ? Math.min(this.list.length - 1, Math.max(0, this._storedIndex)) : 0;
        this.index = idx;
        this._loadCurrent(false);
      }
    } catch (err) {
      console.warn('[music] Library unavailable', err);
    }
    this.emit();
  }

  _record(t) {
    return { id: t.id, title: t.title, artist: t.artist, filename: t.filename, type: t.type, blob: t.blob, addedAt: t.addedAt, duration: t.duration || 0 };
  }

  _track(r) {
    const title = r.title || cleanTitle(r.filename);
    return {
      id: r.id, title, artist: r.artist || 'My music', filename: r.filename || title,
      type: r.type || 'audio/mpeg', blob: r.blob, addedAt: r.addedAt || 0,
      duration: Number(r.duration) || 0, src: URL.createObjectURL(r.blob),
      cover: coverFor(r.id, title), art: gradientFor(r.id, title),
    };
  }

  subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    this._subs.add(fn);
    return () => this._subs.delete(fn);
  }

  emit() {
    const st = this.getState();
    this._subs.forEach((fn) => { try { fn(st); } catch (err) { console.warn('[music] listener error', err); } });
  }

  getState() {
    const t = this.current;
    const duration = t ? Math.max(0, Number(this.audio.duration) || Number(t.duration) || 0) : 0;
    const position = t ? Math.min(duration || Infinity, Math.max(0, Number(this.audio.currentTime) || 0)) : 0;
    return {
      tracks: this.list,
      index: this.index,
      total: this.list.length,
      track: t,
      playing: this.playing,
      muted: this.muted,
      volume: this.audio.volume,
      position,
      duration,
      ratio: duration > 0 ? Math.min(1, position / duration) : 0,
      empty: !this.list.length,
      error: this._error,
    };
  }

  async addFiles(files) {
    const arr = Array.from(files || []);
    if (!arr.length) return { added: 0, firstIndex: -1 };
    if (!this.db) {
      try { this.db = await openMusicDB(); } catch (_) { /* memory fallback below */ }
    }
    let added = 0;
    let firstIndex = -1;
    for (const file of arr) {
      const id = `tr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const row = {
        id, title: cleanTitle(file.name), artist: 'My music', filename: file.name,
        type: file.type || 'application/octet-stream', blob: file, addedAt: Date.now() + added,
        duration: 0,
      };
      try { if (this.db) await dbTx(this.db, 'readwrite', (s) => s.put(row)); } catch (err) { console.warn('[music] save failed', err); }
      const track = this._track(row);
      this.list.push(track);
      if (firstIndex < 0) firstIndex = this.list.length - 1;
      added += 1;
    }
    if (added) {
      if (this.index < 0) {
        this.index = firstIndex;
        this._loadCurrent(false);
      }
      this._saveIndex();
      this.emit();
    }
    return { added, firstIndex };
  }

  _saveIndex() {
    try { localStorage.setItem(LS_INDEX, String(this.index)); } catch (_) { /* ignore */ }
  }

  _loadCurrent(autoplay = false) {
    const t = this.current;
    this._error = '';
    if (!t) {
      this.audio.removeAttribute('src');
      try { this.audio.load(); } catch (_) { /* ignore */ }
      return;
    }
    if (this.audio.src !== t.src) this.audio.src = t.src;
    try { this.audio.currentTime = 0; } catch (_) { /* ignore */ }
    if (autoplay) this._wantPlay = true;
    this._updateMediaSession(t);
  }

  _updateMediaSession(t) {
    try {
      if ('mediaSession' in navigator && window.MediaMetadata) {
        navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: 'HorizonOS Music', artwork: [{ src: t.cover, sizes: '400x400', type: 'image/svg+xml' }] });
      }
    } catch (_) { /* optional */ }
  }

  prime() {
    try {
      if (!this._ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          this._ctx = new AC();
          const source = this._ctx.createMediaElementSource(this.audio);
          this._analyser = this._ctx.createAnalyser();
          this._analyser.fftSize = 128;
          this._analyser.smoothingTimeConstant = 0.72;
          source.connect(this._analyser);
          this._analyser.connect(this._ctx.destination);
          this._freq = new Uint8Array(this._analyser.frequencyBinCount);
        }
      }
      if (this._ctx && this._ctx.state === 'suspended') this._ctx.resume().catch(() => {});
    } catch (_) { /* analyser is optional */ }
  }

  async play() {
    if (!this.current) {
      if (this.list.length) { this.index = 0; this._loadCurrent(false); }
      else { this.emit(); return; }
    }
    this.prime();
    this._wantPlay = true;
    try {
      await this.audio.play();
      this._error = '';
    } catch (err) {
      if (err && err.name !== 'AbortError') this._error = 'Tap play again to start audio on this device.';
    }
    this.emit();
  }

  pause() {
    this._wantPlay = false;
    try { this.audio.pause(); } catch (_) { /* ignore */ }
    this.emit();
  }

  toggle() { if (this.playing) this.pause(); else this.play(); }

  select(index, { autoplay = true } = {}) {
    const i = Number(index);
    if (!Number.isInteger(i) || i < 0 || i >= this.list.length) return;
    if (i === this.index) {
      if (autoplay) this.play(); else this.emit();
      return;
    }
    this.index = i;
    this._saveIndex();
    this._loadCurrent(autoplay);
    if (autoplay) this.play(); else this.emit();
  }

  next() {
    if (!this.list.length) return;
    const next = (this.index + 1) % this.list.length;
    this.index = next;
    this._saveIndex();
    this._loadCurrent(true);
    this.play();
  }

  prev() {
    if (!this.list.length) return;
    if (this.audio.currentTime > 3) { this.seek(0); return; }
    const prev = (this.index - 1 + this.list.length) % this.list.length;
    this.index = prev;
    this._saveIndex();
    this._loadCurrent(true);
    this.play();
  }

  seek(ratio) {
    const st = this.getState();
    if (!st.track || !st.duration) return;
    const r = Math.min(1, Math.max(0, Number(ratio) || 0));
    try { this.audio.currentTime = r * st.duration; } catch (_) { /* ignore */ }
    if (this.onTick) this.onTick(this.getState());
    this.emit();
  }

  setMuted(flag) {
    this.muted = !!flag;
    this.audio.muted = this.muted;
    this.emit();
  }

  async removeTrack(id) {
    const idx = this.list.findIndex((t) => t.id === id);
    if (idx < 0) return;
    const wasCurrent = idx === this.index;
    const t = this.list[idx];
    if (wasCurrent) {
      this.audio.pause();
      this._wantPlay = false;
    }
    this.list.splice(idx, 1);
    try { URL.revokeObjectURL(t.src); } catch (_) { /* ignore */ }
    try { if (this.db) await dbTx(this.db, 'readwrite', (s) => s.delete(id)); } catch (_) { /* ignore */ }
    if (!this.list.length) {
      this.index = -1;
      this.audio.removeAttribute('src');
      try { this.audio.load(); } catch (_) { /* ignore */ }
    } else if (wasCurrent) {
      this.index = Math.min(idx, this.list.length - 1);
      this._loadCurrent(false);
    } else if (idx < this.index) {
      this.index -= 1;
    }
    this._saveIndex();
    this.emit();
  }

  getLevels(count = 7) {
    const n = Math.max(1, count | 0);
    const out = new Array(n).fill(0.15);
    try {
      if (this._analyser && this._freq) {
        this._analyser.getByteFrequencyData(this._freq);
        const len = this._freq.length;
        for (let i = 0; i < n; i++) {
          const from = Math.floor((i / n) * len * 0.72);
          const to = Math.max(from + 1, Math.floor(((i + 1) / n) * len * 0.72));
          let sum = 0;
          for (let j = from; j < to && j < len; j++) sum += this._freq[j];
          out[i] = Math.min(1, Math.max(0.1, (sum / Math.max(1, to - from)) / 200));
        }
        return out;
      }
    } catch (_) { /* ignore */ }
    return out;
  }

  _startTicker() {
    if (this._tickTimer) return;
    this._tickTimer = window.setInterval(() => {
      if (!this.playing) return;
      if (this.onTick) {
        try { this.onTick(this.getState()); } catch (_) { /* ignore */ }
      }
    }, 250);
  }

  _stopTicker() {
    if (this._tickTimer) { window.clearInterval(this._tickTimer); this._tickTimer = 0; }
  }
}

export default MusicEngine;
