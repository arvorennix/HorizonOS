import { appbar, icon } from '../shared.js';

const TIPS = [
  { icon: 'lock', title: 'Lock a face', text: 'Tap the screen. When the Dynamic Island asks, tap the green check. After 5 idle seconds, only the lock stays in the island.' },
  { icon: 'lock', title: 'Unlock a face', text: 'Tap the screen or the island, then tap the X. Rotation starts again and the progress resets.' },
  { icon: 'sparkle', title: 'Pause for 5 seconds', text: 'Touch a face to pause rotation for 5 seconds. The progress bar holds its place, then continues.' },
  { icon: 'grid', title: 'Open the Launchpad', text: 'Grab the bottom progress dock and swipe up. Every app is there. Swipe down on the Launchpad to close it.' },
  { icon: 'layers', title: 'Switch faces', text: 'Swipe left or right on a face. Hold the bottom dock to open the face manager.' },
  { icon: 'sliders', title: 'Change a face style', text: 'In the face manager, swipe to a card and choose a style below it. Weather has Glass, Immersive, and Compact.' },
  { icon: 'edit', title: 'Reorder faces', text: 'In the face manager, press and hold a face card. The cards line up. Drag one card to its new place.' },
  { icon: 'frame', title: 'Start Picture Frame', text: 'Open the Picture Frame app and tap Start. Tap the screen, then tap the X at the top left to exit.' },
  { icon: 'home', title: 'Close any app', text: 'Swipe up from the very bottom edge of the screen. The app lifts, shrinks, and fades away.' },
  { icon: 'moon', title: 'Night mode', text: 'In a dark room, the camera dims the screen to OLED Night. Move or tap to brighten it for 10 seconds.' },
];

export default {
  id: 'tips',
  name: 'Tips',
  blurb: 'Gestures and handy tricks',
  accent: '#30d158',
  mount(root) {
    root.innerHTML = `
      <div class="app-page app-page--tips">
        ${appbar(this, 'Gestures and handy tricks')}
        <div class="app-body app-body--scroll hide-scrollbar">
          <div class="tips-grid">
            ${TIPS.map((t, i) => `
              <article class="app-card tip-card" style="--i:${i}">
                <span class="tip-card__icon">${icon(t.icon, 20)}</span>
                <div><h3>${t.title}</h3><p>${t.text}</p></div>
              </article>`).join('')}
          </div>
          <p class="tips-foot">All HorizonOS data stays on this device. Nothing is sent to an account.</p>
        </div>
      </div>`;
    return { destroy() {} };
  },
};
