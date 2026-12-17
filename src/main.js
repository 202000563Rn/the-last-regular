import './style.css';
import './screens.css';
import { BOARD_CONFIRMED, SUPPLY, available, describe, gameRecord, legalSites, newGame, play, positions, siteIndex, siteName } from './engine/engine.js';
import { createBoard } from './board-view.js';
import { C, disc, line, path, ring, square } from './ink.js';
import { cover } from './cover.js';
import { plateSvg, platePng, save, verdict, word } from './plate.js';
import { call, follow, onlineReady } from './net.js';
import { botMove } from './bot.js';

const app = document.querySelector('#app');
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const store = { get(k) { try { return JSON.parse(localStorage.getItem('tlr.' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('tlr.' + k, JSON.stringify(v)); } catch { /* private mode */ } } };
const go = (h) => { location.hash = h; };
const link = (h) => location.href.split('#')[0] + '#/' + h;
const Seat = { blue: 'Blue', gold: 'Gold' };

// small inked symbols for text
const svg = (d, cls = 'mark') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const sym = {
  full: svg(path(disc(12, 12, 9, 'sf'), C.ivory)), cut: svg(path(disc(12, 12, 9, 'sf'), C.ivory) + path(line(5, 19, 19, 5, 4, 'sc'), C.black)),
  ring: svg(path(ring(12, 12, 9, 2, 'sr'), C.red)), served: svg(path(disc(12, 12, 10, 'sr'), C.red)),
  blue: svg(path(square(12, 12, 18, 'sb'), C.blue)), gold: svg(path(square(12, 12, 18, 'sg') + square(12, 12, 7, 'sh'), C.gold)),
  site: svg(path(line(0, 12, 24, 12, 1.4, 'a'), C.ivory) + path(line(12, 0, 12, 24, 1.4, 'b'), C.ivory) + path(disc(12, 12, 6, 'c'), C.black) + path(ring(12, 12, 5, 1.5, 'd'), C.ivory)),
};
const ruleLine = '<svg class="rule" viewBox="0 0 600 4" preserveAspectRatio="none" aria-hidden="true">' + path(line(0, 2, 600, 2, 1.4, 'rule', .5), C.ivory) + '</svg>';
const MESSAGES = {
  offline: 'The connection dropped. Trying again.', not_configured: 'Online play is not connected in this copy of the game yet. You can still play locally.',
  sign_in_failed: 'The game server refused the sign-in. Anonymous sign-ins may be switched off.',
  room_not_found: 'No room has that code. Check it with the person who invited you.', room_full: 'This room already has two players.',
  not_in_room: 'You are not seated in this room.', too_many_rooms: 'You have opened many rooms this hour. Try again later.',
  stale_move: 'The board had already changed. It is up to date now.', not_your_turn: 'It is the other player’s turn.',
  site_occupied: 'There is already a shop there.', no_unreached_full_price: 'A new shop needs a full-price block that no shop reaches yet.',
  no_shops_left: 'All six of your shops are on the board.', game_over: 'This game has ended.', waiting_for_opponent: 'Waiting for the other player to join.',
};
const say = (e) => MESSAGES[e.code] ?? 'The game server could not complete that. Try again.';
async function copy(text, btn) {
  const was = btn.textContent; let ok = true;
  try { await navigator.clipboard.writeText(text); } catch {
    const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; document.body.append(t); t.select(); ok = document.execCommand('copy'); t.remove();
  }
  btn.textContent = ok ? 'Copied' : 'Copy failed'; setTimeout(() => { btn.textContent = was; }, 1600);
}
let leave = () => {};
function screen(cls, html) { app.innerHTML = `<div class="screen ${cls}">${html}</div>`; scrollTo(0, 0); return app.firstElementChild; }
const provisional = BOARD_CONFIRMED ? '' : '<p class="dim small">Board layout provisional, pending the printed rulebook.</p>';

// ------------------------------------------------------------ cover
function landing() {
  const last = store.get('room'), el = screen('landing', `
    <main><header><h1>The Last Regular</h1><p class="series serif">Feeding the Block</p></header>
      <p class="lede serif">A game of individual decisions and collective consequences.</p>
      <nav aria-label="Play">
        <button class="main" data-a="create">Create online game</button>
        <a class="main" href="#/bot">Play against the computer</a>
        <form class="join" hidden><label for="code">Room code or invitation link</label><div class="row"><input id="code" autocomplete="off" autocapitalize="characters" spellcheck="false" required><button class="main">Join</button></div></form>
        <div class="row"><button class="text" data-a="join">Join online game</button><a class="text" href="#/local">Play with someone next to you</a><a class="text" href="#/learn">How to play</a></div>
        ${last ? `<a class="text" href="#/r/${esc(last)}">Return to game ${esc(last)}</a>` : ''}
        <p class="status" role="status"></p>${provisional}
      </nav></main>`);
  el.append(cover());
  const status = $('.status', el), create = $('[data-a=create]', el);
  create.onclick = async () => {
    create.disabled = true; status.textContent = 'Opening a room.';
    try { const v = await call('create_room', { p_name: store.get('name') }); go('/r/' + v.code); }
    catch (e) { status.textContent = e.code === 'offline' ? 'The game server cannot be reached. Check your connection and try again.' : say(e); create.disabled = false; }
  };
  $('[data-a=join]', el).onclick = (e) => { $('.join', el).hidden = false; e.target.hidden = true; $('#code', el).focus(); };
  $('.join', el).onsubmit = (e) => {
    e.preventDefault(); const m = /(?:#\/r\/)?([A-Za-z0-9]{6})\s*$/.exec($('#code', el).value.trim());
    m ? go('/r/' + m[1].toUpperCase()) : (status.textContent = 'A room code has six letters and numbers.');
  };
}

// ------------------------------------------------------------ playing screen
const accessRings = (m) => `<svg class="rings" viewBox="0 0 ${m.total * 30} 28" aria-hidden="true">${Array.from({ length: m.total }, (_, i) => path(i < m.reached ? disc(14 + i * 30, 14, 11, 'ar' + i) : ring(14 + i * 30, 14, 10, 1.9, 'ar' + i), C.red)).join('')}</svg>`;
const pieces = (g, p) => { const n = available(g, p); return `<div class="pieces" role="img" aria-label="${n} of ${SUPPLY} shops left to place">${Array.from({ length: SUPPLY }, (_, i) => svg(i < n ? path(square(12, 12, 18, p + i) + (p === 'gold' ? square(12, 12, 7, 'i' + i) : ''), C[p]) : path(square(12, 12, 18, p + i) + square(12, 12, 15.5, p + i), '#55534e'))).join('')}</div>`; };
const moveList = (g, at = null) => `<ol class="moves">${g.history.map((h) => `<li class="${h.ply === at ? 'now' : ''}"><span class="dim">${h.ply}</span> ${sym[h.player]} ${siteName(h.site)}${h.closed.length ? `<span class="dim"> closes ${h.closed.map((c) => siteName(c.site)).join(', ')}</span>` : ''}</li>`).join('')}</ol>`;

/** One table for both modes. `sync` accepts the true move list and catches up to it. */
function table({ layout, me = null, names, onMove, top = '', finish }) {
  const el = screen('play', `
    <header class="bar"><a class="serif home" href="#/">The Last Regular</a><div class="row tools">${top}<button class="text" data-a="support" aria-pressed="false">Show support</button><a class="text" href="#/rules" target="_blank">Rules</a></div></header>
    <main><section class="side blue" aria-label="Blue"></section><div class="stage"></div><section class="side gold" aria-label="Gold"></section>
    <footer><div class="say"><p class="turn serif" aria-live="polite"></p><p class="feedback" aria-live="polite"></p></div><div class="access"></div><div class="log"></div></footer></main>`);
  let g = newGame(layout), want = [], running = false, locked = false, note = '';
  const board = createBoard({ state: g, onPlace: (s) => { locked = true; hud(); onMove(s); } });
  $('.stage', el).append(board.el);
  const mine = () => !g.over && !locked && !running && (!me || me === g.turn);
  function hud() {
    const nm = names(), last = g.history.at(-1), m = g.metrics;
    for (const p of ['blue', 'gold']) $('.side.' + p, el).innerHTML = `<h2>${sym[p]} <span>${esc(nm[p].name)}</span></h2><p class="who dim">${nm[p].note ?? ''}</p><p class="score" aria-label="Score ${m[p]}">${m[p]}</p>${pieces(g, p)}<p class="dim small">${available(g, p)} to place</p>`;
    el.dataset.turn = g.turn ?? '';
    $('.turn', el).textContent = g.over ? 'The block is full.' : !me ? `${nm[g.turn].name} to open a shop` : locked ? 'Placing your shop' : g.turn === me ? 'Your turn. Open a shop.' : `Waiting for ${nm[g.turn].name}`;
    $('.feedback', el).textContent = note || (last ? describe(last) : 'Choose a marked intersection. Your shop will reach the four blocks around it.');
    $('.access', el).innerHTML = `<p>Reached together: ${m.reached} of ${m.total} (${m.percent}%)</p>${accessRings(m)}`;
    $('.log', el).innerHTML = g.history.length ? moveList(g) : '';
  }
  const ready = () => { hud(); board.allow(mine() ? g.turn : null); };
  async function catchUp() {
    if (running) return; running = true;
    while (want.length !== g.history.length || want.some((s, i) => g.history[i]?.site !== s)) {
      const prefix = g.history.every((h, i) => want[i] === h.site);
      if (prefix && want.length === g.history.length + 1) {
        const next = play(g, want.at(-1)); note = ''; board.allow(null);
        await board.advance(next, () => { g = next; hud(); });
        g = next;
      } else { g = positions(want, layout).at(-1); note = ''; board.jump(g); }
      locked = false;
    }
    running = false; ready();
    if (g.over) finish(g);
  }
  board.el.addEventListener('preview', (e) => {
    if (running || locked) return;
    if (e.detail === null) return hud();
    const t = play(g, e.detail).metrics;
    $('.feedback', el).textContent = `${siteName(e.detail)}: the ringed blocks would be reached.${matchMedia('(pointer: coarse)').matches ? ' Tap again to open here.' : ''}${board.overlay ? ` Together ${t.reached}.` : ''}`;
  });
  $('[data-a=support]', el).onclick = (e) => { const v = e.target.getAttribute('aria-pressed') !== 'true'; e.target.setAttribute('aria-pressed', v); board.setOverlay(v); note = v ? 'Numbers count each shop’s exclusive full-price blocks. A framed shop has only one left. Point to a site to cross out shops it would close.' : ''; hud(); };
  ready();
  return { el, sync(list) { want = list; catchUp(); }, refresh() { if (!running) ready(); else hud(); }, unlock(msg) { locked = false; note = msg; ready(); } };
}

function local() {
  let list = store.get('local') ?? [], t;
  try { positions(list); } catch { list = []; }
  const names = () => ({ blue: { name: 'Blue' }, gold: { name: 'Gold' } });
  const start = () => {
    t = table({
      names, top: '<button class="text" data-a="restart">Start over</button>',
      onMove: (s) => { list = [...list, s]; store.set('local', list); t.sync(list); },
      finish: (g) => { store.set('local', []); results(g, { blue: 'Blue', gold: 'Gold' }, { again: () => { list = []; start(); } }); },
    });
    $('[data-a=restart]', t.el).onclick = () => { list = []; store.set('local', []); start(); };
    if (list.length) t.sync(list);
  };
  start();
}

function bot() {
  let list = store.get('bot') ?? [];
  try { positions(list); } catch { list = []; }
  const AI = 'gold', HUMAN = 'blue';
  const names = () => ({ blue: { name: 'You' }, gold: { name: 'Computer', note: 'Opponent' } });
  let t;
  const scheduleBot = () => {
    const g = positions(list).at(-1);
    if (g.over || g.turn !== AI) return;
    setTimeout(() => {
      const current = positions(list).at(-1);
      if (current.over || current.turn !== AI) return;
      const site = botMove(current, AI);
      if (site == null) return;
      list = [...list, site];
      store.set('bot', list);
      t.sync(list);
      scheduleBot();
    }, 1500);
  };
  const start = () => {
    t = table({
      me: HUMAN,
      names,
      top: '<button class="text" data-a="restart">Start over</button>',
      onMove: (s) => { list = [...list, s]; store.set('bot', list); t.sync(list); scheduleBot(); },
      finish: (g) => { store.set('bot', []); results(g, { blue: 'You', gold: 'Computer' }, { again: () => { list = []; start(); } }); },
    });
    $('[data-a=restart]', t.el).onclick = () => { list = []; store.set('bot', []); start(); };
    if (list.length) { t.sync(list); scheduleBot(); }
  };
  start();
}

// ------------------------------------------------------------ online
async function online(code) {
  let view = null, t = null, room = null, linked = true, shown = null, res = null, open = true;
  leave = () => { open = false; room?.close(); };
  const fail = (e) => { if (store.get('room') === code && ['room_not_found', 'room_full', 'not_in_room'].includes(e.code)) store.set('room', null);
    screen('notice', `<main><h1>Room ${esc(code)}</h1><p>${esc(e.code === 'offline' ? 'The game server cannot be reached. Check your connection.' : say(e))}</p><div class="row"><button class="main" data-a="retry">Try again</button><a class="text" href="#/">Back to the cover</a></div></main>`);
    $('[data-a=retry]').onclick = () => { leave(); online(code); }; };
  screen('notice', `<main><h1>Room ${esc(code)}</h1><p role="status">Taking your seat.</p></main>`);
  const plain = () => Object.fromEntries(['blue', 'gold'].map((p) => [p, view.players[p].name || Seat[p]]));
  const names = () => Object.fromEntries(['blue', 'gold'].map((p) => { const o = view.players[p], me = p === view.seat;
    return [p, { name: o.name || Seat[p], note: me ? (linked ? 'You' : 'You, reconnecting') : !linked ? 'Opponent' : o.online ? 'Opponent, connected' : 'Opponent, away' }]; }));
  function lobby() {
    if (shown !== 'lobby') {
      shown = 'lobby';
      const el = screen('lobby', `<header class="bar"><a class="serif home" href="#/">The Last Regular</a></header><main><section>
        <h1>Waiting for your opponent</h1><p>Send this link to the other player. The game begins when they open it.</p>
        <p class="invite"><a href="${esc(link('r/' + code))}">${esc(link('r/' + code))}</a></p>
        <div class="row"><button class="main" data-a="copy">Copy invitation link</button></div>
        <dl><dt>Room code</dt><dd class="code">${esc(code)}</dd></dl>${ruleLine}
        <ul class="seats"></ul><form class="name"><label for="name">Your name (optional)</label><div class="row"><input id="name" maxlength="24" autocomplete="nickname"><button class="text">Save name</button></div></form>${provisional}</section><div class="stage"></div></main>`);
      $('.stage', el).append(createBoard({ state: newGame(view.layout), title: 'The empty board' }).el);
      $('#name', el).value = view.players[view.seat].name ?? '';
      $('[data-a=copy]', el).onclick = (e) => copy(link('r/' + code), e.target);
      $('.name', el).onsubmit = async (e) => { e.preventDefault(); const n = $('#name', el).value.trim(); store.set('name', n); const b = $('button', e.target); try { await room.rename(n); b.textContent = 'Saved'; } catch (x) { b.textContent = 'Not saved, try again'; } setTimeout(() => { b.textContent = 'Save name'; }, 1600); };
    }
    $('.seats').innerHTML = `<li>${sym.blue} ${esc(names().blue.name)}: you, ${linked ? 'connected' : 'reconnecting'}</li><li>${sym.gold} Gold: waiting to join</li>`;
  }
  function update() {
    if (!view || !open) return;
    if (view.status === 'waiting') return lobby();
    const key = 'game' + view.gameNo;
    if (shown !== key) {
      shown = key; res = null;
      t = table({
        layout: view.layout, me: view.seat, names, top: `<span class="dim">Room ${esc(code)}</span><button class="text" data-a="copy">Copy link</button>`,
        onMove: async (s) => { try { await room.play(s); } catch (e) { if (!open) return; await room.pull(); t.unlock(say(e)); } },
        finish: (g) => { if (!open) return; res = results(g, plain(), { again: async () => { try { await room.rematch(); } catch (e) { res.ask(say(e)); } }, online: true }); update(); },
      });
      $('[data-a=copy]', t.el).onclick = (e) => copy(link('r/' + code), e.target);
    }
    if (res) {
      const opp = view.seat === 'blue' ? 'gold' : 'blue', n = names()[opp];
      res.ask(view.rematch[view.seat] ? `Waiting for ${n.name} to agree to another game.` : view.rematch[opp] ? `${n.name} wants to play again.` : !linked ? 'Reconnecting.' : view.players[opp].online ? '' : `${n.name} is away.`, view.rematch[view.seat]);
    } else { t.refresh(); if (view.moves.length) t.sync(view.moves); }
  }
  try { view = await call('join_room', { p_code: code, p_name: store.get('name') }); } catch (e) { if (open) fail(e); return; }
  if (!open) return;
  store.set('room', code);
  room = follow(code, { onView: (v) => { view = v; update(); }, onLink: (v) => { if (v !== linked) { linked = v; update(); } }, onGone: () => fail({ code: 'not_in_room' }) });
  update();
}

// ------------------------------------------------------------ results
function paradox(g) {
  const m = g.metrics, lost = m.excluded, w = word(lost)[0].toUpperCase() + word(lost).slice(1);
  if (!lost) return 'Every discount block was reached. Nobody was playing for that.';
  return `Every shop had a reason to open where it did. ${w} discount block${lost > 1 ? 's were' : ' was'} left out, and no one decided ${lost > 1 ? 'they' : 'it'} should be.`;
}
function results(g, names, { again, online: isOnline = false, shared = false } = {}) {
  const sites = g.history.map((h) => h.site), pos = positions(sites, g.layout), n = sites.length, m = g.metrics;
  const X = (i) => 34 + (i / n) * 450, Y = (v) => 150 - v * 11;
  const chart = `<svg class="timeline" viewBox="0 0 500 182" role="img" aria-label="Discount blocks reached after each move: ${pos.map((p) => p.metrics.reached).join(', ')}">
    ${[0, 6, 12].map((v) => path(line(34, Y(v), 484, Y(v), v ? .8 : 1.5, 'g' + v, .4), v ? '#55534e' : C.ivory) + `<text x="22" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    ${pos.slice(1).map((p, i) => path(line(X(i), Y(pos[i].metrics.reached), X(i + 1), Y(p.metrics.reached), 2.6, 't' + i, .6), C.red)).join('')}
    ${pos.map((p, i) => path(disc(X(i), Y(p.metrics.reached), 4.5, 'd' + i), C.red) + (i ? `<text x="${X(i)}" y="172" text-anchor="middle">${siteName(sites[i - 1])}</text>` : '')
      + (i ? p.history[i - 1].closed.map((c, k) => { const y = Y(p.metrics.reached) - 18 - k * 15; return path(square(X(i), y, 11, 'o' + k) + square(X(i), y, 7, 'o' + k), C[c.player]); }).join('') : '')).join('')}<g class="cursor"></g></svg>`;
  const el = screen('results', `<header class="bar"><a class="serif home" href="#/">The Last Regular</a></header><main><div class="stage"></div><section>
    <h1>${esc(verdict(g, names))}</h1><p class="pair">${sym.blue} ${esc(names.blue)} <b>${m.blue}</b> <span></span>${sym.gold} ${esc(names.gold)} <b>${m.gold}</b></p>${ruleLine}
    <h2>Together, ${word(m.reached)} of ${word(m.total)}</h2>${accessRings(m)}<p class="paradox serif">${paradox(g)}</p>
    <dl><dt>Collective accessibility</dt><dd>${m.percent}%</dd><dt>Discount blocks excluded</dt><dd>${m.excluded}</dd><dt>Reached by both players</dt><dd>${m.both}</dd><dt>Shops surviving</dt><dd>${m.surviving}</dd><dt>Shops opened</dt><dd>${n}</dd><dt>Shops closed</dt><dd>${g.closures}</dd></dl>
    <div class="row again">${shared ? '<a class="main" href="#/">Play this game</a>' : `<button class="main" data-a="again">${isOnline ? 'Ask to play again' : 'Play again'}</button>`}<button class="text" data-a="share">Share outcome</button></div><p class="ask" role="status"></p></section>
    <section class="replay"><h2>Discount blocks reached, move by move</h2>${chart}<p class="dim small">Open squares mark shop closures.</p>
    <div class="row"><button class="text" data-a="run">Replay game</button><button class="text" data-a="back" aria-label="Previous move">Back</button><input type="range" min="0" max="${n}" value="${n}" aria-label="Move"><button class="text" data-a="next" aria-label="Next move">Next</button></div><p class="caption" aria-live="polite"></p>
    <div class="row"><span class="dim">Export</span><button class="text" data-a="svg">SVG drawing</button><button class="text" data-a="png">PNG image</button><button class="text" data-a="json">JSON record</button></div></section></main>`);
  const board = createBoard({ state: g, title: 'Final board' }); $('.stage', el).append(board.el);
  let at = n, playing = 0; const range = $('input[type=range]', el), runB = $('[data-a=run]', el);
  const mark = () => { range.value = at; $('.caption', el).textContent = at ? `Move ${at}. ${describe(pos[at].history[at - 1])}` : 'The empty board.'; $('.cursor', el).innerHTML = path(ring(X(at), Y(pos[at].metrics.reached), 9, 1.6, 'cur'), C.ivory); };
  const halt = () => { playing++; runB.textContent = 'Replay game'; };
  const show = (i) => { halt(); at = Math.max(0, Math.min(n, i)); board.jump(pos[at]); mark(); };
  range.oninput = () => show(+range.value);
  $('[data-a=back]', el).onclick = () => show(at - 1);
  $('[data-a=next]', el).onclick = async () => { if (at < n) { halt(); at++; mark(); if (board.busy) board.jump(pos[at - 1]); await board.advance(pos[at]); } };
  runB.onclick = async () => {
    if (runB.textContent === 'Pause') return halt();
    const id = ++playing; runB.textContent = 'Pause'; if (at === n) at = 0; board.jump(pos[at]); mark();
    while (at < n && id === playing && el.isConnected) { await new Promise((r) => setTimeout(r, 700)); if (id !== playing) return; at++; mark(); if (!await board.advance(pos[at])) return; }
    if (id === playing) halt();
  };
  mark();
  const againB = $('[data-a=again]', el); if (againB) againB.onclick = () => { if (isOnline) againB.disabled = true; again(); };
  const url = link('g/' + sites.map(siteName).join('-')), file = 'the-last-regular-' + sites.map(siteName).join('');
  $('[data-a=share]', el).onclick = async (e) => {
    const text = `The Last Regular. ${verdict(g, names)}. Together we reached ${m.reached} of ${m.total} discount blocks.`;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: 'The Last Regular', text, url }); return; } catch (x) { if (x.name === 'AbortError') return; } }
    copy(`${text} ${url}`, e.target);
  };
  const exp = (a, fn) => { const b = $(`[data-a=${a}]`, el); b.onclick = async () => { b.disabled = true; try { await fn(); } catch { $('.caption', el).textContent = 'The export could not be made. Try again.'; } b.disabled = false; }; };
  exp('svg', async () => save(file + '.svg', await plateSvg(g, names), 'image/svg+xml'));
  exp('png', async () => save(file + '.png', await platePng(g, names), 'image/png'));
  exp('json', () => save(file + '.json', JSON.stringify(gameRecord(g, names), null, 2), 'application/json'));
  return { ask(msg, waiting = false) { $('.ask', el).textContent = msg; if (againB) againB.disabled = waiting; } };
}
function sharedGame(str) {
  let g; try { g = positions(str.split('-').map(siteIndex)).at(-1); if (!g.over) throw 0; } catch { screen('notice', '<main><h1>This game cannot be shown</h1><p>The link is incomplete, or it was recorded on a different board.</p><a class="text" href="#/">Back to the cover</a></main>'); return; }
  results(g, Seat, { shared: true });
}

// ------------------------------------------------------------ tutorial and rules
function learn() {
  const el = screen('learn', `<header class="bar"><a class="serif home" href="#/">The Last Regular</a><a class="text" href="#/rules">Full rules</a></header><main><section><p class="dim step"></p><h1></h1><div class="body"></div><div class="row acts"></div></section><div class="stage"></div></main>`);
  let g = newGame();
  const board = createBoard({ state: g, onPlace: (s) => place(s) }); $('.stage', el).append(board.el);
  const text = (step, h, b, acts = '') => { $('.step', el).textContent = step; $('h1', el).textContent = h; $('.body', el).innerHTML = b; $('.acts', el).innerHTML = acts; };
  const N2 = ['no', 'one', 'two', 'three', 'four'];
  let stage = 0;
  const first = () => { stage = 0; text('1 of 3', 'Ivory dots keep shops alive', `<p>You are ${sym.blue} Blue. Open a shop at A4, the marked intersection.</p>`); board.allow('blue', siteIndex('A4')); };
  async function place(s) {
    const next = play(g, s); board.allow(null);
    await board.advance(next, () => { g = next; }); g = next; if (!el.isConnected) return;
    const m = g.history.at(-1);
    if (stage === 0) { stage = 1; const r = m.metrics.blue, f = 4 - r; text('2 of 3', 'Red rings give you points', `<p>Your shop reaches four blocks. ${N2[r][0].toUpperCase() + N2[r].slice(1)} ${r === 1 ? 'is a red ring' : 'are red rings'} ${sym.served}, so you have ${r} point${r === 1 ? '' : 's'}. ${f === 1 ? 'The ivory dot' : `The ${N2[f]} ivory dots`} ${sym.full} keep${f === 1 ? 's' : ''} the shop open.</p><p>Now play ${sym.gold} Gold. Open at A3.</p>`); board.allow('gold', siteIndex('A3')); }
    else if (stage === 1) { stage = 2; text('3 of 3', 'A shop closes when it loses its last exclusive ivory dot', `<p>${esc(describe(m))}</p><p>When two shops reach the same ivory dot, it supports neither.</p><p>Practice move: you are Blue again. Open at any marked intersection.</p>`); board.allow('blue'); }
    else { text('Ready', 'You know the game', `<p>${esc(describe(m))}</p><p>The game ends when every ivory dot is reached. The player reaching more red rings wins.</p>`, '<a class="main" href="#/">Start a game</a><a class="text" href="#/local">Play locally</a><button class="text" data-a="re">Repeat the lesson</button>'); $('[data-a=re]', el).onclick = learn; }
  }
  first();
}
function rules() {
  screen('rules', `<header class="bar"><a class="serif home" href="#/">The Last Regular</a><a class="text" href="#/learn">Practice</a></header><main><h1>Rules</h1>
  <p>Two players, six shops each. Blue plays first.</p>
  <h2>The board</h2><ul class="legend"><li>${sym.full} A full-price block. It can keep a shop open.</li><li>${sym.cut} A full-price block reached by two or more shops. It supports none of them.</li><li>${sym.ring} A discount block no shop reaches.</li><li>${sym.served} A discount block that is reached. The small squares inside show by whom.</li><li>${sym.site} An intersection where you may open a shop.</li><li>${sym.blue} Blue’s shops are solid, with unbroken links.</li><li>${sym.gold} Gold’s shops are open squares, with broken links.</li></ul>
  <h2>Establish</h2><p>Take turns placing one shop on an empty intersection. It reaches the four blocks around it. At least one of those must be a full-price block that no other shop reaches.</p>
  <h2>Survive</h2><p>A shop stays open only while it alone reaches at least one full-price block. After every placement, all shops without such a block close at the same moment, whoever owns them. Closed shops return to their owner and can be placed again.</p>
  <h2>Score</h2><p>You have one point for each different discount block your open shops reach. A block reached by both players counts once for each.</p>
  <h2>End</h2><p>The game ends when every full-price block is reached by an open shop. The player reaching more discount blocks wins. Equal scores are a draw.</p>
  <h2>Together</h2><p>The game also counts the discount blocks reached by either player. This does not affect who wins.</p>
  <h2>If you have no shop to place</h2><p>When all six of your shops are on the board at your turn, the turn passes back to your opponent.</p>${provisional}
  <p><a class="text" href="#/">Back to the cover</a></p></main>`);
}

// ------------------------------------------------------------ routes
function route() {
  leave(); leave = () => {};
  const [, a = '', b = ''] = location.hash.replace(/^#/, '').split('/');
  if (a === 'r' && /^[A-Za-z0-9]{6}$/.test(b)) return online(b.toUpperCase());
  if (a === 'g') return sharedGame(b);
  ({ local, bot, learn, rules }[a] ?? landing)();
}
addEventListener('hashchange', route);
route();
