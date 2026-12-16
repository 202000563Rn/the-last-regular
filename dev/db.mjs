// A local stand-in for the parts of Supabase this game uses: Postgres (PGlite, or a
// real server through DATABASE_URL), anonymous sign-in and RPC. Development and tests only.
import { readFileSync, readdirSync } from 'node:fs';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

const STUB = `
create schema if not exists auth;
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
create or replace function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;`;
const dir = new URL('../supabase/migrations/', import.meta.url);
export const migrations = () => readdirSync(dir).sort().map((f) => readFileSync(new URL(f, dir), 'utf8'));

export async function openDb(url = process.env.DATABASE_URL) {
  let transaction, close;
  if (url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: url, max: 12 });
    transaction = async (fn) => {
      const c = await pool.connect();
      try { await c.query('begin'); const r = await fn(c); await c.query('commit'); return r; }
      catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
    };
    await pool.query('drop schema public cascade; create schema public;');
    await pool.query(STUB); for (const m of migrations()) await pool.query(m);
    close = () => pool.end();
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const db = new PGlite();
    await db.exec(STUB); for (const m of migrations()) await db.exec(m);
    transaction = (fn) => db.transaction(fn);
    close = () => db.close();
  }
  /** Run SQL exactly as a signed-in browser would: role authenticated, own uid. */
  const as = (uid, sql, params = []) => transaction(async (t) => {
    await t.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? '']);
    await t.query(`set local role ${uid ? 'authenticated' : 'anon'}`);
    return (await t.query(sql, params)).rows;
  });
  const rpc = async (uid, fn, args = {}) => {
    if (!/^tlr_[a-z_]+$/.test(fn) || Object.keys(args).some((k) => !/^p_[a-z_]+$/.test(k))) throw new Error('bad_request');
    const k = Object.keys(args);
    return (await as(uid, `select public.${fn}(${k.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as r`, k.map((n) => args[n])))[0].r;
  };
  return { as, rpc, admin: (sql, p = []) => transaction(async (t) => (await t.query(sql, p)).rows), close };
}

const SECRET = 'local-development-only';
const b64 = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
const sign = (s) => createHmac('sha256', SECRET).update(s).digest('base64url');
export function session(uid = randomUUID()) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: uid, role: 'authenticated', aud: 'authenticated', is_anonymous: true, exp })}`;
  return {
    access_token: `${body}.${sign(body)}`, token_type: 'bearer', expires_in: 3600, expires_at: exp,
    refresh_token: `${uid}.${sign(uid)}`,
    user: { id: uid, aud: 'authenticated', role: 'authenticated', is_anonymous: true, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
  };
}
const good = (s, sig) => { const a = Buffer.from(sign(s)), b = Buffer.from(sig ?? ''); return a.length === b.length && timingSafeEqual(a, b); };
export function uidFromToken(token = '') {
  const [h, p, s] = token.split('.');
  if (!p || !good(`${h}.${p}`, s)) return null;
  const c = JSON.parse(Buffer.from(p, 'base64url'));
  return c.exp > Date.now() / 1000 ? c.sub : null;
}
export const uidFromRefresh = (t = '') => { const [u, s] = t.split('.'); return s && good(u, s) ? u : null; };
