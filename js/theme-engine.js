/**
 * theme-engine.js
 * HorizonOS V1 — Material 3 dynamic color generator.
 *
 * Generates tonal schemes (surface hierarchy, primary/secondary/tertiary
 * roles, containers, outlines) from curated seeds or from live Canvas
 * color extraction of the active photo. All results are written to the
 * --md-sys-color-* custom properties on <html>.
 */

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const wrapHue = (h) => ((h % 360) + 360) % 360;

/* ==========================================================================
   Curated Material You presets
   ========================================================================== */
export const THEME_PRESETS = {
  sage: {
    id: 'sage',
    name: 'Sage & Moss',
    short: 'Sage',
    desc: 'Earthy green & olive',
    seeds: {
      primaryHue: 128, secondaryHue: 100, tertiaryHue: 72, neutralHue: 122,
      primaryChroma: 42, secondaryChroma: 26, tertiaryChroma: 34, neutralChroma: 13,
    },
  },
  terracotta: {
    id: 'terracotta',
    name: 'Warm Terracotta',
    short: 'Terracotta',
    desc: 'Clay, peach & espresso',
    seeds: {
      primaryHue: 21, secondaryHue: 36, tertiaryHue: 66, neutralHue: 28,
      primaryChroma: 58, secondaryChroma: 32, tertiaryChroma: 38, neutralChroma: 15,
    },
  },
  rose: {
    id: 'rose',
    name: 'Rose Quartz',
    short: 'Rose',
    desc: 'Soft blush & warm plum',
    seeds: {
      primaryHue: 348, secondaryHue: 326, tertiaryHue: 22, neutralHue: 350,
      primaryChroma: 56, secondaryChroma: 32, tertiaryChroma: 36, neutralChroma: 13,
    },
  },
  sunset: {
    id: 'sunset',
    name: 'Sunset Coral',
    short: 'Sunset',
    desc: 'Coral, apricot & dusk',
    seeds: {
      primaryHue: 12, secondaryHue: 340, tertiaryHue: 44, neutralHue: 20,
      primaryChroma: 64, secondaryChroma: 36, tertiaryChroma: 42, neutralChroma: 14,
    },
  },
  amber: {
    id: 'amber',
    name: 'Golden Hour',
    short: 'Amber',
    desc: 'Honey, wheat & umber',
    seeds: {
      primaryHue: 40, secondaryHue: 62, tertiaryHue: 24, neutralHue: 48,
      primaryChroma: 58, secondaryChroma: 32, tertiaryChroma: 38, neutralChroma: 14,
    },
  },
  ocean: {
    id: 'ocean',
    name: 'Pixel Ocean',
    short: 'Ocean',
    desc: 'Deep slate & sky cyan',
    seeds: {
      primaryHue: 208, secondaryHue: 230, tertiaryHue: 190, neutralHue: 220,
      primaryChroma: 60, secondaryChroma: 34, tertiaryChroma: 42, neutralChroma: 14,
    },
  },
  teal: {
    id: 'teal',
    name: 'Sea Glass',
    short: 'Teal',
    desc: 'Cool teal & seafoam',
    seeds: {
      primaryHue: 176, secondaryHue: 194, tertiaryHue: 148, neutralHue: 188,
      primaryChroma: 48, secondaryChroma: 28, tertiaryChroma: 34, neutralChroma: 12,
    },
  },
  forest: {
    id: 'forest',
    name: 'Pine & Fern',
    short: 'Forest',
    desc: 'Deep pine & fresh fern',
    seeds: {
      primaryHue: 152, secondaryHue: 132, tertiaryHue: 92, neutralHue: 148,
      primaryChroma: 44, secondaryChroma: 26, tertiaryChroma: 32, neutralChroma: 12,
    },
  },
  indigo: {
    id: 'indigo',
    name: 'Midnight Indigo',
    short: 'Indigo',
    desc: 'Ink blue & periwinkle',
    seeds: {
      primaryHue: 238, secondaryHue: 260, tertiaryHue: 206, neutralHue: 246,
      primaryChroma: 56, secondaryChroma: 32, tertiaryChroma: 38, neutralChroma: 14,
    },
  },
  lavender: {
    id: 'lavender',
    name: 'Digital Lavender',
    short: 'Lavender',
    desc: 'Muted violet & soft lilac',
    seeds: {
      primaryHue: 278, secondaryHue: 304, tertiaryHue: 334, neutralHue: 284,
      primaryChroma: 46, secondaryChroma: 30, tertiaryChroma: 38, neutralChroma: 14,
    },
  },
  berry: {
    id: 'berry',
    name: 'Mulberry',
    short: 'Berry',
    desc: 'Juicy berry & orchid',
    seeds: {
      primaryHue: 318, secondaryHue: 292, tertiaryHue: 344, neutralHue: 316,
      primaryChroma: 54, secondaryChroma: 30, tertiaryChroma: 36, neutralChroma: 14,
    },
  },
  sand: {
    id: 'sand',
    name: 'Dune Sand',
    short: 'Sand',
    desc: 'Warm stone & desert clay',
    seeds: {
      primaryHue: 34, secondaryHue: 58, tertiaryHue: 88, neutralHue: 42,
      primaryChroma: 38, secondaryChroma: 22, tertiaryChroma: 28, neutralChroma: 11,
    },
  },
  slate: {
    id: 'slate',
    name: 'Graphite Sky',
    short: 'Slate',
    desc: 'Quiet graphite & fog blue',
    seeds: {
      primaryHue: 214, secondaryHue: 208, tertiaryHue: 192, neutralHue: 220,
      primaryChroma: 26, secondaryChroma: 16, tertiaryChroma: 22, neutralChroma: 8,
    },
  },
  oled: {
    id: 'oled',
    name: 'OLED Night Dim',
    short: 'OLED',
    desc: 'Ultra-low warm charcoal & amber',
    seeds: null,
    forcedDark: true,
  },
};

export const PRESET_ORDER = ['sage', 'terracotta', 'rose', 'sunset', 'amber', 'ocean', 'teal', 'forest', 'indigo', 'lavender', 'berry', 'sand', 'slate', 'oled'];

/* Fixed ultra-low-luminance warm scheme for bedside OLED dimming. */
const OLED_TOKENS = {
  'md-sys-color-background': '#000000',
  'md-sys-color-on-background': '#eedcc6',
  'md-sys-color-surface': '#000000',
  'md-sys-color-on-surface': '#f2e2cd',
  'md-sys-color-surface-variant': '#2a2118',
  'md-sys-color-on-surface-variant': '#c9b59b',
  'md-sys-color-surface-dim': '#000000',
  'md-sys-color-surface-bright': '#221b13',
  'md-sys-color-surface-container-lowest': '#030201',
  'md-sys-color-surface-container-low': '#080604',
  'md-sys-color-surface-container': '#0d0a07',
  'md-sys-color-surface-container-high': '#15110c',
  'md-sys-color-surface-container-highest': '#1e1811',
  'md-sys-color-surface-tint': '#ffb86b',
  'md-sys-color-inverse-surface': '#f2e2cd',
  'md-sys-color-inverse-on-surface': '#1e1811',
  'md-sys-color-inverse-primary': '#8a5a1f',
  'md-sys-color-primary': '#ffb86b',
  'md-sys-color-on-primary': '#2b1904',
  'md-sys-color-primary-container': '#3a260b',
  'md-sys-color-on-primary-container': '#ffdcb3',
  'md-sys-color-secondary': '#dfc3a0',
  'md-sys-color-on-secondary': '#2c1e0d',
  'md-sys-color-secondary-container': '#342513',
  'md-sys-color-on-secondary-container': '#f6dfc1',
  'md-sys-color-tertiary': '#e9c56c',
  'md-sys-color-on-tertiary': '#261c00',
  'md-sys-color-tertiary-container': '#342909',
  'md-sys-color-on-tertiary-container': '#ffe08d',
  'md-sys-color-error': '#ffb4a1',
  'md-sys-color-on-error': '#561f10',
  'md-sys-color-error-container': '#73331f',
  'md-sys-color-on-error-container': '#ffdad1',
  'md-sys-color-outline': '#97846e',
  'md-sys-color-outline-variant': '#3d3023',
  'md-sys-color-scrim': '#000000',
  'md-sys-color-shadow': '#000000',
};

/* ==========================================================================
   Tonal helpers
   ========================================================================== */
function hsl(h, s, l) {
  return `hsl(${Math.round(wrapHue(h))} ${clamp(s, 0, 100).toFixed(1)}% ${clamp(l, 0, 100).toFixed(1)}%)`;
}

function hslToHex(h, s, l) {
  const H = wrapHue(h) / 360;
  const S = clamp(s, 0, 100) / 100;
  const L = clamp(l, 0, 100) / 100;
  if (S === 0) {
    const v = Math.round(L * 255);
    return `#${v.toString(16).padStart(2, '0').repeat(3)}`;
  }
  const q = L < 0.5 ? L * (1 + S) : L + S - L * S;
  const p = 2 * L - q;
  const hue2rgb = (t) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const toHex = (v) => Math.round(v * 255).toString(16).padStart(2, '0');
  return `#${toHex(hue2rgb(H + 1 / 3))}${toHex(hue2rgb(H))}${toHex(hue2rgb(H - 1 / 3))}`;
}

function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s, l };
}

function accentTone(hue, chroma, tone, scheme) {
  const high = tone > 82;
  const low = tone < 22;
  const sat = chroma * (scheme === 'light' ? (high ? 0.92 : 0.9) : (high ? 0.86 : 0.96)) * (low ? 0.82 : 1);
  return hsl(hue, sat, tone);
}

function neutralTone(hue, chroma, tone, scheme) {
  const extreme = tone > 88 || tone < 22;
  const sat = chroma * (scheme === 'light' ? 0.72 : 0.8) * (extreme ? 0.85 : 1);
  return hsl(hue, clamp(sat, 0, 22), tone);
}

/**
 * Build a complete M3 role map from seed hues/chromas.
 * Tones follow the Material 3 dark and light surface hierarchy.
 */
export function buildScheme(seeds, scheme = 'dark') {
  const light = scheme === 'light';
  const P = seeds.primaryHue;
  const S = seeds.secondaryHue;
  const T = seeds.tertiaryHue;
  const N = seeds.neutralHue;
  const nC = seeds.neutralChroma;
  const pC = seeds.primaryChroma;
  const sC = seeds.secondaryChroma;
  const tC = seeds.tertiaryChroma;

  const surf = light
    ? { bg: 97.5, lowest: 100, low: 96, container: 94, high: 91.5, highest: 89, dim: 88, bright: 99 }
    : { bg: 6.5, lowest: 3.5, low: 8.5, container: 11.5, high: 15.5, highest: 20, dim: 4.5, bright: 28 };

  const onSurface = neutralTone(N, nC * 0.62, light ? 10 : 92, scheme);
  const onSurfaceVariant = neutralTone(N, nC * 0.7, light ? 31 : 80, scheme);
  const outline = neutralTone(N, nC * 0.9, light ? 49 : 60, scheme);
  const outlineVariant = neutralTone(N, nC * 0.8, light ? 80 : 30, scheme);

  return {
    'md-sys-color-background': neutralTone(N, nC, surf.bg, scheme),
    'md-sys-color-on-background': onSurface,
    'md-sys-color-surface': neutralTone(N, nC, surf.bg, scheme),
    'md-sys-color-on-surface': onSurface,
    'md-sys-color-surface-variant': neutralTone(N, nC * 1.15, light ? 86 : 30, scheme),
    'md-sys-color-on-surface-variant': onSurfaceVariant,
    'md-sys-color-surface-dim': neutralTone(N, nC, surf.dim, scheme),
    'md-sys-color-surface-bright': neutralTone(N, nC, surf.bright, scheme),
    'md-sys-color-surface-container-lowest': neutralTone(N, nC, surf.lowest, scheme),
    'md-sys-color-surface-container-low': neutralTone(N, nC, surf.low, scheme),
    'md-sys-color-surface-container': neutralTone(N, nC, surf.container, scheme),
    'md-sys-color-surface-container-high': neutralTone(N, nC, surf.high, scheme),
    'md-sys-color-surface-container-highest': neutralTone(N, nC, surf.highest, scheme),
    'md-sys-color-surface-tint': accentTone(P, pC, light ? 40 : 80, scheme),
    'md-sys-color-inverse-surface': neutralTone(N, nC * 0.7, light ? 20 : 90, scheme),
    'md-sys-color-inverse-on-surface': neutralTone(N, nC * 0.7, light ? 94 : 14, scheme),
    'md-sys-color-inverse-primary': accentTone(P, pC, light ? 80 : 40, scheme),

    'md-sys-color-primary': accentTone(P, pC, light ? 40 : 80, scheme),
    'md-sys-color-on-primary': accentTone(P, pC * 0.7, light ? 100 : 20, scheme),
    'md-sys-color-primary-container': accentTone(P, pC, light ? 90 : 32, scheme),
    'md-sys-color-on-primary-container': accentTone(P, pC * 0.86, light ? 14 : 90, scheme),

    'md-sys-color-secondary': accentTone(S, sC, light ? 40 : 80, scheme),
    'md-sys-color-on-secondary': accentTone(S, sC * 0.7, light ? 100 : 20, scheme),
    'md-sys-color-secondary-container': accentTone(S, sC, light ? 90 : 30, scheme),
    'md-sys-color-on-secondary-container': accentTone(S, sC * 0.86, light ? 14 : 90, scheme),

    'md-sys-color-tertiary': accentTone(T, tC, light ? 40 : 80, scheme),
    'md-sys-color-on-tertiary': accentTone(T, tC * 0.7, light ? 100 : 20, scheme),
    'md-sys-color-tertiary-container': accentTone(T, tC, light ? 90 : 30, scheme),
    'md-sys-color-on-tertiary-container': accentTone(T, tC * 0.86, light ? 14 : 90, scheme),

    'md-sys-color-error': accentTone(25, 62, light ? 40 : 80, scheme),
    'md-sys-color-on-error': accentTone(25, 48, light ? 100 : 20, scheme),
    'md-sys-color-error-container': accentTone(25, 62, light ? 90 : 30, scheme),
    'md-sys-color-on-error-container': accentTone(25, 52, light ? 12 : 90, scheme),

    'md-sys-color-outline': outline,
    'md-sys-color-outline-variant': outlineVariant,
    'md-sys-color-scrim': '#000000',
    'md-sys-color-shadow': '#000000',
  };
}

/* ==========================================================================
   Live Canvas photo color extraction
   ========================================================================== */
function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!/^(data:|blob:)/.test(url)) img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image failed to load'));
    img.src = url;
  });
}

/**
 * Sample dominant vibrant and muted clusters from an image.
 * Returns a seed set { primaryHue, secondaryHue, tertiaryHue, ... }.
 */
export async function extractSeedsFromImage(url) {
  const img = await loadImage(url);
  const SIZE = 72;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  // Center-crop to a square, mirroring object-fit: cover.
  const sw = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height) || SIZE;
  const sx = ((img.naturalWidth || img.width) - sw) / 2;
  const sy = ((img.naturalHeight || img.height) - sw) / 2;
  ctx.drawImage(img, sx, sy, sw, sw, 0, 0, SIZE, SIZE);
  const { data } = ctx.getImageData(0, 0, SIZE, SIZE);

  const BINS = 24;
  const bins = new Float32Array(BINS);
  let total = 0;
  let vibrantWeight = 0;
  let vibrantSat = 0;
  let mutedWeight = 0;
  let mutedSat = 0;

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 140) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const { h, s, l } = rgbToHsl(r, g, b);
    if (l < 0.09 || l > 0.95) continue;
    if (s < 0.1) continue;
    const weight = (0.22 + s) * (0.35 + Math.min(l, 0.75));
    const bin = Math.floor(h / (360 / BINS)) % BINS;
    bins[bin] += weight;
    total += weight;
    if (s > 0.24) {
      vibrantWeight += weight;
      vibrantSat += s * weight;
    } else {
      mutedWeight += weight;
      mutedSat += s * weight;
    }
  }
  if (total < 0.5) return null;

  const smoothed = Array.from(bins, (value, i) => (
    value + bins[(i + BINS - 1) % BINS] * 0.55 + bins[(i + 1) % BINS] * 0.55
  ));
  const angleDistance = (a, b) => {
    const d = Math.abs(a - b) % 360;
    return d > 180 ? 360 - d : d;
  };
  const binHue = (i) => (i + 0.5) * (360 / BINS);

  let primaryBin = 0;
  for (let i = 1; i < BINS; i++) {
    if (smoothed[i] > smoothed[primaryBin]) primaryBin = i;
  }
  // Circular weighted average around the primary cluster.
  let sinSum = 0;
  let cosSum = 0;
  for (let offset = -2; offset <= 2; offset++) {
    const idx = (primaryBin + offset + BINS) % BINS;
    const w = bins[idx] * (offset === 0 ? 1 : Math.abs(offset) === 1 ? 0.6 : 0.25);
    const rad = (binHue(idx) * Math.PI) / 180;
    sinSum += Math.sin(rad) * w;
    cosSum += Math.cos(rad) * w;
  }
  const primaryHue = wrapHue((Math.atan2(sinSum, cosSum) * 180) / Math.PI);

  // Secondary: strongest cluster at least 35 degrees away from primary.
  let secondaryHue = wrapHue(primaryHue + 42);
  let bestSecondaryScore = 0;
  for (let i = 0; i < BINS; i++) {
    const dist = angleDistance(binHue(i), primaryHue);
    if (dist < 32) continue;
    const score = smoothed[i] * (0.7 + Math.min(dist, 120) / 260);
    if (score > bestSecondaryScore) {
      bestSecondaryScore = score;
      secondaryHue = binHue(i);
    }
  }

  // Tertiary: a distinct third cluster, or a harmonious split-complement.
  let tertiaryHue = wrapHue(primaryHue + 148);
  let bestTertiaryScore = 0;
  for (let i = 0; i < BINS; i++) {
    const hue = binHue(i);
    if (angleDistance(hue, primaryHue) < 55) continue;
    if (angleDistance(hue, secondaryHue) < 34) continue;
    if (smoothed[i] > bestTertiaryScore) {
      bestTertiaryScore = smoothed[i];
      tertiaryHue = hue;
    }
  }
  if (bestTertiaryScore < smoothed[primaryBin] * 0.16) {
    tertiaryHue = wrapHue(secondaryHue + 54);
  }

  const avgVibrant = vibrantWeight > 0 ? vibrantSat / vibrantWeight : 0.42;
  const avgMuted = mutedWeight > 0 ? mutedSat / mutedWeight : 0.2;
  const primaryChroma = clamp(34 + avgVibrant * 44 + avgMuted * 10, 36, 66);

  return {
    primaryHue,
    secondaryHue,
    tertiaryHue,
    neutralHue: primaryHue,
    primaryChroma,
    secondaryChroma: primaryChroma * 0.62,
    tertiaryChroma: primaryChroma * 0.82,
    neutralChroma: 14,
  };
}

/* ==========================================================================
   ThemeEngine
   ========================================================================== */
export class ThemeEngine {
  constructor(root = document.documentElement) {
    this.root = root;
    this.meta = document.querySelector('meta[name="theme-color"]');
    this.seedCache = new Map();
    this.token = 0;
    this.current = null;
  }

  _apply(tokens, meta) {
    for (const [key, value] of Object.entries(tokens)) {
      this.root.style.setProperty(`--${key}`, value);
    }
    this.root.dataset.scheme = meta.scheme;
    this.root.dataset.theme = meta.preset;
    this.root.dataset.nightDim = meta.nightDim ? 'true' : 'false';
    if (this.meta) this.meta.setAttribute('content', tokens['md-sys-color-background'] || '#000000');
    this.current = { ...meta, tokens };
  }

  applyPreset(id, scheme = 'dark') {
    this.token += 1;
    const preset = THEME_PRESETS[id] || THEME_PRESETS.sage;
    const effScheme = preset.forcedDark ? 'dark' : (scheme === 'light' ? 'light' : 'dark');
    const tokens = preset.forcedDark ? { ...OLED_TOKENS } : buildScheme(preset.seeds, effScheme);
    this._apply(tokens, {
      preset: preset.id,
      scheme: effScheme,
      nightDim: !!preset.forcedDark,
      mode: 'preset',
    });
    return tokens;
  }

  async applyFromImage(url, { preset = 'sage', scheme = 'dark' } = {}) {
    if (!url) {
      this.applyPreset(preset, scheme);
      return null;
    }
    const token = this.token + 1;
    this.token = token;
    const effScheme = scheme === 'light' ? 'light' : 'dark';
    let seeds = this.seedCache.get(url);
    if (seeds === undefined) {
      try {
        seeds = await extractSeedsFromImage(url);
      } catch (err) {
        console.warn('[theme] Extraction skipped', err);
        seeds = null;
      }
      this.seedCache.set(url, seeds);
    }
    if (token !== this.token) return null;
    if (!seeds) {
      this.applyPreset(preset, effScheme);
      return null;
    }
    const tokens = buildScheme(seeds, effScheme);
    this._apply(tokens, {
      preset,
      scheme: effScheme,
      nightDim: false,
      mode: 'photo',
      source: url,
    });
    return seeds;
  }

  getPresetPreview(id, scheme = 'dark', nightDim = false) {
    const preset = THEME_PRESETS[id] || THEME_PRESETS.sage;
    const effScheme = preset.forcedDark || nightDim ? 'dark' : (scheme === 'light' ? 'light' : 'dark');
    const tokens = preset.forcedDark ? OLED_TOKENS : buildScheme(preset.seeds, effScheme);
    return [
      tokens['md-sys-color-primary'],
      tokens['md-sys-color-primary-container'],
      tokens['md-sys-color-secondary-container'],
      tokens['md-sys-color-tertiary-container'],
    ];
  }
}

export { hslToHex };
