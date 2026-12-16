// THE LAST REGULAR: deterministic rules engine.
// No interface, network, clock or randomness in this file.
// The same rules are implemented in SQL (supabase/migrations/0001_game.sql);
// tests/server.test.js plays random games through both and compares them.
import boardFile from './board.json' with { type: 'json' };

export const N = 5; // blocks per side
export const M = 4; // intersections per side
export const SUPPLY = 6;
export const RULES_VERSION = boardFile.rulesVersion;
export const BOARD_CONFIRMED = boardFile.confirmed;
export const DEFAULT_LAYOUT = boardFile.rows.join('');

export const other = (p) => (p === 'blue' ? 'gold' : 'blue');
/** Sites are numbered row by row: 0 = A1, 1 = B1 ... 4 = A2 ... 15 = D4. */
export const siteName = (s) => 'ABCD'[s % M] + (Math.floor(s / M) + 1);
export const siteIndex = (name) => {
  const m = /^([A-D])([1-4])$/.exec(String(name).toUpperCase());
  if (!m) throw new RuleError('no_such_site');
  return (m[2] - 1) * M + 'ABCD'.indexOf(m[1]);
};
/** The four blocks surrounding an intersection. */
export const REACH = Array.from({ length: M * M }, (_, s) => {
  const b = Math.floor(s / M) * N + (s % M);
  return [b, b + 1, b + N, b + N + 1];
});

export class RuleError extends Error {
  constructor(code) { super(code); this.code = code; }
}

export function assertLayout(layout) {
  if (!/^[#o]{25}$/.test(layout)) throw new Error('A layout is 25 characters of # and o');
  return layout;
}

export const isFull = (layout, b) => layout[b] === '#';

/** How many shops reach each block. */
export function reachCounts(shops) {
  const n = Array(N * N).fill(0);
  shops.forEach((p, s) => p && REACH[s].forEach((b) => n[b]++));
  return n;
}

/** Exclusive full-price blocks supporting the shop on site s. */
export function exclusiveBlocks(layout, shops, s, counts = reachCounts(shops)) {
  return shops[s] ? REACH[s].filter((b) => isFull(layout, b) && counts[b] === 1) : [];
}

export function measure(layout, shops) {
  const by = { blue: new Set(), gold: new Set() };
  shops.forEach((p, s) => p && REACH[s].forEach((b) => !isFull(layout, b) && by[p].add(b)));
  const total = [...layout].filter((c) => c === 'o').length;
  const both = [...by.blue].filter((b) => by.gold.has(b)).length;
  const reached = by.blue.size + by.gold.size - both;
  return {
    blue: by.blue.size, gold: by.gold.size, reached, both, total,
    excluded: total - reached, percent: Math.round((100 * reached) / total),
    surviving: shops.filter(Boolean).length,
  };
}

export const onBoard = (shops, p) => shops.filter((x) => x === p).length;
export const available = (state, p) => SUPPLY - onBoard(state.shops, p);

export function newGame(layout = DEFAULT_LAYOUT) {
  assertLayout(layout);
  const shops = Array(M * M).fill(null);
  return {
    layout, shops, turn: 'blue', over: false, winner: null,
    metrics: measure(layout, shops), closures: 0, history: [],
  };
}

/** Why a placement is illegal, or null when it is legal. */
export function illegalReason(state, site, player = state.turn) {
  if (state.over) return 'game_over';
  if (player !== state.turn) return 'not_your_turn';
  if (!Number.isInteger(site) || site < 0 || site >= M * M) return 'no_such_site';
  if (state.shops[site]) return 'site_occupied';
  if (available(state, player) < 1) return 'no_shops_left';
  const counts = reachCounts(state.shops);
  if (!REACH[site].some((b) => isFull(state.layout, b) && counts[b] === 0)) return 'no_unreached_full_price';
  return null;
}

export const legalSites = (state) =>
  [...Array(M * M).keys()].filter((s) => illegalReason(state, s) === null);

/** Place a shop, resolve closures simultaneously, score, pass the turn. Pure. */
export function play(state, site, player = state.turn) {
  const why = illegalReason(state, site, player);
  if (why) throw new RuleError(why);
  const { layout } = state;
  const beforeCounts = reachCounts(state.shops);
  const placed = state.shops.slice();
  placed[site] = player;
  const counts = reachCounts(placed);
  const closed = [];
  placed.forEach((p, s) => {
    if (p && !exclusiveBlocks(layout, placed, s, counts).length) {
      closed.push({ site: s, player: p, lost: exclusiveBlocks(layout, state.shops, s, beforeCounts) });
    }
  });
  const shops = placed.map((p, s) => (closed.some((c) => c.site === s) ? null : p));
  const metrics = measure(layout, shops);
  const finalCounts = reachCounts(shops);
  const over = finalCounts.every((n, b) => !isFull(layout, b) || n > 0);
  const opponent = other(player);
  // A player with all six shops on the board has nothing to place: the turn returns.
  const passed = !over && onBoard(shops, opponent) >= SUPPLY;
  const winner = !over ? null
    : metrics.blue === metrics.gold ? 'draw' : metrics.blue > metrics.gold ? 'blue' : 'gold';
  const move = {
    ply: state.history.length + 1, player, site, closed, passed,
    shared: REACH[site].filter((b) => isFull(layout, b) && beforeCounts[b] === 1),
    reachedBefore: state.metrics.reached, metrics,
  };
  return {
    layout, shops, over, winner, metrics,
    turn: over ? null : passed ? player : opponent,
    closures: state.closures + closed.length,
    history: [...state.history, move],
  };
}

export const replay = (sites, layout = DEFAULT_LAYOUT) =>
  sites.reduce((g, s) => play(g, typeof s === 'string' ? siteIndex(s) : s), newGame(layout));

/** Every position of a game, from the empty board to its last move. */
export function positions(sites, layout = DEFAULT_LAYOUT) {
  const out = [newGame(layout)];
  for (const s of sites) out.push(play(out.at(-1), s));
  return out;
}

const Cap = { blue: 'Blue', gold: 'Gold' };
const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1));

/** Plain-language account of a move, derived only from the move record. */
export function describe(move) {
  let t = `${Cap[move.player]} opened at ${siteName(move.site)}.`;
  for (const p of ['blue', 'gold']) {
    const names = move.closed.filter((c) => c.player === p).map((c) => siteName(c.site));
    if (names.length === 1) t += ` ${Cap[p]}’s ${names[0]} shop lost its last exclusive full-price block and closed.`;
    if (names.length > 1) t += ` ${Cap[p]}’s shops at ${list(names)} lost their last exclusive full-price blocks and closed.`;
  }
  t += ` Discount blocks reached: ${move.reachedBefore} → ${move.metrics.reached}.`;
  if (move.passed) t += ` ${Cap[other(move.player)]} has no shops left to place, so ${Cap[move.player]} plays again.`;
  return t;
}

export function gameRecord(state, names = {}) {
  return {
    game: 'The Last Regular', rulesVersion: RULES_VERSION, boardConfirmed: BOARD_CONFIRMED,
    initialBoard: state.layout.match(/.{5}/g), legend: boardFile.legend,
    players: { blue: names.blue || 'Player 1', gold: names.gold || 'Player 2' },
    moves: state.history.map((m) => ({
      ply: m.ply, player: m.player, site: siteName(m.site),
      closed: m.closed.map((c) => ({ site: siteName(c.site), player: c.player })),
      scores: { blue: m.metrics.blue, gold: m.metrics.gold },
      collectiveAccessibility: { reached: m.metrics.reached, total: m.metrics.total, percent: m.metrics.percent },
      turnReturned: m.passed,
    })),
    outcome: state.over ? { winner: state.winner, ...state.metrics, closures: state.closures } : null,
  };
}
