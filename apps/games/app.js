import { appbar, icon, escapeHTML } from '../shared.js';

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

function winnerOf(board) {
  for (const [a, b, c] of LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return { mark: board[a], line: [a, b, c] };
  }
  return board.every(Boolean) ? { mark: 'draw', line: [] } : null;
}

export default {
  id: 'games',
  name: 'Games',
  blurb: 'Small games for a break',
  accent: '#ff375f',
  mount(root, ctx) {
    const state = ctx.state;
    if (!state.games?.ttt) state.games = { ...(state.games || {}), ttt: { x: 0, o: 0, draw: 0 } };
    const score = state.games.ttt;
    let board = Array(9).fill('');
    let turn = 'X';
    let result = null;

    const render = () => {
      const status = result
        ? result.mark === 'draw' ? 'It is a draw' : `${result.mark} wins this round`
        : `${turn}’s turn`;
      root.innerHTML = `
        <div class="app-page app-page--games">
          ${appbar(this, 'Play a round. Scores stay on this device.')}
          <div class="app-body games-body">
            <section class="app-card ttt-card">
              <div class="ttt-top">
                <div class="ttt-status ttt-status--${result ? (result.mark === 'draw' ? 'draw' : result.mark.toLowerCase()) : turn.toLowerCase()}">
                  <span class="ttt-turn">${result ? icon('star', 15) : icon('gamepad', 15)}</span>
                  <strong>${escapeHTML(status)}</strong>
                </div>
                <button class="app-btn app-btn--tonal ripple-host" type="button" data-ttt-new>${icon('refresh', 15)} New round</button>
              </div>
              <div class="ttt-board-wrap">
                <div class="ttt-board" role="grid" aria-label="Tic tac toe board">
                  ${board.map((mark, i) => {
                    const win = result?.line?.includes(i);
                    return `<button class="ttt-cell${mark ? ' is-filled' : ''}${win ? ' is-win' : ''} ttt-cell--${mark ? mark.toLowerCase() : 'empty'} ripple-host" type="button" role="gridcell" data-ttt-cell="${i}" ${mark || result ? 'disabled' : ''} aria-label="Cell ${i + 1}${mark ? `, ${mark}` : ', empty'}">${mark ? `<span>${mark}</span>` : ''}</button>`;
                  }).join('')}
                </div>
              </div>
            </section>
            <aside class="games-side">
              <section class="app-card ttt-score">
                <span class="app-eyebrow">${icon('star', 13)} Score</span>
                <div class="ttt-score__row">
                  <div class="ttt-score__p ttt-score__p--x"><small>X</small><strong>${score.x}</strong></div>
                  <div class="ttt-score__p"><small>Draws</small><strong>${score.draw}</strong></div>
                  <div class="ttt-score__p ttt-score__p--o"><small>O</small><strong>${score.o}</strong></div>
                </div>
                <button class="app-btn app-btn--text ripple-host ttt-reset" type="button" data-ttt-reset>Reset score</button>
              </section>
              <section class="app-card games-more">
                <span class="app-eyebrow">${icon('sparkle', 13)} More games</span>
                <div class="games-more__row"><span>${icon('grid', 18)}</span><div><strong>Memory Match</strong><small>Reserved for a future update</small></div></div>
                <div class="games-more__row"><span>${icon('timer', 18)}</span><div><strong>Quick Math</strong><small>Reserved for a future update</small></div></div>
              </section>
            </aside>
          </div>
        </div>`;
    };

    const onClick = (event) => {
      const cell = event.target.closest('[data-ttt-cell]');
      if (cell) {
        const i = Number(cell.dataset.tttCell);
        if (board[i] || result) return;
        board[i] = turn;
        const res = winnerOf(board);
        if (res) {
          result = res;
          if (res.mark === 'draw') score.draw += 1;
          else if (res.mark === 'X') score.x += 1;
          else score.o += 1;
          ctx.host.persist();
        } else {
          turn = turn === 'X' ? 'O' : 'X';
        }
        render();
        return;
      }
      if (event.target.closest('[data-ttt-new]')) {
        board = Array(9).fill('');
        turn = result?.mark === 'X' ? 'O' : 'X';
        result = null;
        render();
        return;
      }
      if (event.target.closest('[data-ttt-reset]')) {
        score.x = 0; score.o = 0; score.draw = 0;
        ctx.host.persist();
        render();
      }
    };

    root.addEventListener('click', onClick);
    render();
    return { destroy() { root.removeEventListener('click', onClick); } };
  },
};
