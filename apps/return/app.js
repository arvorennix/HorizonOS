import { appbar, icon } from '../shared.js';

export default {
  id: 'return',
  name: 'Return',
  blurb: 'Return to your main OS',
  accent: '#8e8e93',
  mount(root, ctx) {
    let step = 'ask';
    let closed = false;
    let timer = 0;

    const render = () => {
      root.innerHTML = `
        <div class="app-page app-page--return">
          ${appbar(this, 'Leave HorizonOS')}
          <div class="app-body app-body--center">
            <div class="app-card return-card">
              <span class="return-card__icon">${icon('return', 34, 1.7)}</span>
              ${step === 'ask' ? `
                <h2>Return to your main OS?</h2>
                <p>HorizonOS will close. Music and open apps stop. Your stacks, photos, notes, and settings stay saved on this device.</p>
                <div class="return-actions">
                  <button class="app-btn app-btn--tonal ripple-host" type="button" data-return="cancel">Stay here</button>
                  <button class="app-btn app-btn--filled ripple-host" type="button" data-return="confirm">${icon('return', 16)} Return to OS</button>
                </div>` : step === 'confirm' ? `
                <h2>Close HorizonOS now?</h2>
                <p>This ends the session on this device. All local data is already saved.</p>
                <div class="return-actions">
                  <button class="app-btn app-btn--tonal ripple-host" type="button" data-return="back">Go back</button>
                  <button class="app-btn app-btn--danger ripple-host" type="button" data-return="close">${icon('close', 16)} Yes, close HorizonOS</button>
                </div>` : `
                <h2>The browser blocked the close</h2>
                <p>HorizonOS asked the browser to close this tab, but the browser said no. Close this tab or window to return to your main OS. Your data is saved.</p>
                <div class="return-actions">
                  <button class="app-btn app-btn--tonal ripple-host" type="button" data-return="back">Back to HorizonOS</button>
                </div>`}
            </div>
          </div>
        </div>`;
    };

    const onClick = (event) => {
      const btn = event.target.closest('[data-return]');
      if (!btn) return;
      const action = btn.dataset.return;
      if (action === 'cancel' || action === 'back') {
        ctx.host.closeApp();
      } else if (action === 'confirm') {
        step = 'confirm';
        render();
      } else if (action === 'close') {
        ctx.host.prepareReturn();
        closed = true;
        window.clearTimeout(timer);
        try { window.close(); } catch (_) { /* blocked */ }
        try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); } catch (_) { /* ignore */ }
        timer = window.setTimeout(() => {
          if (!closed) return;
          step = 'blocked';
          render();
        }, 450);
      }
    };

    root.addEventListener('click', onClick);
    render();
    return {
      destroy() {
        window.clearTimeout(timer);
        root.removeEventListener('click', onClick);
      },
    };
  },
};
