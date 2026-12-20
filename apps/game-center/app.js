import { appbar, icon, escapeHTML } from '../shared.js';
import { ARCADE_META, ARCADE_LABELS } from '../games/arcade.js';

const ACHIEVEMENTS = [
  { id: 'first-win', name: 'First Win', desc: 'Win your first game', icon: 'star', hue: 45, goal: 1, value: (g) => g.stats.wins, unit: 'wins' },
  { id: 'ttt-champ', name: 'Triple Threat', desc: 'Finish 3 Tic-Tac-Toe rounds', icon: 'grid', hue: 212, goal: 3, value: (g) => g.ttt.x + g.ttt.o + g.ttt.draw, unit: 'rounds' },
  { id: 'memory-master', name: 'Memory Master', desc: 'Clear a Memory Match board', icon: 'layers', hue: 285, goal: 1, value: (g) => (g.scores.memoryBest > 0 ? 1 : 0), unit: 'clear' },
  { id: 'math-whiz', name: 'Math Whiz', desc: 'Score 10 in Quick Math', icon: 'sparkle', hue: 25, goal: 10, value: (g) => g.scores.mathBest, unit: 'points' },
  { id: '2048-club', name: '2048 Club', desc: 'Reach the 2048 tile', icon: 'square', hue: 40, goal: 2048, value: (g) => g.scores.game2048Best, unit: 'points' },
  { id: 'lightning', name: 'Lightning Reflexes', desc: 'Tap in 300 ms or less', icon: 'speed', hue: 152, goal: 300, value: (g) => (g.scores.reactionBest > 0 ? g.scores.reactionBest : 0), unit: 'ms', lower: true },
  { id: 'marathon', name: 'Marathon', desc: 'Play 10 rounds across any games', icon: 'timer', hue: 190, goal: 10, value: (g) => g.stats.played, unit: 'rounds' },
  { id: 'collector', name: 'Collector', desc: 'Play all five classic games once', icon: 'heart', hue: 340, goal: 5, value: (g) => ['ttt', 'memory', 'math', '2048', 'reaction'].filter((id) => g.playedGames.includes(id)).length, unit: 'games' },
  { id: 'arcade-explorer', name: 'Arcade Explorer', desc: 'Try five arcade games', icon: 'store', hue: 265, goal: 5, value: (g) => ARCADE_META.filter((m) => g.playedGames.includes(m.id)).length, unit: 'games' },
  { id: 'puzzle-pro', name: 'Puzzle Pro', desc: 'Solve a Slide Puzzle or Lights Out', icon: 'grid', hue: 172, goal: 1, value: (g) => ((Number(g.scores.puzzle) > 0 || Number(g.scores.lights) > 0) ? 1 : 0), unit: 'solve' },
];

const GAME_NAMES = {
  ttt: 'Tic-Tac-Toe',
  memory: 'Memory Match',
  math: 'Quick Math',
  '2048': '2048',
  reaction: 'Reaction Tap',
  ...Object.fromEntries(ARCADE_META.map((m) => [m.id, m.name])),
};

const GAME_ICONS = {
  ttt: 'grid',
  memory: 'layers',
  math: 'sparkle',
  '2048': 'square',
  reaction: 'speed',
  ...Object.fromEntries(ARCADE_META.map((m) => [m.id, m.icon])),
};

function readGames(state) {
  const raw = state.games && typeof state.games === 'object' ? state.games : {};
  const ttt = raw.ttt && typeof raw.ttt === 'object' ? raw.ttt : {};
  const stats = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  const scores = raw.scores && typeof raw.scores === 'object' ? raw.scores : {};
  return {
    ttt: { x: Number(ttt.x) || 0, o: Number(ttt.o) || 0, draw: Number(ttt.draw) || 0 },
    stats: {
      played: Math.max(0, Number(stats.played) || 0),
      wins: Math.max(0, Number(stats.wins) || 0),
      losses: Math.max(0, Number(stats.losses) || 0),
      draws: Math.max(0, Number(stats.draws) || 0),
    },
    scores: {
      memoryBest: Math.max(0, Number(scores.memoryBest) || 0),
      memoryTimeBest: Math.max(0, Number(scores.memoryTimeBest) || 0),
      mathBest: Math.max(0, Number(scores.mathBest) || 0),
      game2048Best: Math.max(0, Number(scores.game2048Best) || 0),
      reactionBest: Math.max(0, Number(scores.reactionBest) || 0),
      reactionAvg: Math.max(0, Number(scores.reactionAvg) || 0),
      reactionRounds: Math.max(0, Number(scores.reactionRounds) || 0),
      ...Object.fromEntries(ARCADE_META.map((m) => [m.id, Math.max(0, Number(scores[m.id]) || 0)])),
    },
    playedGames: Array.isArray(raw.playedGames) ? raw.playedGames : [],
    storedAchievements: Array.isArray(raw.achievements) ? raw.achievements : [],
    recent: Array.isArray(raw.recent) ? raw.recent.filter((r) => r && typeof r === 'object').slice(0, 6) : [],
  };
}

function achievementProgress(a, g) {
  if (a.lower) {
    const v = a.value(g);
    return { earned: v > 0 && v <= a.goal, pct: v > 0 ? Math.min(100, (a.goal / Math.max(v, a.goal)) * 100) : 0, label: v > 0 ? `${v} ms` : 'No runs yet' };
  }
  const v = Math.min(a.goal, Math.max(0, a.value(g)));
  return { earned: a.value(g) >= a.goal, pct: Math.min(100, (v / a.goal) * 100), label: `${v} / ${a.goal} ${a.unit}` };
}

export default {
  id: 'game-center',
  name: 'Game Center',
  blurb: 'Trophies, records, and your player card',
  accent: '#ffd60a',
  mount(root, ctx) {
    const state = ctx.state;

    const render = () => {
      const g = readGames(state);
      const name = String(state.ui?.owner || '').trim() || 'Player One';
      const items = ACHIEVEMENTS.map((a) => ({ def: a, ...achievementProgress(a, g) }));
      const earnedCount = items.filter((i) => i.earned).length;
      const xp = earnedCount * 100 + g.stats.played * 10 + g.stats.wins * 15;
      const levelSize = 300;
      const level = Math.floor(xp / levelSize) + 1;
      const levelPct = Math.round(((xp % levelSize) / levelSize) * 100);
      const totalDecided = g.stats.wins + g.stats.losses + g.stats.draws;
      const winRate = totalDecided ? Math.round((g.stats.wins / totalDecided) * 100) : 0;
      const ringLen = 2 * Math.PI * 34;
      const ringOffset = ringLen * (1 - levelPct / 100);

      const bestScores = [
        { id: 'ttt', label: 'Tic-Tac-Toe', value: g.ttt.x + g.ttt.o + g.ttt.draw ? `${g.ttt.x + g.ttt.o} W` : '—', sub: `${g.ttt.draw} draws` },
        { id: 'memory', label: 'Memory Match', value: g.scores.memoryBest ? `${g.scores.memoryBest} moves` : '—', sub: g.scores.memoryTimeBest ? `Fastest ${g.scores.memoryTimeBest}s` : 'Not cleared' },
        { id: 'math', label: 'Quick Math', value: g.scores.mathBest ? `${g.scores.mathBest} pts` : '—', sub: '45-second sprint' },
        { id: '2048', label: '2048', value: g.scores.game2048Best ? `${g.scores.game2048Best} pts` : '—', sub: 'Highest score' },
        { id: 'reaction', label: 'Reaction Tap', value: g.scores.reactionBest ? `${g.scores.reactionBest} ms` : '—', sub: g.scores.reactionAvg ? `Avg ${g.scores.reactionAvg} ms` : 'No runs' },
        ...ARCADE_META.filter((m) => g.scores[m.id] > 0).slice(0, 10).map((m) => ({
          id: m.id,
          label: m.name,
          value: `${g.scores[m.id]}${m.id === 'mines' ? 's' : ''}`,
          sub: ARCADE_LABELS[m.id] || 'Personal best',
        })),
      ];

      root.innerHTML = `
        <div class="app-page app-page--gamecenter gcx-page">
          ${appbar(this, `${earnedCount} of ${ACHIEVEMENTS.length} trophies · local profile`)}
          <div class="gcx-body hide-scrollbar">
            <div class="gcx-top">
              <section class="app-card gcx-profile">
                <span class="gcx-profile__glow" aria-hidden="true"></span>
                <div class="gcx-avatar" aria-hidden="true">
                  <span class="gcx-avatar__ring"></span>
                  ${icon('gamepad', 30, 1.9)}
                </div>
                <div class="gcx-profile__text">
                  <span class="gcx-eyebrow">${icon('shield', 11, 2)} Local player</span>
                  <strong>${escapeHTML(name)}</strong>
                  <small>Level ${level} · ${xp} XP · saved on this device</small>
                  <div class="gcx-xp">
                    <div class="gcx-xp__track"><i style="width:${levelPct}%"></i></div>
                    <span>${levelPct}% to level ${level + 1}</span>
                  </div>
                </div>
                <div class="gcx-level" aria-label="Level ${level}, ${levelPct} percent to next level">
                  <svg viewBox="0 0 80 80" aria-hidden="true">
                    <circle cx="40" cy="40" r="34" class="gcx-level__track"/>
                    <circle cx="40" cy="40" r="34" class="gcx-level__fill" style="stroke-dasharray:${ringLen.toFixed(1)};stroke-dashoffset:${ringOffset.toFixed(1)}"/>
                  </svg>
                  <div><strong>${level}</strong><small>Level</small></div>
                </div>
              </section>

              <div class="gcx-stats">
                <div class="app-card gcx-stat gcx-stat--a">
                  <span class="gcx-stat__icon">${icon('gamepad', 16, 2)}</span>
                  <strong>${g.stats.played}</strong>
                  <small>Games played</small>
                  <i class="gcx-stat__bar"><b style="width:${Math.min(100, g.stats.played * 10)}%"></b></i>
                </div>
                <div class="app-card gcx-stat gcx-stat--b">
                  <span class="gcx-stat__icon">${icon('star', 16, 2)}</span>
                  <strong>${g.stats.wins}</strong>
                  <small>Wins</small>
                  <i class="gcx-stat__bar"><b style="width:${winRate}%"></b></i>
                </div>
                <div class="app-card gcx-stat gcx-stat--c">
                  <span class="gcx-stat__icon">${icon('speed', 16, 2)}</span>
                  <strong>${winRate}%</strong>
                  <small>Win rate</small>
                  <i class="gcx-stat__bar"><b style="width:${winRate}%"></b></i>
                </div>
                <div class="app-card gcx-stat gcx-stat--d">
                  <span class="gcx-stat__icon">${icon('heart', 16, 2)}</span>
                  <strong>${earnedCount}<em>/${ACHIEVEMENTS.length}</em></strong>
                  <small>Trophies</small>
                  <i class="gcx-stat__bar"><b style="width:${(earnedCount / ACHIEVEMENTS.length) * 100}%"></b></i>
                </div>
              </div>
            </div>

            <section class="gcx-section">
              <div class="gcx-section__head">
                <div><span class="gcx-eyebrow">${icon('star', 12, 2)} Trophy shelf</span><h2>Achievements</h2></div>
                <span class="gcx-pill">${earnedCount} earned</span>
              </div>
              <div class="gcx-trophies">
                ${items.map((it, i) => `
                  <article class="app-card gcx-trophy${it.earned ? ' is-earned' : ''}" style="--hue:${it.def.hue};--i:${i}">
                    <span class="gcx-trophy__badge">${icon(it.def.icon, 19, 2)}${it.earned ? `<i class="gcx-trophy__tick">${icon('check', 9, 3)}</i>` : ''}</span>
                    <div class="gcx-trophy__text">
                      <strong>${escapeHTML(it.def.name)}</strong>
                      <small>${escapeHTML(it.def.desc)}</small>
                    </div>
                    <div class="gcx-trophy__prog">
                      <i><b style="width:${it.pct.toFixed(0)}%"></b></i>
                      <span>${it.earned ? 'Earned' : escapeHTML(it.label)}</span>
                    </div>
                  </article>`).join('')}
              </div>
            </section>

            <section class="gcx-section">
              <div class="gcx-section__head">
                <div><span class="gcx-eyebrow">${icon('speed', 12, 2)} Records</span><h2>Personal bests</h2></div>
              </div>
              <div class="gcx-bests">
                ${bestScores.map((b, i) => `
                  <div class="app-card gcx-best" style="--i:${i}">
                    <span class="gcx-best__icon">${icon(GAME_ICONS[b.id], 17, 2)}</span>
                    <div><small>${escapeHTML(b.label)}</small><strong>${escapeHTML(b.value)}</strong><em>${escapeHTML(b.sub)}</em></div>
                  </div>`).join('')}
              </div>
            </section>

            ${g.recent.length ? `
            <section class="gcx-section">
              <div class="gcx-section__head">
                <div><span class="gcx-eyebrow">${icon('clock', 12, 2)} Recent</span><h2>Latest rounds</h2></div>
              </div>
              <div class="gcx-recent">
                ${g.recent.map((r, i) => {
                  const label = GAME_NAMES[r.game] || r.game || 'Game';
                  const outcome = r.outcome === 'win' ? 'Win' : r.outcome === 'draw' ? 'Draw' : 'Finished';
                  const when = r.ts ? new Date(r.ts).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '';
                  return `<div class="gcx-recent__row" style="--i:${i}">
                    <span class="gcx-recent__dot gcx-recent__dot--${escapeHTML(String(r.outcome || 'loss'))}"></span>
                    <strong>${escapeHTML(label)}</strong>
                    <span>${escapeHTML(outcome)}${r.score ? ` · ${escapeHTML(String(r.score))}` : ''}</span>
                    <small>${escapeHTML(when)}</small>
                  </div>`;
                }).join('')}
              </div>
            </section>` : ''}
          </div>
        </div>`;
    };

    render();
    return { destroy() {} };
  },
};
