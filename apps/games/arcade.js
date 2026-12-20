/**
 * arcade.js — extra lightweight games for the HorizonOS Games store.
 * Every game is fully playable with taps (and some with keys), updates in
 * place, and stores its best score in state.games.scores.
 */

export const ARCADE_META = [
  { id: 'simon', name: 'Simon Says', blurb: 'Repeat the color pattern', icon: 'sparkle', cat: 'Memory', art: 'linear-gradient(140deg,#1d2b64 0%,#6a4fd8 52%,#f7a8ff 100%)' },
  { id: 'whack', name: 'Whack-a-Mole', blurb: '30-second reflex run', icon: 'speed', cat: 'Arcade', art: 'linear-gradient(140deg,#4a1d0a 0%,#d05a22 52%,#ffd36e 100%)' },
  { id: 'puzzle', name: 'Slide Puzzle', blurb: 'Order the 1–8 tiles', icon: 'grid', cat: 'Puzzle', art: 'linear-gradient(140deg,#0d3b3a 0%,#159a8a 52%,#8ff5df 100%)' },
  { id: 'lights', name: 'Lights Out', blurb: 'Switch every light off', icon: 'bulb', cat: 'Puzzle', art: 'linear-gradient(140deg,#2e2a0a 0%,#b99b1c 52%,#fff29a 100%)' },
  { id: 'rps', name: 'Rock Paper Scissors', blurb: 'First to three wins', icon: 'sun', cat: 'Quick', art: 'linear-gradient(140deg,#3a1740 0%,#b23aa0 52%,#ffb3ec 100%)' },
  { id: 'word', name: 'Word Guess', blurb: 'Six chances to spell it', icon: 'edit', cat: 'Word', art: 'linear-gradient(140deg,#15301d 0%,#2f9a4e 52%,#a6f5b9 100%)' },
  { id: 'mines', name: 'Minefield', blurb: 'Clear the 8×8 field', icon: 'shield', cat: 'Puzzle', art: 'linear-gradient(140deg,#1a1f2b 0%,#46536e 52%,#b8c8e8 100%)' },
  { id: 'odd', name: 'Odd One Out', blurb: 'Spot the different color', icon: 'eye', cat: 'Reflex', art: 'linear-gradient(140deg,#0e2a45 0%,#1b7ec4 52%,#9fe0ff 100%)' },
  { id: 'nim', name: 'Nim', blurb: 'Outsmart the pile keeper', icon: 'layers', cat: 'Strategy', art: 'linear-gradient(140deg,#2d1a10 0%,#975a2c 52%,#ffcf9a 100%)' },
  { id: 'guess', name: 'Number Hunt', blurb: 'Find 1–100 in eight tries', icon: 'focus', cat: 'Logic', art: 'linear-gradient(140deg,#22133f 0%,#6b3fd4 52%,#c6b0ff 100%)' },
];

export const ARCADE_LABELS = {
  simon: 'Best rounds', whack: 'Best hits', puzzle: 'Fewest moves', lights: 'Fewest moves',
  rps: 'Best streak', word: 'Words solved', mines: 'Best time', odd: 'Best score',
  nim: 'Wins', guess: 'Fewest tries',
};

const WORDS = ['HORIZON', 'DISPLAY', 'MUSIC', 'WEATHER', 'PLANET', 'GARDEN', 'SILVER', 'ROCKET', 'MIRROR', 'ORANGE', 'PUZZLE', 'STREAM', 'WINTER', 'FOREST', 'CAMERA', 'POCKET'];
const $ = (container, sel) => container.querySelector(sel);
const pad = (n) => String(n).padStart(2, '0');

export function createArcadeGame(id, opts) {
  const meta = ARCADE_META.find((m) => m.id === id);
  const scores = opts.scores || (opts.scores = {});
  const header = (stat) => opts.headerHTML(id, stat);

  const getBest = () => Number(scores[id]) || 0;
  const lowerIsBetter = id === 'puzzle' || id === 'lights' || id === 'guess' || id === 'mines';
  const setBest = (value, label = '') => {
    const prev = getBest();
    const better = prev === 0 || (lowerIsBetter ? value < prev : value > prev);
    if (better) { scores[id] = value; opts.persist?.(); }
    if (better && label) opts.toast?.(`New best · ${label}`);
    return better;
  };
  const finish = (outcome, scoreText) => { opts.recordResult(id, outcome, scoreText); };

  const timers = new Set();
  const later = (fn, ms) => { const t = window.setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const every = (fn, ms) => { const t = window.setInterval(fn, ms); timers.add(t); return t; };
  const clearTimers = () => { timers.forEach((t) => { window.clearInterval(t); window.clearTimeout(t); }); timers.clear(); };

  let container = null;
  const redraw = () => {
    if (!container) return;
    container.innerHTML = api.html();
    api.mount(container);
  };
  const fmtTime = (ms) => `${Math.floor(ms / 1000)}s`;

  /* ------------------------------------------------------------- games */
  const games = {
    simon: {
      init() { this.seq = []; this.round = 0; this.step = 0; this.playing = false; this.showing = false; this.active = -1; this.ended = false; },
      start() {
        clearTimers();
        this.seq = []; this.round = 0; this.step = 0; this.playing = true; this.ended = false;
        this.nextRound();
      },
      nextRound() {
        this.round += 1;
        this.seq.push(Math.floor(Math.random() * 4));
        this.step = 0;
        this.playing = true;
        this.showing = true;
        setBest(this.round);
        this.playSeq();
        redraw();
      },
      playSeq() {
        let i = 0;
        const flash = () => {
          if (!this.showing) return;
          if (i >= this.seq.length) { this.active = -1; this.showing = false; redraw(); return; }
          const c = this.seq[i];
          this.active = c; redraw();
          later(() => { if (this.active === c) { this.active = -1; redraw(); } }, 260);
          i += 1;
          later(flash, 380);
        };
        later(flash, 420);
      },
      pick(c) {
        if (!this.playing || this.showing || this.ended) return;
        this.active = c; redraw();
        later(() => { if (this.active === c) { this.active = -1; redraw(); } }, 180);
        if (this.seq[this.step] === c) {
          this.step += 1;
          if (this.step >= this.seq.length) {
            this.showing = true;
            this.playing = false;
            later(() => { if (this.playing || this.ended) return; this.nextRound(); }, 550);
          }
        } else {
          this.playing = false; this.ended = true; this.active = -1;
          setBest(this.round);
          finish('loss', `${this.round} rounds`);
          redraw();
        }
      },
      html() {
        const colors = ['#ff5f57', '#34c759', '#4f8cff', '#ffd60a'];
        return `${header(`<span><small>Round</small><b>${this.round}</b></span><span><small>Best</small><b>${getBest() || '—'}</b></span>`)}
          <div class="gm-arcade">
            <div class="arc-status">${this.ended ? `Game over · you reached round ${this.round}` : this.showing ? 'Watch the pattern…' : this.playing ? 'Your turn — repeat the pattern' : 'Tap Start and watch the colors.'}</div>
            <div class="arc-simon">${colors.map((col, i) => `<button class="arc-simon__pad${this.active === i ? ' is-lit' : ''}" type="button" data-arc-simon="${i}" style="--pad:${col}" aria-label="Color ${i + 1}" ${this.playing && !this.showing ? '' : 'disabled'}></button>`).join('')}</div>
            <div class="arc-actions"><button class="arc-btn arc-btn--primary ripple-host" type="button" data-arc-start>${this.playing || this.showing ? 'Restart' : this.ended ? 'Play again' : 'Start game'}</button></div>
          </div>`;
      },
      onClick(e) {
        const s = e.target.closest('[data-arc-simon]');
        if (s) { this.pick(Number(s.dataset.arcSimon)); return true; }
        return false;
      },
    },

    whack: {
      init() { this.score = 0; this.time = 30; this.active = -1; this.phase = 'idle'; },
      start() {
        clearTimers();
        this.score = 0; this.time = 30; this.active = -1; this.phase = 'play';
        redraw();
        every(() => {
          if (this.phase !== 'play') return;
          this.time -= 1;
          if (this.time <= 0) { this.end(); return; }
          redraw();
        }, 1000);
        this.schedule();
      },
      schedule() {
        later(() => {
          if (this.phase !== 'play') return;
          let next = Math.floor(Math.random() * 9);
          if (next === this.active) next = (next + 1 + Math.floor(Math.random() * 8)) % 9;
          this.active = next;
          redraw();
          later(() => { if (this.active === next && this.phase === 'play') { this.active = -1; redraw(); } }, 760);
          this.schedule();
        }, 460 + Math.random() * 420);
      },
      hit(i) {
        if (this.phase !== 'play' || i !== this.active) return;
        this.score += 1; this.active = -1; redraw();
      },
      end() {
        this.phase = 'done'; this.active = -1; clearTimers();
        setBest(this.score, `${this.score} hits`);
        finish(this.score >= 12 ? 'win' : 'loss', `${this.score} hits`);
        redraw();
      },
      html() {
        return `${header(`<span><small>Score</small><b>${this.score}</b></span><span><small>Time</small><b>${pad(this.time)}s</b></span><span><small>Best</small><b>${getBest() || '—'}</b></span>`)}
          <div class="gm-arcade">
            <div class="arc-status">${this.phase === 'play' ? 'Tap the glowing hole!' : this.phase === 'done' ? `Time! You hit ${this.score} mole${this.score === 1 ? '' : 's'}.` : 'You have 30 seconds. Tap Start when ready.'}</div>
            <div class="arc-whack">${Array.from({ length: 9 }, (_, i) => `<button class="arc-hole${this.active === i ? ' is-up' : ''}" type="button" data-arc-whack="${i}" aria-label="Hole ${i + 1}" ${this.phase === 'play' ? '' : 'disabled'}><span>${this.active === i ? '🐹' : ''}</span></button>`).join('')}</div>
            <div class="arc-actions"><button class="arc-btn arc-btn--primary ripple-host" type="button" data-arc-start>${this.phase === 'idle' ? 'Start game' : 'Play again'}</button></div>
          </div>`;
      },
      onClick(e) {
        const h = e.target.closest('[data-arc-whack]');
        if (h) { this.hit(Number(h.dataset.arcWhack)); return true; }
        return false;
      },
    },

    puzzle: {
      init() { this.tiles = [1, 2, 3, 4, 5, 6, 7, 8, 0]; this.moves = 0; this.solved = false; },
      start() {
        this.tiles = [1, 2, 3, 4, 5, 6, 7, 8, 0]; this.moves = 0; this.solved = false;
        let blank = 8, last = -1;
        for (let k = 0; k < 80; k++) {
          const r = Math.floor(blank / 3), c = blank % 3;
          const nb = [];
          if (r > 0) nb.push(blank - 3); if (r < 2) nb.push(blank + 3);
          if (c > 0) nb.push(blank - 1); if (c < 2) nb.push(blank + 1);
          const optsN = nb.filter((n) => n !== last);
          const pick = optsN[Math.floor(Math.random() * optsN.length)];
          this.tiles[blank] = this.tiles[pick]; this.tiles[pick] = 0; last = blank; blank = pick;
        }
        redraw();
      },
      move(i) {
        if (this.solved) return;
        const blank = this.tiles.indexOf(0);
        const ok = (Math.abs(i - blank) === 3) || (Math.abs(i - blank) === 1 && Math.floor(i / 3) === Math.floor(blank / 3));
        if (!ok || i === blank) return;
        this.tiles[blank] = this.tiles[i]; this.tiles[i] = 0; this.moves += 1;
        if (this.tiles.every((v, idx) => v === (idx === 8 ? 0 : idx + 1))) {
          this.solved = true;
          setBest(this.moves, `${this.moves} moves`);
          finish('win', `${this.moves} moves`);
        }
        redraw();
      },
      html() {
        return `${header(`<span><small>Moves</small><b>${this.moves}</b></span><span><small>Best</small><b>${getBest() || '—'}</b></span>`)}
          <div class="gm-arcade">
            <div class="arc-status">${this.solved ? `Solved in ${this.moves} moves!` : 'Tap a tile next to the empty space. Order 1 to 8.'}</div>
            <div class="arc-puzzle">${this.tiles.map((v, i) => `<button class="arc-puzzle__tile${v === 0 ? ' is-blank' : ''}" type="button" data-arc-slide="${i}" aria-label="${v ? `Tile ${v}` : 'Empty'}" ${v === 0 || this.solved ? 'disabled' : ''}>${v || ''}</button>`).join('')}</div>
            <div class="arc-actions"><button class="arc-btn arc-btn--primary ripple-host" type="button" data-arc-start>${this.moves || this.solved ? 'Shuffle again' : 'Start puzzle'}</button></div>
          </div>`;
      },
      onClick(e) {
        const t = e.target.closest('[data-arc-slide]');
        if (t) { this.move(Number(t.dataset.arcSlide)); return true; }
        return false;
      },
    },

    lights: {
      init() { this.cells = Array(25).fill(false); this.moves = 0; this.ready = false; this.solved = false; },
      start() {
        this.cells = Array(25).fill(false); this.moves = 0; this.ready = true; this.solved = false;
        for (let k = 0; k < 10; k++) this.toggle(Math.floor(Math.random() * 25), true);
        this.moves = 0;
        if (this.cells.every((v) => !v)) this.cells[0] = true;
        redraw();
      },
      toggle(i, silent = false) {
        const r = Math.floor(i / 5), c = i % 5;
        [[r, c], [r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].forEach(([y, x]) => {
          if (y >= 0 && y < 5 && x >= 0 && x < 5) this.cells[y * 5 + x] = !this.cells[y * 5 + x];
        });
        if (!silent) {
          this.moves += 1;
          if (this.cells.every((v) => !v)) {
            this.solved = true;
            setBest(this.moves, `${this.moves} moves`);
            finish('win', `${this.moves} moves`);
          }
          redraw();
        }
      },
      html() {
        const lit = this.cells.filter(Boolean).length;
        return `${header(`<span><small>Moves</small><b>${this.moves}</b></span><span><small>Lights</small><b>${lit}</b></span><span><small>Best</small><b>${getBest() || '—'}</b></span>`)}
          <div class="gm-arcade">
            <div class="arc-status">${!this.ready ? 'Press Start to scramble the lights.' : this.solved ? `All lights off in ${this.moves} moves!` : 'Each tap flips that light and its neighbors. Turn them all off.'}</div>
            <div class="arc-lights">${this.cells.map((on, i) => `<button class="arc-light${on ? ' is-on' : ''}" type="button" data-arc-light="${i}" aria-label="Light ${i + 1} ${on ? 'on' : 'off'}" aria-pressed="${on}" ${this.ready && !this.solved ? '' : 'disabled'}></button>`).join('')}</div>
            <div class="arc-actions"><button class="arc-btn arc-btn--primary ripple-host" type="button" data-arc-start>${this.ready ? 'New puzzle' : 'Start game'}</button></div>
          </div>`;
      },
      onClick(e) {
        const c = e.target.closest('[data-arc-light]');
        if (c && this.ready && !this.solved) { this.toggle(Number(c.dataset.arcLight)); return true; }
        return false;
      },
    },

    rps: {
      init() { this.you = 0; this.cpu = 0; this.streak = 0; this.msg = 'Choose your move.'; this.done = false; this.picks = []; },
      start() { this.you = 0; this.cpu = 0; this.streak = 0; this.msg = 'Choose your move.'; this.done = false; this.picks = []; redraw(); },
      pick(move) {
        if (this.done) return;
        const moves = ['rock', 'paper', 'scissors'];
        const cpu = moves[Math.floor(Math.random() * 3)];
        let outcome = 'draw';
        if ((move === 'rock' && cpu === 'scissors') || (move === 'paper' && cpu === 'rock') || (move === 'scissors' && cpu === 'paper')) outcome = 'win';
        else if (move !== cpu) outcome = 'loss';
        if (outcome === 'win') { this.you += 1; this.streak += 1; } else if (outcome === 'loss') { this.cpu += 1; this.streak = 0; }
        const emoji = { rock: '🪨', paper: '📄', scissors: '✂️' };
        this.msg = outcome === 'draw' ? `Both chose ${move}. Draw.` : outcome === 'win' ? `${emoji[move]} beats ${emoji[cpu]} — you win the round!` : `${emoji[cpu]} beats ${emoji[move]} — computer wins the round.`;
        this.picks.unshift(`${emoji[move]} vs ${emoji[cpu]}`);
        this.picks = this.picks.slice(0, 4);
        if (this.you >= 3 || this.cpu >= 3) {
          this.done = true;
          const won = this.you >= 3;
          if (won) setBest(Math.max(getBest(), this.streak), `${this.streak} streak`);
          finish(won ? 'win' : 'loss', `${this.you}–${this.cpu}`);
        }
        redraw();
      },
      html() {
        const moves = [['rock', '🪨', 'Rock'], ['paper', '📄', 'Paper'], ['scissors', '✂️', 'Scissors']];
        return `${header(`<span><small>You</small><b>${this.you}</b></span><span><small>CPU</small><b>${this.cpu}</b></span><span><small>First to</small><b>3</b></span>`)}
          <div class="gm-arcade">
            <div class="arc-status">${this.done ? (this.you >= 3 ? `You won ${this.you}–${this.cpu}!` : `Computer won ${this.cpu}–${this.you}.`) : this.msg}</div>
            <div class="arc-rps">${moves.map(([id, emoji, label]) => `<button class="arc-rps__btn" type="button" data-arc-rps="${id}" ${this.done ? 'disabled' : ''}><span>${emoji}</span><small>${label}</small></button>`).join('')}</div>
            ${this.picks.length ? `<div class="arc-history">${this.picks.map((p) => `<span>${p}</span>`).join('')}</div>` : ''}
            <div class="arc-actions"><button class="arc-btn arc-btn--primary ripple-host" type="button" data-arc-start>${this.done ? 'Play again' : 'Restart match'}</button></div>
          </div>`;
      },
      onClick(e) {
        const b = e.target.closest('[data-arc-rps]');
        if (b && !this.done) { this.pick(b.dataset.arcRps); return true; }
        return false;
      },
    },

    word: {
      init() { this.word = WORDS[Math.floor(Math.random() * WORDS.length)]; this.guessed = new Set(); this.lives = 6; this.done = null; },
      start() { this.init(); redraw(); },
      guess(letter) {
        if (this.done || this.guessed.has(letter)) return;
        this.guessed.add(letter);
        if (!this.word.includes(letter)) this.lives -= 1;
        if (this.word.split('').every((ch) => this.guessed.has(ch))) {
          this.done = 'win';
          const solved = (Number(scores.word) || 0) + 1;
          scores.word = solved; opts.persist?.();
          finish('win', 'Word solved');
          opts.toast?.('Word solved!');
        } else if (this.lives <= 0) {
          this.done = 'loss';
          finish('loss', `Word: ${this.word}`);
        }
        redraw();
      },
      html() {
        const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
        return `${header(`<span><small>Lives</small><b>${'❤'.repeat(Math.max(0, this.lives)) || '—'}</b></span><span><small>Solved</small><b>${getBest()}</b></span>`)}
          <div class="gm-arcade">
            <div class="arc-status">${this.done === 'win' ? `You got it: ${this.word}!` : this.done === 'loss' ? `Out of lives. The word was ${this.word}.` : `Guess the ${this.word.length}-letter word.`}</div>
            <div class="arc-word">${this.word.split('').map((ch) => `<span class="${this.guessed.has(ch) || this.done ? 'is-on' : ''}">${this.guessed.has(ch) || this.done ? ch : ''}</span>`).join('')}</div>
            <div class="arc-letters">${letters.map((ch) => { const used = this.guessed.has(ch); const good = used && this.word.includes(ch); return `<button class="arc-letter${good ? ' is-good' : used ? ' is-bad' : ''}" type="button" data-arc-letter="${ch}" ${used || this.done ? 'disabled' : ''}>${ch}</button>`; }).join('')}</div>
            <div class="arc-actions"><button class="arc-btn arc-btn--primary ripple-host" type="button" data-arc-start>New word</button></div>
          </div>`;
      },
      onClick(e) {
        const b = e.target.closest('[data-arc-letter]');
        if (b && !this.done) { this.guess(b.dataset.arcLetter); return true; }
        return false;
      },
    },

    mines: {
      init() { this.cells = []; this.flagMode = false; this.state = 'idle'; this.startedAt = 0; },
      start() {
        this.cells = Array.from({ length: 64 }, () => ({ mine: false, open: false, flag: false, near: 0 }));
        this.flagMode = false; this.state = 'idle'; this.startedAt = 0;
        redraw();
      },
      place(safeIdx) {
        let placed = 0;
        const avoid = new Set([safeIdx, ...this.neighbors(safeIdx)]);
        while (placed < 10) {
          const i = Math.floor(Math.random() * 64);
          if (this.cells[i].mine || avoid.has(i)) continue;
          this.cells[i].mine = true; placed += 1;
        }
        for (let i = 0; i < 64; i++) this.cells[i].near = this.neighbors(i).filter((n) => this.cells[n].mine).length;
        this.startedAt = performance.now();
        this.state = 'play';
      },
      neighbors(i) {
        const r = Math.floor(i / 8), c = i % 8, out = [];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const y = r + dy, x = c + dx;
          if (y >= 0 && y < 8 && x >= 0 && x < 8) out.push(y * 8 + x);
        }
        return out;
      },
      open(i) {
        if (this.state === 'won' || this.state === 'lost') return;
        const cell = this.cells[i];
        if (!cell || cell.flag) return;
        if (this.flagMode) { if (!cell.open) { cell.flag = !cell.flag; redraw(); } return; }
        if (this.state === 'idle') this.place(i);
        if (cell.open) return;
        if (cell.mine) {
          this.state = 'lost'; cell.open = true;
          this.cells.forEach((c) => { if (c.mine) c.open = true; });
          finish('loss', 'Mine hit');
          redraw();
          return;
        }
        const stack = [i];
        while (stack.length) {
          const n = stack.pop();
          const cc = this.cells[n];
          if (cc.open || cc.flag || cc.mine) continue;
          cc.open = true;
          if (cc.near === 0) this.neighbors(n).forEach((nn) => { if (!this.cells[nn].open && !this.cells[nn].flag) stack.push(nn); });
        }
        if (this.cells.every((c) => c.mine || c.open)) {
          this.state = 'won';
          const secs = Math.max(1, Math.round((performance.now() - this.startedAt) / 1000));
          setBest(secs, `${secs}s`);
          finish('win', `${secs}s`);
        }
        redraw();
      },
      html() {
        const flags = this.cells.filter((c) => c && c.flag).length;
        return `${header(`<span><small>Mines</small><b>10</b></span><span><small>Time</small><b>${this.state === 'play' ? fmtTime(performance.now() - this.startedAt) : '—'}</b></span><span><small>Best</small><b>${getBest() ? `${getBest()}s` : '—'}</b></span>`)}
          <div class="gm-arcade">
            <div class="arc-status">${this.state === 'won' ? 'Field cleared! Well done.' : this.state === 'lost' ? 'Boom! You hit a mine.' : this.state === 'idle' ? 'Tap any square to start. Numbers show nearby mines.' : 'Clear every safe square.'}</div>
            <div class="arc-mines-tools"><button class="arc-btn arc-btn--ghost ripple-host${this.flagMode ? ' is-active' : ''}" type="button" data-arc-flag-toggle>${this.flagMode ? '🚩 Flag mode on' : '⛏ Dig mode'} · ${flags} flags</button></div>
            <div class="arc-mines${this.flagMode ? ' is-flag' : ''}">${this.cells.map((c, i) => {
              if (!c) return `<button class="arc-mine" type="button" data-arc-mine="${i}"></button>`;
              if (c.open && c.mine) return `<button class="arc-mine is-mine" type="button" disabled>💣</button>`;
              if (c.open) return `<button class="arc-mine is-open n${c.near}" type="button" disabled>${c.near || ''}</button>`;
              return `<button class="arc-mine${c.flag ? ' is-flagged' : ''}" type="button" data-arc-mine="${i}" aria-label="Square ${i + 1}${c.flag ? ', flagged' : ''}">${c.flag ? '🚩' : ''}</button>`;
            }).join('')}</div>
            <div class="arc-actions"><button class="arc-btn arc-btn--primary ripple-host" type="button" data-arc-start>New field</button></div>
          </div>`;
      },
      onClick(e) {
        if (e.target.closest('[data-arc-flag-toggle]')) { this.flagMode = !this.flagMode; redraw(); return true; }
        const c = e.target.closest('[data-arc-mine]');
        if (c) { this.open(Number(c.dataset.arcMine)); return true; }
        return false;
      },
    },

    odd: {
      init() { this.score = 0; this.time = 30; this.level = 1; this.phase = 'idle'; this.odd = -1; this.cells = []; },
      start() {
        clearTimers();
        this.score = 0; this.time = 30; this.level = 1; this.phase = 'play';
        this.makeBoard();
        redraw();
        every(() => {
          if (this.phase !== 'play') return;
          this.time -= 1;
          if (this.time <= 0) { this.end(); return; }
          redraw();
        }, 1000);
      },
      makeBoard() {
        const n = 16;
        const delta = Math.max(8, 34 - this.level * 2);
        const hue = Math.floor(Math.random() * 360);
        const baseL = 52;
        const base = `hsl(${hue} 72% ${baseL}%)`;
        const oddCol = `hsl(${(hue + 12) % 360} 78% ${baseL + delta / 2}%)`;
        this.odd = Math.floor(Math.random() * n);
        this.cells = Array.from({ length: n }, (_, i) => (i === this.odd ? oddCol : base));
      },
      skip(i) {
        if (this.phase !== 'play') return;
        if (i === this.odd) { this.score += 1; this.level += 1; this.makeBoard(); }
        else { this.score = Math.max(0, this.score - 1); this.time = Math.max(1, this.time - 2); }
        redraw();
      },
      end() {
        this.phase = 'done'; clearTimers();
        setBest(this.score, `${this.score} points`);
        finish(this.score >= 8 ? 'win' : 'loss', `${this.score} pts`);
        redraw();
      },
      html() {
        return `${header(`<span><small>Score</small><b>${this.score}</b></span><span><small>Time</small><b>${pad(this.time)}s</b></span><span><small>Best</small><b>${getBest() || '—'}</b></span>`)}
          <div class="gm-arcade">
            <div class="arc-status">${this.phase === 'play' ? 'Tap the one square with a different color!' : this.phase === 'done' ? `Time! Score ${this.score}.` : '30 seconds. Find the odd color as fast as you can.'}</div>
            <div class="arc-odd">${this.cells.map((col, i) => `<button class="arc-odd__tile" type="button" data-arc-odd="${i}" style="background:${col}" aria-label="Square ${i + 1}" ${this.phase === 'play' ? '' : 'disabled'}></button>`).join('') || Array.from({ length: 16 }, (_, i) => `<button class="arc-odd__tile" type="button" disabled></button>`).join('')}</div>
            <div class="arc-actions"><button class="arc-btn arc-btn--primary ripple-host" type="button" data-arc-start>${this.phase === 'idle' ? 'Start game' : 'Play again'}</button></div>
          </div>`;
      },
      onClick(e) {
        const t = e.target.closest('[data-arc-odd]');
        if (t) { this.skip(Number(t.dataset.arcOdd)); return true; }
        return false;
      },
    },

    nim: {
      init() { this.piles = [3, 5, 7]; this.turn = 'you'; this.msg = 'Take stones. The player who takes the last stone wins.'; this.done = false; this.wins = Number(scores.nim) || 0; },
      start() { this.piles = [3, 5, 7]; this.turn = 'you'; this.msg = 'Take stones. The player who takes the last stone wins.'; this.done = false; redraw(); },
      take(pile, count) {
        if (this.done || this.turn !== 'you' || count > this.piles[pile]) return;
        this.piles[pile] -= count;
        if (this.piles.every((p) => p === 0)) { this.end('you'); return; }
        this.turn = 'cpu';
        this.msg = 'The pile keeper is thinking…';
        redraw();
        later(() => {
          if (this.done) return;
          const avail = this.piles.map((p, i) => ({ p, i })).filter((x) => x.p > 0);
          // Prefer a move that leaves an even number of piles with stones, else take a heap.
          let choice = null;
          for (const a of avail) {
            for (let c = 1; c <= Math.min(3, a.p); c++) {
              const next = this.piles.slice(); next[a.i] -= c;
              const nonZero = next.filter((p) => p > 0).length;
              if (next.every((p) => p === 0)) { if (!choice) choice = { i: a.i, c }; continue; }
              if (nonZero % 2 === 0 && !choice) choice = { i: a.i, c };
            }
          }
          if (!choice) { const a = avail[Math.floor(Math.random() * avail.length)]; choice = { i: a.i, c: 1 + Math.floor(Math.random() * Math.min(3, a.p)) }; }
          this.piles[choice.i] -= choice.c;
          this.turn = 'you';
          if (this.piles.every((p) => p === 0)) { this.end('cpu'); return; }
          this.msg = `The pile keeper took ${choice.c} from pile ${choice.i + 1}. Your move.`;
          redraw();
        }, 520);
      },
      end(winner) {
        this.done = true;
        this.turn = 'done';
        if (winner === 'you') {
          scores.nim = (Number(scores.nim) || 0) + 1; opts.persist?.();
          this.msg = 'You took the last stone — you win!';
          finish('win', 'Nim win');
        } else {
          this.msg = 'The pile keeper took the last stone. Try again!';
          finish('loss', 'Nim lost');
        }
        redraw();
      },
      html() {
        return `${header(`<span><small>Wins</small><b>${Number(scores.nim) || 0}</b></span><span><small>Turn</small><b>${this.done ? 'Done' : this.turn === 'you' ? 'You' : 'CPU'}</b></span>`)}
          <div class="gm-arcade">
            <div class="arc-status">${this.msg}</div>
            <div class="arc-nim">${this.piles.map((count, i) => `<div class="arc-nim__pile"><div class="arc-nim__stones">${Array.from({ length: count }, () => '<i></i>').join('') || '<small>empty</small>'}</div><div class="arc-nim__row"><strong>Pile ${i + 1} · ${count}</strong>${[1, 2, 3].map((c) => `<button class="arc-btn arc-btn--sm ripple-host" type="button" data-arc-nim="${i}:${c}" ${this.done || this.turn !== 'you' || c > count ? 'disabled' : ''}>−${c}</button>`).join('')}</div></div>`).join('')}</div>
            <div class="arc-actions"><button class="arc-btn arc-btn--primary ripple-host" type="button" data-arc-start>New game</button></div>
          </div>`;
      },
      onClick(e) {
        const b = e.target.closest('[data-arc-nim]');
        if (b) { const [i, c] = b.dataset.arcNim.split(':').map(Number); this.take(i, c); return true; }
        return false;
      },
    },

    guess: {
      init() { this.secret = 1 + Math.floor(Math.random() * 100); this.tries = 0; this.done = false; this.msg = 'Pick a number from 1 to 100.'; this.guesses = new Map(); },
      start() { this.init(); redraw(); },
      pick(n) {
        if (this.done || this.guesses.has(n)) return;
        this.tries += 1;
        if (n === this.secret) {
          this.done = true;
          this.guesses.set(n, 'hit');
          this.msg = `Found it! ${n} was the number in ${this.tries} ${this.tries === 1 ? 'try' : 'tries'}.`;
          setBest(this.tries, `${this.tries} tries`);
          finish(this.tries <= 8 ? 'win' : 'loss', `${this.tries} tries`);
        } else {
          this.guesses.set(n, n < this.secret ? 'low' : 'high');
          if (this.tries >= 8) {
            this.done = true;
            this.msg = `Out of tries. The number was ${this.secret}.`;
            finish('loss', `Number was ${this.secret}`);
          } else {
            this.msg = `${n} is too ${n < this.secret ? 'low' : 'high'} — ${8 - this.tries} ${8 - this.tries === 1 ? 'try' : 'tries'} left.`;
          }
        }
        redraw();
      },
      html() {
        return `${header(`<span><small>Tries</small><b>${this.tries} / 8</b></span><span><small>Best</small><b>${getBest() || '—'}</b></span>`)}
          <div class="gm-arcade">
            <div class="arc-status">${this.msg}</div>
            <div class="arc-guess">${Array.from({ length: 100 }, (_, i) => i + 1).map((n) => { const st = this.guesses.get(n); return `<button class="arc-guess__n${st ? ` is-${st}` : ''}" type="button" data-arc-guess="${n}" ${st || this.done ? 'disabled' : ''}>${n}</button>`; }).join('')}</div>
            <div class="arc-actions"><button class="arc-btn arc-btn--primary ripple-host" type="button" data-arc-start>New number</button></div>
          </div>`;
      },
      onClick(e) {
        const b = e.target.closest('[data-arc-guess]');
        if (b) { this.pick(Number(b.dataset.arcGuess)); return true; }
        return false;
      },
    },
  };

  const g = games[id];
  g.init();
  const api = {
    id,
    meta,
    html() { return g.html(); },
    mount(el) {
      container = el;
      const start = el.querySelector('[data-arc-start]');
      if (start) start.addEventListener('click', (ev) => { ev.stopPropagation(); clearTimers(); g.start(); });
    },
    onClick(e) {
      if (e.target.closest('[data-arc-start]')) return true;
      if (typeof g.onClick === 'function') return g.onClick(e) === true;
      return false;
    },
    onKey() { return false; },
    destroy() { clearTimers(); },
  };
  return api;
}
