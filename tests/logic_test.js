// Logic tests for Chippy Mobile engine. Run: node tests/logic_test.js
const C = require('../www/js/engine.js');
let pass = 0, fail = 0; const fails = [];
function ok(c, m) { if (c) pass++; else { fail++; if (fails.length < 40) fails.push(m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + ' expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a)); }

// scripted deck: if SCRIPT has cards, draw them in order
let SCRIPT = [];
const origDraw = C.Deck.prototype.draw;
C.Deck.prototype.draw = function () { if (SCRIPT.length) { const c = SCRIPT.shift(); const i = this.cards.indexOf(c); if (i >= 0) this.cards.splice(i, 1); return c; } return origDraw.call(this); };
const origBurn = C.Deck.prototype.burn;
let NOBURN = false;
C.Deck.prototype.burn = function (k) { if (NOBURN) return; return origBurn.call(this, k); };
function rngQ(ints, bools) { ints = ints.slice(); bools = (bools || []).slice(); const r = C.makeRng(1); return { next: r.next, integer: (a, b) => ints.length ? ints.shift() : r.integer(a, b), bool: p => bools.length ? bools.shift() : r.bool(p) }; }
function P(chips) { const p = C.newProfile(0); if (chips !== undefined) p.chips = chips; return p; }
function play(key, bet, cards, actions, opt, rng) { SCRIPT = cards.slice(); NOBURN = true; const p = P(10000); const s = C.startGame(p, key, bet, opt, rng || C.makeRng(7)); if (s.error) throw new Error(s.error); const g = s.game; for (const a of actions) { if (g.phase === 'done') break; const e = C.act(g, a); } SCRIPT = []; NOBURN = false; return { p, g, net: p.chips - 10000 }; }

// ---------- reference poker evaluator (brute force best 5) ----------
const V = c => ({ Ace: 14, Jack: 11, Queen: 12, King: 13 }[C.cardRank(c)] || Number(C.cardRank(c)));
function ref5(cs) { const v = cs.map(V).sort((a, b) => b - a), s = cs.map(C.cardSuit); const fl = s.every(x => x === s[0]);
  const u = [...new Set(v)]; let st = null; if (u.length === 5) { if (v[0] - v[4] === 4) st = v[0]; else if (v.join() === '14,5,4,3,2') st = 5; }
  const cnt = {}; v.forEach(x => cnt[x] = (cnt[x] || 0) + 1); const g = Object.entries(cnt).map(([k, n]) => [n, +k]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const ord = g.map(x => x[1]);
  if (st && fl) return [st === 14 ? 10 : 9, st]; if (g[0][0] === 4) return [8, ...ord]; if (g[0][0] === 3 && g[1][0] === 2) return [7, ...ord];
  if (fl) return [6, ...v]; if (st) return [5, st]; if (g[0][0] === 3) return [4, ...ord]; if (g[0][0] === 2 && g[1][0] === 2) return [3, ...ord]; if (g[0][0] === 2) return [2, ...ord]; return [1, ...v]; }
function cmpArr(a, b) { for (let i = 0; i < Math.max(a.length, b.length); i++) { const x = a[i] || 0, y = b[i] || 0; if (x !== y) return x > y ? 1 : -1; } return 0; }
function ref7(cs) { let best = null; const n = cs.length; for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { const five = cs.filter((_, i) => i !== a && i !== b); const r = ref5(five); if (!best || cmpArr(r, best) > 0) best = r; } return best; }
function ref3(cs) { const v = cs.map(V).sort((a, b) => b - a), s = cs.map(C.cardSuit); const fl = s.every(x => x === s[0]); const u = [...new Set(v)]; let st = null; if (u.length === 3) { if (v[0] - v[2] === 2) st = v[0]; else if (v.join() === '14,3,2') st = 3; }
  if (st && fl) return [6, st]; if (u.length === 1) return [5, v[0]]; if (st) return [4, st]; if (fl) return [3, ...v]; if (u.length === 2) { const p = v[0] === v[1] ? v[0] : v[1]; return [2, p, ...v.filter(x => x !== p)]; } return [1, ...v]; }
{
  const rng = C.makeRng(12345); const deck = C.TEMPLATES.standard; let mism = 0;
  for (let t = 0; t < 30000; t++) {
    const d = deck.slice(); const pick = k => { const o = []; for (let i = 0; i < k; i++) o.push(d.splice(rng.integer(0, d.length - 1), 1)[0]); return o; };
    const board = pick(5), h1 = pick(2), h2 = pick(2);
    const e1 = C.evalPoker(h1.concat(board)), e2 = C.evalPoker(h2.concat(board)); const r1 = ref7(h1.concat(board)), r2 = ref7(h2.concat(board));
    if (e1.rank !== r1[0]) { mism++; if (mism < 5) fails.push('rank mismatch ' + h1.concat(board) + ' ' + e1.hand + ' vs ' + r1); }
    if (Math.sign(C.compareHands(e1, e2)) !== Math.sign(cmpArr(r1, r2))) { mism++; if (mism < 5) fails.push('cmp mismatch ' + h1 + ' | ' + h2 + ' | ' + board + ' ' + JSON.stringify([e1, e2, r1, r2])); }
  }
  ok(mism === 0, '7-card evaluator mismatches: ' + mism);
  // royal deck too
  mism = 0;
  for (let t = 0; t < 10000; t++) { const d = C.TEMPLATES.royal.slice(); const pick = k => { const o = []; for (let i = 0; i < k; i++) o.push(d.splice(rng.integer(0, d.length - 1), 1)[0]); return o; };
    const board = pick(5), h1 = pick(2), h2 = pick(2); const e1 = C.evalPoker(h1.concat(board)), e2 = C.evalPoker(h2.concat(board)); const r1 = ref7(h1.concat(board)), r2 = ref7(h2.concat(board));
    if (e1.rank !== r1[0] || Math.sign(C.compareHands(e1, e2)) !== Math.sign(cmpArr(r1, r2))) mism++; }
  ok(mism === 0, 'royal-deck evaluator mismatches: ' + mism);
  mism = 0;
  for (let t = 0; t < 30000; t++) { const d = deck.slice(); const pick = k => { const o = []; for (let i = 0; i < k; i++) o.push(d.splice(rng.integer(0, d.length - 1), 1)[0]); return o; };
    const h1 = pick(3), h2 = pick(3); const e1 = C.eval3(h1), e2 = C.eval3(h2), r1 = ref3(h1), r2 = ref3(h2);
    if (e1.rank !== r1[0] || Math.sign(C.compareHands(e1, e2)) !== Math.sign(cmpArr(r1, r2))) { mism++; if (mism < 4) fails.push('3card ' + h1 + ' ' + h2 + JSON.stringify([e1, e2, r1, r2])); } }
  ok(mism === 0, '3-card evaluator mismatches: ' + mism);
  // named hands
  const H = (cs, name) => eq(C.evalPoker(cs).hand, name, 'hand ' + cs);
  H(['Aceh','Kingh','Queenh','Jackh','10h','2c','3d'], 'Royal Flush'); H(['Aceh','2h','3h','4h','5h','Kingc','Kingd'], 'Straight Flush');
  H(['9s','9h','9d','9c','2h','3h','4c'], 'Four Of A Kind'); H(['9s','9h','9d','2c','2h','3h','3c'], 'Full House'); H(['9s','9h','9d','2c','2h','2s','3c'], 'Full House');
  H(['2h','7h','9h','Jackh','Kingh','Kings','Kingd'], 'Flush'); H(['Aceh','2c','3d','4s','5h','Kingd','Queenc'], 'Straight'); H(['10h','Jackc','Queend','Kings','Aceh','2d','2c'], 'Straight');
  H(['9s','9h','9d','2c','5h','7s','Kingc'], 'Three Of A Kind'); H(['9s','9h','2d','2c','5h','5s','Kingc'], 'Two Pair'); H(['9s','9h','2d','3c','5h','7s','Kingc'], 'Pair'); H(['9s','10h','2d','3c','5h','7s','Kingc'], 'High Card');
  eq(C.eval3(['Aceh','2h','3h']).hand, 'Straight Flush', '3c A23 SF'); eq(C.eval3(['Queenh','Kingc','Aceh']).hand, 'Straight', '3c QKA'); eq(C.eval3(['Kingh','Acec','2h']).hand, 'High Card', '3c KA2 no wrap');
}
// ---------- blackjack points ----------
eq(C.bjPoints(['Aceh','Kingh']), 21, 'bj A K'); eq(C.bjPoints(['Aceh','Aces']), 12, 'bj AA'); eq(C.bjPoints(['Aceh','Aces','9h']), 21, 'bj AA9'); eq(C.bjPoints(['Kingh','Queens','2h']), 22, 'bj bust'); eq(C.bjPoints(['Aceh','6s','Kingh']), 17, 'bj soft->hard');

// ---------- deterministic payouts ----------
// High or low: Ace=2, faces=10
eq(play('highorlow', 100, ['5h', '9s'], ['high']).net, 50, 'horl higher win net +50');
eq(play('highorlow', 100, ['5h', '9s'], ['low']).net, -100, 'horl lose');
eq(play('highorlow', 100, ['Kingh', '10s'], ['equal']).net, 150, 'horl equal (K=10) win 2.5x');
eq(play('highorlow', 100, ['Aceh', '2s'], ['equal']).net, 150, 'horl Ace=2 equals 2');
eq(play('highorlow', 7, ['5h', '9s'], ['high']).net, 3, 'horl odd bet floor');
// Blackjack
eq(play('blackjack', 100, ['10h','9s','8h','7s'], ['stand']).net, 100, 'bj 18 vs 16->dealer draws');
{ const r = play('blackjack', 100, ['10h','9s','8h','7s','Kingd'], ['stand']); eq([r.net, C.bjPoints(r.g.dealer)], [100, 26], 'bj dealer busts'); }
eq(play('blackjack', 100, ['10h','10s','8h','Kings'], ['stand']).net, -100, 'bj 18 vs 20 lose');
eq(play('blackjack', 100, ['10h','10s','Queenh','Kings'], ['stand']).net, 0, 'bj push 20-20');
eq(play('blackjack', 100, ['Aceh','9s','Kingh','7s'], []).net, 100, 'bj player natural wins 2x');
eq(play('blackjack', 100, ['Aceh','Aces','Kingh','Kings'], []).net, 0, 'bj both naturals push');
eq(play('blackjack', 100, ['9h','Aces','8h','Kings','4c'], ['hit','stand']).net, -100, 'bj dealer natural beats 21 (3 cards)? -> dealer natural');
eq(play('blackjack', 100, ['10h','5s','6h','7s','Kingd'], ['hit']).net, -100, 'bj bust');
eq(play('blackjack', 100, ['5h','10s','6h','7s','Kingd'], ['double']).net, 200, 'bj double 21 vs 17 net +200');
eq(play('blackjack', 100, ['5h','10s','6h','7s','2d'], ['double']).net, -200, 'bj double 13 vs 17 lose 200');
eq(play('blackjack', 100, ['5h','10s','8d','8s','5c'], ['double']).net, 0, 'bj double push 18-18 refunds 200');
{ const r = play('blackjack', 100, ['10h','10s','7h','5s','4d'], ['hit']); ok(r.p.achievements.includes('404'), 'bj 404 badge on hit at 17'); }
{ SCRIPT = ['5h','10s','6h','7s']; NOBURN = true; const p = P(150); const g = C.startGame(p, 'blackjack', 100, {}, C.makeRng(1)).game; const a = C.gameActions(g).find(x => x.id === 'double'); ok(a.disabled, 'double disabled when broke'); const e = C.act(g, 'double'); ok(e && p.chips === 50, 'double refused when broke'); SCRIPT = []; NOBURN = false; }
// Baccarat: burn value from first card, Bank/Player, tie loses
eq(play('baccarat', 100, ['3h', '9s','2c','5d','2h'], ['player']).net, 100, 'bac player 9+5=4? ->');
// cards: first=3h (burn 3), P:9s B:2c P:5d B:2h -> P=4,B=4 -> continue loop
{ const r = play('baccarat', 100, ['3h','4s','4c','4d','4h'], ['bank']); eq([r.g.pp, r.g.bp, r.net], [8, 8, -100], 'bac tie loses'); }
{ const r = play('baccarat', 100, ['3h','Kings','4c','9d','4h'], ['player']); eq([r.g.pp, r.g.bp, r.net], [9, 8, 100], 'bac player 9 v 8 win'); }
{ const r = play('baccarat', 100, ['Kingh','Kings','4c','9d','4h'], ['player']); eq(r.g.toburn, 10, 'bac king burns 10'); }
// Roulette all numbers
for (let n = 0; n <= 36; n++) for (const f of C.ROULETTE_FIELDS) { const p = P(5000); const g = C.startGame(p, 'roulette', 100, { field: f.value }, rngQ([n])).game; const exp = C.rouletteWins(f.value, n) ? C.roulettePayout(f.value, 100) : 0; ok(p.chips === 5000 - 100 + exp, 'roulette ' + n + ' ' + f.value); }
eq([C.rouletteWins('even', 0), C.rouletteWins('odd', 0), C.rouletteWins('green', 0), C.rouletteType(1), C.rouletteType(2), C.rouletteWins('3rd', 36)], [false, false, true, 'red', 'black', true], 'roulette rules');
eq([C.roulettePayout('red', 100), C.roulettePayout('1st', 101), C.roulettePayout('green', 100)], [200, 252, 1000], 'roulette payouts');
// Horse
for (let n = 0; n < 7; n++) { const p = P(5000); C.startGame(p, 'horse', 100, { horse: 'yellow' }, rngQ([n])); ok(p.chips === (n === 2 ? 5600 : 4900), 'horse ' + n); }
// Number
{ const p = P(1000); const g = C.startGame(p, 'number', 100, { number: 50 }, rngQ([51])).game; C.act(g, 'high'); eq(p.chips, 1100, 'number 50 high hit 51 -> 2x'); }
{ const p = P(1000); const g = C.startGame(p, 'number', 100, { number: 50 }, rngQ([50])).game; C.act(g, 'high'); eq(p.chips, 900, 'number equal loses'); }
{ const p = P(1000); const g = C.startGame(p, 'number', 100, { number: 90 }, rngQ([95])).game; C.act(g, 'high'); eq(p.chips, 1900, 'number 90 high -> 10x'); }
{ const p = P(1000); const g = C.startGame(p, 'number', 100, { number: 99 }, rngQ([])).game; ok(C.gameActions(g).find(a => a.id === 'high').disabled, 'number 99 higher disabled'); ok(C.act(g, 'high') && p.chips === 900 && g.phase !== 'done', 'number impossible refused'); }
{ const p = P(1000); ok(C.startGame(p, 'number', 100, { number: 0 }).error && p.chips === 1000, 'number 0 rejected'); ok(C.startGame(p, 'number', 100, { number: 100 }).error, 'number 100 rejected'); ok(C.startGame(p, 'number', 100, { number: 5.5 }).error, 'number frac rejected'); }
// Poker
{ const r = play('regular', 100, ['Aceh','2c','Aces','3d','Kingh','Kingc','7d','9s','Jackh'], ['call']); eq([r.g.ph.hand, r.g.dh.hand, r.net], ['Two Pair', 'Pair', 200], 'holdem two pair pays 2x+bet'); }
{ const r = play('regular', 100, ['2h','Aceh','7c','Aces','Kingh','Queenc','5d','9s','Jackh'], ['call']); eq([r.g.ph.hand, r.net], ['High Card', -100], 'holdem no qualify'); }
{ const r = play('regular', 100, ['2h','Aceh','7c','Aces'], ['fold']); eq(r.net, -50, 'holdem fold half'); }
{ const r = play('regular', 100, ['Aceh','2c','Kingh','3d','Queenh','Jackh','10h','4s','5c'], ['call']); eq([r.g.ph.hand, r.net], ['Royal Flush', 10000], 'holdem royal 100x'); ok(r.p.achievements.includes('810'), 'majesty badge'); }
{ const r = play('regular', 100, ['2h','2c','3h','3c','Aceh','Aces','Kingd','Kings','Queenh'], ['call']); eq([r.g.ph.hand, r.g.dh.hand, r.net], ['Two Pair', 'Two Pair', 0], 'holdem board plays tie'); }
{ const r = play('royal', 100, ['Aceh','10c','Kingh','Jackd','Queenh','Jackh','10h','Kings','Kingc'], ['call']); eq([r.g.ph.hand, r.net], ['Royal Flush', 100], 'royal poker even money'); ok(!r.p.achievements.includes('810'), 'royal no poker badge'); }
ok(C.TEMPLATES.royal.length === 20 && C.TEMPLATES.royal.includes('Aceh'), 'royal deck has aces');
{ const r = play('threecard', 100, ['Aceh','Kingc','Kingh','Kingd','Queenh','2s'], ['call']); eq([r.g.ph.hand, r.g.dh.hand, r.net], ['Straight Flush', 'Pair', 100], 'threecard SF wins'); }
{ const r = play('threecard', 100, ['2h','3c','5c','4d','7h','9s'], ['call']); eq([r.g.ph.hand, r.g.dh.hand, r.net], ['High Card', 'High Card', -100], 'threecard 7-5-2 vs 9-4-3 loses'); }
{ SCRIPT = ['Aceh','2c','Aces','3d','4h','Kingh','Kingc','7d','9s','Jackh']; NOBURN = true; const p = P(1000); const g = C.startGame(p, 'pinapple', 100, {}, rngQ([0])).game; eq(C.gameActions(g).length, 3, 'pineapple 3 discard buttons'); C.act(g, 'd2'); SCRIPT = []; NOBURN = false; eq([g.hand, g.discarded, g.phase], [['Aceh','Aces'], '4h', 'done'], 'pineapple discard'); eq(g.dhand.length, 2, 'pineapple dealer discards'); }
// Card rush
{ const r = play('cardrush', 100, ['5h','9s','5c','9d','5d','9c','6h','8s'], ['high','high','high','cash']); eq([r.net, r.g.round], [400, 4], 'cardrush cash after 3 = 2b+3b'); }
{ const r = play('cardrush', 100, ['5h','9s','5c','9d','5d','9c'], ['high','high','low']); eq(r.net, -100, 'cardrush lose round 3'); }
{ const r = play('cardrush', 100, ['5h','9s','5c','9d','5d','5s'], ['high','high','equal']); ok(r.g.phase === 'cash' && r.g.reward === 550, 'cardrush equal reward 2.5b+3b ' + r.g.reward); }
{ SCRIPT = []; const p = P(10000); const g = C.startGame(p, 'cardrush', 100, {}, C.makeRng(3)).game; // cheat: always choose correct by peeking via script
  let guard = 0; while (g.phase !== 'done' && guard++ < 100) { if (g.phase === 'cash') { C.act(g, 'next'); continue; } const a = C.valueOf(g.c1, C.HL); const nxt = g.deck.cards.find(c => C.valueOf(c, C.HL) !== a) || g.deck.cards[0]; SCRIPT = [nxt]; C.act(g, C.valueOf(nxt, C.HL) > a ? 'high' : (C.valueOf(nxt, C.HL) < a ? 'low' : 'equal')); }
  ok(g.phase === 'done' && g.result.footer.includes('stack'), 'cardrush forced cashout when deck <=10'); ok(g.deck.remaining() <= 10 && g.deck.remaining() >= 0, 'cardrush deck never empties ' + g.deck.remaining()); SCRIPT = []; }
// Dice
{ const p = P(1000); const g = C.startGame(p, 'diceroll', 100, {}, rngQ([4])).game; C.act(g, 'n4'); eq(p.chips, 1400, 'dice number 5x'); }
{ const p = P(1000); const g = C.startGame(p, 'diceroll', 100, {}, rngQ([4])).game; C.act(g, 'even'); eq(p.chips, 1100, 'dice even 2x'); }
{ const p = P(1000); const g = C.startGame(p, 'diceroll', 100, {}, rngQ([4])).game; C.act(g, 'odd'); eq(p.chips, 900, 'dice odd lose'); }
// Fixed-bet games use 50
{ const p = P(1000); const g = C.startGame(p, 'coinflip', 999, {}, rngQ([0])).game; eq(p.chips, 950, 'coinflip fixed 50'); C.act(g, 'heads'); eq(p.chips, 1050, 'coinflip win +50'); ok(p.achievements.includes('601'), 'heads badge'); }
{ const p = P(1000); const g = C.startGame(p, 'coinflip', 50, {}, rngQ([0])).game; C.act(g, 'tails'); eq(p.chips, 950, 'coinflip lose -50'); }
{ const p = P(49); ok(C.startGame(p, 'coinflip', 50).error && p.chips === 49, 'fixed bet needs 50'); }
{ const p = P(1000); C.startGame(p, 'slots', 50, {}, rngQ([1, 2, 3], [false])); eq(p.chips, 950, 'slots no match'); }
{ const p = P(1000); C.startGame(p, 'slots', 50, {}, rngQ([1, 2, 1], [false])); eq(p.chips, 1025, 'slots twins 75'); }
{ const p = P(1000); C.startGame(p, 'slots', 50, {}, rngQ([3, 3, 3], [false])); eq(p.chips, 1450, 'slots full row 500'); }
{ const p = P(1000); const g = C.startGame(p, 'slots', 50, {}, rngQ([3, 3, 3], [true])).game; eq([p.chips, g.line], [1950, [6, 6, 6]], 'slots secret fih 1000'); ok(p.achievements.includes('702'), 'pond badge'); }
{ const r = play('war', 50, ['9h', '5s'], ['war']); eq(r.net, 50, 'war win'); }
{ const r = play('war', 50, ['9h', '9s'], ['war']); eq(r.net, -50, 'war tie loses'); }
{ const r = play('war', 50, ['Aceh', '3s'], ['war']); eq(r.net, -50, 'war ace=2 loses to 3'); }
{ const r = play('war', 50, ['9h'], ['fold']); eq(r.net, -25, 'war surrender half'); }
{ const p = P(1000); const g = C.startGame(p, 'crash', 50, {}, rngQ([10, 5], [false, false])).game; eq(g.m, 10, 'crash start 1.0'); C.act(g, 'try'); eq(g.m, 15, 'crash up'); C.act(g, 'out'); eq(p.chips, 1025, 'crash cashout 1.5x'); }
{ const p = P(1000); const g = C.startGame(p, 'crash', 50, {}, rngQ([10], [true])).game; C.act(g, 'try'); eq([p.chips, g.phase], [950, 'done'], 'crash crashed'); }
{ const p = P(1000); const g = C.startGame(p, 'crash', 50, {}, rngQ([3, 5], [false, true])).game; C.act(g, 'try'); eq([p.chips, g.phase], [950, 'done'], 'crash decrease to <=0 loses'); }
{ const p = P(1000); const g = C.startGame(p, 'limbo', 50, {}, rngQ([25])).game; C.act(g, 'p5'); C.act(g, 'p5'); C.act(g, 'p5'); eq(g.guess, 25, 'limbo 2.5'); C.act(g, 'out'); eq(p.chips, 1075, 'limbo cash 2.5x'); }
{ const p = P(1000); const g = C.startGame(p, 'limbo', 50, {}, rngQ([25])).game; for (let i = 0; i < 16; i++) C.act(g, 'p1'); eq([p.chips, g.phase], [950, 'done'], 'limbo greed'); }
{ const p = P(1000); const g = C.startGame(p, 'limbo', 50, {}, rngQ([11])).game; for (let i = 0; i < 1; i++) C.act(g, 'p1'); C.act(g, 'out'); eq(p.chips, 1005, 'limbo 1.1 at exact max OK'); }
{ const r = play('rage', 50, ['3h', 'Kings', '7c'], ['yes']); eq(r.net, 50, 'rage between'); }
{ const r = play('rage', 50, ['3h', 'Kings', 'Kingc'], ['yes']); eq(r.net, -50, 'rage equal is outside'); }
{ const r = play('rage', 50, ['3h', 'Kings', 'Kingc'], ['no']); eq(r.net, 50, 'rage outside win'); }
for (let i = 0; i < C.LUCKY_WHEEL.length; i++) { const p = P(1000); C.startGame(p, 'luckyseven', 50, {}, rngQ([i])); const f = C.LUCKY_WHEEL[i]; eq(p.chips, 950 + C.luckyReward(f, 50), 'lucky ' + f); }
eq([1,2,3,4,5,6,7].map(f => C.luckyReward(f, 50)), [0, 10, 16, 25, 45, 50, 100], 'lucky table');
{ const p = P(1000); C.startGame(p, 'vs_coinflip', 100, {}, rngQ([0, 1])); eq(p.chips, 1100, 'vs coinflip win'); }
{ const p = P(1000); C.startGame(p, 'vs_coinflip', 100, {}, rngQ([1, 1])); eq(p.chips, 900, 'vs coinflip lose'); }
{ SCRIPT = ['9h']; const p = P(1000); C.startGame(p, 'vs_war', 100, {}, rngQ([], [true])); eq(p.chips, 1050, 'vs war chippy surrenders -> +half'); SCRIPT = []; }
{ SCRIPT = ['9h', '9s']; const p = P(1000); C.startGame(p, 'vs_war', 100, {}, rngQ([], [false])); eq(p.chips, 900, 'vs war tie house keeps'); SCRIPT = []; }

// ---------- money safety ----------
{ const p = P(100);
  for (const b of [0, -5, 1.5, NaN, Infinity, '50', null, undefined, 101, 1001]) { const r = C.startGame(p, 'highorlow', b, {}); ok(r.error && p.chips === 100 && !p.active, 'bad bet rejected ' + b); }
  const p2 = P(5000); ok(C.startGame(p2, 'highorlow', 1001).error, 'max bet 1000');
  const s = C.startGame(p, 'highorlow', 100); ok(!s.error && p.chips === 0, 'all-in allowed'); ok(C.startGame(p, 'war', 50).error, 'no second game while active');
  C.act(s.game, 'high'); const after = p.chips; C.act(s.game, 'high'); C.act(s.game, 'low'); eq(p.chips, after, 'no double settle'); ok(!p.active, 'active cleared');
}
{ const p = P(1000); const s = C.startGame(p, 'blackjack', 100, {}, C.makeRng(2)); if (s.game.phase !== 'done') { C.forfeit(p); eq([p.chips, p.active], [900, null], 'forfeit keeps bet'); } }
{ const p = P(1000); const s = C.startGame(p, 'highorlow', 100); eq(C.act(s.game, 'bogus'), 'Not available.', 'unknown action'); eq(p.chips, 900, 'unknown action no change'); }
// beg
{ const p = P(0); const r = C.beg(p, C.makeRng(5), 100000); ok(r.amount >= 10 && r.amount <= 200 && p.chips === r.amount, 'beg amount'); ok(C.beg(p, C.makeRng(5), 100000 + 5999).error, 'beg cooldown'); ok(!C.beg(p, C.makeRng(5), 100000 + 6000).error, 'beg after cooldown');
  const q = P(0); q.lastbeg = 9e12; ok(!C.beg(q, C.makeRng(1), 1000).error, 'beg works if clock went backwards'); }
{ const rng = C.makeRng(9); let mn = 1e9, mx = 0, doubled = 0; for (let i = 0; i < 20000; i++) { const p = P(0); const r = C.beg(p, rng, 1e9); mn = Math.min(mn, r.amount); mx = Math.max(mx, r.amount); if (r.lucky) doubled++; } ok(mn >= 10 && mx <= 200 && doubled > 1500 && doubled < 2500, 'beg distribution ' + [mn, mx, doubled]); }
// shop
{ const p = P(600); ok(!C.buy(p, 'i1').error && p.chips === 100 && C.count(p, 'i1') === 1, 'buy blank'); ok(C.buy(p, 'i1').error && p.chips === 100, 'cant afford'); ok(C.buy(P(5000), 'i2').error, 'WIP item not for sale'); }
// russian
{ const p = P(100); p.inventory = ['i1']; const r = C.russian(p, C.makeRng(1), 0); eq([r.outcome, r.profile.chips, r.profile.inventory.length], ['blank', 100, 0], 'russian blank'); }
{ const p = P(100); const r = C.russian(p, rngQ([], [false]), 0); eq([r.outcome, r.profile.chips], ['won', 600], 'russian survive +500'); }
{ const p = P(99999); p.achievements = ['11']; p.level = 50; const r = C.russian(p, rngQ([], [true]), 0); eq([r.outcome, r.profile.chips, r.profile.level, r.profile.achievements], ['dead', 500, 1, ['11', '90']], 'russian death resets, keeps badges'); }
{ const p = P(100); const r = C.reset(p, 0); eq([r.chips, r.achievements], [500, ['16']], 'reset'); }
// egg / companion
{ const p = P(0); ok(C.crackEgg(p, C.makeRng(1)).error, 'no egg no crack'); p.inventory = ['i4']; const r = C.crackEgg(p, C.makeRng(1)); ok(!r.error && r.part >= 1 && p.inventory.length === 0, 'egg cracked');
  const rng = C.makeRng(4); for (let i = 0; i < 2000; i++) { p.inventory = ['i4']; const e = C.crackEgg(p, rng); ok(e.part >= 1 && e.part < C.PART_FILES[e.type], 'egg part has a file'); }
  for (let s = 0; s < 4; s++) { const seen = new Set(); for (let i = 0; i < 20; i++) seen.add(C.cyclePart(p, s, 1)); ok(seen.size === p.companion.unlocked[s].length, 'cycle covers unlocked'); C.cyclePart(p, s, -1); } }
// sanitize
{ const bad = [null, 5, 'x', { chips: -5 }, { chips: 1.5, xp: -1, level: 0 }, { chips: 1e400 }, { inventory: ['i9', 'i1'], achievements: ['11', 'zzz', '11'] }, { companion: { build: [99, 0, 0, 0], unlocked: [[0, 99], [0], [0], [0]] } }, { active: { bet: 50, key: 'war', gameID: 11 } }];
  for (const b of bad) { const s = C.sanitize(b, 0); ok(Number.isInteger(s.chips) && s.chips >= 0 && s.level >= 1 && s.xp >= 0, 'sanitize ' + JSON.stringify(b)); }
  eq(C.sanitize({ inventory: ['i9', 'i1'], achievements: ['11', 'zzz', '11'] }).inventory, ['i1'], 'sanitize inv'); eq(C.sanitize({ achievements: ['11', 'zzz', '11'] }).achievements, ['11'], 'sanitize badges');
  eq(C.sanitize({ companion: { build: [99, 0, 0, 0], unlocked: [[0, 99, 3], [0], [0], [0]], name: 'x' } }).companion.build, [0, 0, 0, 0], 'sanitize companion'); }
// leveling
{ const p = P(0); C.leveling(p, 20); eq(p.level, 2, 'level 2 at 20xp'); C.leveling(p, 60); eq(p.level, 3, 'level 3 at 80xp'); const q = P(0); C.leveling(q, 20 * 100 * 100); ok(q.level === 101 && q.achievements.includes('21') && q.achievements.includes('22'), 'level badges'); }
{ const p = P(0); p.chips = 67; const g = C.startGame(P(167), 'war', 50, {}, C.makeRng(1)); }
// badge 14 lose it all
{ SCRIPT = ['5h', '3s']; NOBURN = true; const p = P(100); const g = C.startGame(p, 'highorlow', 100, {}, C.makeRng(1)).game; C.act(g, 'high'); ok(p.chips === 0 && p.achievements.includes('14'), 'lose it all badge'); SCRIPT = []; NOBURN = false; }
// highroller
{ ok(C.highroller(P(49999), 'cheapo', C.makeRng(1)).error, 'highroller needs 50k'); const p = P(60000); const h = C.highroller(p, 'allin', C.makeRng(1)); eq(h.bet, 60000, 'allin bet'); const s = C.startGame(p, h.key, h.bet, { highroller: true, field: 'red' }, C.makeRng(1)); ok(!s.error && p.chips === 0, 'highroller bypasses max'); const p3 = P(60000); eq(C.highroller(p3, 'cheapo', C.makeRng(1)).bet, 6000, 'cheapo 10%'); }

// ---------- fuzz: random play of every game ----------
const fuzzStats = {};
for (const key of Object.keys(C.GAMES)) {
  const rng = C.makeRng(key.length * 991); const st = { n: 0, staked: 0, paid: 0, maxSteps: 0 };
  for (let i = 0; i < 20000; i++) {
    const p = P(5000); const bet = rng.integer(1, 1000);
    const opt = { field: C.ROULETTE_FIELDS[rng.integer(0, 7)].value, horse: C.HORSES[rng.integer(0, 6)].value, number: rng.integer(2, 98) };
    const s = C.startGame(p, key, bet, opt, C.makeRng(i * 7 + key.length)); if (s.error) { ok(false, 'start error ' + key + ' ' + s.error); continue; }
    const g = s.game; let steps = 0;
    while (g.phase !== 'done' && steps < 200) { const acts = C.gameActions(g).filter(a => !a.disabled); if (!acts.length) { ok(false, 'softlock ' + key + ' ' + JSON.stringify(C.gameView(g))); break; } C.act(g, acts[rng.integer(0, acts.length - 1)].id); steps++; ok(p.chips >= 0 && Number.isInteger(p.chips), 'chips valid'); }
    ok(g.phase === 'done', 'game ends ' + key); ok(!p.active, 'active cleared ' + key); ok(Number.isInteger(p.chips) && p.chips >= 0, 'chips int ' + key);
    ok(g.result && Number.isInteger(g.result.payout) && g.result.net === g.result.payout - g.result.stake, 'result consistent ' + key);
    ok(p.chips === 5000 - g.result.stake + g.result.payout, 'ledger ' + key + ' ' + p.chips + ' ' + JSON.stringify(g.result));
    try { C.gameView(g); } catch (e) { ok(false, 'view throws ' + key + e); }
    st.n++; st.staked += g.result.stake; st.paid += g.result.payout; st.maxSteps = Math.max(st.maxSteps, steps);
  }
  fuzzStats[key] = (st.paid / st.staked * 100).toFixed(1) + '% (random play), max steps ' + st.maxSteps;
}
console.log('RTP under random play:'); for (const k in fuzzStats) console.log('  ' + k.padEnd(12) + fuzzStats[k]);
console.log('\nPASS ' + pass + '  FAIL ' + fail); if (fails.length) console.log(fails.join('\n'));
process.exit(fail ? 1 : 0);
