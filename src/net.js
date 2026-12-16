// Online transport. The database decides everything; this file only asks and listens.
import { createClient } from '@supabase/supabase-js';
const env = import.meta.env;
const url = env.VITE_LOCAL_ONLINE ? location.origin : env.VITE_SUPABASE_URL;
const key = env.VITE_LOCAL_ONLINE ? 'local' : env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const onlineReady = Boolean(url && key);
const client = onlineReady ? createClient(url, key, { auth: { storageKey: 'the-last-regular', detectSessionInUrl: false } }) : null;

// crypto.randomUUID needs https; getRandomValues also works on a local network address.
export const uuid = () => {
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + x.toString(16).padStart(2, '0')).join('');
};
const CODES = ['not_signed_in', 'not_in_room', 'room_not_found', 'room_full', 'too_many_rooms', 'no_board', 'waiting_for_opponent', 'game_over', 'stale_move', 'not_your_turn', 'site_occupied', 'no_shops_left', 'no_unreached_full_price', 'no_such_site', 'game_not_over', 'bad_request'];
class NetError extends Error { constructor(code) { super(code); this.code = code; } }

let signing;
async function signIn() {
  signing ??= (async () => {
    const { data, error } = await client.auth.getSession();
    if (data?.session) return;
    if (error?.status === 0) throw new NetError('offline');
    const r = await client.auth.signInAnonymously();
    if (r.error) throw new NetError(/fetch|network/i.test(r.error.message) ? 'offline' : 'sign_in_failed');
  })().finally(() => { signing = null; });
  return signing;
}
export async function call(fn, args = {}) {
  if (!client) throw new NetError('not_configured');
  await signIn();
  let r;
  try { r = await client.rpc('tlr_' + fn, args).abortSignal(AbortSignal.timeout(9000)); } catch { throw new NetError('offline'); }
  if (r.error) throw new NetError(CODES.find((c) => r.error.message === c) ?? (r.status >= 400 && r.error.code ? 'server_error' : 'offline'));
  return r.data;
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** Follow one room. Realtime gives the nudge; polling is the heartbeat and the safety net. */
export function follow(code, { onView, onLink, onGone }) {
  let latest = null, stop = false, timer, channel, fails = 0, inFlight = false, again = false;
  const take = (v) => { if (stop) return; if (!latest || v.version >= latest.version) { latest = v; onView(v); } };
  async function pull() {
    if (stop) return;
    if (inFlight) { again = true; return; }
    inFlight = true; clearTimeout(timer);
    try { take(await call('get_room', { p_code: code })); fails = 0; if (!stop) onLink(true); listen(); }
    catch (e) {
      if (stop) return;
      if (e.code === 'not_in_room') { onGone(); return close(); }
      if (++fails > 1) onLink(false);
    } finally { inFlight = false; }
    if (again) { again = false; return pull(); }
    if (!stop) timer = setTimeout(pull, fails ? Math.min(1000 * fails, 5000) : 1500);
  }
  function listen() {
    if (channel || !latest || env.VITE_LOCAL_ONLINE) return;
    channel = client.channel('room-' + latest.id)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tlr_rooms', filter: `id=eq.${latest.id}` }, pull).subscribe();
  }
  const wake = () => document.visibilityState === 'visible' && pull();
  const off = () => onLink(false);
  addEventListener('online', wake); addEventListener('offline', off); document.addEventListener('visibilitychange', wake);
  function close() {
    stop = true; clearTimeout(timer); if (channel) client.removeChannel(channel);
    removeEventListener('online', wake); removeEventListener('offline', off); document.removeEventListener('visibilitychange', wake);
  }
  pull();
  return {
    close, pull,
    /** One request id for every retry, so a move can never be counted twice. */
    async play(site) {
      const a = { p_code: code, p_site: site, p_game_no: latest.gameNo, p_ply: latest.ply + 1, p_request: uuid() };
      for (let i = 0; ; i++) {
        try { return take(await call('play_move', a)); }
        catch (e) { if (e.code !== 'offline' || stop || i >= 20) throw e; onLink(false); await pause(Math.min(800 * (i + 1), 4000)); }
      }
    },
    rematch: async () => take(await call('request_rematch', { p_code: code, p_game_no: latest.gameNo })),
    rename: async (n) => take(await call('set_name', { p_code: code, p_name: n })),
  };
}
