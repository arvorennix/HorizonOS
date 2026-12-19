export default {
  id: 'app-store',
  name: 'App Store',
  blurb: 'Not available yet',
  accent: '#0a84ff',
  stickySplash: true,
  splashNote: 'Not available yet · Swipe up from the bottom to close',
  mount(root) {
    root.innerHTML = '<div class="app-blank" aria-hidden="true"></div>';
    return { destroy() {} };
  },
};
