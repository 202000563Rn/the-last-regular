import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
const G1 = 'A1 D3 C3 B3 A4 B4 C2 D1'.split(' ');
const sq = (pg, n) => pg.locator(`.hits rect[aria-label^="${n}:"]`);
const SHOTS = process.env.SHOTS;
const shot = (pg, n) => SHOTS && pg.screenshot({ path: `${SHOTS}/${n}.png` });
const visible = (pg) => pg.evaluate(() => ({ scores: [...document.querySelectorAll('.score')].map((n) => n.textContent), feedback: document.querySelector('.feedback')?.textContent, moves: document.querySelector('.moves')?.innerText, access: document.querySelector('.access')?.innerText, board: document.querySelector('.blocks').innerHTML + document.querySelector('.shops').innerHTML }));
async function same(a, b, ply) {
  for (const p of [a, b]) { await expect(p.locator('.moves li')).toHaveCount(ply); await expect(p.locator('.board.moving')).toHaveCount(0); await p.mouse.move(2, 2); }
  expect(await visible(a)).toEqual(await visible(b));
}
async function pair(browser) {
  const A = await browser.newContext({ viewport: { width: 1440, height: 860 } }), B = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const a = await A.newPage(), b = await B.newPage(); const errors = [];
  for (const p of [a, b]) p.on('pageerror', (e) => errors.push(e.message));
  await a.goto('/'); await a.waitForTimeout(400); await shot(a, 'landing'); await a.getByRole('button', { name: 'Create online game' }).click();
  await expect(a.getByRole('heading', { name: 'Waiting for your opponent' })).toBeVisible();
  const url = await a.locator('.invite a').getAttribute('href'); await a.waitForTimeout(300); await shot(a, 'lobby');
  await b.goto('/'); await shot(b, 'landing-phone'); await b.goto(url);
  await expect(a.locator('.play')).toBeVisible(); await expect(b.locator('.play')).toBeVisible();
  return { A, B, a, b, url, errors };
}
const touch = async (p, n) => { await expect(sq(p, n)).toHaveClass('legal'); await sq(p, n).tap(); await sq(p, n).tap(); };

test('two separate browsers play documented game 01, refresh, reconnect and rematch', async ({ browser }) => {
  const { A, B, a, b, url, errors } = await pair(browser);
  await expect(a.locator('.side.blue .who')).toHaveText('You'); await expect(b.locator('.side.gold .who')).toHaveText('You');
  await expect(a.locator('.side.gold .who')).toHaveText('Opponent, connected');
  await expect(b.locator('.hits rect.legal')).toHaveCount(0); // only the active player can move
  for (let i = 0; i < 8; i++) {
    const n = G1[i];
    if (i % 2) await touch(b, n); else { await expect(sq(a, n)).toHaveClass('legal'); await sq(a, n).hover(); if (i === 6) { await a.waitForTimeout(100); await shot(a, 'game-hover'); } await sq(a, n).click(); }
    if (i === 7) break;
    await same(a, b, i + 1);
    if (i === 2) { await b.reload(); await expect(b.locator('.side.gold .who')).toHaveText('You'); await same(a, b, 3); await shot(b, 'game-phone'); }
    if (i === 3) { // gold drops out, blue moves, gold returns
      await B.setOffline(true); await expect(b.locator('.side.gold .who')).toHaveText('You, reconnecting');
      await expect(a.locator('.side.gold .who')).toHaveText('Opponent, away', { timeout: 20000 });
    }
    if (i === 3) { await sq(a, G1[4]).click(); await expect(a.locator('.moves li')).toHaveCount(5); await B.setOffline(false); await same(a, b, 5); i = 4; }
  }
  for (const p of [a, b]) { await expect(p.locator('.results h1')).toHaveText('A draw, six each'); await expect(p.locator('.results h2').first()).toHaveText('Together, eight of twelve'); }
  await a.waitForTimeout(400); await shot(a, 'results'); SHOTS && await b.screenshot({ path: `${SHOTS}/results-phone.png`, fullPage: true }); SHOTS && await a.screenshot({ path: `${SHOTS}/results-full.png`, fullPage: true });
  const C = await browser.newContext(), c = await C.newPage(); await c.goto(url); await expect(c.getByText('This room already has two players.')).toBeVisible();
  for (const [k, ext] of [['SVG drawing', 'svg'], ['PNG image', 'png'], ['JSON record', 'json']]) {
    const [d] = await Promise.all([a.waitForEvent('download'), a.getByRole('button', { name: k }).click()]); expect(d.suggestedFilename()).toContain('.' + ext);
    if (ext === 'json') expect(JSON.parse(readFileSync(await d.path())).outcome).toMatchObject({ winner: 'draw', reached: 8 }); else if (SHOTS) await d.saveAs(`${SHOTS}/export.${ext}`);
  }
  await a.getByRole('button', { name: 'Ask to play again' }).click(); await expect(b.locator('.ask')).toHaveText('Blue wants to play again.');
  await b.getByRole('button', { name: 'Ask to play again' }).click();
  for (const p of [a, b]) { await expect(p.locator('.play')).toBeVisible(); await expect(p.locator('.moves')).toHaveCount(0); }
  await sq(a, 'A4').click(); await touch(b, 'A3'); await a.waitForTimeout(1500); await shot(a, 'closing'); await same(a, b, 2); await expect(a.locator('.feedback')).toContainText('Blue’s A4 shop lost its last exclusive full-price block and closed.');
  expect(errors).toEqual([]);
});

test('tutorial, local game, shared result and rules', async ({ page }) => {
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); await page.setViewportSize({ width: 1280, height: 760 });
  await page.goto('/#/learn'); await page.waitForTimeout(300); await shot(page, 'learn1'); await sq(page, 'A4').click(); await expect(page.locator('.step')).toHaveText('2 of 3'); await sq(page, 'A3').click();
  await expect(page.locator('.step')).toHaveText('3 of 3'); await expect(page.locator('.body')).toContainText('3 → 2'); await page.waitForTimeout(200); await shot(page, 'learn3');
  await sq(page, 'D2').click(); await expect(page.locator('.step')).toHaveText('Ready');
  await page.goto('/#/local'); await page.getByRole('button', { name: 'Show support' }).click(); await sq(page, 'A1').click(); await expect(page.locator('.moves li')).toHaveCount(1); await expect(page.locator('.board.moving')).toHaveCount(0);
  await sq(page, 'A3').focus(); await page.keyboard.press('Enter'); await expect(page.locator('.moves li')).toHaveCount(2); await expect(page.locator('.board.moving')).toHaveCount(0); await shot(page, 'support');
  await page.reload(); await expect(page.locator('.moves li')).toHaveCount(2);
  await page.goto('/#/g/A1-A3-B3-D2-D4-C1-B4-D1'); await expect(page.locator('.results h2').first()).toHaveText('Together, eleven of twelve');
  await page.getByRole('button', { name: 'Previous move' }).click(); await expect(page.locator('.caption')).toContainText('Move 7.');
  await page.getByRole('button', { name: 'Replay game' }).click(); await expect(page.locator('.caption')).toContainText('Move 8.', { timeout: 30000 });
  await page.goto('/#/rules'); await page.waitForTimeout(300); await shot(page, 'rules');
  for (const w of [320, 390, 768, 1024]) for (const h of ['', 'learn', 'local', 'rules', 'g/A1-D3-C3-B3-A4-B4-C2-D1']) { await page.setViewportSize({ width: w, height: 740 }); await page.goto('/#/' + h); await page.waitForTimeout(80); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${w} ${h}`).toBeLessThanOrEqual(0); }
  expect(errors).toEqual([]);
});
