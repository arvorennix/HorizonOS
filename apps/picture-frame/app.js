import { appbar, icon, escapeHTML, formatPhotoDate } from '../shared.js';

export default {
  id: 'picture-frame',
  name: 'Picture Frame',
  blurb: 'Turn this screen into a photo frame',
  accent: '#5ac8fa',
  mount(root, ctx) {
    let unsub = null;
    let loaded = false;

    const render = () => {
      const snap = ctx.photos.snapshot();
      const items = snap.items;
      const cover = snap.current || items[0];
      root.innerHTML = `
        <div class="app-page app-page--frameapp">
          ${appbar(this, 'A quiet, rotating photo frame')}
          <div class="app-body pfa-body">
            <div class="app-card pfa-preview" style="--pfa-art:${cover?.gradient || 'linear-gradient(135deg,#16222c,#314b58)'}">
              ${cover ? `<img src="${escapeHTML(cover.src)}" alt="" decoding="async">` : ''}
              <span class="pfa-preview__shade"></span>
              <div class="pfa-preview__clock"><strong>4:06</strong><small>PM</small></div>
              <div class="pfa-preview__date">${escapeHTML(cover?.takenAt ? `Taken ${formatPhotoDate(cover.takenAt)}` : 'Capture date appears here')}</div>
            </div>
            <div class="pfa-side">
              <div class="app-card pfa-info">
                <span class="app-eyebrow">${icon('frame', 13)} Picture Frame</span>
                <h2>${items.length} photo${items.length === 1 ? '' : 's'} in the reel</h2>
                <p>Hide every control and play all your photos. The time sits at the top left and the capture date at the bottom left.</p>
                <div class="pfa-steps">
                  <span><i>1</i>Start the frame</span>
                  <span><i>2</i>Tap the screen to show the X</span>
                  <span><i>3</i>Tap the X at the top left to exit</span>
                </div>
              </div>
              <button class="app-btn app-btn--filled pfa-start ripple-host" type="button" data-pfa-start>${icon('frame', 18)} Start Picture Frame</button>
            </div>
          </div>
        </div>`;
    };

    const onClick = (event) => {
      if (event.target.closest('[data-pfa-start]')) ctx.host.startPictureFrame();
    };

    root.addEventListener('click', onClick);
    unsub = ctx.photos.subscribe(() => render());
    if (!loaded) { loaded = true; }
    return {
      destroy() {
        if (unsub) unsub();
        root.removeEventListener('click', onClick);
      },
    };
  },
};
