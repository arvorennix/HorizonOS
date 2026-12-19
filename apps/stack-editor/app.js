import { appbar, icon } from '../shared.js';

export default {
  id: 'stack-editor',
  name: 'Stack Editor',
  blurb: 'Reserved for a future idea',
  accent: '#64d2ff',
  mount(root) {
    root.innerHTML = `
      <div class="app-page app-page--stack">
        ${appbar(this, 'Reserved app')}
        <div class="app-body stack-body">
          <div class="stack-preview" aria-hidden="true">
            <div class="stack-slab stack-slab--3"><span>${icon('layers', 20)}</span><small>Layer 03</small></div>
            <div class="stack-slab stack-slab--2"><span>${icon('layers', 20)}</span><small>Layer 02</small></div>
            <div class="stack-slab stack-slab--1"><span>${icon('layers', 20)}</span><small>Layer 01</small></div>
          </div>
          <div class="app-card stack-info">
            <span class="stack-eyebrow">${icon('layers', 14)} Reserved</span>
            <h2>Stack Editor is waiting for a purpose</h2>
            <p>Nothing is saved or editable yet. Tell me what a “stack” means to you, and this editor will be built around it.</p>
            <ul class="stack-ideas">
              <li><strong>Widget stacks</strong><span>Group widgets and swipe through them on a face.</span></li>
              <li><strong>App decks</strong><span>Keep a small set of apps one swipe apart.</span></li>
              <li><strong>Photo stacks</strong><span>Build albums that play as a set on the Photo face.</span></li>
            </ul>
          </div>
        </div>
      </div>`;
    return { destroy() {} };
  },
};
