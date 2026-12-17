import { legalSites, other, play } from './engine/engine.js';

/**
 * Choose a move for `me` on the given state.
 *
 * Strategy: for every legal site, simulate the move and score the outcome.
 * - Reward gains in own score (new discount blocks reached).
 * - Reward moves that close one of the opponent's shops.
 * - Penalise moves that close one of our own shops.
 * - Mild reward for new shared reach, to keep the board moving.
 * Ties are broken at random, so the bot does not play the exact same game twice.
 */
export function botMove(state, me) {
  const legal = legalSites(state);
  if (legal.length === 0) return null;
  const opp = other(me);

  const scored = legal.map((site) => {
    const next = play(state, site);
    const last = next.history.at(-1);
    const myGain = next.metrics[me] - state.metrics[me];
    const oppLoss = state.metrics[opp] - next.metrics[opp];
    const myClosed = last.closed.filter((c) => c.player === me).length;
    const oppClosed = last.closed.filter((c) => c.player === opp).length;
    const newReach = next.metrics.reached - state.metrics.reached;
    const score = myGain * 10 + oppLoss * 8 + oppClosed * 6 - myClosed * 12 + newReach * 2;
    return { site, score };
  });

  const maxScore = Math.max(...scored.map((x) => x.score));
  const best = scored.filter((x) => x.score === maxScore);
  return best[Math.floor(Math.random() * best.length)].site;
}
