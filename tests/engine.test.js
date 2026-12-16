import { describe as suite, expect, it } from 'vitest';
import * as E from '../src/engine/engine.js';
const S = E.siteIndex, at = (g, s) => g.shops[S(s)];
const G1 = 'A1 D3 C3 B3 A4 B4 C2 D1'.split(' '), G2 = 'A1 A3 B3 D2 D4 C1 B4 D1'.split(' ');

suite('documented games', () => {
  it('game 01 ends 6-6 with 8 of 12 reached, on its last move', () => {
    const p = E.positions(G1.map(S)); const g = p.at(-1);
    expect(p.slice(0, -1).some((x) => x.over)).toBe(false);
    expect([g.over, g.winner, g.metrics.blue, g.metrics.gold, g.metrics.reached]).toEqual([true, 'draw', 6, 6, 8]);
  });
  it('game 02 ends 6-6 with 11 of 12 reached, on its last move', () => {
    const p = E.positions(G2.map(S)); const g = p.at(-1);
    expect(p.slice(0, -1).some((x) => x.over)).toBe(false);
    expect([g.over, g.winner, g.metrics.blue, g.metrics.gold, g.metrics.reached]).toEqual([true, 'draw', 6, 6, 11]);
  });
  it('A4 then A3 closes the A4 shop', () => {
    const g = E.replay(['A4', 'A3']);
    expect(at(g, 'A4')).toBe(null); expect(at(g, 'A3')).toBe('gold');
    expect(E.describe(g.history[1])).toBe('Gold opened at A3. Blue’s A4 shop lost its last exclusive full-price block and closed. Discount blocks reached: 3 → 2.');
    expect(E.available(g, 'blue')).toBe(6);
  });
});

suite('rules', () => {
  it('has 13 full-price and 12 discount blocks and no shops at the start', () => {
    const g = E.newGame(); expect(g.metrics.total).toBe(12); expect(g.shops.every((s) => s === null)).toBe(true);
    expect(E.legalSites(g)).toHaveLength(16);
  });
  it('rejects occupied sites, wrong turns, bad sites and finished games', () => {
    const g = E.replay(['A1']);
    expect(E.illegalReason(g, S('A1'))).toBe('site_occupied');
    expect(E.illegalReason(g, S('D4'), 'blue')).toBe('not_your_turn');
    expect(() => E.play(g, 16)).toThrow('no_such_site'); expect(() => E.siteIndex('E5')).toThrow();
    expect(E.illegalReason(E.replay(G1), 0)).toBe('game_over');
  });
  it('rejects a site with no unreached full-price block', () => {
    const g = E.replay(['A3']); expect(E.illegalReason(g, S('A4'))).toBe('no_unreached_full_price');
    expect(() => E.play(g, S('A4'))).toThrow('no_unreached_full_price');
  });
  const L = (r) => r.join('');
  it('a shared full-price block supports neither shop, and several close at once', () => {
    // B1 lives on block 7 alone and D3 on block 13 alone; C2 takes both and adds block 8.
    const layout = L(['ooooo', 'oo##o', 'ooo#o', 'ooooo', '#oooo']);
    const g = E.replay(['B1', 'D3', 'C2'], layout), m = g.history[2];
    expect(m.closed.map((c) => [c.player, E.siteName(c.site), c.lost])).toEqual([['blue', 'B1', [7]], ['gold', 'D3', [13]]]);
    expect(m.shared).toEqual([7, 13]); expect(g.closures).toBe(2); expect(at(g, 'C2')).toBe('blue');
  });
  it('removes the placing player’s own unsupported shop', () => {
    const g = E.replay(['A4', 'D1', 'A3']);
    expect(g.history[2].closed).toMatchObject([{ site: S('A4'), player: 'blue' }]);
  });
  it('a discount block counts once per player and once collectively', () => {
    const layout = L(['#o#oo', '#o#oo', 'ooooo', 'ooooo', 'oooo#']);
    const g = E.replay(['A1', 'B1'], layout);
    expect(g.metrics).toMatchObject({ blue: 2, gold: 2, reached: 2, both: 2 });
  });
  it('returns the turn when the opponent has all six shops on the board', () => {
    // Find such a position on another layout that fits the documented games.
    const layout = L(['##o##', '#o#oo', 'o##o#', '#oo##', 'oo#oo']); const seen = new Set(); let hit;
    const walk = (g) => { const k = g.shops.map((x) => (x ? x[0] : '.')).join('') + g.turn; if (hit) return; if (g.history.at(-1)?.passed) { hit = g; return; }
      if (seen.has(k)) return; seen.add(k); for (const s of E.legalSites(g)) walk(E.play(g, s)); };
    walk(E.newGame(layout));
    if (hit) { const m = hit.history.at(-1); expect(hit.turn).toBe(m.player); expect(E.onBoard(hit.shops, E.other(m.player))).toBe(6); }
    expect(hit).toBeTruthy();
  }, 120000);
  it('every random game ends, and nobody is ever left without a legal move', () => {
    let seed = 7; const r = (n) => (seed = (seed * 48271) % 2147483647) % n;
    for (let i = 0; i < 2000; i++) { let g = E.newGame(), n = 0; while (!g.over) { const l = E.legalSites(g); expect(l.length).toBeGreaterThan(0); g = E.play(g, l[r(l.length)]); expect(++n).toBeLessThan(14); } }
  });
  it('produces a complete game record', () => {
    const r = E.gameRecord(E.replay(G1)); expect(r.moves).toHaveLength(8); expect(r.outcome).toMatchObject({ winner: 'draw', reached: 8, excluded: 4 });
  });
});
