import { appbar, icon, escapeHTML, timeAgo } from '../shared.js';

export default {
  id: 'news',
  name: 'News',
  blurb: 'Today’s top stories',
  accent: '#ff6961',
  mount(root, ctx) {
    let active = 0;
    let stories = [];
    let unsub = null;
    let refreshing = false;

    const render = () => {
      const data = ctx.news.data;
      stories = (data?.items || []).slice(0, 8);
      if (active >= stories.length) active = 0;
      const online = navigator.onLine !== false;
      const sourceLabel = data ? (data.live ? `${data.source || 'Live news'} · ${online ? 'Live' : 'Cached'}` : 'Offline sample') : 'Loading…';
      const offline = !data || !data.live || !online;
      const featured = stories[active] || null;
      const rows = stories.filter((_, i) => i !== active).slice(0, 6);

      root.innerHTML = `
        <div class="app-page app-page--news">
          ${appbar(this, 'Live headlines, saved locally for offline reading', `
            <span class="newsapp-chip${offline ? ' is-offline' : ''}">${escapeHTML(sourceLabel)}</span>
            <button class="app-iconbtn ripple-host${refreshing ? ' is-spinning' : ''}" type="button" data-news-refresh aria-label="Refresh news">${icon('refresh', 17)}</button>`)}
          <div class="app-body newsapp-body">
            ${featured ? `
              <article class="app-card newsapp-hero" style="--nh:${(active * 57 + 200) % 360}">
                <div class="newsapp-hero__media">
                  ${featured.image ? `<img src="${escapeHTML(featured.image)}" alt="" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}
                  <span class="newsapp-hero__fallback">${icon('news', 44, 1.4)}</span>
                </div>
                <div class="newsapp-hero__body">
                  <div class="newsapp-hero__chips">
                    <span class="app-chip app-chip--accent">${escapeHTML(featured.source || 'News')}</span>
                    <span class="app-chip">${escapeHTML(featured.category || 'Top stories')}</span>
                    <span class="app-chip">${escapeHTML(timeAgo(featured.publishedAt))}</span>
                  </div>
                  <h2>${escapeHTML(featured.title)}</h2>
                  <p>${escapeHTML(featured.summary || 'Open the story to read the full report from the source.')}</p>
                  <div class="newsapp-hero__foot">
                    <span class="newsapp-dots">${stories.map((_, i) => `<i class="${i === active ? 'is-on' : ''}"></i>`).join('')}</span>
                    ${featured.link ? `<a class="app-btn app-btn--filled ripple-host" href="${escapeHTML(featured.link)}" target="_blank" rel="noopener noreferrer">Read story ${icon('link', 14)}</a>` : `<span class="app-chip">Offline sample</span>`}
                  </div>
                </div>
              </article>
              <div class="newsapp-list hide-scrollbar">
                ${rows.map((it) => {
                  const idx = stories.indexOf(it);
                  return `
                    <button class="app-card newsapp-row ripple-host" type="button" data-news-idx="${idx}">
                      <span class="newsapp-row__num">${String(idx + 1).padStart(2, '0')}</span>
                      <span class="newsapp-row__text"><strong>${escapeHTML(it.title)}</strong><small>${escapeHTML(it.source || 'News')} · ${escapeHTML(timeAgo(it.publishedAt))}</small></span>
                      <span class="newsapp-row__arrow">${icon('chevronRight', 15)}</span>
                    </button>`;
                }).join('')}
              </div>` : `
              <div class="app-card app-empty newsapp-loading">
                <span class="app-empty__icon">${icon('news', 28)}</span>
                <strong>Loading today’s headlines…</strong>
                <p>Stories load from BBC News, with a second source if needed. Offline samples appear when no connection is available.</p>
              </div>`}
          </div>
        </div>`;
    };

    const onClick = async (event) => {
      const row = event.target.closest('[data-news-idx]');
      if (row) { active = Number(row.dataset.newsIdx) || 0; render(); return; }
      if (event.target.closest('[data-news-refresh]')) {
        if (refreshing) return;
        refreshing = true; render();
        try { await ctx.news.load({ force: true }); } catch (_) { /* keep old */ }
        refreshing = false; render();
      }
    };

    root.addEventListener('click', onClick);
    unsub = ctx.news.subscribe(() => { render(); });
    if (!ctx.news.data) ctx.news.load().catch(() => {});
    return {
      destroy() {
        if (unsub) unsub();
        root.removeEventListener('click', onClick);
      },
    };
  },
};
