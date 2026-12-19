import {
  appbar, icon, escapeHTML, weatherIcon, weatherCondition,
  convertTemp, aqiDescriptor, clamp,
} from '../shared.js';

/* Local, bundled sky scenes (no remote images). */
const BG = {
  'clear-day': 'assets/weather/clear-day.png',
  'clear-night': 'assets/weather/clear-night.png',
  cloudy: 'assets/weather/cloudy.png',
  rain: 'assets/weather/rain.png',
  snow: 'assets/weather/snow.png',
  storm: 'assets/weather/storm.png',
};

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

/** Map a WMO condition to a background image, particle preset and night flag. */
function sceneFor(cond, isDay) {
  const kind = cond?.kind || 'partly';
  const day = isDay !== false;
  let bg = 'clear-day';
  let weather = 'clear';
  let night = false;
  switch (kind) {
    case 'sun':
      bg = 'clear-day'; weather = 'clear';
      break;
    case 'night':
      bg = 'clear-night'; weather = 'clear';
      break;
    case 'partly':
      bg = 'clear-day'; weather = 'partly';
      break;
    case 'partly-night':
      bg = 'clear-night'; weather = 'partly';
      break;
    case 'cloud':
      bg = 'cloudy'; weather = 'cloudy'; night = !day;
      break;
    case 'fog':
      bg = 'cloudy'; weather = 'cloudy'; night = !day;
      break;
    case 'drizzle':
    case 'rain':
      bg = 'rain'; weather = 'rain'; night = !day;
      break;
    case 'sleet':
    case 'snow':
      bg = 'snow'; weather = 'snow'; night = !day;
      break;
    case 'thunder':
      bg = 'storm'; weather = 'thunder'; night = !day;
      break;
    default:
      bg = day ? 'clear-day' : 'clear-night';
      weather = 'partly';
  }
  return { bg, weather, night };
}

function clockFromIso(iso) {
  const m = /T(\d{2}):(\d{2})/.exec(String(iso || ''));
  if (!m) return '';
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h >= 12 ? 'PM' : 'AM'}`;
}

function isoMinutes(iso) {
  const m = /T(\d{2}):(\d{2})/.exec(String(iso || ''));
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return Number.isFinite(h) && Number.isFinite(min) ? h * 60 + min : null;
}

function compassName(deg) {
  const d = Number(deg);
  if (!Number.isFinite(d)) return '';
  return COMPASS[Math.round((((d % 360) + 360) % 360) / 22.5) % 16];
}

function uvInfo(uv) {
  if (uv === null || uv === undefined || !Number.isFinite(Number(uv))) return 'Not available';
  const v = Number(uv);
  if (v >= 11) return 'Extreme';
  if (v >= 8) return 'Very high';
  if (v >= 6) return 'High';
  if (v >= 3) return 'Moderate';
  if (v >= 1) return 'Low';
  return 'Minimal';
}

function uvPercent(uv) {
  if (uv === null || uv === undefined || !Number.isFinite(Number(uv))) return null;
  return clamp((Number(uv) / 11) * 100, 3, 100);
}

function durationLabel(minutes) {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/* Deterministic particle layouts so the sky feels alive without randomness. */
function particlesHTML() {
  const rainDrops = [];
  for (let i = 0; i < 36; i++) {
    const x = ((i * 17.3 + 5.7) % 104) - 2;
    const d = (0.58 + (i % 7) * 0.08).toFixed(2);
    const dl = (-(i % 13) * 0.17).toFixed(2);
    const len = 16 + (i % 6) * 7;
    const o = (0.34 + (i % 5) * 0.11).toFixed(2);
    rainDrops.push(`<i style="--x:${x.toFixed(1)}%;--d:${d}s;--dl:${dl}s;--l:calc(${len} * var(--px));--o:${o}"></i>`);
  }
  const flakes = [];
  for (let i = 0; i < 30; i++) {
    const x = ((i * 13.7 + 3.1) % 102) - 1;
    const size = (2.2 + (i % 5) * 1.1).toFixed(1);
    const d = (7 + (i % 6) * 1.6).toFixed(1);
    const dl = (-(i % 11) * 1.3).toFixed(1);
    const dx = 2 + (i % 4) * 2;
    const blur = i % 3 === 0 ? (0.5 + (i % 2) * 0.3).toFixed(1) : '0';
    const o = (0.55 + (i % 4) * 0.12).toFixed(2);
    flakes.push(`<i style="--x:${x.toFixed(1)}%;--s:calc(${size} * var(--px));--d:${d}s;--dl:${dl}s;--dx:${dx}vw;--b:calc(${blur} * var(--px));--o:${o}"></i>`);
  }
  return `
    <div class="wx-rain">${rainDrops.join('')}</div>
    <div class="wx-snow">${flakes.join('')}</div>
    <div class="wx-fog"><i></i><i></i><i></i></div>
    <div class="wx-flash"></div>`;
}

function loadingHTML() {
  return `
    <div class="wx-loading" role="status" aria-live="polite">
      <div class="wx-loading__hero">
        <span class="wx-loading__orb">${weatherIcon('partly')}</span>
        <strong>Loading forecast…</strong>
      </div>
      <div class="wx-skel wx-skel--line"></div>
      <div class="wx-skel wx-skel--card"></div>
      <div class="wx-skel-grid">
        <div class="wx-skel"></div><div class="wx-skel"></div>
        <div class="wx-skel"></div><div class="wx-skel"></div>
      </div>
    </div>`;
}

function errorHTML() {
  return `
    <div class="wx-error" role="alert">
      <span class="wx-error__icon">${icon('cloud', 34)}</span>
      <strong>Forecast unavailable</strong>
      <p>HorizonOS could not read the weather right now.</p>
      <button class="wx-retry ripple-host" type="button" data-wx-retry>${icon('refresh', 15)} Try again</button>
    </div>`;
}

export default {
  id: 'weather',
  name: 'Weather',
  blurb: 'Live conditions and forecast',
  accent: '#0a84ff',
  mount(root, ctx) {
    let unsub = null;
    let data = ctx.weather.data || null;
    let loading = !data;
    let error = false;
    let refreshing = false;
    let refreshGuard = 0;
    let destroyed = false;
    let bgKey = 'clear-day';
    let bgFront = 0;
    let bgToken = 0;
    let revealObserver = null;

    const unit = () => (ctx.state.units?.temp === 'C' ? 'C' : 'F');
    const unitBtnLabel = (u) => `°${u}`;

    root.innerHTML = `
      <div class="app-page app-page--weather wx-app" data-weather="clear" data-fog="false" data-night="false">
        <div class="wx-sky" aria-hidden="true">
          <div class="wx-bg wx-bg--a is-active"><img src="${BG['clear-day']}" alt="" decoding="async" draggable="false"></div>
          <div class="wx-bg wx-bg--b"><img alt="" decoding="async" draggable="false"></div>
          <div class="wx-fx">${particlesHTML()}</div>
          <div class="wx-scrim"></div>
        </div>
        <header class="wx-topbar">
          <div class="wx-topbar__inner">
            ${appbar(this, '', `
              <button class="wx-pill ripple-host" type="button" data-wx-unit aria-label="Switch temperature unit">°F</button>
              <button class="wx-iconbtn ripple-host" type="button" data-wx-refresh aria-label="Refresh forecast">${icon('refresh', 17)}</button>`)}
          </div>
        </header>
        <div class="wx-scroll hide-scrollbar" id="wx-scroll" tabindex="-1">
          <div class="wx-content" id="wx-content"></div>
        </div>
      </div>`;

    const page = root.querySelector('.wx-app');
    const scrollEl = root.querySelector('#wx-scroll');
    const contentEl = root.querySelector('#wx-content');
    const topbar = root.querySelector('.wx-topbar');
    const unitBtn = root.querySelector('[data-wx-unit]');
    const refreshBtn = root.querySelector('[data-wx-refresh]');
    const bgLayers = Array.from(root.querySelectorAll('.wx-bg'));

    const ioSupported = typeof IntersectionObserver === 'function';

    /* ------------------------------------------------------------ scroll */
    const onScroll = () => {
      const y = scrollEl.scrollTop || 0;
      page.style.setProperty('--wx-scroll', `${Math.min(y, 1400).toFixed(1)}px`);
      page.style.setProperty('--wx-s', Math.min(1, y / 420).toFixed(3));
      topbar.classList.toggle('is-scrolled', y > 16);
    };
    scrollEl.addEventListener('scroll', onScroll, { passive: true });

    /* -------------------------------------------------------- background */
    function applyBackground(bg) {
      if (!BG[bg] || bg === bgKey) return;
      bgKey = bg;
      const next = 1 - bgFront;
      const layer = bgLayers[next];
      const img = layer.querySelector('img');
      const token = ++bgToken;
      let swapped = false;
      const swap = () => {
        if (swapped || token !== bgToken || destroyed) return;
        swapped = true;
        bgLayers[next].classList.add('is-active');
        bgLayers[bgFront].classList.remove('is-active');
        bgFront = next;
      };
      img.onload = () => window.requestAnimationFrame(swap);
      img.onerror = () => window.requestAnimationFrame(swap);
      img.src = BG[bg];
      if (img.complete && img.naturalWidth) window.requestAnimationFrame(swap);
    }

    /* ---------------------------------------------------------- fragments */
    const hourHTML = (h, i, u) => {
      const hc = weatherCondition(h.code, h.isDay !== false);
      const precip = Math.round(Number(h.precip) || 0);
      return `
        <div class="wx-hour${i === 0 ? ' is-now' : ''}" title="${escapeHTML(hc.label)}">
          <span class="wx-hour__label">${escapeHTML(h.label || '—')}</span>
          <span class="wx-hour__icon">${weatherIcon(hc.kind)}</span>
          <strong class="wx-hour__temp">${convertTemp(h.temp, u)}°</strong>
          <span class="wx-hour__precip${precip >= 10 ? ' is-on' : ''}">${precip >= 10 ? `${icon('droplet', 9)}${precip}%` : ''}</span>
        </div>`;
    };

    function sunCardHTML(today) {
      const riseMin = isoMinutes(today?.sunrise);
      const setMin = isoMinutes(today?.sunset);
      const hasSun = riseMin !== null && setMin !== null && setMin > riseMin;
      if (!hasSun) return '';
      const now = new Date();
      const nowMin = now.getHours() * 60 + now.getMinutes();
      const prog = clamp((nowMin - riseMin) / (setMin - riseMin), 0, 1);
      const dayLen = setMin - riseMin;
      const cx = 150 - 104 * Math.cos(Math.PI * prog);
      const cy = 100 - 104 * Math.sin(Math.PI * prog);
      const dash = (100 - prog * 100).toFixed(1);
      const dotOpacity = prog > 0.002 && prog < 0.998 ? 1 : 0.35;
      return `
        <section class="wx-card wx-sun wx-reveal" style="--d:0ms" aria-label="Sunrise and sunset">
          <div class="wx-card__head">
            <span class="wx-card__title">${icon('sun', 13)} Sun &amp; daylight</span>
            <small>${prog > 0 && prog < 1 ? 'Daylight now' : prog >= 1 ? 'After sunset' : 'Before sunrise'}</small>
          </div>
          <div class="wx-sunarc-wrap">
            <svg class="wx-sunarc" viewBox="0 -8 300 122" role="img" aria-label="Sun path across the sky">
              <defs>
                <linearGradient id="wxSunGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stop-color="#ffd66b"/>
                  <stop offset="1" stop-color="#ff9a62"/>
                </linearGradient>
              </defs>
              <path class="wx-sunarc__track" d="M 46 100 A 104 104 0 0 1 254 100" pathLength="100"/>
              <path class="wx-sunarc__fill" d="M 46 100 A 104 104 0 0 1 254 100" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${dash}"/>
              <line class="wx-sunarc__horizon" x1="20" y1="100" x2="280" y2="100"/>
              <circle class="wx-sunarc__glow" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="15" style="opacity:${(dotOpacity * 0.55).toFixed(2)}"/>
              <circle class="wx-sunarc__dot" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="6.5" style="opacity:${dotOpacity}"/>
            </svg>
          </div>
          <div class="wx-sunrow">
            <div class="wx-sunrow__side">
              <span class="wx-sunrow__label">${icon('sunrise', 13)} Sunrise</span>
              <strong>${escapeHTML(clockFromIso(today.sunrise))}</strong>
            </div>
            <div class="wx-sunrow__mid">
              <span class="wx-sunrow__label">Daylight</span>
              <strong>${durationLabel(dayLen)}</strong>
            </div>
            <div class="wx-sunrow__side wx-sunrow__side--end">
              <span class="wx-sunrow__label">${icon('sunset', 13)} Sunset</span>
              <strong>${escapeHTML(clockFromIso(today.sunset))}</strong>
            </div>
          </div>
        </section>`;
    }

    function windCardHTML(cur, hasSun) {
      const speed = Math.round(Number(cur.wind) || 0);
      const gust = Math.round(Number(cur.windGust ?? cur.wind) || 0);
      const rot = (Number(cur.windDir) || 0) + 180;
      const from = compassName(cur.windDir);
      return `
        <section class="wx-card wx-windcard wx-reveal${hasSun ? '' : ' wx-windcard--wide'}" style="--d:80ms" aria-label="Wind">
          <div class="wx-card__head">
            <span class="wx-card__title">${icon('wind', 13)} Wind</span>
            <small>${gust > speed ? `Gusts ${gust} km/h` : 'Steady'}</small>
          </div>
          <div class="wx-windcard__body">
            <div class="wx-compass" aria-hidden="true">
              <span class="wx-compass__c wx-compass__c--n">N</span>
              <span class="wx-compass__c wx-compass__c--e">E</span>
              <span class="wx-compass__c wx-compass__c--s">S</span>
              <span class="wx-compass__c wx-compass__c--w">W</span>
              <span class="wx-compass__needle" style="--dir:${rot}deg">
                <svg viewBox="0 0 24 24" focusable="false" aria-hidden="true">
                  <path d="M12 2.4 17.2 19.2 12 16 6.8 19.2Z" fill="#ffd66b"/>
                  <path d="M12 2.4V16L6.8 19.2Z" fill="#ffffff" opacity="0.9"/>
                </svg>
              </span>
              <span class="wx-compass__cap"></span>
            </div>
            <div class="wx-windcard__info">
              <strong>${speed}<small>km/h</small></strong>
              <span>From ${escapeHTML(from || '—')}${Number.isFinite(Number(cur.windDir)) ? ` · ${Math.round(Number(cur.windDir))}°` : ''}</span>
              <small>${gust > speed ? `Gusts reach ${gust} km/h` : 'Light and steady breeze'}</small>
            </div>
          </div>
        </section>`;
    }

    function detailTileHTML(d, i) {
      return `
        <article class="wx-card wx-tile wx-reveal" style="--d:${(i % 4) * 65}ms">
          <span class="wx-tile__top">${icon(d.icon, 13)} ${escapeHTML(d.label)}</span>
          <strong class="wx-tile__value${d.word ? ' is-word' : ''}">${escapeHTML(d.value)}${d.unit ? `<small>${escapeHTML(d.unit)}</small>` : ''}</strong>
          <span class="wx-tile__note">${escapeHTML(d.note)}</span>
          ${d.meter !== null && d.meter !== undefined ? `<span class="wx-meter" aria-hidden="true"><i style="width:${Math.round(clamp(d.meter, 0, 100))}%"></i></span>` : ''}
        </article>`;
    }

    /* ------------------------------------------------------------- render */
    let introPlayed = false;
    function render() {
      if (destroyed) return;
      const prevTop = scrollEl.scrollTop || 0;
      if (revealObserver) { revealObserver.disconnect(); revealObserver = null; }
      contentEl.classList.remove('wx-io');

      const u = unit();
      unitBtn.textContent = unitBtnLabel(u);
      unitBtn.setAttribute('aria-label', `Temperature unit: ${u === 'F' ? 'Fahrenheit' : 'Celsius'}. Switch unit.`);

      if (!data?.current) {
        page.dataset.weather = 'clear';
        page.dataset.fog = 'false';
        page.dataset.night = 'false';
        applyBackground('clear-day');
        contentEl.innerHTML = error && !loading ? errorHTML() : loadingHTML();
        scrollEl.scrollTop = 0;
        onScroll();
        return;
      }

      const cur = data.current;
      const cond = weatherCondition(cur.code, cur.isDay);
      const sc = sceneFor(cond, cur.isDay);
      page.dataset.weather = sc.weather;
      page.dataset.fog = cond.kind === 'fog' ? 'true' : 'false';
      page.dataset.night = sc.night ? 'true' : 'false';
      applyBackground(sc.bg);

      const today = data.today || null;
      const hourly = Array.isArray(data.hourly) ? data.hourly : [];
      const daily = Array.isArray(data.daily) ? data.daily : [];
      const online = navigator.onLine !== false;
      const chip = data.live ? (online ? 'Live' : 'Cached') : 'Offline sample';
      const chipOffline = !data.live || !online;

      const temp = convertTemp(cur.temp, u);
      const feels = convertTemp(cur.apparent ?? cur.temp, u);
      const hi = today ? convertTemp(today.max, u) : null;
      const lo = today ? convertTemp(today.min, u) : null;

      /* Day list: Today + the coming days. */
      const days = [];
      if (today) {
        days.push({ label: 'Today', code: cur.code, min: today.min, max: today.max, precip: today.precip ?? 0 });
      }
      daily.forEach((d) => {
        const dt = new Date(`${d.time}T12:00:00`);
        const valid = Number.isFinite(dt.getTime());
        days.push({
          label: valid ? WEEKDAYS[dt.getDay()].slice(0, 3) : '—',
          code: d.code,
          min: d.min,
          max: d.max,
          precip: d.precip ?? 0,
        });
      });
      const shownDays = days.map((d) => ({ ...d, lo: convertTemp(d.min, u), hi: convertTemp(d.max, u) }));
      const lowAll = shownDays.length ? Math.min(...shownDays.map((d) => d.lo)) : 0;
      const highAll = shownDays.length ? Math.max(...shownDays.map((d) => d.hi)) : 1;
      const span = Math.max(1, highAll - lowAll);

      const dailyHTML = shownDays.length ? `
        <section class="wx-card wx-daily wx-anim" style="--d:320ms" aria-label="Daily forecast">
          <div class="wx-card__head">
            <span class="wx-card__title">${icon('calendar', 13)} ${shownDays.length}-day forecast</span>
            <small>Low / High</small>
          </div>
          <div class="wx-days">
            ${shownDays.map((d, i) => {
              const dc = weatherCondition(d.code, true);
              let left = clamp(((d.lo - lowAll) / span) * 100, 0, 100);
              let width = Math.max(8, ((d.hi - d.lo) / span) * 100);
              if (left + width > 100) left = 100 - width;
              const p = Math.round(Number(d.precip) || 0);
              const marker = i === 0 ? clamp(((temp - lowAll) / span) * 100, 0, 100) : null;
              return `
                <div class="wx-day">
                  <span class="wx-day__name">${escapeHTML(d.label)}</span>
                  <span class="wx-day__icon">${weatherIcon(dc.kind)}</span>
                  <span class="wx-day__precip${p < 5 ? ' is-dry' : ''}">${icon('droplet', 9)}${p}%</span>
                  <span class="wx-day__lo">${d.lo}°</span>
                  <span class="wx-range" aria-hidden="true">
                    <i style="left:${left.toFixed(1)}%;width:${width.toFixed(1)}%;--d:${i}"></i>
                    ${marker !== null ? `<b style="left:${marker.toFixed(1)}%"></b>` : ''}
                  </span>
                  <span class="wx-day__hi">${d.hi}°</span>
                </div>`;
            }).join('')}
          </div>
        </section>` : '';

      const hourlyHTML = hourly.length ? `
        <section class="wx-card wx-hourly wx-anim" style="--d:250ms" aria-label="Hourly forecast">
          <div class="wx-card__head">
            <span class="wx-card__title">${icon('clock', 13)} Hourly forecast</span>
            <small>Next ${hourly.length} hours</small>
          </div>
          <div class="wx-hours hide-scrollbar">
            ${hourly.map((h, i) => hourHTML(h, i, u)).join('')}
          </div>
        </section>` : '';

      const sunHTML = sunCardHTML(today);
      const windHTML = windCardHTML(cur, !!sunHTML);
      const duoHTML = `
        <div class="wx-duo${sunHTML ? '' : ' wx-duo--solo'}">
          ${sunHTML}
          ${windHTML}
        </div>`;

      /* Detail tiles. */
      const rain12Raw = hourly.length
        ? Math.max(...hourly.slice(0, 12).map((h) => Number(h.precip) || 0))
        : Number(today?.precip) || 0;
      const rain12 = Math.round(clamp(rain12Raw, 0, 100));
      const uvRaw = today?.uv;
      const uvVal = uvRaw === undefined || uvRaw === null || !Number.isFinite(Number(uvRaw)) ? null : Number(uvRaw);
      const aqiRaw = data.airQuality?.aqi;
      const aqiVal = aqiRaw === null || aqiRaw === undefined || !Number.isFinite(Number(aqiRaw)) ? null : Number(aqiRaw);
      const humid = Math.round(Number(cur.humidity) || 0);
      const cloud = Math.round(Number(cur.cloud) || 0);
      const pressure = Math.round(Number(cur.pressure) || 1013);
      const wetKinds = ['rain', 'drizzle', 'snow', 'sleet', 'thunder'];
      const visibility = cond.kind === 'fog' ? 'Low' : wetKinds.includes(cond.kind) ? 'Reduced' : 'Clear';

      const details = [
        {
          icon: 'thermometer', label: 'Feels like', value: `${feels}°`,
          note: feels > temp ? 'Warmer than the actual temperature' : feels < temp ? 'Cooler than the actual temperature' : 'Same as the actual temperature',
        },
        { icon: 'droplet', label: 'Humidity', value: `${humid}%`, note: 'Relative humidity', meter: humid },
        {
          icon: 'sun', label: 'UV index', value: uvVal === null ? '—' : String(Math.round(uvVal)),
          note: uvInfo(uvVal), meter: uvPercent(uvVal),
        },
        { icon: 'umbrella', label: 'Precipitation', value: `${rain12}%`, note: 'Chance in the next 12 hours', meter: rain12 },
        { icon: 'cloud', label: 'Cloud cover', value: `${cloud}%`, note: 'Sky coverage', meter: cloud },
        {
          icon: 'compass', label: 'Pressure', value: String(pressure), unit: 'hPa',
          note: pressure >= 1015 ? 'Higher than standard' : 'Lower than standard',
        },
        {
          icon: 'leaf', label: 'Air quality', value: aqiVal === null ? '—' : String(Math.round(aqiVal)),
          unit: aqiVal === null ? '' : 'AQI', note: aqiVal === null ? 'Not available' : aqiDescriptor(aqiVal),
          meter: aqiVal === null ? null : clamp((aqiVal / 300) * 100, 4, 100),
        },
        { icon: 'eye', label: 'Visibility', value: visibility, note: cond.label, word: true },
      ];

      const hiLoText = today
        ? `<span><i>H</i> ${hi}°</span><span><i>L</i> ${lo}°</span>`
        : '';
      const updated = clockFromIso(data.updatedAt);
      const foot = `${data.live ? (data.source || 'Open-Meteo') : 'Offline sample forecast'}${updated ? ` · Updated ${updated}` : ''}`;

      const heroHTML = `
        <section class="wx-hero" aria-label="Current conditions">
          <div class="wx-hero__loc wx-anim" style="--d:30ms">
            <span class="wx-hero__pin">${icon('mapPin', 12)}</span>
            <span class="wx-hero__place">${escapeHTML(data.location?.name || 'Current location')}</span>
            <span class="wx-hero__chip${chipOffline ? ' is-offline' : ''}">${escapeHTML(chip)}</span>
          </div>
          <div class="wx-hero__temp wx-anim" style="--d:90ms" role="img" aria-label="${temp} degrees ${u === 'F' ? 'Fahrenheit' : 'Celsius'}">
            <span>${temp}</span><sup>°</sup>
          </div>
          <div class="wx-hero__cond wx-anim" style="--d:160ms">
            <span class="wx-hero__wicon">${weatherIcon(cond.kind)}</span>
            <strong>${escapeHTML(cond.label)}</strong>
          </div>
          <div class="wx-hero__hilo wx-anim" style="--d:220ms">
            ${hiLoText}
            <span>Feels like ${feels}°</span>
          </div>
        </section>`;

      contentEl.innerHTML = `
        ${heroHTML}
        ${hourlyHTML}
        ${dailyHTML}
        ${duoHTML}
        <div class="wx-details" aria-label="Weather details">
          ${details.map(detailTileHTML).join('')}
        </div>
        <footer class="wx-foot"><span>${escapeHTML(foot)}</span><i></i><span>${escapeHTML(cond.label)}</span></footer>`;

      /* Restore scroll after unit toggles and refreshes. */
      scrollEl.scrollTop = Math.min(prevTop, Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight));
      onScroll();
      // Replay the entrance animation only when the app opens, not on refresh or unit changes.
      if (introPlayed) contentEl.querySelectorAll('.wx-anim').forEach((el) => el.classList.remove('wx-anim'));
      introPlayed = true;

      if (ioSupported) {
        contentEl.classList.add('wx-io');
        revealObserver = new IntersectionObserver((entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-in');
              revealObserver?.unobserve(entry.target);
            }
          });
        }, { root: scrollEl, rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
        contentEl.querySelectorAll('.wx-reveal').forEach((el) => revealObserver.observe(el));
      }
    }

    /* ------------------------------------------------------------ events */
    const endRefresh = () => {
      refreshing = false;
      window.clearTimeout(refreshGuard);
      refreshGuard = 0;
      if (destroyed) return;
      refreshBtn.disabled = false;
      refreshBtn.classList.remove('is-spinning');
      refreshBtn.removeAttribute('aria-busy');
    };

    const onClick = async (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      if (target.closest('[data-wx-unit]')) {
        ctx.host.setUnits(unit() === 'C' ? 'F' : 'C');
        return;
      }
      if (target.closest('[data-wx-refresh]')) {
        if (refreshing) return;
        refreshing = true;
        refreshBtn.disabled = true;
        refreshBtn.classList.add('is-spinning');
        refreshBtn.setAttribute('aria-busy', 'true');
        window.clearTimeout(refreshGuard);
        refreshGuard = window.setTimeout(endRefresh, 14000);
        const startedAt = performance.now();
        try {
          await ctx.weather.load({ force: true });
        } catch (_) { /* keep the current forecast on screen */ }
        const remaining = 560 - (performance.now() - startedAt);
        if (remaining > 0) await new Promise((resolve) => window.setTimeout(resolve, remaining));
        endRefresh();
        return;
      }
      if (target.closest('[data-wx-retry]')) {
        if (loading) return;
        loading = true;
        error = false;
        render();
        try {
          await ctx.weather.load({ force: true });
        } catch (_) {
          loading = false;
          error = true;
          render();
        }
      }
    };

    root.addEventListener('click', onClick);

    if (!ctx.weather.data) {
      ctx.weather.load()
        .then(() => { loading = false; })
        .catch(() => { if (!data) { loading = false; error = true; render(); } });
    }

    unsub = ctx.weather.subscribe((next) => {
      if (next) {
        data = next;
        loading = false;
        error = false;
      }
      render();
    });

    return {
      refresh: () => render(),
      destroy() {
        destroyed = true;
        bgToken += 1;
        window.clearTimeout(refreshGuard);
        if (unsub) unsub();
        if (revealObserver) revealObserver.disconnect();
        root.removeEventListener('click', onClick);
        scrollEl.removeEventListener('scroll', onScroll);
      },
    };
  },
};
