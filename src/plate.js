// The finished board as a self-contained drawing for export.
import { C, line, path, ring, disc, square } from './ink.js';
import { boardMarkup } from './board-view.js';
import { siteName } from './engine/engine.js';
import roman from '@fontsource/im-fell-double-pica/files/im-fell-double-pica-latin-400-normal.woff2?url';
import mono from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2?url';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const clip = (s) => (s.length > 18 ? s.slice(0, 17) + '…' : s);
async function face(name, url) {
  const b = new Uint8Array(await (await fetch(url)).arrayBuffer());
  let s = ''; for (const x of b) s += String.fromCharCode(x);
  return `@font-face{font-family:'${name}';src:url(data:font/woff2;base64,${btoa(s)}) format('woff2')}`;
}
// Spelled out: this typeface's old-style 0 and 1 read as a ring and a letter.
export const word = (n) => ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] ?? String(n);
export function verdict(g, names) {
  const { blue, gold } = g.metrics;
  if (g.winner === 'draw') return `A draw, ${word(blue)} each`;
  return `${names[g.winner]} wins, ${word(Math.max(blue, gold))} to ${word(Math.min(blue, gold))}`;
}
export async function plateSvg(g, names) {
  const n = { blue: clip(names.blue), gold: clip(names.gold) }, m = g.metrics;
  const serif = (x, y, size, s) => `<text x="${x}" y="${y}" font-size="${size}" fill="${C.ivory}" font-family="IM Fell Double Pica, Georgia, serif">${esc(s)}</text>`;
  const text = (x, y, s, size = 17) => `<text x="${x}" y="${y}" font-size="${size}" fill="${C.ivory}" font-family="IBM Plex Mono, monospace">${esc(s)}</text>`;
  const X = 1010, rule = (y) => path(line(X, y, 1520, y, 1.5, 'pr' + y), C.ivory);
  const rings = Array.from({ length: m.total }, (_, i) => path(i < m.reached ? disc(X + 14 + i * 42, 505, 14, 'pl' + i) : ring(X + 14 + i * 42, 505, 13, 2.2, 'pl' + i), C.red)).join('');
  const moves = g.history.map((h) => siteName(h.site)), half = Math.ceil(moves.length / 2);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" width="1600" height="1000"><style>${await face('IM Fell Double Pica', roman)}${await face('IBM Plex Mono', mono)}</style>
<rect width="1600" height="1000" fill="${C.black}"/><g transform="translate(108 108) scale(1.6)">${boardMarkup(g)}</g>
${serif(X, 140, 50, 'The Last Regular')}${rule(175)}
${serif(X, 245, 42, verdict(g, n))}
${path(square(X + 11, 296, 22, 'pb'), C.blue)}${text(X + 40, 302, `${n.blue}: ${m.blue}`)}
${path(square(X + 11, 334, 22, 'pg') + square(X + 11, 334, 8, 'ph'), C.gold)}${text(X + 40, 340, `${n.gold}: ${m.gold}`)}${rule(385)}
${serif(X, 455, 42, `Together, ${word(m.reached)} of ${word(m.total)}`)}${rings}
${text(X, 570, `Collective accessibility  ${m.percent}%`)}${text(X, 600, `Discount blocks excluded  ${m.excluded}`)}${text(X, 630, `Reached by both players   ${m.both}`)}
${text(X, 660, `Shops surviving           ${m.surviving}`)}${text(X, 690, `Shops closed              ${g.closures}`)}${rule(735)}
${text(X, 780, moves.slice(0, half).join('  '))}${text(X, 810, moves.slice(half).join('  '))}</svg>`;
}
export function save(name, data, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export async function platePng(g, names) {
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(await plateSvg(g, names));
  await img.decode(); await new Promise((r) => setTimeout(r, 150)); // embedded fonts settle
  const c = document.createElement('canvas'); c.width = 3200; c.height = 2000; c.getContext('2d').drawImage(img, 0, 0, 3200, 2000);
  return new Promise((r) => c.toBlob(r, 'image/png'));
}
