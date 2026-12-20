import { appbar, icon, escapeHTML, formatPhotoDate } from '../shared.js';

export default {
  id: 'photos',
  name: 'Photos',
  blurb: 'Your library and uploads',
  accent: '#ff9f0a',
  mount(root, ctx) {
    let selectedId = null;
    let status = '';
    let busy = false;
    let unsub = null;

    const render = () => {
      const snap = ctx.photos.snapshot();
      const items = snap.items;
      const selected = selectedId ? items.find((it) => it.id === selectedId) : null;
      const currentId = snap.current?.id;
      root.innerHTML = `
        <div class="app-page app-page--photos">
          ${appbar(this, `${items.length} photo${items.length === 1 ? '' : 's'} · ${snap.uploads.length} uploaded`, `
            <span class="photos-status" id="photos-status" aria-live="polite">${escapeHTML(status)}</span>
            <button class="app-btn app-btn--filled ripple-host" type="button" data-photos-upload ${busy ? 'disabled' : ''}>${icon('upload', 16)} ${busy ? 'Adding…' : 'Upload'}</button>
            <input id="photos-file" type="file" accept="image/*" multiple hidden>`)}
          <div class="app-body photos-body hide-scrollbar">
            <div class="photos-grid">
              ${!items.length ? `<div class="photos-empty">
                <span class="photos-empty__icon">${icon('photo', 30, 1.7)}</span>
                <strong>No photos yet</strong>
                <p>Default photos were removed. Tap Upload to add your own pictures from this device. They stay saved here and work in the Photo stack and Picture Frame.</p>
                <button class="app-btn app-btn--filled ripple-host" type="button" data-photos-upload>${icon('upload', 16)} Add photos</button>
              </div>` : ''}
              ${items.map((it) => `
                <button class="photos-tile${it.id === currentId ? ' is-current' : ''}" type="button" data-photo-open="${escapeHTML(it.id)}" aria-label="Open ${escapeHTML(it.name)}" style="--tile-art:${it.gradient || 'linear-gradient(135deg,#1e2a33,#435b6a)'}">
                  <img src="${escapeHTML(it.src)}" alt="" loading="lazy" decoding="async">
                  <span class="photos-tile__shade"></span>
                  <span class="photos-tile__name">${escapeHTML(it.name)}</span>
                  ${it.id === currentId ? `<span class="photos-tile__now">${icon('check', 11, 2.6)} On Photo face</span>` : ''}
                </button>`).join('')}
            </div>
          </div>
          ${selected ? `
            <div class="photos-view" role="dialog" aria-modal="true" aria-label="${escapeHTML(selected.name)}">
              <div class="photos-view__media" style="--pv-art:${selected.gradient || 'linear-gradient(135deg,#16222c,#314b58)'}">
                <img src="${escapeHTML(selected.src)}" alt="${escapeHTML(selected.name)}" decoding="async">
              </div>
              <aside class="photos-view__info app-card">
                <span class="app-eyebrow">${icon('photo', 13)} ${selected.upload ? 'Your upload' : 'Included artwork'}</span>
                <h2>${escapeHTML(selected.name)}</h2>
                <p class="photos-view__date">${escapeHTML(selected.takenAt ? `Taken ${formatPhotoDate(selected.takenAt)}` : 'Capture date unknown')}</p>
                <p class="photos-view__note">The Photo face shares its face time across every photo. When the face is locked, the photos loop.</p>
                <div class="photos-view__actions">
                  <button class="app-btn app-btn--filled ripple-host" type="button" data-photo-use="${escapeHTML(selected.id)}">${icon('photo', 15)} Use on Photo face</button>
                  ${selected.upload ? `<button class="app-btn app-btn--danger ripple-host" type="button" data-photo-delete="${escapeHTML(selected.id)}">${icon('trash', 15)} Delete</button>` : ''}
                </div>
                <button class="app-btn app-btn--tonal ripple-host photos-view__back" type="button" data-photo-close>${icon('chevronLeft', 15)} Back to library</button>
              </aside>
            </div>` : ''}
        </div>`;
    };

    const onUpload = async (files) => {
      if (!files || !files.length || busy) return;
      busy = true; status = 'Adding photos…'; render();
      const { added, firstId } = await ctx.photos.addFiles(files);
      busy = false;
      status = added > 0 ? `${added} photo${added > 1 ? 's' : ''} saved on this device` : 'Choose image files to upload';
      if (firstId) selectedId = firstId;
      render();
    };

    const onClick = async (event) => {
      if (event.target.closest('[data-photos-upload]')) {
        root.querySelector('#photos-file')?.click();
        return;
      }
      const open = event.target.closest('[data-photo-open]');
      if (open) { selectedId = open.dataset.photoOpen; render(); return; }
      if (event.target.closest('[data-photo-close]')) { selectedId = null; render(); return; }
      const use = event.target.closest('[data-photo-use]');
      if (use) { ctx.host.usePhoto(use.dataset.photoUse); return; }
      const del = event.target.closest('[data-photo-delete]');
      if (del) {
        const item = ctx.photos.snapshot().items.find((it) => it.id === del.dataset.photoDelete);
        await ctx.photos.removeUpload(del.dataset.photoDelete);
        status = `${item?.name || 'Photo'} deleted`;
        selectedId = null;
        render();
      }
    };

    const onChange = (event) => {
      if (event.target.id !== 'photos-file') return;
      const files = Array.from(event.target.files || []);
      event.target.value = '';
      onUpload(files);
    };

    root.addEventListener('click', onClick);
    root.addEventListener('change', onChange);
    unsub = ctx.photos.subscribe(() => render());
    return {
      destroy() {
        if (unsub) unsub();
        root.removeEventListener('click', onClick);
        root.removeEventListener('change', onChange);
      },
    };
  },
};
