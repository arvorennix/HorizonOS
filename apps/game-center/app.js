import { appbar, icon } from '../shared.js';

export default {
  id: 'game-center',
  name: 'Game Center',
  blurb: 'Reserved for later',
  accent: '#ffd60a',
  mount(root) {
    root.innerHTML = `
      <div class="app-page app-page--gamecenter">
        ${appbar(this, 'Profile, friends, and trophies')}
        <div class="app-body gc-body">
          <div class="app-card gc-profile">
            <div class="gc-avatar" aria-hidden="true">${icon('gamepad', 34, 1.6)}</div>
            <div class="gc-profile__text">
              <span class="gc-eyebrow">Local player</span>
              <strong>Player One</strong>
              <small>This profile lives only on this device.</small>
            </div>
            <div class="gc-level"><strong>01</strong><small>Level</small></div>
          </div>
          <div class="gc-stats">
            <div class="app-card gc-stat"><span>${icon('star', 20)}</span><strong>—</strong><small>Achievements</small></div>
            <div class="app-card gc-stat"><span>${icon('gamepad', 20)}</span><strong>0</strong><small>Games played</small></div>
            <div class="app-card gc-stat"><span>${icon('heart', 20)}</span><strong>—</strong><small>Friends</small></div>
          </div>
          <div class="app-card gc-reserved">
            <span class="gc-reserved__icon">${icon('sparkle', 24)}</span>
            <div>
              <strong>Game Center is reserved for later</strong>
              <p>No sign-in, friends, or cloud sync exist here. When you know what it should do, I will build it. One local idea: a trophy shelf for the Games app.</p>
            </div>
          </div>
        </div>
      </div>`;
    return { destroy() {} };
  },
};
