import { afterAll, beforeAll, describe as suite, expect, it } from 'vitest';
import { randomUUID as id } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { openDb } from '../dev/db.mjs';
import { boardSql } from '../scripts/sync-board.mjs';
import * as E from '../src/engine/engine.js';
let db; beforeAll(async () => { db = await openDb(); }, 60000); afterAll(() => db?.close());
const room = async () => { const a = id(), b = id(); const v = await db.rpc(a, 'tlr_create_room', { p_name: 'Ada' }); await db.rpc(b, 'tlr_join_room', { p_code: v.code }); return { a, b, code: v.code }; };
const mv = (u, code, site, ply, game = 1, req = id()) => db.rpc(u, 'tlr_play_move', { p_code: code, p_site: site, p_game_no: game, p_ply: ply, p_request: req });
const G1 = 'A1 D3 C3 B3 A4 B4 C2 D1'.split(' ').map(E.siteIndex);
const playAll = async (r, game = 1) => { let v; for (let i = 0; i < 8; i++) v = await mv(i % 2 ? r.b : r.a, r.code, G1[i], i + 1, game); return v; };

suite('server', () => {
  it('seeds the same board the interface uses', () => {
    const b = JSON.parse(readFileSync('src/engine/board.json')); expect(readFileSync('supabase/migrations/0002_board.sql', 'utf8')).toBe(boardSql(b));
  });
  it('creates a room, waits, then starts when the second seat is taken', async () => {
    const a = id(), b = id(); const v = await db.rpc(a, 'tlr_create_room', { p_name: ' <b>Ada ' });
    expect(v).toMatchObject({ status: 'waiting', seat: 'blue', players: { blue: { name: 'bAda', online: true }, gold: { seated: false } } }); expect(v.code).toMatch(/^[A-Z2-9]{6}$/);
    await expect(mv(a, v.code, 0, 1)).rejects.toThrow('waiting_for_opponent');
    expect(await db.rpc(b, 'tlr_join_room', { p_code: v.code.toLowerCase() })).toMatchObject({ status: 'active', seat: 'gold', turn: 'blue' });
  });
  it('gives returning players their own seat and refuses a third', async () => {
    const r = await room();
    expect((await db.rpc(r.a, 'tlr_join_room', { p_code: r.code })).seat).toBe('blue');
    expect((await db.rpc(r.b, 'tlr_get_room', { p_code: r.code })).seat).toBe('gold');
    await expect(db.rpc(id(), 'tlr_join_room', { p_code: r.code })).rejects.toThrow('room_full');
    await expect(db.rpc(id(), 'tlr_join_room', { p_code: 'ZZZZZZ' })).rejects.toThrow('room_not_found');
  });
  it('only one of two simultaneous joiners gets the seat', async () => {
    const v = await db.rpc(id(), 'tlr_create_room'); const r = await Promise.allSettled([id(), id(), id()].map((u) => db.rpc(u, 'tlr_join_room', { p_code: v.code })));
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
  });
  it('plays documented game 01 to 6-6, 8 of 12', async () => {
    expect(await playAll(await room())).toMatchObject({ status: 'complete', scores: { blue: 6, gold: 6 }, reached: 8, turn: null });
  });
  it('refuses strangers, wrong turns, stale and illegal moves', async () => {
    const r = await room();
    await expect(mv(id(), r.code, 0, 1)).rejects.toThrow('not_in_room'); await expect(mv(null, r.code, 0, 1)).rejects.toThrow();
    await expect(mv(r.b, r.code, 0, 1)).rejects.toThrow('not_your_turn');
    await mv(r.a, r.code, 0, 1);
    await expect(mv(r.b, r.code, 5, 1)).rejects.toThrow('stale_move'); await expect(mv(r.b, r.code, 0, 2)).rejects.toThrow('site_occupied');
    await expect(mv(r.b, r.code, 99, 2)).rejects.toThrow('no_such_site');
  });
  it('treats a repeated request as one move', async () => {
    const r = await room(), q = id(); const x = await mv(r.a, r.code, 0, 1, 1, q), y = await mv(r.a, r.code, 0, 1, 1, q); expect(y).toEqual(x); expect(y.ply).toBe(1);
  });
  it('accepts exactly one of several concurrent moves', async () => {
    const r = await room(); const out = await Promise.allSettled([0, 3, 5, 10, 15].map((s) => mv(r.a, r.code, s, 1)));
    expect(out.filter((x) => x.status === 'fulfilled')).toHaveLength(1); expect((await db.rpc(r.b, 'tlr_get_room', { p_code: r.code })).ply).toBe(1);
  });
  it('starts a rematch only when both agree', async () => {
    const r = await room(); await expect(db.rpc(r.a, 'tlr_request_rematch', { p_code: r.code, p_game_no: 1 })).rejects.toThrow('game_not_over'); await playAll(r);
    expect(await db.rpc(r.a, 'tlr_request_rematch', { p_code: r.code, p_game_no: 1 })).toMatchObject({ status: 'complete', rematch: { blue: true, gold: false } });
    expect(await db.rpc(r.b, 'tlr_request_rematch', { p_code: r.code, p_game_no: 1 })).toMatchObject({ status: 'active', gameNo: 2, moves: [], scores: { blue: 0, gold: 0 } });
    expect((await playAll(r, 2)).status).toBe('complete');
  });
  it('blocks direct table access', async () => {
    const r = await room(), q = (u, s) => db.as(u, s, [r.code]);
    expect(await q(r.a, 'select code from public.tlr_rooms where code=$1')).toHaveLength(1);
    expect(await q(id(), 'select code from public.tlr_rooms where code=$1')).toHaveLength(0);
    await expect(q(r.a, 'update public.tlr_rooms set score_blue=12 where code=$1')).rejects.toThrow(/permission denied/);
    await expect(db.as(r.a, 'delete from public.tlr_moves')).rejects.toThrow(/permission denied/);
    await expect(db.as(null, 'select * from public.tlr_rooms')).rejects.toThrow(/permission denied/);
    await expect(db.as(r.a, "select public.tlr_view(gen_random_uuid(), gen_random_uuid())")).rejects.toThrow(/permission denied/);
  });
  it('SQL and JavaScript rules agree over random games', async () => {
    let seed = 99; const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n; const enc = (g) => g.shops.map((p) => (p ? p[0].toUpperCase() : '.')).join('');
    for (let i = 0; i < 150; i++) { let g = E.newGame(); while (!g.over) {
      const legal = E.legalSites(g), bad = [...Array(16).keys()].filter((s) => !legal.includes(s));
      if (bad.length) { const s = bad[rnd(bad.length)]; await expect(db.admin('select * from public.tlr_resolve($1,$2,$3,$4)', [g.layout, enc(g), g.turn, s])).rejects.toThrow(E.illegalReason(g, s)); }
      const s = legal[rnd(legal.length)], [x] = await db.admin('select * from public.tlr_resolve($1,$2,$3,$4)', [g.layout, enc(g), g.turn, s]); g = E.play(g, s);
      expect([x.shops, x.closed, x.score_blue, x.score_gold, x.reached, x.finished]).toEqual([enc(g), g.history.at(-1).closed.map((c) => c.site), g.metrics.blue, g.metrics.gold, g.metrics.reached, g.over]);
    } }
  }, 60000);
});
