import { appbar, icon, escapeHTML } from '../shared.js';

export default {
  id: 'dev-kit',
  name: 'Dev-Kit',
  blurb: 'Reserved for a future idea',
  accent: '#30d158',
  mount(root, ctx) {
    const lines = [
      ['devkit', 'HorizonOS Dev-Kit — reserved'],
      ['info', `Theme: ${ctx.state.theme.preset} · Scheme: ${ctx.state.theme.scheme}`],
      ['info', `Faces: ${ctx.state.enabledFaces.join(', ')}`],
      ['info', `Rotation: ${ctx.state.rotationDuration}s per face`],
      ['info', 'Storage: local only (localStorage + IndexedDB)'],
      ['warn', 'No tools are enabled yet. Tell me what Dev-Kit should change.'],
    ];
    root.innerHTML = `
      <div class="app-page app-page--devkit">
        ${appbar(this, 'Developer tools · reserved')}
        <div class="app-body devkit-body">
          <div class="app-card devkit-console">
            <div class="devkit-console__bar">
              <span class="devkit-dot devkit-dot--r"></span><span class="devkit-dot devkit-dot--y"></span><span class="devkit-dot devkit-dot--g"></span>
              <strong>dev-kit</strong>
            </div>
            <pre class="devkit-lines" aria-label="Dev-Kit placeholder">${lines.map(([kind, text]) => `<span class="devkit-line devkit-line--${kind}"><i>${kind.padEnd(5, ' ')}</i> ${escapeHTML(text)}</span>`).join('')}</pre>
            <div class="devkit-prompt"><span>›</span><span class="devkit-caret"></span></div>
          </div>
          <div class="devkit-side">
            <div class="app-card devkit-tile"><span>${icon('terminal', 20)}</span><strong>Diagnostics</strong><small>Inspect system state and storage.</small></div>
            <div class="app-card devkit-tile"><span>${icon('sliders', 20)}</span><strong>Custom actions</strong><small>Trigger hidden HorizonOS actions.</small></div>
            <div class="app-card devkit-tile"><span>${icon('layers', 20)}</span><strong>Face lab</strong><small>Prototype new face layouts quickly.</small></div>
            <p class="devkit-note">Pick one of these ideas, or give me your own.</p>
          </div>
        </div>
      </div>`;
    return { destroy() {} };
  },
};
