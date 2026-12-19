import { appbar, icon } from '../shared.js';

export default {
  id: 'capture',
  name: 'Capture',
  blurb: 'Reserved for a future idea',
  accent: '#5e5ce6',
  mount(root) {
    root.innerHTML = `
      <div class="app-page app-page--capture">
        ${appbar(this, 'Reserved app')}
        <div class="app-body capture-body">
          <div class="app-card capture-frame">
            <span class="capture-frame__corner capture-frame__corner--tl"></span>
            <span class="capture-frame__corner capture-frame__corner--tr"></span>
            <span class="capture-frame__corner capture-frame__corner--bl"></span>
            <span class="capture-frame__corner capture-frame__corner--br"></span>
            <span class="capture-frame__icon">${icon('scan', 44, 1.5)}</span>
            <h2>Capture has no job yet</h2>
            <p>This space is ready. Tell me what Capture should do, and its interface and tools will be built here.</p>
            <span class="capture-frame__tag">Waiting for your idea</span>
          </div>
          <div class="capture-ideas">
            <div class="app-card capture-idea"><span>${icon('photo', 18)}</span><strong>Quick capture</strong><small>Grab a thought, a clip, or a frame in one tap.</small></div>
            <div class="app-card capture-idea"><span>${icon('scan', 18)}</span><strong>Scan</strong><small>Turn a document or whiteboard into a clean note.</small></div>
            <div class="app-card capture-idea"><span>${icon('layers', 18)}</span><strong>Clipboard</strong><small>Keep recent text and links close at hand.</small></div>
          </div>
        </div>
      </div>`;
    return { destroy() {} };
  },
};
