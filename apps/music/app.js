import { appbar, icon, escapeHTML, fmtMediaTime, clamp } from '../shared.js';

export default {
  id: 'music',
  name: 'Music',
  blurb: 'Your music, any audio format',
  accent: '#ff375f',
  mount(root, ctx) {
    const engine = ctx.sound;
    let dragging = false;
    let status = '';
    let listSig = '';

    root.innerHTML = `
      <div class="app-page app-page--music">
        ${appbar(this, 'Local music · plays anywhere in HorizonOS', `
          <span class="mu-status" id="mu-status" aria-live="polite"></span>
          <button class="app-btn app-btn--filled ripple-host" type="button" data-mu-upload>${icon('upload', 16)} Add music</button>
          <input id="mu-file" type="file" hidden multiple accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg,.opus,.aac,.wma,.aiff,.aif,.alac,.mp4,.webm,.oga,.mka">`)}
        <div class="app-body mu-body">
          <section class="app-card mu-now">
            <div class="mu-art" id="mu-art">
              <span class="mu-art__glyph" id="mu-glyph">${icon('music', 46, 1.7)}</span>
              <img id="mu-cover" alt="" decoding="async" draggable="false" hidden>
              <span class="mu-art__sheen" aria-hidden="true"></span>
            </div>
            <div class="mu-meta">
              <span class="mu-kind" id="mu-kind">Nothing playing</span>
              <h2 id="mu-title">Add a song to begin</h2>
              <p id="mu-artist">MP3, WAV, FLAC, M4A, OGG, OPUS, AAC and more</p>
            </div>
            <div class="mu-progress">
              <div class="mu-slider" id="mu-slider" role="slider" tabindex="0" aria-label="Seek track" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
                <span class="mu-slider__track"><span class="mu-slider__fill" id="mu-fill"></span><span class="mu-slider__knob" id="mu-knob"></span></span>
              </div>
              <div class="mu-times"><span id="mu-elapsed">0:00</span><span id="mu-remain">-0:00</span></div>
            </div>
            <div class="mu-controls">
              <button class="mu-ctrl ripple-host" type="button" data-mu-action="prev" aria-label="Previous track">${icon('prev', 20)}</button>
              <button class="mu-ctrl mu-ctrl--play ripple-host" type="button" data-mu-action="toggle" aria-label="Play" id="mu-play">${icon('play', 22)}</button>
              <button class="mu-ctrl ripple-host" type="button" data-mu-action="next" aria-label="Next track">${icon('next', 20)}</button>
              <button class="mu-ctrl ripple-host" type="button" data-mu-action="mute" aria-label="Mute" id="mu-mute">${icon('volume', 20)}</button>
            </div>
          </section>
          <section class="app-card mu-library">
            <div class="mu-list-card">
              <div class="mu-list-head">
                <div><span class="app-eyebrow">${icon('layers', 13)} Your library</span><small id="mu-count">No tracks yet</small></div>
                <span class="mu-status" id="mu-hint">Any audio format</span>
              </div>
              <div class="mu-list hide-scrollbar" id="mu-list"></div>
            </div>
          </section>
        </div>
      </div>`;

    const $ = (sel) => root.querySelector(sel);
    const refs = {
      status: $('#mu-status'), art: $('#mu-art'), cover: $('#mu-cover'), kind: $('#mu-kind'),
      title: $('#mu-title'), artist: $('#mu-artist'), fill: $('#mu-fill'), knob: $('#mu-knob'),
      elapsed: $('#mu-elapsed'), remain: $('#mu-remain'), slider: $('#mu-slider'),
      play: $('#mu-play'), mute: $('#mu-mute'), list: $('#mu-list'), count: $('#mu-count'),
      hint: $('#mu-hint'), file: $('#mu-file'),
    };

    function renderProgress(st) {
      const ratio = clamp(st.ratio || 0, 0, 1);
      refs.fill.style.transform = `scaleX(${ratio.toFixed(4)})`;
      refs.knob.style.left = `${(ratio * 100).toFixed(2)}%`;
      refs.elapsed.textContent = fmtMediaTime(st.position || 0);
      refs.remain.textContent = `-${fmtMediaTime(Math.max(0, (st.duration || 0) - (st.position || 0)))}`;
      refs.slider.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
    }

    function renderList(st) {
      const sig = st.tracks.map((t) => `${t.id}:${Math.round(t.duration || 0)}`).join('|');
      if (sig === listSig) {
        refs.list.querySelectorAll('.mu-row').forEach((row, i) => {
          const on = i === st.index;
          row.classList.toggle('is-current', on);
          const play = row.querySelector('.mu-row__play');
          if (play) play.innerHTML = icon(on && st.playing ? 'pause' : 'play', 14);
        });
        return;
      }
      listSig = sig;
      if (!st.tracks.length) {
        refs.list.innerHTML = `<div class="mu-empty">
          <span class="mu-empty__icon">${icon('music', 22, 1.8)}</span>
          <strong>Your library is empty</strong>
          <p>Tap Add music and choose any audio files from this device. They stay saved on this display and keep playing when you close the app.</p>
        </div>`;
      } else {
        refs.list.innerHTML = st.tracks.map((t, i) => `
          <div class="mu-row${i === st.index ? ' is-current' : ''}" data-mu-row="${i}">
            <button class="mu-row__main ripple-host" type="button" data-mu-select="${i}" aria-label="Play ${escapeHTML(t.title)}">
              <img class="mu-row__cover mu-row__cover--img" src="${escapeHTML(t.cover)}" alt="" loading="lazy" decoding="async">
              <span class="mu-row__text"><strong>${escapeHTML(t.title)}</strong><small>${escapeHTML(t.artist)} · ${t.duration ? fmtMediaTime(t.duration) : 'Audio'}</small></span>
              <span class="mu-row__play" aria-hidden="true">${icon(i === st.index && st.playing ? 'pause' : 'play', 14)}</span>
            </button>
            <button class="app-iconbtn ripple-host" type="button" data-mu-del="${escapeHTML(t.id)}" aria-label="Remove ${escapeHTML(t.title)}">${icon('trash', 15)}</button>
          </div>`).join('');
      }
    }

    function render(st) {
      const track = st.track;
      refs.art.classList.toggle('has-cover', !!track);
      if (track) {
        if (refs.cover.getAttribute('src') !== track.cover) refs.cover.src = track.cover;
        refs.cover.hidden = false;
        refs.kind.textContent = st.playing ? 'Now playing' : 'Paused';
        refs.title.textContent = track.title;
        refs.artist.textContent = `${track.artist}${track.filename ? ` · ${track.filename}` : ''}`;
      } else {
        refs.cover.hidden = true;
        refs.cover.removeAttribute('src');
        refs.kind.textContent = 'Nothing playing';
        refs.title.textContent = 'Add a song to begin';
        refs.artist.textContent = st.error || 'MP3, WAV, FLAC, M4A, OGG, OPUS, AAC and more';
      }
      refs.play.innerHTML = icon(st.playing ? 'pause' : 'play', 22);
      refs.play.setAttribute('aria-label', st.playing ? 'Pause' : 'Play');
      refs.play.disabled = !track && !st.tracks.length;
      refs.mute.innerHTML = icon(st.muted ? 'volumeX' : 'volume', 20);
      refs.mute.classList.toggle('is-active', !!st.muted);
      refs.count.textContent = `${st.tracks.length} track${st.tracks.length === 1 ? '' : 's'} · saved on this device`;
      refs.hint.textContent = st.error || (st.playing ? 'Playing in HorizonOS' : 'Any audio format');
      refs.status.textContent = status;
      renderList(st);
      renderProgress(st);
    }

    const onClick = async (event) => {
      if (event.target.closest('[data-mu-upload]')) { refs.file.click(); return; }
      const action = event.target.closest('[data-mu-action]');
      if (action) {
        const kind = action.dataset.muAction;
        engine.prime();
        if (kind === 'toggle') engine.toggle();
        else if (kind === 'prev') engine.prev();
        else if (kind === 'next') engine.next();
        else if (kind === 'mute') engine.setMuted(!engine.muted);
        return;
      }
      const sel = event.target.closest('[data-mu-select]');
      if (sel) { engine.prime(); engine.select(Number(sel.dataset.muSelect), { autoplay: true }); return; }
      const del = event.target.closest('[data-mu-del]');
      if (del) {
        const t = engine.tracks.find((x) => x.id === del.dataset.muDel);
        await engine.removeTrack(del.dataset.muDel);
        status = t ? `Removed ${t.title}` : '';
        render(engine.getState());
        window.setTimeout(() => { status = ''; if (refs.status) refs.status.textContent = ''; }, 1800);
      }
    };

    const onChange = async (event) => {
      if (event.target !== refs.file) return;
      const files = Array.from(refs.file.files || []);
      refs.file.value = '';
      if (!files.length) return;
      status = `Adding ${files.length} file${files.length === 1 ? '' : 's'}…`;
      refs.status.textContent = status;
      engine.prime();
      const res = await engine.addFiles(files);
      status = res.added ? `Added ${res.added} track${res.added === 1 ? '' : 's'}` : 'No audio files were added';
      if (res.firstIndex >= 0) engine.select(res.firstIndex, { autoplay: true });
      render(engine.getState());
      window.setTimeout(() => { status = ''; if (refs.status) refs.status.textContent = ''; }, 2200);
    };

    const ratioFrom = (event) => {
      const r = refs.slider.getBoundingClientRect();
      return clamp((event.clientX - r.left) / Math.max(1, r.width), 0, 1);
    };
    const onSliderDown = (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      dragging = true;
      try { refs.slider.setPointerCapture(event.pointerId); } catch (_) { /* ignore */ }
      engine.seek(ratioFrom(event));
    };
    const onSliderMove = (event) => { if (dragging) engine.seek(ratioFrom(event)); };
    const onSliderUp = (event) => {
      if (!dragging) return;
      dragging = false;
      try { refs.slider.releasePointerCapture(event.pointerId); } catch (_) { /* ignore */ }
    };
    const onSliderKey = (event) => {
      const st = engine.getState();
      if (event.key === 'ArrowRight' || event.key === 'ArrowUp') { event.preventDefault(); event.stopPropagation(); engine.seek(clamp(st.ratio + 0.03, 0, 1)); }
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') { event.preventDefault(); event.stopPropagation(); engine.seek(clamp(st.ratio - 0.03, 0, 1)); }
      else if (event.key === 'Home') { event.preventDefault(); event.stopPropagation(); engine.seek(0); }
      else if (event.key === 'End') { event.preventDefault(); event.stopPropagation(); engine.seek(1); }
    };

    root.addEventListener('click', onClick);
    root.addEventListener('change', onChange);
    refs.slider.addEventListener('pointerdown', onSliderDown);
    window.addEventListener('pointermove', onSliderMove, { passive: true });
    window.addEventListener('pointerup', onSliderUp);
    window.addEventListener('pointercancel', onSliderUp);
    refs.slider.addEventListener('keydown', onSliderKey);

    const unsub = engine.subscribe((st) => render(st));
    const prevTick = engine.onTick;
    engine.onTick = (st) => { if (root.isConnected) renderProgress(st); if (prevTick) prevTick(st); };
    render(engine.getState());

    return {
      refresh() { render(engine.getState()); },
      destroy() {
        unsub();
        engine.onTick = prevTick;
        root.removeEventListener('click', onClick);
        root.removeEventListener('change', onChange);
        window.removeEventListener('pointermove', onSliderMove);
        window.removeEventListener('pointerup', onSliderUp);
        window.removeEventListener('pointercancel', onSliderUp);
      },
    };
  },
};
