// npm run dev:online: full two-player game on this computer or local network,
// running the real migrations, with no Supabase account.
import { createServer } from 'node:http';
import { createServer as createVite } from 'vite';
import { openDb, session, uidFromToken, uidFromRefresh } from './db.mjs';

const db = await openDb();
const api = createServer(async (req, res) => {
  const send = (code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  try {
    let raw = ''; for await (const c of req) { raw += c; if (raw.length > 1e4) return send(413, {}); }
    const body = raw ? JSON.parse(raw) : {};
    const url = new URL(req.url, 'http://x');
    const uid = uidFromToken((req.headers.authorization ?? '').replace('Bearer ', ''));
    if (url.pathname === '/auth/v1/signup') return send(200, session());
    if (url.pathname === '/auth/v1/token') { const u = uidFromRefresh(body.refresh_token); return u ? send(200, session(u)) : send(400, { msg: 'bad refresh token' }); }
    if (url.pathname === '/auth/v1/user') return uid ? send(200, session(uid).user) : send(401, {});
    const fn = /^\/rest\/v1\/rpc\/(\w+)$/.exec(url.pathname)?.[1];
    if (fn) return send(200, await db.rpc(uid, fn, body));
    send(404, {});
  } catch (e) { send(400, { message: e.message, code: e.code ?? 'P0001' }); }
});
const API = Number(process.env.API_PORT ?? 54399), PORT = Number(process.env.PORT ?? 5173);
api.listen(API, '127.0.0.1');
process.env.VITE_LOCAL_ONLINE = '1';
const proxy = { '/auth/v1': `http://127.0.0.1:${API}`, '/rest/v1': `http://127.0.0.1:${API}` };
const vite = await createVite({ server: { host: true, port: PORT, strictPort: true, proxy } });
await vite.listen();
console.log('\n  THE LAST REGULAR, local online mode. Rooms are cleared when this stops.');
vite.printUrls();
