import {
  appbar, icon, escapeHTML, weatherIcon, weatherCondition, weatherSceneFor, weatherSceneHTML,
  convertTemp, tempUnitLabel, aqiDescriptor, deg, windArrow, pad2,
} from '../shared.js';

function clockFromIso(iso) {
  const m = /T(\d{2}):(\d{2})/.exec(iso || '');
  if (!m) return '--';
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h >= 12 ? 'PM' : 'AM'}`;
}

export default {
  id: 'weather',
  name: 'Weather',
  blurb: 'Real-time conditions and forecast',
  accent: '#0a84ff',
  mount(root, ctx) {
    let unsub = null;
    let data = ctx.weather.data || null;
    let scene = 'partly-day';
    let scrollTop = 0;

    const unit = () => (ctx.state.units?.temp === 'C' ? 'C' : 'F');

    const contentHTML = () => {
      const u = unit();
      if (!data?.current) {
        return `
          <div class="app-body wapp-body hide-scrollbar">
            <div class="app-card wapp-loading">
              <span class="wapp-loading__icon">${icon('cloud', 34)}</span>
              <strong>Loading your forecast…</strong>
              <p>HorizonOS asks for your location, then reads live data from Open-Meteo. If that fails, the last saved forecast is used.</p>
            </div>
          </div>`;
      }
      const cur = data.current;
      const cond = weatherCondition(cur.code, cur.isDay);
      const today = data.today;
      const hourly = data.hourly || [];
      const daily = data.daily || [];
      const online = navigator.onLine !== false;
      const aqi = data.airQuality?.aqi;
      const rainChance = hourly.length ? Math.max(...hourly.slice(0, 12).map((h) => Number(h.precip) || 0)) : 0;
      const lows = daily.length ? Math.min(...daily.map((d) => convertTemp(d.min, u))) : 0;
      const highs = daily.length ? Math.max(...daily.map((d) => convertTemp(d.max, u))) : 1;
      const span = Math.max(1, highs - lows);
      const temp = convertTemp(cur.temp, u);
      const hi = today ? convertTemp(today.max, u) : null;
      const lo = today ? convertTemp(today.min, u) : null;
      const feels = convertTemp(cur.apparent, u);

      const details = [
        { icon: 'thermometer', label: 'Feels like', value: `${feels}°`, note: feels > temp ? 'Warmer than actual' : feels < temp ? 'Cooler than actual' : 'Same as actual' },
        { icon: 'droplet', label: 'Humidity', value: `${Math.round(cur.humidity)}%`, note: 'Relative humidity' },
        { icon: 'wind', label: 'Wind', value: `${Math.round(cur.wind)} km/h`, note: `${windArrow(cur.windDir)} ${cur.windGust ? `Gusts ${Math.round(cur.windGust)}` : 'Steady'}` },
        { icon: 'umbrella', label: 'Rain chance', value: `${Math.round(rainChance)}%`, note: 'Next 12 hours' },
        { icon: 'sun', label: 'UV index', value: today?.uv !== undefined ? String(today.uv) : '—', note: (today?.uv >= 6 ? 'High' : today?.uv >= 3 ? 'Moderate' : 'Low') },
        { icon: 'sunrise', label: 'Sunrise', value: today?.sunrise ? clockFromIso(today.sunrise) : '—', note: 'Local time' },
        { icon: 'sunset', label: 'Sunset', value: today?.sunset ? clockFromIso(today.sunset) : '—', note: 'Local time' },
        { icon: 'compass', label: 'Pressure', value: cur.pressure ? `${Math.round(cur.pressure)} hPa` : '—', note: cur.pressure >= 1015 ? 'Steady or high' : 'Low' },
        { icon: 'cloud', label: 'Cloud cover', value: cur.cloud !== undefined ? `${Math.round(cur.cloud)}%` : '—', note: 'Sky coverage' },
        { icon: 'leaf', label: 'Air quality', value: aqi === null || aqi === undefined ? '—' : `${Math.round(aqi)} AQI`, note: aqi === null || aqi === undefined ? 'Not available' : aqiDescriptor(aqi) },
        { icon: 'droplet', label: 'Precipitation', value: `${Number(cur.precip || 0).toFixed(1)} mm`, note: 'Current amount' },
        { icon: 'eye', label: 'Visibility', value: ['fog'].includes(cond.kind) ? 'Low' : 'Clear', note: cond.label },
      ];

      return `
        <div class="app-body wapp-body hide-scrollbar">
          <section class="wapp-hero">
            <div class="wapp-hero__place">
              <span class="wapp-pin">${icon('mapPin', 14)}</span>
              <strong>${escapeHTML(data.location?.name || 'Current location')}</strong>
              <span class="wapp-chip${!data.live || !online ? ' is-offline' : ''}">${escapeHTML(data.live ? (online ? 'Live' : 'Cached') : 'Offline sample')}</span>
            </div>
            <div class="wapp-hero__main">
              <div class="wapp-hero__icon">${weatherIcon(cond.kind)}</div>
              <div class="wapp-hero__temp"><span>${temp}</span><small>${tempUnitLabel(u)}</small></div>
              <div class="wapp-hero__text">
                <strong>${escapeHTML(cond.label)}</strong>
                <span>${today ? `H ${hi}°  L ${lo}°` : ''} · Feels like ${feels}°</span>
                <small>${data.live ? 'Open-Meteo · Updates every 15 minutes' : 'Offline sample forecast · connect for live weather'}</small>
              </div>
            </div>
          </section>

          <div class="wapp-columns">
            <section class="app-card wapp-card wapp-hourly">
              <div class="wapp-card__head"><span class="app-eyebrow">${icon('clock', 13)} Hourly forecast</span><small>Next 24 hours</small></div>
              <div class="wapp-hours hide-scrollbar">
                ${hourly.map((h, i) => {
                  const hc = weatherCondition(h.code, h.isDay !== false);
                  return `<div class="wapp-hour${i === 0 ? ' is-now' : ''}" title="${escapeHTML(hc.label)}">
                    <span>${escapeHTML(h.label)}</span>
                    ${weatherIcon(hc.kind, 'wicon')}
                    <strong>${convertTemp(h.temp, u)}°</strong>
                    <small>${h.precip > 0 ? `${Math.round(h.precip)}%` : '&nbsp;'}</small>
                  </div>`;
                }).join('')}
              </div>
            </section>

            <section class="app-card wapp-card wapp-daily">
              <div class="wapp-card__head"><span class="app-eyebrow">${icon('calendar', 13)} 5-day forecast</span><small>Low / High</small></div>
              <div class="wapp-days">
                ${daily.map((d, i) => {
                  const dc = weatherCondition(d.code, true);
                  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
                  const dt = new Date(`${d.time}T12:00:00`);
                  const dl = convertTemp(d.min, u);
                  const dh = convertTemp(d.max, u);
                  const left = Math.max(0, Math.min(94, ((dl - lows) / span) * 100));
                  const width = Math.max(7, Math.min(100 - left, ((dh - dl) / span) * 100));
                  return `<div class="wapp-day${i === 0 ? ' is-first' : ''}">
                    <span class="wapp-day__name">${Number.isFinite(dt.getTime()) ? names[dt.getDay()] : '—'}</span>
                    ${weatherIcon(dc.kind, 'wicon')}
                    <small>${Math.round(d.precip || 0)}%</small>
                    <span class="wapp-day__lo">${dl}°</span>
                    <span class="wapp-range"><i style="left:${left.toFixed(1)}%;width:${width.toFixed(1)}%"></i></span>
                    <span class="wapp-day__hi">${dh}°</span>
                  </div>`;
                }).join('')}
              </div>
            </section>
          </div>

          <section class="wapp-details">
            ${details.map((d) => `
              <div class="app-card wapp-detail">
                <span class="wapp-detail__top">${icon(d.icon, 14)} ${escapeHTML(d.label)}</span>
                <strong>${escapeHTML(d.value)}</strong>
                <small>${escapeHTML(d.note)}</small>
              </div>`).join('')}
          </section>
        </div>`;
    };

    const render = () => {
      const u = unit();
      const cur = data?.current;
      const cond = cur ? weatherCondition(cur.code, cur.isDay) : null;
      scene = cur ? weatherSceneFor(cond, cur.isDay) : scene;
      const body = root.querySelector('.wapp-body');
      if (body) scrollTop = body.scrollTop;
      root.innerHTML = `
        <div class="app-page app-page--weather">
          <div class="wapp-scene" id="wapp-scene" data-scene="${scene}">${weatherSceneHTML()}</div>
          <div class="wapp-layer">
            ${appbar(this, 'Live conditions and forecast', `
              <button class="app-btn app-btn--glass ripple-host" type="button" data-wapp-unit aria-label="Switch temperature unit">${u === 'C' ? '°F' : '°C'}</button>
              <button class="app-iconbtn app-iconbtn--glass ripple-host" type="button" data-wapp-refresh aria-label="Refresh weather">${icon('refresh', 17)}</button>`)}
            ${contentHTML()}
          </div>
        </div>`;
      const sceneEl = root.querySelector('#wapp-scene .weather-scene');
      if (sceneEl) sceneEl.dataset.scene = scene;
      const newBody = root.querySelector('.wapp-body');
      if (newBody) newBody.scrollTop = scrollTop;
    };

    const onClick = async (event) => {
      if (event.target.closest('[data-wapp-unit]')) {
        ctx.host.setUnits(unit() === 'C' ? 'F' : 'C');
        render();
      } else if (event.target.closest('[data-wapp-refresh]')) {
        try { await ctx.weather.load({ force: true }); } catch (_) { /* keep old */ }
        render();
      }
    };

    root.addEventListener('click', onClick);
    unsub = ctx.weather.subscribe((next) => { data = next; render(); });
    render();
    if (!data) ctx.weather.load().catch(() => {});
    return {
      refresh: () => render(),
      destroy() {
        if (unsub) unsub();
        root.removeEventListener('click', onClick);
      },
    };
  },
};
