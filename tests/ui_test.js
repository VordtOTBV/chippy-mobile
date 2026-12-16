// UI test: screenshots of every screen at several phone sizes + layout checks + UI-driven playthroughs.
// node tests/ui_test.js [quick]
const puppeteer = require('/workspace/chippy-mobile/tools/node/node_modules/puppeteer-core');
const path = require('path'); const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const URL = 'file://' + path.resolve(__dirname, '../www/index.html');
const SIZES = [ { name: '1440x3120', w: 412, h: 893, dpr: 1440 / 412 }, { name: '1080x2340', w: 412, h: 892, dpr: 1080 / 412 }, { name: '360x740', w: 360, h: 740, dpr: 2 }, { name: 'notch-1080x2340', w: 412, h: 892, dpr: 1080 / 412, notch: true } ];
const OUT = path.resolve(__dirname, '../shots'); fs.mkdirSync(OUT, { recursive: true });
const problems = []; let shots = 0, checks = 0;
async function layoutCheck(page, label) {
  const r = await page.evaluate(() => {
    const out = []; const W = window.innerWidth, H = window.innerHeight; const main = document.querySelector('#main');
    if (document.documentElement.scrollWidth > W + 1) out.push('page h-overflow ' + document.documentElement.scrollWidth);
    if (main.scrollWidth > main.clientWidth + 1) out.push('main h-overflow ' + main.scrollWidth + '>' + main.clientWidth);
    const vis = el => { const s = getComputedStyle(el); if (s.display === 'none' || s.visibility === 'hidden') return false; const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
    document.querySelectorAll('button, a.link, .bubble, .tile, .result, .table').forEach(el => { if (!vis(el) || el.closest('.hidden')) return; const b = el.getBoundingClientRect(); if (b.left < -1 || b.right > W + 1) out.push('offscreen-x ' + el.className + ' ' + (el.textContent || '').trim().slice(0, 20) + ' ' + Math.round(b.left) + '..' + Math.round(b.right));
      if (el.tagName === 'BUTTON' && b.height < 36 && !el.closest('#nav')) out.push('small button ' + (el.textContent || '').trim().slice(0, 15) + ' h=' + b.height);
      if (el.tagName === 'BUTTON' && el.scrollWidth > el.clientWidth + 2) out.push('text overflow in button "' + (el.textContent || '').trim().slice(0, 20) + '" ' + el.scrollWidth + '>' + el.clientWidth); });
    document.querySelectorAll('img').forEach(i => { if (vis(i) && i.complete && i.naturalWidth === 0) out.push('broken img ' + i.getAttribute('src')); });
    const top = document.querySelector('#top').getBoundingClientRect(), nav = document.querySelector('#nav'); const nb = nav.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(document.querySelector('#app')).paddingTop);
    if (top.top < pad - 1) out.push('top bar under notch');
    if (vis(nav) && nb.bottom > H + 1) out.push('nav off bottom');
    // controls reachable: scrolling main must reveal the last control
    return out.concat(window.__errors || []);
  });
  checks++; r.forEach(x => problems.push(label + ': ' + x));
}
async function shot(page, size, name) { await sleep(120); const f = path.join(OUT, size.name + '_' + name + '.png'); await page.screenshot({ path: f }); shots++; await layoutCheck(page, size.name + '/' + name); }
async function click(page, sel) { const el = await page.$(sel); if (!el) throw new Error('no element ' + sel); await el.click(); await sleep(60); }
async function clickA(page, a, v) { await click(page, v === undefined ? '[data-a="' + a + '"]' : '[data-a="' + a + '"][data-v="' + v + '"]'); }
async function waitIdle(page) { for (let i = 0; i < 120; i++) { const busy = await page.evaluate(() => __game.S.busy); if (!busy) return; await sleep(100); } throw new Error('stuck busy'); }
async function fresh(page, chips) { await page.evaluate(c => { localStorage.clear(); const p = __game.C.newProfile(Date.now()); p.chips = c; localStorage.setItem('chippy_save_v1', JSON.stringify(p)); }, chips); await page.goto(URL); await sleep(300); }
const GAMEKEYS = ['highorlow', 'blackjack', 'baccarat', 'war', 'rage', 'cardrush', 'regular', 'royal', 'threecard', 'pinapple', 'slots', 'roulette', 'horse', 'luckyseven', 'coinflip', 'diceroll', 'number', 'crash', 'limbo', 'vs_coinflip', 'vs_war'];
(async () => {
  const quick = process.argv[2] === 'quick';
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--allow-file-access-from-files'] });
  for (const size of (quick ? SIZES.slice(1, 2) : SIZES)) {
    const page = await browser.newPage(); await page.setViewport({ width: size.w, height: size.h, deviceScaleFactor: size.dpr, isMobile: true, hasTouch: true });
    page.on('pageerror', e => problems.push(size.name + ' PAGEERROR ' + e.message)); page.on('console', m => { if (m.type() === 'error') problems.push(size.name + ' console ' + m.text()); });
    await page.goto(URL); if (size.notch) await page.evaluateOnNewDocument(() => document.addEventListener('DOMContentLoaded', () => document.body.classList.add('fake-notch')));
    await fresh(page, 2500); if (size.notch) await page.evaluate(() => document.body.classList.add('fake-notch'));
    await shot(page, size, '01_lobby');
    await page.evaluate(() => document.querySelector('#main').scrollTop = 9999); await shot(page, size, '02_lobby_bottom'); await page.evaluate(() => document.querySelector('#main').scrollTop = 0);
    for (const t of ['shop', 'companion', 'me', 'more']) { await clickA(page, 'tab', t); await shot(page, size, '03_tab_' + t); }
    await clickA(page, 'open', 'credits'); await shot(page, size, '04_credits'); await page.evaluate(() => document.querySelector('#main').scrollTop = 9999); await shot(page, size, '04_credits_bottom');
    // credits links open via bridge stub
    const links = await page.$$eval('a.link', as => as.map(a => a.getAttribute('data-v')));
    for (const l of links) { await page.evaluate(u => { window.__opened = []; window.open = () => null; document.querySelector('a.link[data-v="' + u + '"]').click(); }, l); const op = await page.evaluate(() => window.__opened); if (!op || op[0] !== links[links.indexOf(l)]) problems.push('link not opened ' + l); }
    await clickA(page, 'back'); await clickA(page, 'open', 'rules'); await shot(page, size, '05_rules'); await clickA(page, 'back');
    await clickA(page, 'tab', 'me'); await clickA(page, 'open', 'badges'); await shot(page, size, '06_badges'); await clickA(page, 'back'); await clickA(page, 'open', 'stats'); await shot(page, size, '07_stats_empty'); await clickA(page, 'back');
    await clickA(page, 'tab', 'casino');
    // each game: setup, play, result
    for (const k of GAMEKEYS) {
      await page.evaluate(() => { __game.P.chips = 2500; __game.save(); });
      await clickA(page, 'game', k); await shot(page, size, 'g_' + k + '_1setup');
      if (k === 'roulette') await clickA(page, 'opt', 'green'); if (k === 'horse') await clickA(page, 'opt', 'yellow'); if (k === 'number') await clickA(page, 'num', '10');
      await clickA(page, 'rules'); await shot(page, size, 'g_' + k + '_0rules'); await clickA(page, 'mclose');
      await clickA(page, 'start'); await sleep(300);
      const st = await page.evaluate(() => __game.S.stage); if (st === 'anim') await shot(page, size, 'g_' + k + '_2anim');
      await waitIdle(page);
      let guard = 0; let mid = false;
      while (await page.evaluate(() => __game.S.g && __game.S.g.phase !== 'done') && guard++ < 40) {
        if (!mid) { await shot(page, size, 'g_' + k + '_2play'); mid = true; }
        const acts = await page.$$eval('[data-a="act"]:not([disabled])', b => b.map(x => x.getAttribute('data-v')));
        if (!acts.length) { problems.push(size.name + ' softlock in ' + k); break; }
        let pickA = acts[Math.floor(Math.random() * acts.length)]; if (k === 'cardrush' && acts.includes('cash')) pickA = 'cash'; if (k === 'limbo' && guard > 3) pickA = 'out'; if (k === 'crash' && guard > 3) pickA = 'out';
        await clickA(page, 'act', pickA); await sleep(80); await waitIdle(page);
      }
      await shot(page, size, 'g_' + k + '_3result');
      const ok = await page.evaluate(() => { const P = __game.P; return Number.isInteger(P.chips) && P.chips >= 0 && !P.active && document.querySelector('#result') !== null; }); if (!ok) problems.push(size.name + ' bad end state ' + k);
      // again + leave mid-round (forfeit) where possible
      const again = await page.$('[data-a="again"]'); if (again) { await again.click(); await sleep(200); await waitIdle(page); }
      if (await page.evaluate(() => __game.S.g && __game.S.g.phase !== 'done')) { await clickA(page, 'back'); await shot(page, size, 'g_' + k + '_4leave'); await clickA(page, 'mok'); const f = await page.evaluate(() => !__game.P.active && __game.S.screen === 'lobby'); if (!f) problems.push('forfeit failed ' + k); }
      else await clickA(page, 'lobby');
    }
    // broke state
    await page.evaluate(() => { __game.P.chips = 0; __game.P.lastbeg = 0; __game.save(); __game.render(); }); await shot(page, size, '08_broke_lobby');
    await clickA(page, 'game', 'blackjack'); await shot(page, size, '08_broke_game'); await clickA(page, 'beg'); await sleep(200); await shot(page, size, '08_after_beg'); const begged = await page.evaluate(() => __game.P.chips); if (!(begged >= 10)) problems.push('beg failed'); await clickA(page, 'back');
    // russian
    await page.evaluate(() => { __game.P.chips = 1000; __game.P.inventory = []; __game.save(); __game.render(); });
    await clickA(page, 'russian'); await shot(page, size, '09_russian_intro'); await clickA(page, 'rryes'); await sleep(300); await shot(page, size, '09_russian_spin'); await waitIdle(page); await shot(page, size, '09_russian_result'); await clickA(page, 'lobby');
    // shop + egg + companion
    await page.evaluate(() => { __game.P.chips = 50000; __game.save(); __game.render(); });
    await clickA(page, 'tab', 'shop'); await clickA(page, 'buy', 'i4'); await shot(page, size, '10_shop_confirm'); await clickA(page, 'mok'); await clickA(page, 'buy', 'i1'); await clickA(page, 'mok');
    const inv = await page.evaluate(() => __game.P.inventory.slice().sort().join()); if (inv !== 'i1,i4') problems.push('shop inv ' + inv);
    await clickA(page, 'tab', 'companion'); await clickA(page, 'egg'); await sleep(400); await shot(page, size, '11_egg_anim'); await waitIdle(page); await shot(page, size, '11_egg_result');
    await page.evaluate(() => { const c = __game.P.companion; c.unlocked = [[0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5, 6], [0, 1, 2, 3, 4, 5, 6, 7], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]]; __game.save(); });
    await clickA(page, 'tabgo', 'companion'); await clickA(page, 'customize'); for (let i = 0; i < 4; i++) { await click(page, '[data-a="part"][data-k="' + i + '"][data-v="1"]'); await click(page, '[data-a="part"][data-k="' + i + '"][data-v="1"]'); }
    await shot(page, size, '12_customize'); await clickA(page, 'savecomp'); await shot(page, size, '12_companion_saved');
    await clickA(page, 'rename'); await page.evaluate(() => { document.querySelector('#nm').value = 'Sir Chipsalot the Third of Belgium'; }); await shot(page, size, '13_rename'); await clickA(page, 'dorename');
    const nm = await page.evaluate(() => __game.P.companion.name); if (nm.length > 24 || !nm) problems.push('rename ' + nm);
    // high roller
    await clickA(page, 'tab', 'casino'); await page.evaluate(() => { __game.P.chips = 60000; __game.save(); __game.render(); document.querySelector('[data-a="highroller"]').scrollIntoView(); }); await clickA(page, 'highroller'); await shot(page, size, '14_highroller'); await clickA(page, 'hr', 'cheapo'); await sleep(200); await shot(page, size, '14_highroller_game');
    { let guard = 0; while (await page.evaluate(() => __game.S.g && __game.S.g.phase !== 'done') && guard++ < 20) { const acts = await page.$$eval('[data-a="act"]:not([disabled])', b => b.map(x => x.getAttribute('data-v'))); await clickA(page, 'act', acts[0]); await waitIdle(page); } await clickA(page, 'lobby'); }
    // me with progress + stats
    await clickA(page, 'tab', 'me'); await shot(page, size, '15_me_progress'); await clickA(page, 'open', 'stats'); await shot(page, size, '15_stats'); await clickA(page, 'back');
    // android back behaviour
    const b1 = await page.evaluate(() => { __game.toLobby(); __game.S.tab = 'casino'; __game.render(); return __game.back(); }); if (b1 !== false) problems.push('back at lobby root should exit');
    // reset
    await clickA(page, 'tab', 'more'); await clickA(page, 'reset'); await shot(page, size, '16_reset_confirm'); await clickA(page, 'mok'); const rs = await page.evaluate(() => [__game.P.chips, __game.P.achievements.join()]); if (rs[0] !== 500 || rs[1] !== '16') problems.push('reset ' + rs);
    // persistence: reload keeps state, mid-round reload forfeits
    await page.evaluate(() => { __game.P.chips = 777; __game.save(); }); await page.goto(URL); await sleep(300); const kept = await page.evaluate(() => __game.P.chips); if (kept !== 777) problems.push('persist ' + kept);
    await clickA(page, 'game', 'blackjack'); await clickA(page, 'start'); await sleep(100); const midChips = await page.evaluate(() => __game.P.chips); const midActive = await page.evaluate(() => !!__game.P.active);
    await page.goto(URL); await sleep(700); const after = await page.evaluate(() => [__game.P.chips, !!__game.P.active]); if (midActive && (after[0] !== midChips || after[1])) problems.push('reload forfeit ' + midChips + ' ' + after); if (midActive) await shot(page, size, '17_forfeit_toast');
    // corrupted save
    await page.evaluateOnNewDocument(() => { if (location.search === '?corrupt') localStorage.setItem('chippy_save_v1', '{garbage'); }); await page.goto(URL + '?corrupt'); await sleep(300); const cs = await page.evaluate(() => __game.P.chips); if (cs !== 500) problems.push('corrupt save ' + cs);
    await page.close();
  }
  // long UI playthrough: many rounds of every game with rapid double taps
  { const page = await browser.newPage(); await page.setViewport({ width: 412, height: 892, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    page.on('pageerror', e => problems.push('soak PAGEERROR ' + e.message)); await page.goto(URL); await fresh(page, 100000);
    let rounds = 0; const t0 = Date.now();
    const res = await page.evaluate(async (keys, n) => { const sleep = ms => new Promise(r => setTimeout(r, ms)); const G = __game; const errs = []; let rounds = 0;
      const clickSel = s => { const e = document.querySelector(s); if (e && !e.disabled) { e.click(); e.click(); return true; } return false; };
      const origSet = setTimeout; window.setTimeout = (f, ms) => origSet(f, Math.min(ms || 0, 5));
      for (let i = 0; i < n; i++) { const k = keys[i % keys.length]; G.toLobby(); const before = G.P.chips; clickSel('[data-a="game"][data-v="' + k + '"]'); if (k === 'number') G.S.opt.number = 1 + (i % 99);
        clickSel('[data-a="start"]'); let guard = 0; while (guard++ < 300) { await sleep(6); if (G.S.busy) continue; if (!G.S.g || G.S.g.phase === 'done') break; const b = [...document.querySelectorAll('[data-a="act"]:not([disabled])')]; if (!b.length) { errs.push('softlock ' + k); break; } const x = b[Math.floor(Math.random() * b.length)]; x.click(); x.click(); }
        await sleep(8); if (!G.S.g || G.S.g.phase !== 'done') { errs.push('not finished ' + k + ' ' + (G.S.g && G.S.g.phase)); }
        const P = G.P; if (!Number.isInteger(P.chips) || P.chips < 0 || P.active) errs.push('bad state ' + k + ' ' + P.chips);
        const r = G.S.g && G.S.g.result; if (r && P.chips !== before - r.stake + r.payout) errs.push('ledger ' + k + ' ' + before + ' ' + P.chips + ' ' + JSON.stringify({ s: r.stake, p: r.payout }));
        const shown = document.querySelector('#chips').textContent.replace(/\D/g, ''); if (Number(shown) !== P.chips) errs.push('shown chips mismatch ' + k + ' ' + shown + ' vs ' + P.chips);
        if (P.chips < 2000) P.chips = 100000; rounds++; }
      window.setTimeout = origSet; return { errs: errs.slice(0, 20), rounds: rounds, errCount: errs.length, jsErr: window.__errors || [] }; }, GAMEKEYS, quick ? 210 : 2100);
    console.log('soak rounds', res.rounds, 'errors', res.errCount, 'time', Date.now() - t0, 'ms'); res.errs.forEach(e => problems.push('soak ' + e)); res.jsErr.forEach(e => problems.push('soak js ' + e));
    await page.close(); }
  await browser.close();
  console.log('screenshots', shots, 'layout checks', checks, 'problems', problems.length); console.log(problems.slice(0, 80).join('\n'));
  process.exit(problems.length ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(2); });
