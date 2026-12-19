import { appbar, icon, escapeHTML, uid, fmtMediaTime } from '../shared.js';

const DB_NAME = 'horizonos-music';
const STORE = 'tracks';

function openDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) { reject(new Error('IndexedDB unavailable')); return; }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Music database failed'));
  });
}

async function dbGetAll() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
    tx.onerror = () => db.close();
  });
}

async function dbPut(record) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(record);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
    tx.onabort = () => { db.close(); reject(tx.error || new Error('Save aborted')); };
  });
}

async function dbDelete(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

function readDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Read failed'));
    reader.readAsDataURL(file);
  });
}

function readDuration(url) {
  return new Promise((resolve) => {
    const probe = new Audio();
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(Number.isFinite(v) ? v : 0); } };
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => finish(probe.duration);
    probe.onerror = () => finish(0);
    window.setTimeout(() => finish(0), 3500);
    probe.src = url;
  });
}

const UPLOAD_ARTS = [
  'linear-gradient(135deg, #1b3a57 0%, #4a7f9c 48%, #dfb88a 100%)',
  'linear-gradient(135deg, #371815 0%, #9a452c 52%, #eaa767 100%)',
  'linear-gradient(135deg, #1e2749 0%, #5b4b9a 52%, #c7a6e8 100%)',
  'linear-gradient(135deg, #0e3a49 0%, #2b7d8b 52%, #b4dccd 100%)',
  'linear-gradient(135deg, #3a1d36 0%, #9c3f70 52%, #efb1c8 100%)',
];

export default {
  id: 'music',
  name: 'Music',
  blurb: 'Your music and soundscapes',
  accent: '#ff2d55',
  mount(root, ctx) {
    const state = ctx.state;
    const audio = new Audio();
    audio.preload = 'metadata';
    let uploads = [];
    let tab = 'uploads';
    let mode = ctx.sound.playing || ctx.sound.position > 0.4 ? 'soundscape' : 'idle';
    let currentUpload = null;
    let status = '';
    let loaded = false;
    let destroyed = false;
    let ticker = 0;
    let unsubSound = null;
    let busy = false;

    const activeSoundIndex = () => ctx.sound.index;
    const uploadArt = (track) => UPLOAD_ARTS[Math.max(0, uploads.findIndex((u) => u.id === track.id)) % UPLOAD_ARTS.length];

    const viewState = () => {
      if (mode === 'upload' && currentUpload) {
        const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : (currentUpload.duration || 0);
        return {
          kind: 'upload', title: currentUpload.name, artist: 'Your music · local file', art: uploadArt(currentUpload),
          position: audio.currentTime || 0, duration: dur || 1,
          ratio: dur > 0 ? (audio.currentTime || 0) / dur : 0,
          playing: !audio.paused && !audio.ended,
        };
      }
      const st = ctx.sound.getState();
      return {
        kind: 'soundscape', title: st.track.title, artist: st.track.artist, art: st.track.art, cover: st.track.cover,
        position: st.position, duration: st.duration, ratio: st.ratio, playing: st.playing,
      };
    };

    const updateNow = () => {
      const v = viewState();
      const titleEl = root.querySelector('#mu-title');
      if (!titleEl) return;
      titleEl.textContent = v.title;
      root.querySelector('#mu-artist').textContent = v.artist;
      const artEl = root.querySelector('#mu-art');
      artEl.style.background = v.art;
      artEl.classList.toggle('has-cover', !!v.cover);
      const coverEl = root.querySelector('#mu-cover');
      if (v.cover) {
        if (coverEl.getAttribute('src') !== v.cover) coverEl.src = v.cover;
        coverEl.hidden = false;
      } else {
        coverEl.hidden = true;
      }
      const playBtn = root.querySelector('#mu-play');
      playBtn.innerHTML = icon(v.playing ? 'pause' : 'play', 28);
      playBtn.setAttribute('aria-label', v.playing ? 'Pause' : 'Play');
      const ratio = Math.max(0, Math.min(1, Number(v.ratio) || 0));
      const fill = root.querySelector('#mu-fill');
      const knob = root.querySelector('#mu-knob');
      if (fill) fill.style.transform = `scaleX(${ratio.toFixed(4)})`;
      if (knob) knob.style.left = `${(ratio * 100).toFixed(2)}%`;
      const el = root.querySelector('#mu-elapsed');
      const dur = root.querySelector('#mu-dur');
      if (el) el.textContent = fmtMediaTime(v.position);
      if (dur) dur.textContent = fmtMediaTime(v.duration);
      const prog = root.querySelector('#mu-progress');
      if (prog) {
        prog.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
        prog.setAttribute('aria-valuetext', `${fmtMediaTime(v.position)} of ${fmtMediaTime(v.duration)}`);
      }
      const kind = root.querySelector('#mu-kind');
      if (kind) kind.textContent = v.kind === 'upload' ? 'Your music' : 'Soundscape';
      root.querySelectorAll('[data-up-play]').forEach((row) => {
        const on = mode === 'upload' && currentUpload && row.dataset.upPlay === currentUpload.id;
        row.classList.toggle('is-playing', !!(on && v.playing));
        row.classList.toggle('is-current', !!on);
      });
      root.querySelectorAll('[data-sound-play]').forEach((row) => {
        const on = mode !== 'upload' && Number(row.dataset.soundPlay) === activeSoundIndex();
        row.classList.toggle('is-playing', !!(on && v.playing));
        row.classList.toggle('is-current', on);
      });
    };

    const listHTML = () => {
      if (tab === 'uploads') {
        return `
          <div class="mu-list-head">
            <div><span class="app-eyebrow">${icon('music', 13)} Your music</span><small>${uploads.length} file${uploads.length === 1 ? '' : 's'} stored on this device</small></div>
            <button class="app-btn app-btn--filled ripple-host" type="button" data-mu-upload ${busy ? 'disabled' : ''}>${icon('upload', 15)} ${busy ? 'Adding…' : 'Upload audio'}</button>
            <input id="mu-file" type="file" accept="audio/*" multiple hidden>
          </div>
          ${status ? `<p class="mu-status" aria-live="polite">${escapeHTML(status)}</p>` : ''}
          <div class="mu-list hide-scrollbar">
            ${uploads.length ? uploads.map((u) => `
              <div class="mu-row${mode === 'upload' && currentUpload?.id === u.id ? ' is-current' : ''}" data-up-row="${escapeHTML(u.id)}">
                <button class="mu-row__main ripple-host" type="button" data-up-play="${escapeHTML(u.id)}" aria-label="Play ${escapeHTML(u.name)}">
                  <span class="mu-row__cover" style="background:${uploadArt(u)}">${icon('music', 18)}</span>
                  <span class="mu-row__text"><strong>${escapeHTML(u.name)}</strong><small>${escapeHTML(u.artist || 'Local file')} · ${fmtMediaTime(u.duration)}</small></span>
                  <span class="mu-row__play">${icon('play', 16)}</span>
                </button>
                <button class="app-iconbtn app-iconbtn--danger ripple-host" type="button" data-up-del="${escapeHTML(u.id)}" aria-label="Delete ${escapeHTML(u.name)}">${icon('trash', 15)}</button>
              </div>`).join('') : `
              <div class="mu-empty">
                <span class="mu-empty__icon">${icon('upload', 28)}</span>
                <strong>No music uploaded yet</strong>
                <p>Upload audio files from this device. They stay in this browser's local storage and play from here.</p>
                <button class="app-btn app-btn--tonal ripple-host" type="button" data-mu-upload>${icon('upload', 15)} Choose audio files</button>
              </div>`}
          </div>`;
      }
      return `
        <div class="mu-list-head">
          <div><span class="app-eyebrow">${icon('broadcast', 13)} Soundscapes</span><small>Built-in ambient audio. Keeps playing when you close this app.</small></div>
        </div>
        <div class="mu-list hide-scrollbar">
          ${ctx.sound.tracks.map((t, i) => `
            <div class="mu-row${mode !== 'upload' && activeSoundIndex() === i ? ' is-current' : ''}" data-sound-row="${i}">
              <button class="mu-row__main ripple-host" type="button" data-sound-play="${i}" aria-label="Play ${escapeHTML(t.title)}">
                <img class="mu-row__cover mu-row__cover--img" src="${escapeHTML(t.cover)}" alt="" loading="lazy" decoding="async">
                <span class="mu-row__text"><strong>${escapeHTML(t.title)}</strong><small>${escapeHTML(t.artist)} · ${fmtMediaTime(t.duration)}</small></span>
                <span class="mu-row__play">${icon('play', 16)}</span>
              </button>
            </div>`).join('')}
        </div>`;
    };

    const render = () => {
      root.innerHTML = `
        <div class="app-page app-page--music">
          ${appbar(this, 'Local music and built-in soundscapes')}
          <div class="app-body mu-body">
            <section class="app-card mu-now">
              <div class="mu-art" id="mu-art">
                <img id="mu-cover" alt="" decoding="async" hidden>
                <span class="mu-art__glyph">${icon('music', 44, 1.5)}</span>
                <span class="mu-art__sheen" aria-hidden="true"></span>
              </div>
              <div class="mu-meta">
                <span class="mu-kind" id="mu-kind">Your music</span>
                <h2 id="mu-title">Choose a track</h2>
                <p id="mu-artist">Your music and soundscapes</p>
              </div>
              <div class="mu-progress">
                <div class="mu-slider" id="mu-progress" role="slider" tabindex="0" aria-label="Seek track" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
                  <span class="mu-slider__track"><span class="mu-slider__fill" id="mu-fill"></span><span class="mu-slider__knob" id="mu-knob"></span></span>
                </div>
                <div class="mu-times"><span id="mu-elapsed">0:00</span><span id="mu-dur">0:00</span></div>
              </div>
              <div class="mu-controls">
                <button class="mu-ctrl ripple-host" type="button" data-mu-action="prev" aria-label="Previous track">${icon('prev', 24)}</button>
                <button class="mu-ctrl mu-ctrl--play ripple-host" id="mu-play" type="button" data-mu-action="toggle" aria-label="Play">${icon('play', 28)}</button>
                <button class="mu-ctrl ripple-host" type="button" data-mu-action="next" aria-label="Next track">${icon('next', 24)}</button>
              </div>
            </section>
            <section class="mu-library">
              <nav class="mu-tabs" aria-label="Music library">
                <button class="mu-tab ripple-host${tab === 'uploads' ? ' is-active' : ''}" type="button" data-mu-tab="uploads">${icon('music', 16)} Your music <span>${uploads.length}</span></button>
                <button class="mu-tab ripple-host${tab === 'soundscapes' ? ' is-active' : ''}" type="button" data-mu-tab="soundscapes">${icon('broadcast', 16)} Soundscapes <span>${ctx.sound.tracks.length}</span></button>
              </nav>
              <div class="app-card mu-list-card">${listHTML()}</div>
            </section>
          </div>
        </div>`;
      updateNow();
    };

    const playUpload = (track, autoplay = true) => {
      if (!track) return;
      if (ctx.sound.playing) ctx.sound.pause();
      mode = 'upload';
      currentUpload = track;
      audio.src = track.dataUrl;
      audio.currentTime = 0;
      if (autoplay) audio.play().catch(() => { status = 'This audio file could not play in this browser.'; render(); });
      updateNow();
    };

    const selectSound = (index, autoplay = true) => {
      if (!audio.paused) audio.pause();
      mode = 'soundscape';
      ctx.sound.prime();
      ctx.sound.select(index, { autoplay });
      updateNow();
    };

    const stepUpload = (dir) => {
      if (!uploads.length) return;
      const idx = currentUpload ? uploads.findIndex((u) => u.id === currentUpload.id) : 0;
      const next = ((idx + dir) % uploads.length + uploads.length) % uploads.length;
      playUpload(uploads[next], true);
    };

    const toggle = () => {
      if (mode === 'upload' && currentUpload) {
        if (audio.paused) {
          if (ctx.sound.playing) ctx.sound.pause();
          if (!audio.src) audio.src = currentUpload.dataUrl;
          audio.play().catch(() => {});
        } else {
          audio.pause();
        }
        return;
      }
      mode = 'soundscape';
      ctx.sound.prime();
      if (ctx.sound.playing) ctx.sound.pause();
      else ctx.sound.play();
      updateNow();
    };

    const seekRatio = (ratio) => {
      const r = Math.max(0, Math.min(1, ratio));
      const v = viewState();
      if (v.kind === 'upload') {
        const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : (currentUpload?.duration || 0);
        if (dur > 0) audio.currentTime = r * dur;
      } else {
        ctx.sound.seek(r);
      }
      updateNow();
    };

    const sliderRatio = (event) => {
      const el = root.querySelector('#mu-progress');
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      return Math.max(0, Math.min(1, (event.clientX - rect.left) / Math.max(1, rect.width)));
    };

    const onUploadFiles = async (files) => {
      const list = files.filter((f) => f && (f.type.startsWith('audio/') || /\.(mp3|m4a|wav|ogg|flac|aac)$/i.test(f.name)));
      if (!list.length) { status = 'Choose audio files to upload.'; render(); return; }
      busy = true; status = 'Reading audio files…'; render();
      let added = 0;
      for (const file of list) {
        try {
          const dataUrl = await readDataURL(file);
          const duration = await readDuration(dataUrl);
          const rec = {
            id: uid('trk'),
            name: (file.name || 'Audio track').replace(/\.[^.]+$/, '').slice(0, 70) || 'Audio track',
            artist: 'Local file',
            dataUrl,
            duration,
            addedAt: Date.now() + added,
          };
          try { await dbPut(rec); } catch (_) { /* session only */ }
          uploads.push(rec);
          added += 1;
        } catch (_) { /* skip broken file */ }
      }
      uploads.sort((a, b) => a.addedAt - b.addedAt);
      busy = false;
      status = added ? `${added} track${added > 1 ? 's' : ''} added to this device` : 'Those files could not be read.';
      if (added && !currentUpload) { currentUpload = uploads[0]; mode = 'upload'; audio.src = uploads[0].dataUrl; }
      render();
    };

    const onClick = async (event) => {
      const tabBtn = event.target.closest('[data-mu-tab]');
      if (tabBtn) { tab = tabBtn.dataset.muTab; render(); return; }
      if (event.target.closest('[data-mu-upload]')) { root.querySelector('#mu-file')?.click(); return; }
      const upPlay = event.target.closest('[data-up-play]');
      if (upPlay) {
        const tr = uploads.find((u) => u.id === upPlay.dataset.upPlay);
        if (!tr) return;
        if (mode === 'upload' && currentUpload?.id === tr.id) toggle(); else playUpload(tr, true);
        return;
      }
      const upDel = event.target.closest('[data-up-del]');
      if (upDel) {
        const id = upDel.dataset.upDel;
        const tr = uploads.find((u) => u.id === id);
        if (currentUpload?.id === id) { audio.pause(); audio.removeAttribute('src'); currentUpload = null; mode = ctx.sound.playing ? 'soundscape' : 'idle'; }
        try { await dbDelete(id); } catch (_) { /* ignore */ }
        uploads = uploads.filter((u) => u.id !== id);
        status = tr ? `${tr.name} deleted` : '';
        if (!currentUpload && uploads.length && mode !== 'soundscape') { currentUpload = uploads[0]; mode = 'upload'; audio.src = uploads[0].dataUrl; }
        render();
        return;
      }
      const soundPlay = event.target.closest('[data-sound-play]');
      if (soundPlay) {
        const idx = Number(soundPlay.dataset.soundPlay);
        selectSound(idx, true);
        if (!audio.paused) audio.pause();
        return;
      }
      const ctrl = event.target.closest('[data-mu-action]');
      if (ctrl) {
        const action = ctrl.dataset.muAction;
        if (action === 'toggle') toggle();
        else if (mode === 'upload') stepUpload(action === 'next' ? 1 : -1);
        else {
          mode = 'soundscape'; ctx.sound.prime();
          if (action === 'next') ctx.sound.next(); else ctx.sound.prev();
          updateNow();
        }
      }
    };

    const onChange = (event) => {
      if (event.target.id !== 'mu-file') return;
      const files = Array.from(event.target.files || []);
      event.target.value = '';
      onUploadFiles(files);
    };

    let dragging = false;
    const onPointerDown = (event) => {
      if (!event.target.closest('#mu-progress')) return;
      dragging = true;
      try { event.target.closest('#mu-progress').setPointerCapture(event.pointerId); } catch (_) { /* ignore */ }
      seekRatio(sliderRatio(event));
    };
    const onPointerMove = (event) => { if (dragging) seekRatio(sliderRatio(event)); };
    const onPointerUp = () => { dragging = false; };

    audio.addEventListener('ended', () => stepUpload(1));
    audio.addEventListener('play', updateNow);
    audio.addEventListener('pause', updateNow);

    root.addEventListener('click', onClick);
    root.addEventListener('change', onChange);
    root.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);

    unsubSound = ctx.sound.subscribe(() => {
      if (mode !== 'upload') updateNow();
    });

    ticker = window.setInterval(() => { if (!destroyed && root.isConnected) updateNow(); }, 250);
    render();

    (async () => {
      try {
        const records = await dbGetAll();
        uploads = records.filter((r) => r && r.id && r.dataUrl).map((r) => ({
          id: r.id, name: r.name || 'Audio track', artist: r.artist || 'Local file',
          dataUrl: r.dataUrl, duration: Number(r.duration) || 0, addedAt: r.addedAt || 0,
        })).sort((a, b) => a.addedAt - b.addedAt);
      } catch (_) { /* no saved uploads */ }
      if (destroyed) return;
      loaded = true;
      if (mode !== 'soundscape' && uploads.length && !currentUpload) {
        currentUpload = uploads[0];
        mode = 'upload';
        audio.src = uploads[0].dataUrl;
      }
      render();
    })();

    return {
      refresh: () => { if (root.isConnected) updateNow(); },
      destroy() {
        destroyed = true;
        window.clearInterval(ticker);
        if (unsubSound) unsubSound();
        audio.pause();
        audio.removeEventListener('ended', stepUpload);
        audio.removeEventListener('play', updateNow);
        audio.removeEventListener('pause', updateNow);
        try { audio.removeAttribute('src'); audio.load(); } catch (_) { /* ignore */ }
        root.removeEventListener('click', onClick);
        root.removeEventListener('change', onChange);
        root.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
      },
    };
  },
};
