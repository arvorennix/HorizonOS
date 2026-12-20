import { icon, escapeHTML, timeAgo } from '../shared.js';

/* ==========================================================================
   News — a scrollable, tabbed feed with an in-app article reader.
   Feeds load from rss2json (BBC News + Google News for My area). Each tab
   keeps a local cache, so saved stories still open when the device is offline.
   ========================================================================== */

const FEED_CACHE_KEY = 'horizonos-news-feed-v1';
const TAB_KEY = 'horizonos-news-tab';
const READ_KEY = 'horizonos-news-read-v1';
const TTL_MS = 15 * 60 * 1000;
const MAX_ITEMS = 20;
const MAX_PARAS = 34;

const TABS = [
  { id: 'top', label: 'Top', icon: 'news', rss: 'https://feeds.bbci.co.uk/news/rss.xml', source: 'BBC News' },
  { id: 'local', label: 'My area', icon: 'mapPin' },
  { id: 'world', label: 'World', icon: 'globe', rss: 'https://feeds.bbci.co.uk/news/world/rss.xml', source: 'BBC World' },
  { id: 'tech', label: 'Tech', icon: 'terminal', rss: 'https://feeds.bbci.co.uk/news/technology/rss.xml', source: 'BBC Technology' },
  { id: 'science', label: 'Science', icon: 'leaf', rss: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml', source: 'BBC Science' },
  { id: 'sport', label: 'Sport', icon: 'star', rss: 'https://feeds.bbci.co.uk/sport/rss.xml', source: 'BBC Sport' },
  { id: 'business', label: 'Business', icon: 'store', rss: 'https://feeds.bbci.co.uk/news/business/rss.xml', source: 'BBC Business' },
];

const SOURCE_KEY = 'horizonos-news-source';
const SOURCES = [
  { id: 'all', label: 'All', icon: 'globe' },
  { id: 'bbc', label: 'BBC', icon: 'news' },
  { id: 'npr', label: 'NPR', icon: 'broadcast' },
  { id: 'aljazeera', label: 'Al Jazeera', icon: 'globe' },
  { id: 'guardian', label: 'Guardian', icon: 'news' },
  { id: 'reuters', label: 'Reuters', icon: 'globe' },
];
const TOPIC_QUERY = { top: 'top stories', world: 'world news', tech: 'technology', science: 'science', sport: 'sports', business: 'business' };
const GOOGLE_SITES = { npr: 'npr.org', aljazeera: 'aljazeera.com', guardian: 'theguardian.com', reuters: 'reuters.com' };
const SOURCE_LABEL = { bbc: 'BBC', npr: 'NPR', aljazeera: 'Al Jazeera', guardian: 'The Guardian', reuters: 'Reuters' };

function googleNewsUrl(query) {
  return `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`;
}

const articleCache = new Map();

const tabById = (id) => TABS.find((t) => t.id === id) || TABS[0];

/* ------------------------------------------------------------------ text */

function hashString(value) {
  let h = 0;
  const s = String(value || '');
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function plain(value) {
  const text = String(value ?? '');
  let out = text.replace(/<[^>]*>/g, ' ');
  try {
    const area = document.createElement('textarea');
    area.innerHTML = out;
    out = area.value;
  } catch (_) { /* keep raw text when no DOM */ }
  return out
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, code) => {
      const lower = String(code).toLowerCase();
      const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', mdash: '—', ndash: '–' };
      if (named[lower] !== undefined) return named[lower];
      if (lower.startsWith('#x')) { const n = parseInt(lower.slice(2), 16); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
      if (lower.startsWith('#')) { const n = parseInt(lower.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
      return m;
    })
    .replace(/\u200b|\u200c|\u200d|\ufeff/g, '')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\s*\n\s*/g, ' ')
    .trim();
}

function parseNewsDate(value) {
  if (!value) return Date.now();
  const s = String(value).trim();
  const iso = /[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s.replace(' ', 'T') : `${s.replace(' ', 'T')}Z`;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : Date.now();
}

function maxChars(value, limit) {
  const s = String(value || '');
  if (s.length <= limit) return s;
  const cut = s.slice(0, limit);
  const lastSpace = cut.lastIndexOf(' ');
  return `${cut.slice(0, lastSpace > limit * 0.6 ? lastSpace : limit).trim()}…`;
}

function initialOf(source) {
  const word = String(source || 'N').trim().replace(/^(the|bbc|near)\s+/i, '');
  return (word.charAt(0) || 'N').toUpperCase();
}

function gradientFor(item) {
  const h = hashString(item?.id || item?.title || 'news') % 360;
  return `linear-gradient(135deg, hsl(${h} 48% 24%), hsl(${(h + 46) % 360} 56% 42%))`;
}

/* ---------------------------------------------------------------- images */

function upgradeImageUrl(raw) {
  let url = String(raw || '').trim();
  if (!url) return '';
  if (url.startsWith('//')) url = `https:${url}`;
  if (!/^https?:\/\//i.test(url)) return '';
  if (/\.(mp3|mp4|m4a|mov|webm|pdf)(\?|$)/i.test(url)) return '';
  if (/1x1|pixel|tracker|gravatar|doubleclick|feedburner/i.test(url)) return '';
  // BBC iChef and similar CDNs ship tiny RSS sizes in the path. Ask for the large version.
  url = url.replace(/\/((?:ace\/)?(?:standard|news|live|images|wwhp))\/\d{2,4}\//i, '/$1/1024/');
  url = url.replace(/\/(?:ace\/)?standard\/(?:am|sm|ce|wf|ws)\/\d{2,4}\//i, '/ace/standard/1024/');
  // Size suffixes in file names: image_240.jpg, image_640.webp, image-240.jpg
  url = url.replace(/([_-])(\d{2,4})(\.(?:jpe?g|png|webp|avif))(\?.*)?$/i, (m, sep, n, ext, q = '') => `${sep}1024${ext}${q}`);
  // Query-string width hints.
  url = url.replace(/([?&](?:w|width|size)=)(\d{2,3})(?=&|$)/gi, '$12000');
  return url;
}

function pickImage(item, rawTitle) {
  const candidates = [
    item?.thumbnail,
    item?.enclosure?.thumbnail,
    item?.enclosure?.link,
    item?.image,
  ];
  for (const c of candidates) {
    const u = upgradeImageUrl(c);
    if (u) return u;
  }
  const html = `${item?.content || ''} ${item?.description || ''}`;
  const m = /<img[^>]+src=["']([^"']+)["']/i.exec(html);
  if (m) {
    const u = upgradeImageUrl(m[1]);
    if (u) return u;
  }
  // Google News sometimes puts the publisher image in media:content (not always parsed).
  void rawTitle;
  return '';
}

/* ------------------------------------------------------------ normalising */

function normalizeRss(raw, tab, { source, google = false } = {}) {
  if (!raw || raw.status !== 'ok' || !Array.isArray(raw.items)) return [];
  const feedTitle = plain(raw.feed?.title) || 'News';
  const seen = new Set();
  const out = [];
  raw.items.forEach((it, index) => {
    if (!it || !it.title) return;
    let title = plain(it.title);
    let itemSource = plain(it.author) || feedTitle;
    if (google) {
      // Google News titles end with " - Publisher".
      const dash = title.lastIndexOf(' - ');
      if (dash > 20) {
        const suffix = title.slice(dash + 3).trim();
        if (suffix && suffix.length <= 44) {
          itemSource = suffix;
          title = title.slice(0, dash).trim();
        }
      }
    }
    title = title.replace(/\s+/g, ' ').trim();
    if (!title) return;
    const key = title.toLowerCase().slice(0, 90);
    if (seen.has(key)) return;
    seen.add(key);
    const summary = maxChars(plain(it.description) || plain(it.content), 230);
    const content = String(it.content || it.description || '').slice(0, 9000);
    out.push({
      id: `nf-${tab.id}-${index}-${hashString(it.guid || it.link || title)}`,
      title,
      summary,
      content,
      source: itemSource || source || 'News',
      link: it.link || '',
      image: pickImage(it, title),
      publishedAt: parseNewsDate(it.pubDate),
      category: tab.id === 'top' ? 'Top stories' : tab.id === 'local' ? (source || 'My area') : tab.label,
    });
  });
  out.sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0));
  return out.slice(0, MAX_ITEMS);
}

function splitSentences(text) {
  const clean = plain(text);
  if (!clean) return [];
  if (clean.length < 26) return [clean];
  const sentences = clean.match(/[^.!?…]+[.!?…]+["'”’)]?/g) || [clean];
  const out = [];
  let buf = '';
  for (const raw of sentences) {
    const s = raw.trim();
    if (!s) continue;
    buf += (buf ? ' ' : '') + s;
    if (buf.length > 230) {
      out.push(buf);
      buf = '';
    }
  }
  if (buf) out.push(buf);
  return out.slice(0, 14);
}

function htmlToParagraphs(html) {
  const raw = String(html || '').trim();
  if (!raw) return [];
  try {
    const doc = new DOMParser().parseFromString(raw, 'text/html');
    doc.querySelectorAll('script, style, noscript, iframe, figure, form').forEach((n) => n.remove());
    const blocks = Array.from(doc.querySelectorAll('p, h2, h3, h4, li, blockquote'))
      .map((n) => plain(n.textContent))
      .filter((t) => t.length >= 24);
    if (blocks.length) return blocks.slice(0, MAX_PARAS);
    const text = plain(doc.body?.textContent || '');
    return splitSentences(text);
  } catch (_) {
    return splitSentences(plain(raw));
  }
}

const ARTICLE_JUNK = /^(skip to|sign in|sign up|log in|subscribe|advertisement|share|save|follow us|get in touch|copyright|©|read more|related topics|more on this story|image source|image caption|watch:|listen:|play|menu|search|home|news|sport|business|innovation|culture|travel|earth|video|live|close|comments?|print|email|copy link|published|updated|listen to this article|bbc in other languages|this video can not be played|to play this video)/i;

function extractArticleText(rawText) {
  let text = String(rawText || '').replace(/\r/g, '');
  if (!text) return [];
  const marker = text.lastIndexOf('Markdown Content:');
  if (marker >= 0) text = text.slice(marker + 'Markdown Content:'.length);
  const lines = text.split('\n');
  const cleanedLines = [];
  for (let line of lines) {
    const t = line.trim();
    if (!t) { cleanedLines.push(''); continue; }
    if (/^(Title|URL Source|Published Time|Description|Markdown Content):/i.test(t)) continue;
    if (/^!\[.*\]\(.*\)$/.test(t)) continue;
    if (/^\[!\[/.test(t)) continue;
    cleanedLines.push(t);
  }
  text = cleanedLines.join('\n');
  text = text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/(\*\*|__|~~|`)/g, '')
    .replace(/\|/g, ' ');

  const blocks = text.split(/\n{2,}/);
  const out = [];
  const seen = new Set();
  for (const block of blocks) {
    const pieces = block.split('\n').map((s) => s.trim()).filter(Boolean);
    for (const rawPiece of pieces) {
      const piece = rawPiece.replace(/\s+/g, ' ').trim();
      if (piece.length < 30 || piece.length > 2200) continue;
      if (ARTICLE_JUNK.test(piece)) continue;
      if (/^[A-Z0-9 ,.'’\-:]{4,60}$/.test(piece) && !/[.!?]$/.test(piece)) continue; // stray nav/headers
      if (!/[.!?…"'”’)]$/.test(piece) && piece.length < 70) continue;
      const k = piece.toLowerCase().slice(0, 80);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(piece);
      if (out.length >= MAX_PARAS) break;
    }
    if (out.length >= MAX_PARAS) break;
  }
  return out;
}

/* ----------------------------------------------------------------- cache */

function loadFeedCache() {
  try {
    const parsed = JSON.parse(localStorage.getItem(FEED_CACHE_KEY) || 'null');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) { return {}; }
}

let cacheWriteTimer = 0;
function saveFeedCache(feeds) {
  window.clearTimeout(cacheWriteTimer);
  cacheWriteTimer = window.setTimeout(() => {
    try {
      const payload = {};
      for (const t of TABS) {
        const f = feeds[t.id];
        if (!f || !Array.isArray(f.items) || !f.items.length) continue;
        payload[t.id] = {
          items: f.items.slice(0, MAX_ITEMS).map((it) => ({ ...it, content: String(it.content || '').slice(0, 4500) })),
          source: f.source || t.source || 'News',
          live: false,
          offline: !!f.offline,
          fallbackTop: !!f.fallbackTop,
          fetchedAt: f.fetchedAt || Date.now(),
        };
      }
      localStorage.setItem(FEED_CACHE_KEY, JSON.stringify(payload));
    } catch (_) { /* storage may be full; cache is optional */ }
  }, 120);
}

function loadReadSet() {
  try {
    const arr = JSON.parse(localStorage.getItem(READ_KEY) || '[]');
    return new Set(Array.isArray(arr) ? arr.slice(-160) : []);
  } catch (_) { return new Set(); }
}

function saveReadSet(set) {
  try { localStorage.setItem(READ_KEY, JSON.stringify(Array.from(set).slice(-160))); } catch (_) { /* ignore */ }
}

async function fetchJson(url, ms, outerSignal) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => { try { controller.abort(); } catch (_) { /* ignore */ } }, ms);
  const onAbort = () => { try { controller.abort(); } catch (_) { /* ignore */ } };
  if (outerSignal) {
    if (outerSignal.aborted) controller.abort();
    else outerSignal.addEventListener('abort', onAbort, { once: true });
  }
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    window.clearTimeout(timer);
    if (outerSignal) outerSignal.removeEventListener('abort', onAbort);
  }
}

/* -------------------------------------------------------------- component */

export default {
  id: 'news',
  name: 'News',
  blurb: 'Live headlines and stories',
  accent: '#ff6961',
  mount(root, ctx) {
    const cached = loadFeedCache();
    const feeds = {};
    for (const t of TABS) {
      const c = cached[t.id] || {};
      feeds[t.id] = {
        items: Array.isArray(c.items) ? c.items.slice(0, MAX_ITEMS) : [],
        source: c.source || t.source || 'News',
        live: false,
        offline: !!c.offline,
        fallbackTop: !!c.fallbackTop,
        fetchedAt: Number(c.fetchedAt) || 0,
        loading: false,
        error: '',
      };
    }

    let savedTab = 'top';
    try { savedTab = localStorage.getItem(TAB_KEY) || 'top'; } catch (_) { savedTab = 'top'; }
    let activeTab = TABS.some((t) => t.id === savedTab) ? savedTab : 'top';
    let savedSource = 'all';
    try { savedSource = localStorage.getItem(SOURCE_KEY) || 'all'; } catch (_) { savedSource = 'all'; }
    let activeSource = SOURCES.some((s) => s.id === savedSource) ? savedSource : 'all';
    const feedScroll = {};
    const activeFetches = {};
    const readSet = loadReadSet();
    const timers = new Set();
    let reader = null; // { story, loading, paragraphs, fromJina, entered, seq }
    let readerSeq = 0;
    let readerAbort = null;
    let closeTimer = 0;
    let ready = false;
    let destroyed = false;
    let localCity = '';

    const track = (id) => { timers.add(id); return id; };
    const untrack = (id) => { timers.delete(id); window.clearTimeout(id); };

    const currentTab = () => tabById(activeTab);

    function cityFromWeather() {
      const loc = ctx.weather?.data?.location?.name || '';
      const city = String(loc).split(',')[0].trim();
      return city && !/^current location$/i.test(city) ? city : '';
    }

    /* --------------------------------------------------------- service sync */

    function adoptServiceData(data) {
      if (!data || !Array.isArray(data.items) || !data.items.length) return;
      const fetchedAt = Number(data.fetchedAt) || Date.now();
      const f = feeds.top;
      // The app's own multi-broadcaster fetch is authoritative; the ambient
      // service only seeds an empty feed when the app has nothing yet.
      if (activeSource !== 'bbc' && (f.loading || f.items.length)) return;
      if (f.fetchedAt && f.fetchedAt > fetchedAt) return;
      const items = data.items.map((it, i) => ({
        id: it.id || `svc-${i}`,
        title: it.title || '',
        summary: maxChars(it.summary || '', 230),
        content: String(it.summary || ''),
        source: it.source || data.source || 'News',
        link: it.link || '',
        image: upgradeImageUrl(it.image || ''),
        publishedAt: Number(it.publishedAt) || Date.now(),
        category: it.category || 'Top stories',
      })).filter((it) => it.title);
      if (!items.length) return;
      f.items = items;
      f.source = data.source || 'BBC News';
      f.live = !!data.live;
      f.offline = !data.live;
      f.fetchedAt = fetchedAt;
      saveFeedCache(feeds);
      if (ready && activeTab === 'top' && !reader) render();
    }

    /* ---------------------------------------------------------------- fetch */

    function candidatesFor(tab) {
      const topic = TOPIC_QUERY[tab.id] || 'news';
      const list = [];
      const add = (rss, source, google = false, key = '') => list.push({ rss, source, google, key });
      if (tab.id === 'local') {
        const city = cityFromWeather();
        if (city) add(googleNewsUrl(`${city} news`), `Near ${city}`, true, 'local');
        return list;
      }
      const wants = activeSource === 'all' ? ['bbc', 'npr', 'aljazeera', 'guardian'] : [activeSource];
      wants.forEach((id) => {
        if (id === 'bbc') add(tab.rss, tab.source, false, 'bbc');
        else if (GOOGLE_SITES[id]) add(googleNewsUrl(`site:${GOOGLE_SITES[id]} ${topic} when:2d`), SOURCE_LABEL[id], true, id);
      });
      return list;
    }

    async function fetchTab(tabId, { force = false } = {}) {
      const tab = tabById(tabId);
      const feed = feeds[tabId];
      if (!tab || !feed) return;
      if (feed.loading && !force) return;
      const prev = activeFetches[tabId];
      if (prev?.controller) { try { prev.controller.abort(); } catch (_) { /* ignore */ } }
      const seq = (prev?.seq || 0) + 1;
      const controller = new AbortController();
      activeFetches[tabId] = { seq, controller };

      // Wi-Fi off or browser offline: never fetch, show cached stories instead.
      const connected = ctx.network ? ctx.network.isConnected() : (navigator.onLine !== false);
      if (!connected) {
        feed.loading = false;
        feed.live = false;
        feed.offline = true;
        feed.error = 'offline';
        if (ready && activeTab === tabId) render();
        return;
      }

      feed.loading = true;
      feed.error = '';
      if (ready && activeTab === tabId) render();

      try {
        let items = [];
        let source = activeSource === 'all' ? 'All broadcasters' : (SOURCE_LABEL[activeSource] || tab.source);
        let fallbackTop = false;
        let used = [];

        if (tab.id === 'local' && !cityFromWeather()) {
          const topCands = candidatesFor(tabById('top'));
          const first = topCands[0];
          if (first) {
            const raw = await fetchJson(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(first.rss)}&count=${MAX_ITEMS}`, 9000, controller.signal);
            items = normalizeRss(raw, tab, { source: 'Top stories' });
            source = 'Top stories';
            fallbackTop = true;
          }
        } else {
          const cands = candidatesFor(tab);
          const results = await Promise.allSettled(cands.map(async (cand) => {
            const url = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(cand.rss)}&count=${activeSource === 'all' ? 8 : MAX_ITEMS}`;
            const raw = await fetchJson(url, 8500, controller.signal);
            const list = normalizeRss(raw, tab, { source: cand.source, google: cand.google });
            return { list, source: cand.source, key: cand.key };
          }));
          const groups = results.filter((r) => r.status === 'fulfilled' && r.value.list.length).map((r) => r.value);
          const seen = new Set();
          groups.forEach((g) => {
            used.push(g.source);
            g.list.forEach((it) => {
              const k = it.title.toLowerCase().slice(0, 80);
              if (seen.has(k)) return;
              seen.add(k);
              items.push({ ...it, provider: g.key });
            });
          });
          items.sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0));
          items = items.slice(0, MAX_ITEMS);
          if (tab.id === 'local' && items.length < 2) {
            const topCand = candidatesFor(tabById('top'))[0];
            if (topCand) {
              const rawTop = await fetchJson(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(topCand.rss)}&count=${MAX_ITEMS}`, 9000, controller.signal);
              items = normalizeRss(rawTop, tab, { source: 'Top stories' });
              fallbackTop = true;
              source = 'Top stories';
              used = [];
            }
          }
        }
        if (items.length < 2) throw new Error('Feed has no stories');
        if (activeFetches[tabId]?.seq !== seq) return;
        if (tab.id !== 'local' && !fallbackTop) {
          const names = [...new Set(used)];
          source = activeSource === 'all'
            ? (names.length > 2 ? `${names.slice(0, 2).join(' + ')} +${names.length - 2}` : names.join(' + ') || 'All broadcasters')
            : (names[0] || SOURCE_LABEL[activeSource] || tab.source);
        }

        feed.items = items.map((it) => ({ ...it, fallbackTop }));
        feed.source = source;
        feed.live = true;
        feed.offline = false;
        feed.fallbackTop = fallbackTop;
        feed.fetchedAt = Date.now();
        feed.error = '';
        saveFeedCache(feeds);
      } catch (err) {
        if (activeFetches[tabId]?.seq !== seq) return;
        if (err && err.name === 'AbortError' && controller.signal.aborted && destroyed) return;
        feed.live = false;
        feed.error = 'offline';
        if (tabId === 'local') {
          const top = feeds.top;
          if (top.items.length) {
            feed.items = top.items.map((it) => ({ ...it, category: 'My area' }));
            feed.source = 'Top stories';
            feed.fallbackTop = true;
            feed.offline = true;
          }
        }
        if (tabId === 'top' && !feed.items.length && ctx.news?.data?.items?.length) adoptServiceData(ctx.news.data);
        if (!feed.items.length && ctx.news?.data?.items?.length && tabId !== 'local') adoptServiceData(ctx.news.data);
      } finally {
        if (activeFetches[tabId]?.seq === seq) {
          feed.loading = false;
          if (ready && !destroyed && activeTab === tabId) render();
        }
      }
    }

    /* --------------------------------------------------------------- reader */

    function markRead(story) {
      if (!story) return;
      const key = story.link || story.id;
      if (!key || readSet.has(key)) return;
      readSet.add(key);
      saveReadSet(readSet);
    }

    function finishReader(seq, paragraphs, fromJina) {
      if (seq !== readerSeq || !reader || destroyed) return;
      reader.paragraphs = paragraphs;
      reader.fromJina = fromJina;
      reader.loading = false;
      if (reader.story.link) articleCache.set(reader.story.link, { paragraphs, fromJina });
      render();
    }

    async function loadArticleBody(story, seq) {
      const controller = new AbortController();
      readerAbort = controller;
      const timer = track(window.setTimeout(() => { try { controller.abort(); } catch (_) { /* ignore */ } }, 11000));
      try {
        const connected = ctx.network ? ctx.network.isConnected() : (navigator.onLine !== false);
        if (connected && story.link) {
          const res = await fetch(`https://r.jina.ai/${story.link}`, {
            signal: controller.signal,
            headers: { Accept: 'text/plain' },
          });
          let paras = [];
          if (res.ok) {
            const text = await res.text();
            paras = extractArticleText(text);
          }
          if (paras.length >= 2) { finishReader(seq, paras, true); return; }
        }
        const fallback = htmlToParagraphs(story.content);
        if (fallback.length) { finishReader(seq, fallback, false); return; }
        throw new Error('No readable text');
      } catch (_) {
        const fallback = htmlToParagraphs(story.content);
        const paras = fallback.length ? fallback : splitSentences(story.summary || '');
        finishReader(seq, paras, false);
      } finally {
        untrack(timer);
        if (readerAbort === controller) readerAbort = null;
      }
    }

    function openReader(story) {
      if (!story) return;
      if (closeTimer) { untrack(closeTimer); closeTimer = 0; }
      readerSeq += 1;
      const seq = readerSeq;
      if (readerAbort) { try { readerAbort.abort(); } catch (_) { /* ignore */ } readerAbort = null; }
      reader = { story, loading: true, paragraphs: [], fromJina: false, entered: false, seq };
      markRead(story);
      render();
      const openedSeq = seq;
      window.requestAnimationFrame(() => {
        const cur = root.querySelector('.nf-reader');
        if (cur && reader && reader.seq === openedSeq) {
          cur.classList.add('is-open');
          reader.entered = true;
        }
      });
      const back = root.querySelector('[data-nf-reader-back]');
      if (back) { try { back.focus({ preventScroll: true }); } catch (_) { /* ignore */ } }
      const cachedArticle = story.link ? articleCache.get(story.link) : null;
      if (cachedArticle) {
        reader.loading = false;
        reader.paragraphs = cachedArticle.paragraphs;
        reader.fromJina = cachedArticle.fromJina;
        render();
        return;
      }
      loadArticleBody(story, seq);
    }

    function closeReader() {
      if (!reader) return;
      readerSeq += 1;
      if (readerAbort) { try { readerAbort.abort(); } catch (_) { /* ignore */ } readerAbort = null; }
      reader = null;
      const el = root.querySelector('.nf-reader');
      if (el) {
        el.classList.remove('is-open');
        el.setAttribute('aria-hidden', 'true');
      }
      if (closeTimer) untrack(closeTimer);
      closeTimer = track(window.setTimeout(() => {
        closeTimer = 0;
        if (destroyed) return;
        render();
        restoreFeedScroll();
      }, 280));
    }

    /* --------------------------------------------------------------- render */

    function mediaHTML(item, { eager = false, hero = false } = {}) {
      const grad = gradientFor(item);
      const loading = eager ? 'eager' : 'lazy';
      return `<div class="nf-media${hero ? ' nf-media--hero' : ''}" style="--nf-grad:${grad}">
        <span class="nf-media__fallback" aria-hidden="true"><b>${escapeHTML(initialOf(item.source))}</b>${icon('news', 22)}</span>
        ${item.image ? `<img src="${escapeHTML(item.image)}" alt="" loading="${loading}" decoding="async" referrerpolicy="no-referrer" onload="this.classList.add('is-loaded')" onerror="this.classList.add('is-failed')">` : ''}
      </div>`;
    }

    function skeletonHTML() {
      const card = (extra = '') => `<div class="nf-skel ${extra}">
        <span class="nf-skel__media"></span>
        <span class="nf-skel__lines"><i></i><i></i><i class="short"></i></span>
      </div>`;
      return `<div class="nf-feed nf-feed--loading" aria-hidden="true">
        <div class="nf-skel nf-skel--lead"><span class="nf-skel__media"></span><span class="nf-skel__lines"><i class="short"></i><i></i><i></i><i class="short"></i></span></div>
        <div class="nf-grid">${card()}${card()}${card()}${card()}</div>
      </div>`;
    }

    function feedCardsHTML(items) {
      const lead = items[0];
      const rest = items.slice(1);
      const leadHTML = `
        <article class="nf-card nf-lead ripple-host${readSet.has(lead.link || lead.id) ? ' is-read' : ''}" role="button" tabindex="0" data-nf-open="0" style="--i:0" aria-label="Read: ${escapeHTML(lead.title)}">
          ${mediaHTML(lead, { eager: true })}
          <div class="nf-lead__body">
            <div class="nf-chips">
              <span class="nf-chip nf-chip--source">${escapeHTML(lead.source || 'News')}</span>
              <span class="nf-chip">${escapeHTML(timeAgo(lead.publishedAt))}</span>
            </div>
            <h2>${escapeHTML(lead.title)}</h2>
            ${lead.summary ? `<p>${escapeHTML(lead.summary)}</p>` : ''}
            <span class="nf-lead__cta">Read story ${icon('arrowRight', 14, 2)}</span>
          </div>
        </article>`;

      const restHTML = rest.map((it, i) => {
        const index = i + 1;
        const isRead = readSet.has(it.link || it.id);
        const textOnly = !it.image || index % 5 === 4;
        const delay = Math.min(index, 12) * 42;
        if (textOnly) {
          return `<article class="nf-card nf-card--text ripple-host${isRead ? ' is-read' : ''}" role="button" tabindex="0" data-nf-open="${index}" style="--i:${index};--nf-delay:${delay}ms" aria-label="Read: ${escapeHTML(it.title)}">
            <span class="nf-card__accent" aria-hidden="true"></span>
            <div class="nf-card__body">
              <div class="nf-chips"><span class="nf-chip nf-chip--source">${escapeHTML(it.source || 'News')}</span><span class="nf-chip">${escapeHTML(timeAgo(it.publishedAt))}</span></div>
              <h3>${escapeHTML(it.title)}</h3>
              ${it.summary ? `<p>${escapeHTML(it.summary)}</p>` : ''}
            </div>
          </article>`;
        }
        return `<article class="nf-card nf-card--img ripple-host${isRead ? ' is-read' : ''}" role="button" tabindex="0" data-nf-open="${index}" style="--i:${index};--nf-delay:${delay}ms" aria-label="Read: ${escapeHTML(it.title)}">
          ${mediaHTML(it)}
          <div class="nf-card__body">
            <div class="nf-chips"><span class="nf-chip nf-chip--source">${escapeHTML(it.source || 'News')}</span><span class="nf-chip">${escapeHTML(timeAgo(it.publishedAt))}</span></div>
            <h3>${escapeHTML(it.title)}</h3>
            ${it.summary ? `<p>${escapeHTML(it.summary)}</p>` : ''}
          </div>
        </article>`;
      }).join('');

      return `${leadHTML}<div class="nf-grid">${restHTML}</div>`;
    }

    function readerSkeletonHTML() {
      return `<div class="nf-article__loading" aria-label="Loading article">
        <i class="nf-skel-line"></i><i class="nf-skel-line"></i><i class="nf-skel-line short"></i>
        <i class="nf-skel-block"></i>
        <i class="nf-skel-line"></i><i class="nf-skel-line"></i><i class="nf-skel-line short"></i>
        <i class="nf-skel-line"></i><i class="nf-skel-line"></i>
      </div>`;
    }

    function readerHTML() {
      if (!reader) return '';
      const s = reader.story;
      const open = reader.entered ? ' is-open' : '';
      const paras = reader.paragraphs || [];
      let body = '';
      if (reader.loading) {
        body = readerSkeletonHTML();
      } else {
        const standfirst = reader.fromJina && s.summary && s.summary.length > 50
          && !String(paras[0] || '').toLowerCase().includes(s.summary.slice(0, 36).toLowerCase())
          ? `<p class="nf-article__standfirst">${escapeHTML(s.summary)}</p>` : '';
        const hero = s.image
          ? `<figure class="nf-article__hero">${mediaHTML(s, { eager: true, hero: true })}<figcaption>${escapeHTML(s.source || 'News')}</figcaption></figure>`
          : '';
        const paragraphs = paras.length
          ? paras.map((p, i) => `<p${i === 0 ? ' class="nf-article__first"' : ''}>${escapeHTML(p)}</p>`).join('')
          : `<p class="nf-article__first">${escapeHTML(s.summary || s.title)}</p>`;
        const note = reader.fromJina
          ? `<div class="nf-article__end"><i></i>${icon('check', 12, 2.6)}<span>End of article</span><i></i></div>`
          : `<div class="nf-article__note">${icon('info', 15)}<span>${s.link ? 'Showing the preview saved for this story. The full text could not load right now.' : 'This story has no online article. Showing the preview.'}</span></div>
             ${s.link ? `<a class="nf-article__more ripple-host" href="${escapeHTML(s.link)}" target="_blank" rel="noopener noreferrer">${icon('link', 15)} Open original</a>` : ''}`;
        body = `${standfirst}${hero}<div class="nf-article__body">${paragraphs}</div>${note}`;
      }
      return `<div class="nf-reader${open}" role="dialog" aria-modal="true" aria-label="${escapeHTML(s.title)}" aria-hidden="${reader.entered ? 'false' : 'true'}">
        <div class="nf-reader__progress" aria-hidden="true"><i id="nf-read-progress"></i></div>
        <header class="nf-reader__bar">
          <button class="nf-reader__back ripple-host" type="button" data-nf-reader-back aria-label="Back to news feed">${icon('chevronLeft', 21, 2.2)}</button>
          <div class="nf-reader__bar-info">
            <strong>${escapeHTML(s.source || 'News')}</strong>
            <small>${escapeHTML(s.category || 'Top stories')} · ${escapeHTML(timeAgo(s.publishedAt))}</small>
          </div>
          ${s.link ? `<a class="nf-reader__orig ripple-host" href="${escapeHTML(s.link)}" target="_blank" rel="noopener noreferrer" aria-label="Open original article in a browser tab">${icon('link', 15)}<span>Original</span></a>` : ''}
        </header>
        <div class="nf-reader__scroll hide-scrollbar" id="nf-reader-scroll">
          <article class="nf-article">
            <div class="nf-article__chips">
              <span class="nf-chip nf-chip--source">${escapeHTML(s.source || 'News')}</span>
              <span class="nf-chip">${escapeHTML(s.category || 'Top stories')}</span>
              <span class="nf-chip">${escapeHTML(timeAgo(s.publishedAt))}</span>
            </div>
            <h1>${escapeHTML(s.title)}</h1>
            <div class="nf-article__meta">
              <span>${icon('news', 12)} ${escapeHTML(s.source || 'News')}</span>
              <i></i>
              <span>${escapeHTML(timeAgo(s.publishedAt))}</span>
            </div>
            ${body}
          </article>
        </div>
      </div>`;
    }

    function mainHTML() {
      const tab = currentTab();
      const feed = feeds[tab.id];
      const items = feed.items || [];
      const connected = ctx.network ? ctx.network.isConnected() : (navigator.onLine !== false);
      const offline = !connected || (!feed.live && (feed.offline || !!feed.error));
      const statusLabel = tab.id === 'local' && feed.fallbackTop ? (localCity ? `Near ${localCity} · Top stories` : 'Top stories') : (feed.source || tab.source || 'News');
      let statusText = '';
      if (feed.loading && !items.length) statusText = 'Loading stories…';
      else if (feed.live) statusText = `${items.length} stories · Live`;
      else if (items.length) statusText = `${items.length} stories · Saved offline`;
      else statusText = 'Offline';

      let content = '';
      if (items.length) {
        content = feedCardsHTML(items);
      } else if (feed.loading) {
        content = skeletonHTML();
      } else {
        content = `<div class="nf-empty">
          <span class="nf-empty__icon">${icon(offline ? 'wifi' : 'news', 30)}</span>
          <strong>${offline ? 'No connection' : 'No stories right now'}</strong>
          <p>${offline ? 'Stories you load while online are saved here for offline reading.' : 'The feed could not be loaded. Try again in a moment.'}</p>
          <button class="nf-empty__retry ripple-host" type="button" data-nf-retry>${icon('refresh', 15)} Try again</button>
        </div>`;
      }

      const tabsHTML = TABS.map((t) => {
        const on = t.id === tab.id;
        return `<button class="nf-tab ripple-host${on ? ' is-active' : ''}" type="button" role="tab" aria-selected="${on}" data-nf-tab="${t.id}">
          <span class="nf-tab__icon">${icon(t.icon, 18, 2)}</span>
          <span class="nf-tab__label">${escapeHTML(t.label)}</span>
        </button>`;
      }).join('');

      return `<div class="nf-shell">
        <header class="nf-top">
          <div class="nf-top__id">
            <img class="nf-top__icon" src="apps/icons/news.png" alt="">
            <div class="nf-top__titles">
              <h1>News</h1>
              <p>${escapeHTML(tab.id === 'top' ? 'Top stories' : tab.label)}</p>
            </div>
          </div>
          <div class="nf-top__actions">
            <span class="nf-status-chip${offline ? ' is-offline' : feed.live ? ' is-live' : ''}"><i></i>${escapeHTML(feed.loading ? 'Updating' : offline ? 'Offline' : 'Live')}</span>
            <button class="nf-refresh ripple-host${feed.loading ? ' is-spinning' : ''}" type="button" data-nf-refresh aria-label="Refresh stories">${icon('refresh', 18, 2.1)}</button>
          </div>
        </header>
        <div class="nf-progress${feed.loading && items.length ? ' is-on' : ''}" aria-hidden="true"><i></i></div>
        <div class="nf-scroll hide-scrollbar" id="nf-scroll">
          <div class="nf-feed-head">
            <div class="nf-feed-head__source"><span class="nf-dot${offline ? ' is-offline' : ''}"></span><strong>${escapeHTML(statusLabel)}</strong></div>
            <small>${escapeHTML(statusText)}</small>
          </div>
          <div class="nf-sources" role="group" aria-label="News broadcasters">
            ${SOURCES.map((s) => `<button class="nf-source ripple-host${s.id === activeSource ? ' is-active' : ''}" type="button" data-nf-source="${s.id}" aria-pressed="${s.id === activeSource}">${icon(s.icon, 12, 2)} ${escapeHTML(s.label)}</button>`).join('')}
          </div>
          <div class="nf-feed${feed.loading && !items.length ? ' is-loading' : ''}" data-nf-tab-view="${tab.id}">
            ${content}
          </div>
          <div class="nf-feed-end" aria-hidden="true"><span></span>${icon('check', 12, 2.4)}<span></span></div>
        </div>
        <nav class="nf-tabbar" role="tablist" aria-label="News sections">${tabsHTML}</nav>
      </div>`;
    }

    function render() {
      if (destroyed) return;
      const active = document.activeElement;
      const focusKey = active && root.contains(active)
        ? (active.dataset?.nfTab ? `tab:${active.dataset.nfTab}` : active.hasAttribute?.('data-nf-refresh') ? 'refresh' : null)
        : null;
      root.innerHTML = `<div class="app-page nf-app">${mainHTML()}${readerHTML()}</div>`;
      restoreFeedScroll();
      if (focusKey === 'refresh') root.querySelector('[data-nf-refresh]')?.focus({ preventScroll: true });
      else if (focusKey?.startsWith('tab:')) root.querySelector(`[data-nf-tab="${focusKey.slice(4)}"]`)?.focus({ preventScroll: true });
    }

    function restoreFeedScroll() {
      const sc = root.querySelector('#nf-scroll');
      if (!sc) return;
      const top = feedScroll[activeTab] || 0;
      if (top > 0) sc.scrollTop = top;
    }

    function switchTab(id) {
      if (!TABS.some((t) => t.id === id) || id === activeTab) return;
      const sc = root.querySelector('#nf-scroll');
      if (sc) feedScroll[activeTab] = sc.scrollTop;
      if (reader) {
        readerSeq += 1;
        if (readerAbort) { try { readerAbort.abort(); } catch (_) { /* ignore */ } readerAbort = null; }
        reader = null;
      }
      activeTab = id;
      try { localStorage.setItem(TAB_KEY, id); } catch (_) { /* ignore */ }
      render();
      restoreFeedScroll();
      const feed = feeds[id];
      if (!feed.loading && (!feed.fetchedAt || Date.now() - feed.fetchedAt > TTL_MS || !feed.items.length)) {
        fetchTab(id);
      } else if (!feed.loading && feed.items.length) {
        // Show fresh content if available without losing cached stories.
        fetchTab(id);
      }
    }

    /* -------------------------------------------------------------- events */

    function onRootClick(event) {
      const tabBtn = event.target.closest('[data-nf-tab]');
      if (tabBtn && root.contains(tabBtn)) { switchTab(tabBtn.dataset.nfTab); return; }
      const srcBtn = event.target.closest('[data-nf-source]');
      if (srcBtn && root.contains(srcBtn)) {
        const id = srcBtn.dataset.nfSource;
        if (id && id !== activeSource && SOURCES.some((s) => s.id === id)) {
          activeSource = id;
          try { localStorage.setItem(SOURCE_KEY, id); } catch (_) { /* ignore */ }
          Object.keys(feeds).forEach((k) => {
            const f = feeds[k];
            f.items = []; f.live = false; f.fetchedAt = 0; f.error = ''; f.offline = false; f.fallbackTop = false;
            activeFetches[k]?.controller?.abort?.();
          });
          render();
          fetchTab(activeTab, { force: true });
        }
        return;
      }
      if (event.target.closest('[data-nf-reader-back]')) { closeReader(); return; }
      if (event.target.closest('[data-nf-refresh]')) {
        fetchTab(activeTab, { force: true });
        return;
      }
      if (event.target.closest('[data-nf-retry]')) {
        fetchTab(activeTab, { force: true });
        return;
      }
      const open = event.target.closest('[data-nf-open]');
      if (open && root.contains(open) && !event.target.closest('.nf-reader')) {
        const idx = Number(open.dataset.nfOpen);
        const item = feeds[activeTab].items[idx];
        if (item) openReader(item);
      }
    }

    function onRootKeydown(event) {
      if (event.key === 'Escape' && reader) {
        event.preventDefault();
        event.stopPropagation();
        closeReader();
        return;
      }
      if ((event.key === 'Enter' || event.key === ' ') && event.target.matches?.('[data-nf-open]')) {
        event.preventDefault();
        const idx = Number(event.target.dataset.nfOpen);
        const item = feeds[activeTab].items[idx];
        if (item) openReader(item);
      }
    }

    function onScroll(event) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.id === 'nf-scroll') {
        if (!reader) feedScroll[activeTab] = target.scrollTop;
      } else if (target.id === 'nf-reader-scroll') {
        const max = target.scrollHeight - target.clientHeight;
        const p = max > 0 ? Math.min(1, Math.max(0, target.scrollTop / max)) : 0;
        const bar = root.querySelector('#nf-read-progress');
        if (bar) bar.style.transform = `scaleX(${p.toFixed(4)})`;
      }
    }

    /* ---------------------------------------------------------------- boot */

    root.addEventListener('click', onRootClick);
    root.addEventListener('keydown', onRootKeydown);
    root.addEventListener('scroll', onScroll, { capture: true, passive: true });

    if (ctx.news?.subscribe) {
      var unsubNewsInner = ctx.news.subscribe((data) => adoptServiceData(data));
    }
    if (ctx.news && !ctx.news.data) { try { ctx.news.load().catch(() => {}); } catch (_) { /* ignore */ } }

    if (ctx.weather?.subscribe) {
      var unsubWeatherInner = ctx.weather.subscribe(() => {
        const city = cityFromWeather();
        const lf = feeds.local;
        if (city && (city !== localCity || lf.fallbackTop) && !lf.loading && (activeTab === 'local' || lf.fallbackTop || localCity)) {
          fetchTab('local', { force: true });
        }
      });
    }

    render();
    ready = true;
    restoreFeedScroll();

    const startFeed = feeds[activeTab];
    const sourceStale = (feed) => {
      if (!feed.items.length || Date.now() - feed.fetchedAt > TTL_MS) return true;
      if (activeSource === 'all') return !String(feed.source || '').includes('+') && feed.source !== 'All broadcasters';
      if (activeSource === 'bbc') return false;
      return !feed.items.some((it) => it.provider === activeSource);
    };
    if (activeTab === 'top') {
      if (sourceStale(startFeed)) fetchTab('top', { force: true });
    } else {
      if (!startFeed.items.length || Date.now() - startFeed.fetchedAt > TTL_MS) fetchTab(activeTab);
      if (!feeds.top.items.length) fetchTab('top');
    }
    // Keep "My area" warm once weather knows the city.
    if (activeTab === 'top' && cityFromWeather()) {
      const lf = feeds.local;
      if (!lf.fetchedAt || Date.now() - lf.fetchedAt > TTL_MS) fetchTab('local');
    }

    const onOnline = () => { if (!destroyed) fetchTab(activeTab, { force: true }); };
    const onOffline = () => { if (!destroyed) { Object.values(activeFetches).forEach((f) => { try { f.controller?.abort(); } catch (_) { /* ignore */ } }); render(); } };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.__nfNetChange = () => { if (!destroyed) { if (ctx.network?.isConnected?.()) fetchTab(activeTab, { force: true }); else { Object.values(activeFetches).forEach((f) => { try { f.controller?.abort(); } catch (_) { /* ignore */ } }); Object.keys(feeds).forEach((k) => { if (activeFetches[k]?.controller?.signal?.aborted) { feeds[k].loading = false; } }); render(); } } };

    return {
      refresh: () => { if (!destroyed) render(); },
      destroy() {
        destroyed = true;
        readerSeq += 1;
        if (readerAbort) { try { readerAbort.abort(); } catch (_) { /* ignore */ } readerAbort = null; }
        Object.values(activeFetches).forEach((f) => { try { f.controller?.abort(); } catch (_) { /* ignore */ } });
        timers.forEach((id) => window.clearTimeout(id));
        timers.clear();
        window.clearTimeout(cacheWriteTimer);
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
        root.removeEventListener('click', onRootClick);
        root.removeEventListener('keydown', onRootKeydown);
        root.removeEventListener('scroll', onScroll, true);
        if (typeof unsubNewsInner === 'function') unsubNewsInner();
        if (typeof unsubWeatherInner === 'function') unsubWeatherInner();
        else if (unsubWeatherInner && typeof unsubWeatherInner.unsubscribe === 'function') unsubWeatherInner.unsubscribe();
      },
    };
  },
};
