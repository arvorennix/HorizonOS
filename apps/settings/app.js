import { appbar, icon, segmented, escapeHTML } from '../shared.js';

export default {
  id: 'settings',
  name: 'Settings',
  blurb: 'Units, data, and about',
  accent: '#8e8e93',
  mount(root, ctx) {
    let confirmWipe = false;
    let wiping = false;
    const unit = ctx.state.units?.temp === 'C' ? 'C' : 'F';

    const storageInfo = () => {
      const snap = ctx.photos.snapshot();
      let bytes = 0;
      try { bytes = new Blob([localStorage.getItem('horizonos-v2-state') || '']).size; } catch (_) { bytes = 0; }
      return {
        stateKB: (bytes / 1024).toFixed(1),
        photos: snap.items.length,
        uploads: snap.uploads.length,
      };
    };

    const render = () => {
      const info = storageInfo();
      root.innerHTML = `
        <div class="app-page app-page--settings">
          ${appbar(this, 'System and local data')}
          <div class="app-body app-body--scroll hide-scrollbar">
            <div class="settings-grid">
              <section class="app-card settings-card">
                <span class="app-eyebrow">${icon('thermometer', 13)} Units</span>
                <h2>Temperature</h2>
                <p>Weather faces, the Weather app, and forecasts use this unit. Fahrenheit is the default.</p>
                <div class="settings-row">
                  <span class="settings-row__label">Show temperatures in</span>
                  ${segmented('Temperature unit', [{ id: 'F', label: '°F' }, { id: 'C', label: '°C' }], unit, 'data-set-unit')}
                </div>
              </section>

              <section class="app-card settings-card">
                <span class="app-eyebrow">${icon('shield', 13)} Privacy</span>
                <h2>Everything stays local</h2>
                <p>Faces, photos, music, notes, reminders, events, and settings live on this device only. HorizonOS has no account and no cloud sync.</p>
                <div class="settings-stats">
                  <div><strong>${escapeHTML(info.stateKB)} KB</strong><small>Settings &amp; local text</small></div>
                  <div><strong>${info.photos}</strong><small>Photos in rotation</small></div>
                  <div><strong>${info.uploads}</strong><small>Your uploads</small></div>
                </div>
              </section>

              <section class="app-card settings-card settings-card--danger">
                <span class="app-eyebrow">${icon('trash', 13)} Local data</span>
                <h2>${confirmWipe ? 'Erase everything on this device?' : 'Reset HorizonOS'}</h2>
                <p>${confirmWipe ? 'This removes themes, faces, photos, uploads, music, notes, reminders, and events. It cannot be undone.' : 'Erase saved state, uploaded photos, and uploaded music from this device.'}</p>
                <div class="settings-actions">
                  ${confirmWipe ? `
                    <button class="app-btn app-btn--tonal ripple-host" type="button" data-wipe-cancel ${wiping ? 'disabled' : ''}>Cancel</button>
                    <button class="app-btn app-btn--danger ripple-host" type="button" data-wipe-confirm ${wiping ? 'disabled' : ''}>${icon('trash', 15)} ${wiping ? 'Erasing…' : 'Yes, erase all data'}</button>` : `
                    <button class="app-btn app-btn--outlined ripple-host" type="button" data-wipe-start>${icon('trash', 15)} Erase local data</button>`}
                </div>
              </section>

              <section class="app-card settings-card">
                <span class="app-eyebrow">${icon('info', 13)} About</span>
                <h2>HorizonOS <span>V1</span></h2>
                <p>A local-first, Material You smart display with a morphing Dynamic Island, modular faces, a launchpad, and a picture frame for landscape tablets.</p>
                <div class="settings-about">
                  <span>Version</span><strong>1.0</strong>
                  <span>Look</span><strong>Material 3 · Material You</strong>
                  <span>Storage</span><strong>Local only</strong>
                </div>
              </section>
            </div>
          </div>
        </div>`;
    };

    const onClick = async (event) => {
      const unitBtn = event.target.closest('[data-set-unit]');
      if (unitBtn) { ctx.host.setUnits(unitBtn.dataset.setUnit); render(); return; }
      if (event.target.closest('[data-wipe-start]')) { confirmWipe = true; render(); return; }
      if (event.target.closest('[data-wipe-cancel]')) { confirmWipe = false; render(); return; }
      if (event.target.closest('[data-wipe-confirm]')) {
        wiping = true; render();
        await ctx.host.clearLocalData();
      }
    };

    root.addEventListener('click', onClick);
    render();
    return { destroy() { root.removeEventListener('click', onClick); } };
  },
};
