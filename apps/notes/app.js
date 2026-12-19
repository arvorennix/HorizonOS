import { appbar, icon, escapeHTML, uid } from '../shared.js';

export default {
  id: 'notes',
  name: 'Notes',
  blurb: 'Quick notes, saved locally',
  accent: '#ffd60a',
  mount(root, ctx) {
    const state = ctx.state;
    if (!Array.isArray(state.notes)) state.notes = [];
    let selectedId = state.notes[0]?.id || null;
    let persistTimer = 0;

    const touch = () => {
      window.clearTimeout(persistTimer);
      persistTimer = window.setTimeout(() => ctx.host.persist(), 250);
    };

    const selected = () => state.notes.find((n) => n.id === selectedId) || null;

    const noteListHTML = () => {
      if (!state.notes.length) return '<div class="notes-list__empty">No notes yet</div>';
      return state.notes.map((n) => `
        <button class="notes-item ripple-host${n.id === selectedId ? ' is-active' : ''}" type="button" data-note-id="${escapeHTML(n.id)}">
          <strong data-note-title="${escapeHTML(n.id)}">${escapeHTML(n.title || 'Untitled note')}</strong>
          <small>${escapeHTML((n.body || '').replace(/\s+/g, ' ').trim().slice(0, 46) || 'No text yet')}</small>
        </button>`).join('');
    };

    const render = () => {
      const note = selected();
      const words = note ? (note.body || '').trim().split(/\s+/).filter(Boolean).length : 0;
      root.innerHTML = `
        <div class="app-page app-page--notes">
          ${appbar(this, 'Saved on this device', `<button class="app-btn app-btn--filled ripple-host" type="button" data-note-new>${icon('plus', 16)} New note</button>`)}
          <div class="app-body notes-body">
            <aside class="notes-side app-card">
              <div class="notes-side__head"><span class="app-eyebrow">All notes</span><small>${state.notes.length}</small></div>
              <div class="notes-list hide-scrollbar" id="notes-list">${noteListHTML()}</div>
            </aside>
            <section class="notes-editor app-card">
              ${note ? `
                <div class="notes-editor__bar">
                  <span class="app-eyebrow">${icon('edit', 13)} Note</span>
                  <button class="app-iconbtn app-iconbtn--danger ripple-host" type="button" data-note-delete aria-label="Delete note">${icon('trash', 16)}</button>
                </div>
                <input class="notes-title" type="text" data-note-field="title" value="${escapeHTML(note.title)}" placeholder="Title" maxlength="80" aria-label="Note title">
                <textarea class="notes-text hide-scrollbar" data-note-field="body" placeholder="Write something…" aria-label="Note text">${escapeHTML(note.body)}</textarea>
                <div class="notes-editor__foot"><span>${words} word${words === 1 ? '' : 's'}</span><span>Saved locally</span></div>` : `
                <div class="app-empty">
                  <span class="app-empty__icon">${icon('edit', 26)}</span>
                  <strong>No note selected</strong>
                  <p>Tap New note to write something. Notes stay on this device.</p>
                </div>`}
            </section>
          </div>
        </div>`;
    };

    const onClick = (event) => {
      const btn = event.target.closest('[data-note-id], [data-note-new], [data-note-delete]');
      if (!btn) return;
      if (btn.hasAttribute('data-note-new')) {
        const note = { id: uid('note'), title: '', body: '', updatedAt: Date.now() };
        state.notes.unshift(note);
        selectedId = note.id;
        ctx.host.persist();
        render();
        root.querySelector('.notes-title')?.focus();
        return;
      }
      if (btn.hasAttribute('data-note-delete')) {
        state.notes = state.notes.filter((n) => n.id !== selectedId);
        selectedId = state.notes[0]?.id || null;
        ctx.host.persist();
        render();
        return;
      }
      selectedId = btn.dataset.noteId;
      render();
    };

    const onInput = (event) => {
      const field = event.target.closest('[data-note-field]');
      if (!field) return;
      const note = selected();
      if (!note) return;
      note[field.dataset.noteField] = field.value;
      note.updatedAt = Date.now();
      if (field.dataset.noteField === 'title') {
        const item = root.querySelector(`[data-note-title="${note.id}"]`);
        if (item) item.textContent = note.title || 'Untitled note';
        const idx = state.notes.indexOf(note);
        const btn = root.querySelectorAll('.notes-item')[idx];
        if (btn) {
          const small = btn.querySelector('small');
          const titleEl = btn.querySelector('strong');
          if (titleEl) titleEl.textContent = note.title || 'Untitled note';
          if (small) small.textContent = (note.body || '').replace(/\s+/g, ' ').trim().slice(0, 46) || 'No text yet';
        }
      } else {
        const foot = root.querySelector('.notes-editor__foot span');
        const words = note.body.trim().split(/\s+/).filter(Boolean).length;
        if (foot) foot.textContent = `${words} word${words === 1 ? '' : 's'}`;
        const idx = state.notes.indexOf(note);
        const btn = root.querySelectorAll('.notes-item')[idx];
        const small = btn?.querySelector('small');
        if (small) small.textContent = note.body.replace(/\s+/g, ' ').trim().slice(0, 46) || 'No text yet';
      }
      touch();
    };

    root.addEventListener('click', onClick);
    root.addEventListener('input', onInput);
    render();
    return {
      destroy() {
        window.clearTimeout(persistTimer);
        ctx.host.persist();
        root.removeEventListener('click', onClick);
        root.removeEventListener('input', onInput);
      },
    };
  },
};
