import { appbar, icon, escapeHTML } from '../shared.js';

export default {
  id: 'camera',
  name: 'Camera',
  blurb: 'Take a photo into your library',
  accent: '#8e8e93',
  mount(root, ctx) {
    let stream = null;
    let facing = 'environment';
    let status = 'requesting';
    let message = 'Starting camera…';
    let saved = '';
    let savedTimer = 0;
    let destroyed = false;

    const stopStream = () => {
      if (stream) {
        try { stream.getTracks().forEach((t) => t.stop()); } catch (_) { /* ignore */ }
      }
      stream = null;
    };

    const render = () => {
      const live = status === 'active';
      root.innerHTML = `
        <div class="app-page app-page--camera">
          <video id="cam-video" class="cam-video" playsinline muted autoplay aria-label="Camera viewfinder"></video>
          <div class="cam-scrim" aria-hidden="true"></div>
          <div class="cam-top">
            ${appbar(this, 'Photos save to your library on this device', `
              <button class="cam-top__btn ripple-host" type="button" data-cam-flip ${live ? '' : 'disabled'} aria-label="Switch camera">${icon('flip', 18)} Flip</button>`)}
          </div>
          ${live ? '' : `
            <div class="cam-message">
              <span class="cam-message__icon">${icon(status === 'error' ? 'camera' : 'sparkle', 30)}</span>
              <strong>${escapeHTML(status === 'error' ? 'Camera unavailable' : 'Starting camera…')}</strong>
              <p>${escapeHTML(message)}</p>
              ${status === 'error' ? `<button class="app-btn app-btn--filled ripple-host" type="button" data-cam-retry>${icon('refresh', 15)} Try again</button>` : ''}
            </div>`}
          <div class="cam-flash" id="cam-flash" aria-hidden="true"></div>
          <div class="cam-bottom">
            <span class="cam-saved${saved ? ' is-visible' : ''}" id="cam-saved">${escapeHTML(saved)}</span>
            <button class="cam-shutter ripple-host" type="button" data-cam-shoot ${live ? '' : 'disabled'} aria-label="Take photo"><span></span></button>
            <span class="cam-hint">Swipe up from the bottom to close</span>
          </div>
        </div>`;
      const video = root.querySelector('#cam-video');
      if (video && stream) {
        video.srcObject = stream;
        try { video.play().catch(() => {}); } catch (_) { /* ignore */ }
      }
    };

    const start = async () => {
      stopStream();
      status = 'requesting';
      message = 'Starting camera…';
      render();
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        status = 'error';
        message = 'This browser does not offer a camera to web apps.';
        render();
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        if (destroyed) { stopStream(); return; }
        status = 'active';
        render();
      } catch (err) {
        if (destroyed) return;
        status = 'error';
        const name = err?.name || '';
        message = name === 'NotAllowedError' || name === 'SecurityError'
          ? 'Camera access was blocked. Allow camera access in your browser, then try again.'
          : name === 'NotFoundError' || name === 'OverconstrainedError'
            ? 'No camera was found on this device.'
            : 'The camera could not start.';
        render();
      }
    };

    const flash = () => {
      const el = root.querySelector('#cam-flash');
      if (!el) return;
      el.classList.remove('is-on');
      void el.offsetWidth;
      el.classList.add('is-on');
    };

    const shoot = async () => {
      const video = root.querySelector('#cam-video');
      if (!video || !stream || video.readyState < 2) return;
      const w = video.videoWidth || 1280;
      const h = video.videoHeight || 720;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const c2d = canvas.getContext('2d');
      c2d.drawImage(video, 0, 0, w, h);
      flash();
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      if (!blob) return;
      const now = new Date();
      const name = `HorizonOS ${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}.${String(now.getMinutes()).padStart(2, '0')}.jpg`;
      const file = new File([blob], name, { type: 'image/jpeg', lastModified: Date.now() });
      const { added } = await ctx.photos.addFiles([file]);
      saved = added > 0 ? 'Saved to Photos' : 'Could not save the photo';
      const el = root.querySelector('#cam-saved');
      if (el) { el.textContent = saved; el.classList.add('is-visible'); }
      window.clearTimeout(savedTimer);
      savedTimer = window.setTimeout(() => {
        saved = '';
        root.querySelector('#cam-saved')?.classList.remove('is-visible');
      }, 2400);
    };

    const onClick = (event) => {
      if (event.target.closest('[data-cam-shoot]')) shoot();
      else if (event.target.closest('[data-cam-flip]')) { facing = facing === 'environment' ? 'user' : 'environment'; start(); }
      else if (event.target.closest('[data-cam-retry]')) start();
    };

    root.addEventListener('click', onClick);
    start();
    return {
      destroy() {
        destroyed = true;
        window.clearTimeout(savedTimer);
        stopStream();
        root.removeEventListener('click', onClick);
      },
    };
  },
};
