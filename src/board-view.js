// Draws the board, reports placements, and animates one move at a time.
import { C, disc, line, path, ring, square } from './ink.js';
import { M, N, REACH, exclusiveBlocks, isFull, legalSites, play, reachCounts, siteName } from './engine/engine.js';

export const U = 100;
export const VIEW = `-34 -34 ${N * U + 56} ${N * U + 56}`;
export const siteXY = (s) => [(s % M + 1) * U, (Math.floor(s / M) + 1) * U];
export const blockXY = (b) => [(b % N + 0.5) * U, (Math.floor(b / N) + 0.5) * U];
const all = (n) => [...Array(n).keys()];

// ---- marks, shared by the live board and exported plates
export function streets() {
  let d = '';
  for (let i = 0; i <= N; i++) {
    const w = i % N ? 1.7 : 2.3, a = i % N ? -7 : 0, z = N * U - a;
    d += path(line(i * U, a, i * U, z, w, 'v' + i), C.ivory) + path(line(a, i * U, z, i * U, w, 'h' + i), C.ivory);
  }
  return d;
}
export function labels() {
  const t = (x, y, s) => `<text x="${x}" y="${y}" text-anchor="middle" fill="${C.ivory}" font-family="IBM Plex Mono, monospace" font-size="14">${s}</text>`;
  return all(M).map((i) => t((i + 1) * U, -18, 'ABCD'[i]) + t(-22, (i + 1) * U + 5, i + 1)).join('');
}
const fullMark = (b) => path(disc(...blockXY(b), 20.5, 'f' + b), C.ivory);
const ringMark = (b) => path(ring(...blockXY(b), 23, 3.2, 'r' + b), C.red);
const servedMark = (b) => path(disc(...blockXY(b), 24.6, 'r' + b), C.red);
const cutMark = (b) => { const [x, y] = blockXY(b); return path(line(x - 16.5, y + 16.5, x + 16.5, y - 16.5, 8, 'c' + b, 0.5), C.black); };
/** Who serves a discount block: solid square = blue, open square = gold. */
export function ownerMarks(b, blue, gold) {
  const [x, y] = blockXY(b), d = blue && gold ? 8.5 : 0;
  return (blue ? path(square(x - d, y, 14, 'ob'), C.black) + path(square(x - d, y, 9.5, 'ob'), C.blue) : '')
    + (gold ? path(square(x + d, y, 14, 'og'), C.black) + path(square(x + d, y, 10, 'og') + square(x + d, y, 4, 'oh'), C.gold) : '');
}
export function shopMark(s, p, at = siteXY(s)) {
  const [x, y] = at;
  return path(square(x, y, 43, 'k' + s), C.black)
    + path(square(x, y, 34, 'p' + s) + (p === 'gold' ? square(x, y, 13, 'q' + s) : ''), C[p]);
}
const outline = (s, p, size = 35) => { const [x, y] = siteXY(s); return path(square(x, y, size + 3, 'z' + s) + square(x, y, size - 2, 'z' + s), C[p]); };
/** Connections: blue unbroken, gold broken. */
export function linkMarks(s, p) {
  const [x, y] = siteXY(s);
  return REACH[s].map((b) => {
    const [u, v] = blockXY(b), L = Math.hypot(u - x, v - y), dx = (u - x) / L, dy = (v - y) / L;
    const seg = (a, z, i) => path(line(x + dx * a, y + dy * a, x + dx * z, y + dy * z, 3.3, `l${s}${b}${i}`, 0.5), C[p]);
    return p === 'blue' ? seg(21, 46, 0) : seg(21, 27.5, 0) + seg(30.5, 37, 1) + seg(40, 46.5, 2);
  }).join('');
}
const siteMark = (s) => { const [x, y] = siteXY(s); return path(disc(x, y, 9, 'm' + s), C.black) + path(ring(x, y, 6.5, 1.7, 'n' + s), C.ivory); };

const servedBy = (state, b) => ({
  blue: state.shops.some((p, s) => p === 'blue' && REACH[s].includes(b)),
  gold: state.shops.some((p, s) => p === 'gold' && REACH[s].includes(b)),
});

/** A still drawing of a position, with no dependence on page styles. */
export function boardMarkup(state) {
  const counts = reachCounts(state.shops);
  return streets() + state.shops.map((p, s) => (p ? linkMarks(s, p) : '')).join('')
    + all(N * N).map((b) => {
      if (isFull(state.layout, b)) return fullMark(b) + (counts[b] > 1 ? cutMark(b) : '');
      const o = servedBy(state, b);
      return ringMark(b) + (counts[b] ? servedMark(b) + ownerMarks(b, o.blue, o.gold) : '');
    }).join('')
    + state.shops.map((p, s) => (p ? shopMark(s, p) : '')).join('') + labels();
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createBoard({ state, onPlace = () => {}, title = 'Playing board' }) {
  const el = document.createElement('div');
  el.className = 'board';
  el.innerHTML = `<svg viewBox="${VIEW}" role="group" aria-label="${title}">
    <g>${streets()}${labels()}</g><g class="links"></g><g class="blocks"></g><g class="sites"></g>
    <g class="shops"></g><g class="notes"></g><g class="preview"></g><g class="hits"></g></svg>`;
  const L = Object.fromEntries(['links', 'blocks', 'sites', 'shops', 'notes', 'preview', 'hits'].map((k) => [k, el.querySelector('.' + k)]));
  let shown = state, can = null, overlay = false, run = 0, armed = null, busy = false, only = null;

  L.blocks.innerHTML = all(N * N).map((b) => (isFull(state.layout, b)
    ? `<g data-b="${b}">${fullMark(b)}<g class="cut">${cutMark(b)}</g></g>`
    : `<g data-b="${b}">${ringMark(b)}<g class="served">${servedMark(b)}</g><g class="own"></g></g>`)).join('');
  L.hits.innerHTML = all(M * M).map((s) => { const [x, y] = siteXY(s); return `<rect data-s="${s}" x="${x - 46}" y="${y - 46}" width="92" height="92" fill="transparent"/>`; }).join('');
  const block = (b) => L.blocks.children[b];

  const paintBlocks = (st) => {
    const counts = reachCounts(st.shops);
    all(N * N).forEach((b) => {
      if (isFull(st.layout, b)) { block(b).classList.toggle('shared', counts[b] > 1); return; }
      const o = servedBy(st, b);
      block(b).classList.toggle('on', counts[b] > 0);
      block(b).lastElementChild.innerHTML = ownerMarks(b, o.blue, o.gold);
    });
  };
  const shopG = (s, p, cls = '') => { const [x, y] = siteXY(s); return `<g class="shop ${cls}" data-s="${s}" style="transform-origin:${x}px ${y}px">${shopMark(s, p)}</g>`; };
  const linkG = (s, p, cls = '') => { const [x, y] = siteXY(s); return `<g class="link ${cls}" data-s="${s}" style="transform-origin:${x}px ${y}px">${linkMarks(s, p)}</g>`; };
  const add = (g, html) => g.insertAdjacentHTML('beforeend', html);

  function notes() {
    L.notes.innerHTML = !overlay || busy ? '' : shown.shops.map((p, s) => {
      if (!p) return '';
      const n = exclusiveBlocks(shown.layout, shown.shops, s).length, [x, y] = siteXY(s);
      return (n === 1 ? outline(s, p, 50) : '') + `<g>${path(disc(x + 25, y - 25, 12, 'nb' + s), C.black)}<text x="${x + 25}" y="${y - 20}" text-anchor="middle" class="count">${n}</text></g>`;
    }).join('');
  }
  function controls() {
    const legal = can && !busy ? legalSites(shown).filter((s) => only === null || s === only) : [];
    L.sites.innerHTML = legal.map((s) => `<g class="${only === s ? 'pulse' : ''}">${siteMark(s)}</g>`).join('');
    [...L.hits.children].forEach((r, s) => {
      const ok = legal.includes(s), p = shown.shops[s];
      r.setAttribute('class', ok ? 'legal' : '');
      r.setAttribute('role', ok ? 'button' : 'img');
      r.setAttribute('aria-label', `${siteName(s)}: ${p ? p + ' shop' : ok ? 'open a shop' : 'empty'}`);
      ok ? r.setAttribute('tabindex', '0') : r.removeAttribute('tabindex');
    });
    clear();
  }
  function clear() { armed = null; L.preview.innerHTML = ''; el.dispatchEvent(new CustomEvent('preview', { detail: null })); }
  function preview(s) {
    if (armed === s) return;
    armed = s;
    let h = REACH[s].map((b) => { const [x, y] = blockXY(b); return path(ring(x, y, 34, 1.6, 'pv' + b), C[can]); }).join('') + path(square(...siteXY(s), 38, 'x' + s), C.black) + outline(s, can);
    if (overlay) for (const c of play(shown, s).history.at(-1).closed) { const [x, y] = siteXY(c.site); h += path(line(x - 24, y - 24, x + 24, y + 24, 4, 'a', 0.4) , C.ivory) + path(line(x + 24, y - 24, x - 24, y + 24, 4, 'b', 0.4), C.ivory); }
    L.preview.innerHTML = h;
    el.dispatchEvent(new CustomEvent('preview', { detail: s }));
  }
  const hit = (e) => { const r = e.target.closest?.('rect.legal'); return r ? Number(r.dataset.s) : null; };
  const place = (s) => { const p = can; can = null; controls(); onPlace(s, p); };
  el.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const s = hit(e); s === null ? clear() : preview(s); });
  el.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && clear());
  el.addEventListener('focusin', (e) => { const s = hit(e); if (s !== null && e.target.matches(':focus-visible')) preview(s); });
  let touch = false;
  el.addEventListener('pointerdown', (e) => { touch = e.pointerType !== 'mouse'; });
  el.addEventListener('click', (e) => {
    const s = hit(e);
    if (s === null) return clear();
    // On touch the first tap previews the four blocks and the second places.
    if (touch && armed !== s) return preview(s);
    place(s);
  });
  el.addEventListener('keydown', (e) => { const s = hit(e); if (s !== null && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); place(s); } });

  function jump(st) {
    run++; busy = false; shown = st; el.classList.remove('moving');
    L.links.innerHTML = st.shops.map((p, s) => (p ? linkG(s, p) : '')).join('');
    L.shops.innerHTML = st.shops.map((p, s) => (p ? shopG(s, p) : '')).join('');
    paintBlocks(st); notes(); controls();
  }
  /** Animate the last move of `next`. Resolves false if something newer took over. */
  async function advance(next, onSettled = () => {}) {
    const m = next.history.at(-1), before = shown;
    if (still()) { jump(next); onSettled(); return true; }
    const id = ++run, live = () => id === run;
    busy = true; notes(); controls(); el.classList.add('moving');
    const placed = before.shops.slice(); placed[m.site] = m.player;
    add(L.shops, shopG(m.site, m.player, 'enter')); add(L.links, linkG(m.site, m.player, 'enter'));   // 1 the shop appears
    await wait(420); if (!live()) return false;
    L.preview.innerHTML = REACH[m.site].map((b) => `<g class="reach">${path(ring(...blockXY(b), 34, 1.8, 'pv' + b), C[m.player])}</g>`).join(''); // 2 its four blocks
    paintBlocks({ ...before, shops: placed });                                                       // 3 shared support is cut
    await wait(m.closed.length ? 900 : 480); if (!live()) return false;
    if (m.closed.length) {
      const pick = (g, s) => g.querySelector(`[data-s="${s}"]`);
      for (const c of m.closed) { pick(L.shops, c.site).classList.add('failing'); for (const b of c.lost) L.preview.insertAdjacentHTML('beforeend', path(ring(...blockXY(b), 29, 2.2, 'lost' + b), C.ivory)); } // 4 who lost support
      await wait(950); if (!live()) return false;
      for (const c of m.closed) {                                                                    // 5 all leave together
        pick(L.shops, c.site).classList.add('leave'); pick(L.links, c.site).classList.add('leave');
        add(L.preview, `<g class="former">${outline(c.site, c.player)}</g>`);
      }
      paintBlocks(next);                                                                             // 6 accessibility follows
      await wait(800); if (!live()) return false;
    }
    onSettled();                                                                                     // 7 scores and turn
    jump(next);
    return true;
  }
  jump(state);
  return {
    el, advance, jump,
    get busy() { return busy; }, get overlay() { return overlay; },
    allow(player, site = null) { can = player; only = site; controls(); },
    setOverlay(v) { overlay = v; notes(); clear(); },
  };
}
