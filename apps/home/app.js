import { appbar, icon } from '../shared.js';

export default {
  id: 'home',
  name: 'Home',
  blurb: 'Not available yet',
  accent: '#64d2ff',
  mount(root) {
    root.innerHTML = `
      <div class="app-page app-page--home">
        ${appbar(this, 'Smart home hub')}
        <div class="app-body app-body--center">
          <div class="app-card home-app-card">
            <span class="home-app-card__icon">${icon('home', 40, 1.6)}</span>
            <div>
              <h2>Home is not available to HorizonOS yet</h2>
              <p>Control of lights, climate, and other devices will live here in a future update. Nothing on this device is connected to a home hub.</p>
            </div>
          </div>
        </div>
      </div>`;
    return { destroy() {} };
  },
};
