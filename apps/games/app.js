import { appbar, icon, escapeHTML } from '../shared.js';
import { ARCADE_META, ARCADE_LABELS, createArcadeGame } from './arcade.js';

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

const GAME_META = [
  { id: 'ttt', name: 'Tic-Tac-Toe', blurb: 'Three in a row', icon: 'grid', cat: 'Classic', art: 'linear-gradient(140deg, #10245c 0%, #2f5fd6 52%, #7fb4ff 100%)' },
  { id: 'memory', name: 'Memory Match', blurb: 'Find every pair', icon: 'layers', cat: 'Memory', art: 'linear-gradient(140deg, #3d1458 0%, #9b3bc4 52%, #ff9ad5 100%)' },
  { id: 'math', name: 'Quick Math', blurb: '45-second sprint', icon: 'sparkle', cat: 'Quick', art: 'linear-gradient(140deg, #7a2b0a 0%, #d86a1e 52%, #ffd36e 100%)' },
  { id: '2048', name: '2048', blurb: 'Merge to the top', icon: 'square', cat: 'Puzzle', art: 'linear-gradient(140deg, #4d2b0a 0%, #b9822e 50%, #f3d27a 100%)' },
  { id: 'reaction', name: 'Reaction Tap', blurb: 'Beat the green light', icon: 'speed', cat: 'Reflex', art: 'linear-gradient(140deg, #08382a 0%, #0f8f5f 52%, #7cf0b4 100%)' },
  ...ARCADE_META,
];
const ARCADE_IDS = new Set(ARCADE_META.map((m) => m.id));
const GAME_CATS = ['All', 'Quick', 'Puzzle', 'Reflex', 'Memory', 'Word', 'Strategy', 'Logic', 'Classic'];

const MEMORY_GLYPHS = ['🚀', '🌙', '⭐', '🍋', '🌈', '🎧', '🔥', '🪐'];

function ensureGames(state) {
  const g = state.games && typeof state.games === 'object' ? state.games : {};
  const tttRaw = g.ttt && typeof g.ttt === 'object' ? g.ttt : {};
  g.ttt = {
    x: Math.max(0, Math.round(Number(tttRaw.x) || 0)),
    o: Math.max(0, Math.round(Number(tttRaw.o) || 0)),
    draw: Math.max(0, Math.round(Number(tttRaw.draw) || 0)),
  };
  const sRaw = g.stats && typeof g.stats === 'object' ? g.stats : {};
  g.stats = {
    played: Math.max(0, Math.round(Number(sRaw.played) || 0)),
    wins: Math.max(0, Math.round(Number(sRaw.wins) || 0)),
    losses: Math.max(0, Math.round(Number(sRaw.losses) || 0)),
    draws: Math.max(0, Math.round(Number(sRaw.draws) || 0)),
  };
  const scRaw = g.scores && typeof g.scores === 'object' ? g.scores : {};
  g.scores = {
    memoryBest: Math.max(0, Math.round(Number(scRaw.memoryBest) || 0)),
    memoryTimeBest: Math.max(0, Math.round(Number(scRaw.memoryTimeBest) || 0)),
    mathBest: Math.max(0, Math.round(Number(scRaw.mathBest) || 0)),
    game2048Best: Math.max(0, Math.round(Number(scRaw.game2048Best) || 0)),
    reactionBest: Math.max(0, Math.round(Number(scRaw.reactionBest) || 0)),
    reactionAvg: Math.max(0, Math.round(Number(scRaw.reactionAvg) || 0)),
    reactionRounds: Math.max(0, Math.round(Number(scRaw.reactionRounds) || 0)),
  };
  g.achievements = Array.isArray(g.achievements) ? g.achievements.filter((x) => typeof x === 'string') : [];
  g.playedGames = Array.isArray(g.playedGames) ? g.playedGames.filter((x) => typeof x === 'string') : [];
  g.recent = Array.isArray(g.recent) ? g.recent.filter((r) => r && typeof r === 'object').slice(0, 8) : [];
  state.games = g;
  return g;
}

function evaluateAchievements(g) {
  const set = new Set(g.achievements);
  const tests = [
    ['first-win', g.stats.wins >= 1],
    ['ttt-champ', g.ttt.x + g.ttt.o >= 3],
    ['memory-master', g.scores.memoryBest > 0],
    ['math-whiz', g.scores.mathBest >= 10],
    ['2048-club', g.scores.game2048Best >= 2048],
    ['lightning', g.scores.reactionBest > 0 && g.scores.reactionBest <= 300],
    ['marathon', g.stats.played >= 10],
    ['collector', ['ttt', 'memory', 'math', '2048', 'reaction'].every((id) => g.playedGames.includes(id))],
    ['arcade-explorer', ARCADE_META.filter((m) => g.playedGames.includes(m.id)).length >= 5],
    ['puzzle-pro', Number(g.scores.puzzle) > 0 || Number(g.scores.lights) > 0],
  ];
  const fresh = [];
  for (const [id, ok] of tests) {
    if (ok && !set.has(id)) { set.add(id); fresh.push(id); }
  }
  g.achievements = [...set];
  return fresh;
}

function bestLabel(g, id) {
  switch (id) {
    case 'ttt': {
      const total = g.ttt.x + g.ttt.o;
      return total ? `${total} win${total === 1 ? '' : 's'}` : 'No rounds yet';
    }
    case 'memory': return g.scores.memoryBest ? `${g.scores.memoryBest} moves` : 'No clears yet';
    case 'math': return g.scores.mathBest ? `${g.scores.mathBest} pts` : 'No score yet';
    case '2048': return g.scores.game2048Best ? `${g.scores.game2048Best} pts` : 'No score yet';
    case 'reaction': return g.scores.reactionBest ? `${g.scores.reactionBest} ms` : 'No runs yet';
    default: {
      if (ARCADE_IDS.has(id)) return g.scores[id] ? `${g.scores[id]}` : 'Not played';
      return '—';
    }
  }
}

function fmtSecs(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

function winnerOf(board) {
  for (const [a, b, c] of LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return { mark: board[a], line: [a, b, c] };
  }
  return board.every(Boolean) ? { mark: 'draw', line: [] } : null;
}

/* ------------------------------------------------------------------ 2048 core */
function slideLine(line, dir) {
  // dir: 1 pushes toward index 0, -1 pushes toward the end
  const seq = dir === 1 ? line.slice() : line.slice().reverse();
  const nums = seq.filter((v) => v);
  const out = [];
  let gained = 0;
  for (let i = 0; i < nums.length; i++) {
    if (i + 1 < nums.length && nums[i] === nums[i + 1]) {
      const merged = nums[i] * 2;
      out.push(merged);
      gained += merged;
      i++;
    } else {
      out.push(nums[i]);
    }
  }
  while (out.length < 4) out.push(0);
  return { line: dir === 1 ? out : out.reverse(), gained };
}

function moveBoard(board, dir) {
  const next = Array(16).fill(0);
  let gained = 0;
  let moved = false;
  if (dir === 'left' || dir === 'right') {
    const d = dir === 'left' ? 1 : -1;
    for (let r = 0; r < 4; r++) {
      const row = [board[r * 4], board[r * 4 + 1], board[r * 4 + 2], board[r * 4 + 3]];
      const res = slideLine(row, d);
      gained += res.gained;
      for (let c = 0; c < 4; c++) next[r * 4 + c] = res.line[c];
    }
  } else {
    const d = dir === 'up' ? 1 : -1;
    for (let c = 0; c < 4; c++) {
      const col = [board[c], board[4 + c], board[8 + c], board[12 + c]];
      const res = slideLine(col, d);
      gained += res.gained;
      for (let r = 0; r < 4; r++) next[r * 4 + c] = res.line[r];
    }
  }
  for (let i = 0; i < 16; i++) if (next[i] !== board[i]) moved = true;
  return { board: next, gained, moved };
}

function hasMoves(board) {
  if (board.some((v) => !v)) return true;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const v = board[r * 4 + c];
      if (c < 3 && v === board[r * 4 + c + 1]) return true;
      if (r < 3 && v === board[(r + 1) * 4 + c]) return true;
    }
  }
  return false;
}

function spawnTile(board) {
  const empty = [];
  for (let i = 0; i < 16; i++) if (!board[i]) empty.push(i);
  if (!empty.length) return -1;
  const idx = empty[Math.floor(Math.random() * empty.length)];
  board[idx] = Math.random() < 0.9 ? 2 : 4;
  return idx;
}

function tierFor(v) {
  if (v <= 2) return 1;
  if (v <= 4) return 2;
  if (v <= 8) return 3;
  if (v <= 16) return 4;
  if (v <= 32) return 5;
  if (v <= 64) return 6;
  if (v <= 128) return 7;
  if (v <= 256) return 8;
  if (v <= 512) return 9;
  if (v <= 1024) return 10;
  if (v <= 2048) return 11;
  return 12;
}

/* ================================================================== app */
export default {
  id: 'games',
  name: 'Games',
  blurb: 'Fifteen games in one arcade store',
  accent: '#ff375f',
  mount(root, ctx) {
    const state = ctx.state;
    const g = ensureGames(state);
    let selected = null;
    let hubCat = 'All';
    let arcadeGame = null;
    let toast = '';
    let toastTimer = 0;

    /* ---------------- per-game state ---------------- */
    let board = Array(9).fill('');
    let turn = 'X';
    let result = null;

    let mem = null;
    let memTimerId = 0;
    let memLockTimer = 0;

    let math = null;
    let mathTimerId = 0;

    let b2048 = null;
    let board2048Start = null;

    let react = null;
    let reactTimerId = 0;

    const persist = () => { try { ctx.host.persist(); } catch (_) { /* ignore */ } };

    const flashToast = (text) => {
      toast = text;
      window.clearTimeout(toastTimer);
      renderToast();
      toastTimer = window.setTimeout(() => { toast = ''; renderToast(); }, 2200);
    };

    const renderToast = () => {
      const el = root.querySelector('#gm-toast');
      if (!el) return;
      el.textContent = toast;
      el.classList.toggle('is-visible', !!toast);
    };

    const recordResult = (gameId, outcome, scoreText = '') => {
      g.stats.played += 1;
      if (outcome === 'win') g.stats.wins += 1;
      else if (outcome === 'loss') g.stats.losses += 1;
      else if (outcome === 'draw') g.stats.draws += 1;
      if (!g.playedGames.includes(gameId)) g.playedGames.push(gameId);
      g.recent.unshift({ game: gameId, outcome, score: scoreText, ts: Date.now() });
      g.recent = g.recent.slice(0, 8);
      const before = new Set(g.achievements);
      evaluateAchievements(g);
      const fresh = g.achievements.filter((id) => !before.has(id));
      persist();
      if (fresh.length) flashToast(`Trophy unlocked · ${fresh.length} new`);
    };

    /* ---------------- timers ---------------- */
    const stopMemoryTimer = () => {
      if (memTimerId) { window.clearInterval(memTimerId); memTimerId = 0; }
      window.clearTimeout(memLockTimer);
      memLockTimer = 0;
    };
    const stopMathTimer = () => {
      if (mathTimerId) { window.clearInterval(mathTimerId); mathTimerId = 0; }
    };
    const stopReactTimer = () => {
      if (reactTimerId) { window.clearTimeout(reactTimerId); reactTimerId = 0; }
    };
    const clearGameTimers = () => {
      stopMemoryTimer();
      stopMathTimer();
      stopReactTimer();
    };

    /* ---------------- init new games ---------------- */
    const resetTtt = (nextTurn) => {
      board = Array(9).fill('');
      turn = nextTurn || 'X';
      result = null;
    };

    const startMemory = () => {
      stopMemoryTimer();
      const deck = [...MEMORY_GLYPHS, ...MEMORY_GLYPHS]
        .map((sym, i) => ({ key: `${i}-${Math.random().toString(36).slice(2, 6)}`, sym, gid: MEMORY_GLYPHS.indexOf(sym), flipped: false, matched: false }))
        .sort(() => Math.random() - 0.5);
      mem = { cards: deck, flips: [], moves: 0, startedAt: 0, endedAt: 0, locked: false, done: false };
    };

    const newMathQuestion = () => {
      const ops = ['+', '−', '×'];
      const op = ops[Math.floor(Math.random() * ops.length)];
      let a;
      let b;
      let answer;
      if (op === '×') {
        a = 2 + Math.floor(Math.random() * 11);
        b = 2 + Math.floor(Math.random() * 11);
        answer = a * b;
      } else if (op === '−') {
        a = 8 + Math.floor(Math.random() * 20);
        b = 1 + Math.floor(Math.random() * (a - 1));
        answer = a - b;
      } else {
        a = 5 + Math.floor(Math.random() * 40);
        b = 2 + Math.floor(Math.random() * 30);
        answer = a + b;
      }
      const choices = new Set([answer]);
      let guard = 0;
      while (choices.size < 4 && guard < 80) {
        guard++;
        const delta = [-12, -9, -6, -4, -3, -2, -1, 1, 2, 3, 4, 6, 9, 12][Math.floor(Math.random() * 14)];
        const cand = answer + delta;
        if (cand > 0 && cand !== answer) choices.add(cand);
      }
      const options = [...choices].sort(() => Math.random() - 0.5);
      return { a, b, op, answer, options };
    };

    const startMath = () => {
      stopMathTimer();
      math = { score: 0, timeLeft: 45, q: newMathQuestion(), locked: false, done: false, picked: null, wasRight: false };
      mathTimerId = window.setInterval(() => {
        if (!math || math.done) return;
        math.timeLeft = Math.max(0, math.timeLeft - 1);
        const t = root.querySelector('[data-gm-math-time]');
        if (t) t.textContent = `${math.timeLeft}s`;
        const bar = root.querySelector('[data-gm-math-bar]');
        if (bar) bar.style.transform = `scaleX(${(math.timeLeft / 45).toFixed(3)})`;
        if (math.timeLeft <= 0) endMath();
      }, 1000);
    };

    const endMath = () => {
      if (!math || math.done) return;
      math.done = true;
      math.locked = true;
      stopMathTimer();
      const score = math.score;
      const prevBest = g.scores.mathBest;
      if (score > g.scores.mathBest) g.scores.mathBest = score;
      recordResult('math', score >= 5 ? 'win' : 'loss', `${score} pts`);
      renderStage(true);
      if (score > prevBest) flashToast(`New best · ${score} points`);
    };

    const start2048 = () => {
      const b = Array(16).fill(0);
      spawnTile(b);
      spawnTile(b);
      b2048 = { board: b, score: 0, won: false, over: false, recorded: false, cont: false };
    };

    const startReact = () => {
      stopReactTimer();
      react = { phase: 'idle', goAt: 0, timeout: 0 };
    };

    /* ---------------- render: hub ---------------- */
    const hubHTML = () => {
      const played = g.stats.played;
      const list = GAME_META.filter((m) => hubCat === 'All' || m.cat === hubCat);
      const featured = ARCADE_META[0];
      const showCenter = hubCat === 'All';
      return `
        <div class="app-page app-page--games gm-page">
          ${appbar(this, `${played} round${played === 1 ? '' : 's'} played · scores stay on this device`)}
          <div class="gm-body hide-scrollbar">
            <section class="gm-hero" aria-label="Horizon Arcade">
              <div class="gm-hero__copy">
                <span class="gm-hero__eyebrow">${icon('store', 13, 2)} Horizon Arcade</span>
                <h2>${GAME_META.length} games. Zero installs.</h2>
                <p>Small, fast games that open instantly and keep your best scores on this device.</p>
                <button class="gm-hero__cta ripple-host" type="button" data-gm-open="${featured.id}">${icon('play', 14)} Play ${escapeHTML(featured.name)}</button>
              </div>
              <div class="gm-hero__art" style="--gm-art:${featured.art}" aria-hidden="true"><span>${icon(featured.icon, 40, 1.7)}</span></div>
            </section>
            <div class="gm-cats" role="tablist" aria-label="Game categories">
              ${GAME_CATS.map((c) => `<button class="gm-cat ripple-host${hubCat === c ? ' is-active' : ''}" type="button" role="tab" aria-selected="${hubCat === c}" data-gm-cat="${c}">${c}</button>`).join('')}
            </div>
            <div class="gm-section-head"><strong>${hubCat === 'All' ? 'Top picks' : hubCat}</strong><span>${list.length} game${list.length === 1 ? '' : 's'}</span></div>
            <div class="gm-grid">
              ${list.map((m, i) => `
                <button class="gm-tile ripple-host" type="button" data-gm-open="${m.id}" style="--gm-art:${m.art};--i:${i}" aria-label="Play ${escapeHTML(m.name)}">
                  <span class="gm-tile__art" aria-hidden="true">
                    <span class="gm-tile__orb"></span>
                    <span class="gm-tile__icon">${icon(m.icon, 28, 1.9)}</span>
                    <span class="gm-tile__cat">${escapeHTML(m.cat || 'Game')}</span>
                    <span class="gm-tile__play">${icon('play', 15)}</span>
                  </span>
                  <span class="gm-tile__meta">
                    <strong>${escapeHTML(m.name)}</strong>
                    <small>${escapeHTML(m.blurb)}</small>
                  </span>
                  <span class="gm-tile__best"><i>${escapeHTML(ARCADE_IDS.has(m.id) ? ARCADE_LABELS[m.id] || 'Best' : 'Best')}</i><b>${escapeHTML(bestLabel(g, m.id))}</b></span>
                </button>`).join('')}
              ${showCenter ? `<button class="gm-tile gm-tile--center ripple-host" type="button" data-gm-open="game-center" style="--gm-art:linear-gradient(140deg,#4a3908 0%,#b38b16 52%,#ffe066 100%);--i:${list.length}" aria-label="Open Game Center">
                <span class="gm-tile__art" aria-hidden="true">
                  <span class="gm-tile__orb"></span>
                  <span class="gm-tile__icon">${icon('star', 28, 2)}</span>
                  <span class="gm-tile__play">${icon('arrowRight', 15)}</span>
                </span>
                <span class="gm-tile__meta">
                  <strong>Game Center</strong>
                  <small>Trophies and records</small>
                </span>
                <span class="gm-tile__best"><i>Trophies</i><b>${g.achievements.length} / 10</b></span>
              </button>` : ''}
            </div>
          </div>
        </div>`;
    };

    /* ---------------- render: game shells ---------------- */
    const headerHTML = (id, statText) => {
      const meta = GAME_META.find((m) => m.id === id);
      return `
        <div class="gm-play__top">
          <button class="gm-back ripple-host" type="button" data-gm-back aria-label="Back to games">${icon('chevronLeft', 18, 2.2)}<span>Games</span></button>
          <div class="gm-play__title">
            <span class="gm-play__badge" style="--gm-art:${meta.art}">${icon(meta.icon, 15, 2)}</span>
            <strong>${escapeHTML(meta.name)}</strong>
          </div>
          <div class="gm-play__stat">${statText}</div>
        </div>`;
    };

    const tttHTML = () => {
      const status = result
        ? result.mark === 'draw' ? 'Draw' : `${result.mark} wins`
        : `${turn}’s turn`;
      return `
        ${headerHTML('ttt', `<span><small>X</small><b>${g.ttt.x}</b></span><span><small>Draw</small><b>${g.ttt.draw}</b></span><span><small>O</small><b>${g.ttt.o}</b></span>`)}
        <div class="gm-stage gm-stage--ttt">
          <div class="gm-ttt-wrap">
            <div class="gm-ttt" role="grid" aria-label="Tic tac toe board">
              ${board.map((mark, i) => {
                const win = result?.line?.includes(i);
                return `<button class="gm-ttt__cell ripple-host${mark ? ' is-filled' : ''}${win ? ' is-win' : ''} gm-ttt__cell--${mark ? mark.toLowerCase() : 'empty'}" type="button" role="gridcell" data-gm-ttt="${i}" ${mark || result ? 'disabled' : ''} aria-label="Cell ${i + 1}${mark ? `, ${mark}` : ', empty'}">${mark ? `<span>${mark}</span>` : ''}</button>`;
              }).join('')}
            </div>
          </div>
          <aside class="gm-side">
            <div class="gm-side__status gm-side__status--${result ? (result.mark === 'draw' ? 'draw' : result.mark.toLowerCase()) : turn.toLowerCase()}">
              <span>${result ? icon('star', 16, 2) : icon('gamepad', 16, 2)}</span>
              <strong>${escapeHTML(status)}</strong>
            </div>
            <button class="app-btn app-btn--filled ripple-host" type="button" data-gm-ttt-new>${icon('refresh', 15)} New round</button>
            <button class="app-btn app-btn--tonal ripple-host" type="button" data-gm-ttt-reset>${icon('trash', 15)} Reset score</button>
          </aside>
        </div>`;
    };

    const memoryHTML = () => {
      const elapsed = mem.done ? mem.endedAt - mem.startedAt : (mem.startedAt ? performance.now() - mem.startedAt : 0);
      return `
        ${headerHTML('memory', `<span><small>Moves</small><b data-gm-mem-moves>${mem.moves}</b></span><span><small>Time</small><b data-gm-mem-time>${fmtSecs(elapsed)}</b></span>`)}
        <div class="gm-stage gm-stage--memory">
          <div class="gm-mem-wrap">
            <div class="gm-mem" role="grid" aria-label="Memory match board">
              ${mem.cards.map((c, i) => `
                <button class="gm-mem__card ripple-host${c.flipped || c.matched ? ' is-up' : ''}${c.matched ? ' is-matched' : ''}" type="button" data-gm-mem="${i}" style="--gm-card-hue:${(c.gid * 45 + 200) % 360}" aria-label="Card ${i + 1}${c.matched ? ', matched' : c.flipped ? `, ${c.sym}` : ''}" ${c.matched || mem.locked ? 'disabled' : ''}>
                  <span class="gm-mem__inner">
                    <span class="gm-mem__face gm-mem__face--back">${icon('sparkle', 20, 1.8)}</span>
                    <span class="gm-mem__face gm-mem__face--front"><b>${c.sym}</b></span>
                  </span>
                </button>`).join('')}
            </div>
          </div>
          <aside class="gm-side">
            ${mem.done ? `
              <div class="gm-side__status gm-side__status--win gm-anim-pop"><span>${icon('star', 16, 2)}</span><strong>Cleared</strong></div>
              <p class="gm-side__note">${mem.moves} moves · ${fmtSecs(mem.endedAt - mem.startedAt)}</p>
              <button class="app-btn app-btn--filled ripple-host" type="button" data-gm-mem-new>${icon('refresh', 15)} Play again</button>
            ` : `
              <div class="gm-side__status"><span>${icon('layers', 16, 2)}</span><strong>${mem.cards.filter((c) => c.matched).length / 2} / 8 pairs</strong></div>
              <p class="gm-side__note">Best: ${g.scores.memoryBest ? `${g.scores.memoryBest} moves` : '—'}</p>
              <button class="app-btn app-btn--tonal ripple-host" type="button" data-gm-mem-new>${icon('refresh', 15)} Restart</button>
            `}
          </aside>
        </div>`;
    };

    const mathOptClass = (opt) => {
      if (!math.picked) return '';
      if (opt === math.q.answer) return ' is-right';
      if (opt === math.picked) return ' is-wrong';
      return ' is-dim';
    };

    const mathHTML = () => {
      if (math.done) {
        return `
          ${headerHTML('math', `<span><small>Best</small><b>${g.scores.mathBest}</b></span>`)}
          <div class="gm-stage gm-stage--center">
            <div class="gm-result gm-anim-pop">
              <span class="gm-result__icon">${icon('star', 32, 2)}</span>
              <strong>${math.score} point${math.score === 1 ? '' : 's'}</strong>
              <small>${math.score > 0 && math.score >= g.scores.mathBest ? 'Personal best' : `Best: ${g.scores.mathBest} points`}</small>
              <div class="gm-result__actions">
                <button class="app-btn app-btn--filled ripple-host" type="button" data-gm-math-new>${icon('refresh', 15)} Play again</button>
                <button class="app-btn app-btn--tonal ripple-host" type="button" data-gm-back>${icon('chevronLeft', 15)} Games</button>
              </div>
            </div>
          </div>`;
      }
      return `
        ${headerHTML('math', `<span><small>Score</small><b data-gm-math-score>${math.score}</b></span><span><small>Time</small><b data-gm-math-time>${math.timeLeft}s</b></span>`)}
        <div class="gm-stage gm-stage--math">
          <div class="gm-math__bar"><i data-gm-math-bar style="transform:scaleX(${(math.timeLeft / 45).toFixed(3)})"></i></div>
          <div class="gm-math">
            <div class="gm-math__q" data-gm-math-q><span>${math.q.a}</span><i>${math.q.op}</i><span>${math.q.b}</span><b>=</b><em>?</em></div>
            <div class="gm-math__opts">
              ${math.q.options.map((opt) => `<button class="gm-math__opt ripple-host${mathOptClass(opt)}" type="button" data-gm-math-opt="${opt}" ${math.locked ? 'disabled' : ''}>${opt}</button>`).join('')}
            </div>
          </div>
        </div>`;
    };

    const board2048HTML = () => {
      const b = b2048;
      return `
        ${headerHTML('2048', `<span><small>Score</small><b data-gm-2048-score>${b.score}</b></span><span><small>Best</small><b>${Math.max(g.scores.game2048Best, b.score)}</b></span>`)}
        <div class="gm-stage gm-stage--2048">
          <div class="gm-2048-wrap">
            <div class="gm-2048" data-gm-2048-board role="grid" aria-label="2048 board">
              ${b.board.map((v, i) => `
                <div class="gm-2048__cell" role="gridcell" aria-label="${v ? `Tile ${v}` : 'Empty'}">
                  ${v ? `<span class="gm-2048__tile gm-2048__tile--t${tierFor(v)}${v === 2048 ? ' is-gold' : ''}">${v}</span>` : ''}
                </div>`).join('')}
              ${b.over ? `
                <div class="gm-2048__overlay gm-anim-pop">
                  <strong>${b.score} points</strong>
                  <small>${b.score >= g.scores.game2048Best && b.score > 0 ? 'Personal best' : `Best: ${g.scores.game2048Best} points`}</small>
                  <button class="app-btn app-btn--filled ripple-host" type="button" data-gm-2048-new>${icon('refresh', 15)} New game</button>
                </div>` : b.won && !b.cont ? `
                <div class="gm-2048__overlay gm-2048__overlay--win gm-anim-pop">
                  <strong>2048!</strong>
                  <small>You reached the gold tile</small>
                  <div class="gm-result__actions">
                    <button class="app-btn app-btn--filled ripple-host" type="button" data-gm-2048-continue>Keep going</button>
                    <button class="app-btn app-btn--tonal ripple-host" type="button" data-gm-2048-new>New game</button>
                  </div>
                </div>` : ''}
            </div>
          </div>
          <aside class="gm-side gm-side--2048">
            <div class="gm-dpad" aria-label="Move tiles">
              <button class="gm-dpad__btn gm-dpad__btn--up ripple-host" type="button" data-gm-2048-move="up" aria-label="Move up">↑</button>
              <button class="gm-dpad__btn gm-dpad__btn--left ripple-host" type="button" data-gm-2048-move="left" aria-label="Move left">←</button>
              <span class="gm-dpad__hub">${icon('grid', 15, 2)}</span>
              <button class="gm-dpad__btn gm-dpad__btn--right ripple-host" type="button" data-gm-2048-move="right" aria-label="Move right">→</button>
              <button class="gm-dpad__btn gm-dpad__btn--down ripple-host" type="button" data-gm-2048-move="down" aria-label="Move down">↓</button>
            </div>
            <button class="app-btn app-btn--tonal ripple-host" type="button" data-gm-2048-new>${icon('refresh', 15)} New game</button>
          </aside>
        </div>`;
    };

    const reactHTML = () => {
      const r = react;
      const phase = r.phase;
      const padText = phase === 'wait' ? 'Wait for green…'
        : phase === 'go' ? 'Tap now!'
          : phase === 'early' ? 'Too soon'
            : phase === 'done' ? `${r.last} ms`
              : 'Ready?';
      return `
        ${headerHTML('reaction', `<span><small>Best</small><b>${g.scores.reactionBest ? `${g.scores.reactionBest} ms` : '—'}</b></span><span><small>Average</small><b>${g.scores.reactionAvg ? `${g.scores.reactionAvg} ms` : '—'}</b></span>`)}
        <div class="gm-stage gm-stage--reaction">
          <button class="gm-react gm-react--${phase} ripple-host" type="button" data-gm-react-tap aria-label="Reaction pad">
            <span class="gm-react__ring" aria-hidden="true"></span>
            <span class="gm-react__icon">${icon(phase === 'go' ? 'speed' : phase === 'early' ? 'close' : phase === 'done' ? 'star' : 'timer', 30, 2)}</span>
            <strong>${escapeHTML(padText)}</strong>
            <small>${phase === 'idle' ? 'Start a round, then tap the moment it turns green' : phase === 'wait' ? 'Hold steady' : phase === 'go' ? 'Go!' : phase === 'early' ? 'That one did not count' : phase === 'done' ? (r.last <= 300 ? 'Lightning fast' : r.last <= 450 ? 'Quick hands' : 'Nice tap') : ''}</small>
          </button>
          <aside class="gm-side">
            <div class="gm-side__status"><span>${icon('speed', 16, 2)}</span><strong>${g.scores.reactionRounds} run${g.scores.reactionRounds === 1 ? '' : 's'}</strong></div>
            <p class="gm-side__note">Best ${g.scores.reactionBest ? `${g.scores.reactionBest} ms` : '—'} · Avg ${g.scores.reactionAvg ? `${g.scores.reactionAvg} ms` : '—'}</p>
            <button class="app-btn app-btn--filled ripple-host" type="button" data-gm-react-start>${icon(phase === 'wait' ? 'refresh' : 'play', 15)} ${phase === 'idle' ? 'Start round' : 'Restart'}</button>
          </aside>
        </div>`;
    };

    const stageHTML = () => {
      if (selected === 'ttt') return tttHTML();
      if (selected === 'memory') return memoryHTML();
      if (selected === 'math') return mathHTML();
      if (selected === '2048') return board2048HTML();
      if (selected === 'reaction') return reactHTML();
      if (arcadeGame) return arcadeGame.html();
      return '';
    };

    const renderStage = () => {
      if (arcadeGame) return;
      const page = root.querySelector('.gm-play');
      if (!page) { render(); return; }
      page.innerHTML = stageHTML();
      renderToast();
    };

    const render = () => {
      const scrollTop = root.querySelector('.gm-body')?.scrollTop || 0;
      if (!selected) {
        root.innerHTML = hubHTML() + `<div class="gm-toast" id="gm-toast" role="status" aria-live="polite"></div>`;
      } else {
        root.innerHTML = `
          <div class="app-page app-page--games gm-page">
            <div class="gm-play gm-play--${selected}">${stageHTML()}</div>
          </div>
          <div class="gm-toast" id="gm-toast" role="status" aria-live="polite"></div>`;
      }
      const scroller = root.querySelector('.gm-body');
      if (scroller) scroller.scrollTop = scrollTop;
      if (arcadeGame) arcadeGame.mount(root.querySelector('.gm-play'));
      renderToast();
    };

    const openGame = (id) => {
      if (id === 'game-center') {
        clearGameTimers();
        try { ctx.host.openApp('game-center', root.querySelector('[data-gm-open="game-center"]')); } catch (_) { /* ignore */ }
        return;
      }
      if (!GAME_META.some((m) => m.id === id)) return;
      clearGameTimers();
      if (arcadeGame) { arcadeGame.destroy(); arcadeGame = null; }
      selected = id;
      if (ARCADE_IDS.has(id)) {
        arcadeGame = createArcadeGame(id, {
          scores: g.scores,
          persist,
          toast: (text) => flashToast(text),
          recordResult,
          headerHTML: (gid, statText) => headerHTML(gid, statText),
        });
      } else if (id === 'ttt') { if (result) resetTtt(result.mark === 'X' ? 'O' : 'X'); }
      else if (id === 'memory') startMemory();
      else if (id === 'math') startMath();
      else if (id === '2048') start2048();
      else if (id === 'reaction') startReact();
      render();
    };

    const leaveGame = () => {
      clearGameTimers();
      if (arcadeGame) { arcadeGame.destroy(); arcadeGame = null; }
      selected = null;
      render();
    };

    /* ---------------- game actions ---------------- */
    const tttClick = (i) => {
      if (board[i] || result || i < 0 || i > 8) return;
      board[i] = turn;
      const res = winnerOf(board);
      if (res) {
        result = res;
        if (res.mark === 'draw') { g.ttt.draw += 1; recordResult('ttt', 'draw', 'Draw'); }
        else if (res.mark === 'X') { g.ttt.x += 1; recordResult('ttt', 'win', 'X wins'); }
        else { g.ttt.o += 1; recordResult('ttt', 'win', 'O wins'); }
      } else {
        turn = turn === 'X' ? 'O' : 'X';
      }
      renderStage();
    };

    const memClick = (i) => {
      const c = mem?.cards[i];
      if (!mem || !c || mem.locked || mem.done || c.matched || c.flipped) return;
      if (!mem.startedAt) {
        mem.startedAt = performance.now();
        if (memTimerId) window.clearInterval(memTimerId);
        memTimerId = window.setInterval(() => {
          if (!mem || mem.done) return;
          const t = root.querySelector('[data-gm-mem-time]');
          if (t) t.textContent = fmtSecs(performance.now() - mem.startedAt);
        }, 200);
      }
      c.flipped = true;
      mem.flips.push(i);
      if (mem.flips.length === 2) {
        mem.moves += 1;
        const [a, b] = mem.flips.map((idx) => mem.cards[idx]);
        mem.flips = [];
        if (a.sym === b.sym) {
          a.matched = true;
          b.matched = true;
          if (mem.cards.every((card) => card.matched)) {
            mem.done = true;
            mem.endedAt = performance.now();
            if (memTimerId) { window.clearInterval(memTimerId); memTimerId = 0; }
            const secs = Math.max(1, Math.round((mem.endedAt - mem.startedAt) / 1000));
            const prevBest = g.scores.memoryBest;
            if (!g.scores.memoryBest || mem.moves < g.scores.memoryBest) g.scores.memoryBest = mem.moves;
            if (!g.scores.memoryTimeBest || secs < g.scores.memoryTimeBest) g.scores.memoryTimeBest = secs;
            recordResult('memory', 'win', `${mem.moves} moves`);
            render();
            if (!prevBest) flashToast('New best · Memory cleared');
            return;
          }
        } else {
          mem.locked = true;
          window.clearTimeout(memLockTimer);
          memLockTimer = window.setTimeout(() => {
            if (!mem) return;
            a.flipped = false;
            b.flipped = false;
            mem.locked = false;
            render();
          }, 680);
        }
      }
      render();
    };

    const mathPick = (opt) => {
      if (!math || math.done || math.locked || !Number.isFinite(opt)) return;
      math.picked = opt;
      math.wasRight = opt === math.q.answer;
      if (math.wasRight) math.score += 1;
      math.locked = true;
      render();
      const scoreEl = root.querySelector('[data-gm-math-score]');
      if (scoreEl) scoreEl.textContent = String(math.score);
      window.setTimeout(() => {
        if (!math || math.done) return;
        math.picked = null;
        math.locked = false;
        if (math.wasRight) math.q = newMathQuestion();
        render();
      }, math.wasRight ? 220 : 520);
    };

    const applyMove2048 = (dir) => {
      if (!b2048 || b2048.over || (b2048.won && !b2048.cont)) return;
      const res = moveBoard(b2048.board, dir);
      if (!res.moved) return;
      b2048.board = res.board;
      b2048.score += res.gained;
      spawnTile(b2048.board);
      if (b2048.board.includes(2048) && !b2048.won) b2048.won = true;
      if (!hasMoves(b2048.board)) {
        b2048.over = true;
        if (!b2048.recorded) {
          b2048.recorded = true;
          const prev = g.scores.game2048Best;
          if (b2048.score > g.scores.game2048Best) g.scores.game2048Best = b2048.score;
          recordResult('2048', b2048.score >= 2048 ? 'win' : 'loss', `${b2048.score} pts`);
          if (b2048.score > prev) window.setTimeout(() => flashToast(`New best · ${b2048.score} points`), 30);
        }
      } else if (b2048.score > g.scores.game2048Best) {
        g.scores.game2048Best = b2048.score;
        persist();
      }
      if (b2048.board.includes(2048) && !b2048.recorded) {
        // Unlock the 2048 trophy the moment the gold tile appears.
        g.scores.game2048Best = Math.max(g.scores.game2048Best, b2048.score);
        if (!g.playedGames.includes('2048')) g.playedGames.push('2048');
        const before = new Set(g.achievements);
        evaluateAchievements(g);
        if (g.achievements.length > before.size) flashToast('Trophy unlocked · 2048 Club');
        persist();
      }
      renderStage();
    };

    const startReactRound = () => {
      stopReactTimer();
      react = { phase: 'wait', goAt: 0, timeout: 0 };
      render();
      const delay = 1200 + Math.random() * 2600;
      reactTimerId = window.setTimeout(() => {
        if (!react || react.phase !== 'wait') return;
        react.phase = 'go';
        react.goAt = performance.now();
        render();
      }, delay);
    };

    const reactTap = () => {
      if (!react) return;
      if (react.phase === 'idle' || react.phase === 'early' || react.phase === 'done') {
        if (react.phase === 'idle' || react.phase === 'early' || react.phase === 'done') startReactRound();
        return;
      }
      if (react.phase === 'wait') {
        stopReactTimer();
        react.phase = 'early';
        render();
        try { if (navigator.vibrate) navigator.vibrate(20); } catch (_) { /* optional */ }
        return;
      }
      if (react.phase === 'go') {
        const ms = Math.max(1, Math.round(performance.now() - react.goAt));
        react.phase = 'done';
        react.last = ms;
        const prevBest = g.scores.reactionBest;
        const rounds = g.scores.reactionRounds + 1;
        const prevTotal = (g.scores.reactionAvg || 0) * g.scores.reactionRounds;
        g.scores.reactionRounds = rounds;
        g.scores.reactionAvg = Math.round((prevTotal + ms) / rounds);
        if (!g.scores.reactionBest || ms < g.scores.reactionBest) g.scores.reactionBest = ms;
        recordResult('reaction', 'win', `${ms} ms`);
        render();
        if (ms < prevBest || !prevBest) flashToast(`New best · ${ms} ms`);
      }
    };

    /* ---------------- events ---------------- */
    const onClick = (event) => {
      const open = event.target.closest('[data-gm-open]');
      if (open) { openGame(open.dataset.gmOpen); return; }
      const catBtn = event.target.closest('[data-gm-cat]');
      if (catBtn) {
        hubCat = catBtn.dataset.gmCat || 'All';
        render();
        const active = root.querySelector(`[data-gm-cat="${hubCat}"]`);
        if (active) active.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
        return;
      }
      if (event.target.closest('[data-gm-back]')) { leaveGame(); return; }
      if (arcadeGame && arcadeGame.onClick(event)) return;

      const tttCell = event.target.closest('[data-gm-ttt]');
      if (tttCell) { tttClick(Number(tttCell.dataset.gmTtt)); return; }
      if (event.target.closest('[data-gm-ttt-new]')) {
        resetTtt(result?.mark === 'X' ? 'O' : 'X');
        render();
        return;
      }
      if (event.target.closest('[data-gm-ttt-reset]')) {
        g.ttt.x = 0; g.ttt.o = 0; g.ttt.draw = 0;
        persist();
        render();
        return;
      }

      const memCard = event.target.closest('[data-gm-mem]');
      if (memCard) { memClick(Number(memCard.dataset.gmMem)); return; }
      if (event.target.closest('[data-gm-mem-new]')) { startMemory(); render(); return; }

      const mathOpt = event.target.closest('[data-gm-math-opt]');
      if (mathOpt) { mathPick(Number(mathOpt.dataset.gmMathOpt)); return; }
      if (event.target.closest('[data-gm-math-new]')) { startMath(); render(); return; }

      const moveBtn = event.target.closest('[data-gm-2048-move]');
      if (moveBtn) { applyMove2048(moveBtn.dataset.gm2048Move); return; }
      if (event.target.closest('[data-gm-2048-new]')) { start2048(); render(); return; }
      if (event.target.closest('[data-gm-2048-continue]')) {
        if (b2048) { b2048.cont = true; renderStage(true); }
        return;
      }

      if (event.target.closest('[data-gm-react-start]')) { startReactRound(); return; }
      if (event.target.closest('[data-gm-react-tap]')) { reactTap(); return; }
    };

    const onPointerDown = (event) => {
      if (selected !== '2048') return;
      const boardEl = event.target.closest('[data-gm-2048-board]');
      if (!boardEl) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      board2048Start = { id: event.pointerId, x: event.clientX, y: event.clientY };
    };

    const onPointerUp = (event) => {
      const s = board2048Start;
      if (!s || s.id !== event.pointerId) return;
      board2048Start = null;
      if (selected !== '2048' || event.type === 'pointercancel') return;
      const dx = event.clientX - s.x;
      const dy = event.clientY - s.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      if (Math.abs(dx) > Math.abs(dy)) applyMove2048(dx > 0 ? 'right' : 'left');
      else applyMove2048(dy > 0 ? 'down' : 'up');
    };

    const onKeyDown = (event) => {
      if (arcadeGame && arcadeGame.onKey(event)) return;
      if (selected !== '2048' || !b2048) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = event.target instanceof Element ? event.target.tagName : '';
      if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
      const map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
      if (!map[event.key]) return;
      event.preventDefault();
      event.stopPropagation();
      applyMove2048(map[event.key]);
    };

    root.addEventListener('click', onClick);
    root.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown, true);

    render();

    return {
      refresh() { renderStage(true); },
      destroy() {
        clearGameTimers();
        if (arcadeGame) { arcadeGame.destroy(); arcadeGame = null; }
        window.clearTimeout(toastTimer);
        window.clearTimeout(memLockTimer);
        root.removeEventListener('click', onClick);
        root.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
        window.removeEventListener('keydown', onKeyDown, true);
      },
    };
  },
};
