/* Chippy Mobile - game engine (pure logic, no DOM). Ported from xGraron/chippy (ISC). */
(function (root) {
'use strict';
var MAX_BET = 1000, DEFAULT_BET = 50, START_CHIPS = 500, FIXED_BET = 50, HIGHROLLER_MIN = 50000, BEG_COOLDOWN = 6000;

function makeRng(seed) {
  var next;
  if (seed === undefined || seed === null) next = function () { return Math.random(); };
  else { var s = seed >>> 0; next = function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  return { next: next, integer: function (a, b) { return a + Math.floor(next() * (b - a + 1)); }, bool: function (p) { return next() < p; } };
}

/* ---------- cards ---------- */
var RANKS = ['Ace','2','3','4','5','6','7','8','9','10','Jack','Queen','King'];
var SUITS = ['h','s','d','c'];
function tpl(ranks) { var a = []; ranks.forEach(function (r) { SUITS.forEach(function (s) { a.push(r + s); }); }); return a; }
var TEMPLATES = { standard: tpl(RANKS), short: tpl(['Ace','7','8','9','10','Jack','Queen','King']),
  /* bot's royal template forgot the Aces although its rules say "10s, Jacks, Queens, Kings & Aces" - fixed here */
  royal: tpl(['10','Jack','Queen','King','Ace']) };
function cardRank(id) { return id.slice(0, -1); }
function cardSuit(id) { return id.slice(-1); }
function Deck(rng, template, size) { this.rng = rng; this.template = template || 'standard'; this.cards = []; for (var i = 0; i < (size || 1); i++) this.cards = this.cards.concat(TEMPLATES[this.template]); }
Deck.prototype.draw = function () { if (this.cards.length < 1) { this.cards = TEMPLATES[this.template].slice(); this.reshuffled = true; } var n = this.rng.integer(0, this.cards.length - 1); return this.cards.splice(n, 1)[0]; };
Deck.prototype.burn = function (k) { k = k || 1; for (var i = 0; i < k && this.cards.length; i++) this.cards.splice(this.rng.integer(0, this.cards.length - 1), 1); };
Deck.prototype.remaining = function () { return this.cards.length; };
function valueOf(id, table) { var r = cardRank(id); return table[r] !== undefined ? table[r] : Number(r); }

/* ---------- poker evaluation (port of cardHandler.calculate) ---------- */
var PV = { 'ace': 14, 'jack': 11, 'queen': 12, 'king': 13 };
function pval(id) { var r = cardRank(id).toLowerCase(); return PV[r] || Number(r); }
function straightHigh(vals) {
  var u = Array.from(new Set(vals)).sort(function (a, b) { return a - b; }); var best = null;
  for (var i = 0; i <= u.length - 5; i++) { if (u[i + 4] - u[i] === 4) best = u[i + 4]; }
  if (best) return best;
  if (u.indexOf(14) >= 0 && u.indexOf(2) >= 0 && u.indexOf(3) >= 0 && u.indexOf(4) >= 0 && u.indexOf(5) >= 0) return 5;
  return null;
}
function evalPoker(cards) {
  var sorted = cards.map(function (c) { return { suit: cardSuit(c), value: pval(c) }; });
  var counts = {}, suits = { h: [], s: [], d: [], c: [] };
  sorted.forEach(function (c) { counts[c.value] = (counts[c.value] || 0) + 1; suits[c.suit].push(c.value); });
  var vs = sorted.map(function (c) { return c.value; }).sort(function (a, b) { return b - a; });
  var cs = Object.keys(counts).map(function (k) { return [Number(k), counts[k]]; }).sort(function (a, b) { return b[1] - a[1] || b[0] - a[0]; });
  var fSuit = null; for (var s in suits) if (suits[s].length >= 5) fSuit = s;
  if (fSuit) { var sf = straightHigh(suits[fSuit]); if (sf) return sf === 14 ? { hand: 'Royal Flush', rank: 10, kickers: [14] } : { hand: 'Straight Flush', rank: 9, kickers: [sf] }; }
  if (cs[0][1] === 4) { var q = cs[0][0]; return { hand: 'Four Of A Kind', rank: 8, kickers: [q, vs.filter(function (v) { return v !== q; })[0]] }; }
  if (cs[0][1] === 3 && cs[1] && cs[1][1] >= 2) return { hand: 'Full House', rank: 7, kickers: [cs[0][0], cs[1][0]] };
  if (fSuit) return { hand: 'Flush', rank: 6, kickers: suits[fSuit].slice().sort(function (a, b) { return b - a; }).slice(0, 5) };
  var st = straightHigh(vs); if (st) return { hand: 'Straight', rank: 5, kickers: [st] };
  if (cs[0][1] === 3) { var t = cs[0][0]; return { hand: 'Three Of A Kind', rank: 4, kickers: [t].concat(vs.filter(function (v) { return v !== t; }).slice(0, 2)) }; }
  if (cs[0][1] === 2 && cs[1] && cs[1][1] === 2) { var p1 = cs[0][0], p2 = cs[1][0]; return { hand: 'Two Pair', rank: 3, kickers: [p1, p2].concat(vs.filter(function (v) { return v !== p1 && v !== p2; }).slice(0, 1)) }; }
  if (cs[0][1] === 2) { var p = cs[0][0]; return { hand: 'Pair', rank: 2, kickers: [p].concat(vs.filter(function (v) { return v !== p; }).slice(0, 3)) }; }
  return { hand: 'High Card', rank: 1, kickers: vs.slice(0, 5) };
}
function eval3(cards) {
  var sorted = cards.map(function (c) { return { suit: cardSuit(c), value: pval(c) }; });
  var vs = sorted.map(function (c) { return c.value; }).sort(function (a, b) { return b - a; });
  var counts = {}; vs.forEach(function (v) { counts[v] = (counts[v] || 0) + 1; });
  var cs = Object.keys(counts).map(function (k) { return [Number(k), counts[k]]; }).sort(function (a, b) { return b[1] - a[1] || b[0] - a[0]; });
  var flush = sorted.every(function (c) { return c.suit === sorted[0].suit; });
  var u = Array.from(new Set(vs)).sort(function (a, b) { return a - b; }); var sh = null;
  if (u.length === 3) { if (u[2] - u[0] === 2) sh = u[2]; else if (u[0] === 2 && u[1] === 3 && u[2] === 14) sh = 3; }
  if (sh && flush) return { hand: 'Straight Flush', rank: 6, kickers: [sh] };
  if (cs[0][1] === 3) return { hand: 'Three Of A Kind', rank: 5, kickers: [cs[0][0]] };
  if (sh) return { hand: 'Straight', rank: 4, kickers: [sh] };
  if (flush) return { hand: 'Flush', rank: 3, kickers: vs };
  if (cs[0][1] === 2) { var p = cs[0][0]; return { hand: 'Pair', rank: 2, kickers: [p].concat(vs.filter(function (v) { return v !== p; })) }; }
  return { hand: 'High Card', rank: 1, kickers: vs };
}
function compareHands(a, b) { if (a.rank !== b.rank) return a.rank > b.rank ? 1 : -1; for (var i = 0; i < Math.min(a.kickers.length, b.kickers.length); i++) { if (a.kickers[i] > b.kickers[i]) return 1; if (a.kickers[i] < b.kickers[i]) return -1; } return 0; }
var POKER_MULT = { 'Royal Flush': 100, 'Straight Flush': 20, 'Four Of A Kind': 15, 'Full House': 10, 'Flush': 8, 'Straight': 5, 'Three Of A Kind': 3, 'Two Pair': 2, 'Pair': 1 };

/* ---------- blackjack ---------- */
var BJV = { 'Ace': 11, 'Jack': 10, 'Queen': 10, 'King': 10 };
function bjPoints(hand) { var t = 0, a = 0; hand.forEach(function (c) { var r = cardRank(c); if (r === 'Ace') { t += 11; a++; } else t += BJV[r] || Number(r); }); while (t > 21 && a > 0) { t -= 10; a--; } return t; }
var HL = { 'Ace': 2, 'Jack': 10, 'Queen': 10, 'King': 10 };
var BAC = { 'Ace': 1, 'Jack': 10, 'Queen': 10, 'King': 10 };
var RAGE = { 'Ace': 1, 'Jack': 11, 'Queen': 12, 'King': 13 };

/* ---------- profile ---------- */
function newProfile(now) {
  return { v: 1, registered: now || 0, xp: 0, level: 1, chips: START_CHIPS, lastbeg: 0, inventory: [], games: {}, achievements: [],
    companion: { build: [0, 0, 0, 0], unlocked: [[0], [0], [0], [0]], name: 'Chippy Jr.' }, active: null, dead: false };
}
function isNat(n) { return typeof n === 'number' && isFinite(n) && n >= 0 && Math.floor(n) === n; }
function sanitize(p, now) {
  var d = newProfile(now);
  if (!p || typeof p !== 'object') return d;
  var o = {};
  o.v = 1; o.registered = isNat(p.registered) ? p.registered : d.registered;
  o.xp = isNat(p.xp) ? p.xp : 0; o.level = isNat(p.level) && p.level >= 1 ? p.level : 1;
  o.chips = isNat(p.chips) ? p.chips : START_CHIPS; o.lastbeg = isNat(p.lastbeg) ? p.lastbeg : 0;
  o.inventory = Array.isArray(p.inventory) ? p.inventory.filter(function (x) { return ['i1','i4'].indexOf(x) >= 0; }) : [];
  o.games = {}; if (p.games && typeof p.games === 'object') Object.keys(p.games).forEach(function (k) { var g = p.games[k]; if (g && isNat(g.played) && isNat(g.won) && isNat(g.earned)) o.games[k] = { played: g.played, won: g.won, earned: g.earned }; });
  o.achievements = Array.isArray(p.achievements) ? p.achievements.filter(function (a) { return BADGES[a]; }).filter(function (a, i, arr) { return arr.indexOf(a) === i; }) : [];
  var c = p.companion, dc = d.companion;
  if (c && Array.isArray(c.build) && Array.isArray(c.unlocked) && c.build.length === 4 && c.unlocked.length === 4) {
    var ok = true; var un = c.unlocked.map(function (l, i) { if (!Array.isArray(l)) { ok = false; return [0]; } var f = l.filter(function (x) { return isNat(x) && x < PART_FILES[i]; }); if (f.indexOf(0) < 0) f.unshift(0); return f.filter(function (x, j, a) { return a.indexOf(x) === j; }); });
    var bu = c.build.map(function (b, i) { return un[i].indexOf(b) >= 0 ? b : 0; });
    o.companion = ok ? { build: bu, unlocked: un, name: typeof c.name === 'string' && c.name.trim() ? c.name.slice(0, 24) : dc.name } : dc;
  } else o.companion = dc;
  o.active = p.active && typeof p.active === 'object' && isNat(p.active.bet) ? { key: String(p.active.key || ''), bet: p.active.bet, gameID: isNat(p.active.gameID) ? p.active.gameID : 0 } : null;
  o.dead = !!p.dead;
  return o;
}

/* ---------- badges ---------- */
var BADGES = {
  11: ['Mr. Moneybags','Have over 1.000 Chips'], 12: ['Scrooge McDuck','Have over 10.000 Chips'], 13: ['Big Bibi','Have over 100.000 Chips'],
  14: ['Lose It All','Lose all your money in a single bet'], 16: ['I Dont Want To Be Here Anymore','Reset your progress'],
  21: ['Amateur Gambler','Reach level 10'], 22: ['Ranked Gambler','Reach level 100'], 67: ['Six Seven','Have exactly 67 Chips'], 69: ['Funny Number','Have exactly 69.420 Chips'],
  90: ['Final Solution',"Try 'Russian Roulette' and lose"],
  101: ["I'm A Good Guesser \u{1F949}","Play 5 games of 'High Or Low'"], 102: ["I'm A Good Guesser \u{1F948}","Play 25 games of 'High Or Low'"], 103: ["I'm A Good Guesser \u{1F947}","Play 100 games of 'High Or Low'"],
  201: ['My Head Is Spinning \u{1F949}',"Play 5 games of 'Roulette'"], 202: ['My Head Is Spinning \u{1F948}',"Play 25 games of 'Roulette'"], 203: ['My Head Is Spinning \u{1F947}',"Play 100 games of 'Roulette'"],
  204: ['Go Big Or Go Home',"Put in the maximum bet & lose in 'Roulette'"],
  301: ['Two numba niineess \u{1F949}',"Play 5 games of 'Baccarat'"], 302: ['Two numba niineess \u{1F948}',"Play 25 games of 'Baccarat'"], 303: ['Two numba niineess \u{1F947}',"Play 100 games of 'Baccarat'"],
  401: ['Basic Strategy, Trust Me \u{1F949}',"Play 5 games of 'Blackjack'"], 402: ['Basic Strategy, Trust Me \u{1F948}',"Play 25 games of 'Blackjack'"], 403: ['Basic Strategy, Trust Me \u{1F947}',"Play 100 games of 'Blackjack'"],
  404: ['I Have No Clue',"In 'Blackjack', hit when having 17 points"],
  501: ['Steroids','Win when betting on horse'], 502: ['Glue Factory','Bet 1.000 Chips on a horse & lose'], 503: ['My Brain Is Dead I Fear',"Win when betting on horse 'Giggle' (yellow)"],
  601: ['Beheadding',"Win when betting on 'Heads'"], 602: ['Shot through the- coin?!',"Win when betting on 'Tails'"], 603: ['What the flip',"Play 'Coinflip' at least 100 times"],
  701: ['Retirement Defund',"Play 10 games of 'Slots'"], 702: ['We Need To Build A Pond',"Find the secret in 'Slots'"],
  802: ['Pair',"In 'Poker', win with 'Pair'"], 803: ['Two Pair',"In 'Poker', win with 'Two Pair'"], 804: ['Three Of A Kind',"In 'Poker', win with 'Three Of A Kind'"],
  805: ['Straight',"In 'Poker', win with 'Straight'"], 806: ['Flush',"In 'Poker', win with 'Flush'"], 807: ['Doctor House',"In 'Poker', win with 'Full House'"],
  808: ['Lucky Man',"In 'Poker', win with 'Four Of A Kind'"], 809: ['Twitter',"In 'Poker', win with 'Straight Flush'"], 810: ['Majesty',"In 'Poker', win with 'Royal Flush'"],
  901: ['In a hurry! \u{1F949}',"Play 5 games of 'Card Rush'"], 902: ['In a hurry! \u{1F948}',"Play 25 games of 'Card Rush'"], 903: ['In a hurry! \u{1F947}',"Play 100 games of 'Card Rush'"],
  1101: ['Somali \u{1F949}',"Play 5 games of 'War'"], 1102: ['Local Warlord \u{1F948}',"Play 25 games of 'War'"], 1103: ['Certified Z \u{1F947}',"Play 100 games of 'War'"]
};
var PUBLIC_BADGES = [11,12,13,21,22,90,101,102,103,201,202,203,301,302,303,401,402,403,501,601,602,701,702,901,902,903,1101,1102,1103];
var SECRET_BADGES = [14,16,67,69,204,404,502,503,603,802,803,804,805,806,807,808,809,810];
var PLAY_BADGES = [[1,5,0,'101'],[1,25,0,'102'],[1,100,0,'103'],[2,5,0,'201'],[2,25,0,'202'],[2,100,0,'203'],[3,5,0,'301'],[3,25,0,'302'],[3,100,0,'303'],[4,5,0,'401'],[4,25,0,'402'],[4,100,0,'403'],[5,1,1,'501'],[6,100,0,'603'],[7,10,0,'701'],[9,5,0,'901'],[9,25,0,'902'],[9,100,0,'903'],[11,5,0,'1101'],[11,25,0,'1102'],[11,100,0,'1103']];
var POKER_BADGE = { 'Pair': '802', 'Two Pair': '803', 'Three Of A Kind': '804', 'Straight': '805', 'Flush': '806', 'Full House': '807', 'Four Of A Kind': '808', 'Straight Flush': '809', 'Royal Flush': '810' };
var GAME_NAMES = { 1: 'High Or Low', 2: 'Roulette', 3: 'Baccarat', 4: 'Blackjack', 5: 'Horse Races', 6: 'Coinflip', 7: 'Slots', 8: 'Poker', 9: 'Card Rush', 10: 'Dice Roll', 11: 'War', 12: 'Lucky Seven', 13: 'Crash', 14: 'Rage', 15: 'Limbo', 16: 'Lucky Number', 17: 'Challenge Chippy' };

function give(p, id, out) { id = String(id); if (p.achievements.indexOf(id) < 0) { p.achievements.push(id); if (out) out.push(id); } }
function chipBadges(p, out) { if (p.chips >= 1000) give(p, 11, out); if (p.chips >= 10000) give(p, 12, out); if (p.chips >= 100000) give(p, 13, out); if (p.chips === 67) give(p, 67, out); if (p.chips === 69420) give(p, 69, out); }
function leveling(p, xp, out) { p.xp += Math.max(0, Math.floor(xp)); while (20 * p.level * p.level - p.xp <= 0) p.level++; if (p.level >= 10) give(p, 21, out); if (p.level >= 100) give(p, 22, out); }
function xpProgress(p) { var req = 20 * p.level * p.level; return { req: req, frac: Math.max(0, Math.min(1, p.xp / req)), bars: Math.max(0, Math.min(10, Math.floor(p.xp / (req / 10)))) }; }

/* ---------- money ---------- */
function canBet(p, bet, noMax) {
  if (p.active) return 'You are already playing a game!';
  if (!isNat(bet) || bet < 1) return 'Pick a bet first.';
  if (!noMax && bet > MAX_BET) return 'Maximum bet for each game is 1.000 Chips!';
  if (bet > p.chips) return "You don't have enough chips!";
  return null;
}

/* ---------- game definitions ---------- */
var HORSES = [ { name: 'Spades', value: 'black', color: '#111' }, { name: 'Jackie', value: 'red', color: '#e02424' }, { name: 'Giggle', value: 'yellow', color: '#f5d90a' }, { name: 'V', value: 'purple', color: '#a020f0' }, { name: 'Juan', value: 'orange', color: '#ff8800' }, { name: 'Hearts', value: 'green', color: '#1faa3a' }, { name: 'Dutch', value: 'brown', color: '#6e4927' } ];
var RED = [1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
var ROULETTE_FIELDS = [ { name: 'Red', value: 'red' }, { name: 'Black', value: 'black' }, { name: 'Even', value: 'even' }, { name: 'Odd', value: 'odd' }, { name: '1st 12', value: '1st' }, { name: '2nd 12', value: '2nd' }, { name: '3rd 12', value: '3rd' }, { name: 'Zero', value: 'green' } ];
function rouletteType(n) { return n === 0 ? 'green' : (RED.indexOf(n) >= 0 ? 'red' : 'black'); }
function rouletteWins(chosen, n) { var t = rouletteType(n); switch (chosen) { case 'red': case 'black': case 'green': return t === chosen; case 'even': return n !== 0 && n % 2 === 0; case 'odd': return n !== 0 && n % 2 === 1; case '1st': return n >= 1 && n <= 12; case '2nd': return n >= 13 && n <= 24; case '3rd': return n >= 25 && n <= 36; } return false; }
function roulettePayout(chosen, bet) { if (['red','black','even','odd'].indexOf(chosen) >= 0) return bet * 2; if (['1st','2nd','3rd'].indexOf(chosen) >= 0) return bet * 2 + Math.floor(bet / 2); if (chosen === 'green') return bet * 10; return 0; }
var LUCKY_WHEEL = [1,2,2,3,3,3,4,4,4,4,5,5,5,5,5,6,6,6,6,6,6,7,7,7,7,7,7,7];
function luckyReward(f, bet) { switch (f) { case 1: return 0; case 2: return Math.floor(bet / 5); case 3: return Math.floor(bet / 3); case 4: return Math.floor(bet / 2); case 5: return Math.max(0, bet - 5); case 6: return bet; case 7: return bet * 2; } return 0; }

/* Each game: start(ctx) sets g.view/g.actions or settles; act(ctx, id, arg). ctx = {rng, bet, opt, p}. settle(g, outcome) */
var GAMES = {};
function def(key, o) { o.key = key; GAMES[key] = o; }

def('highorlow', { gameID: 1, name: 'High or Low', bet: 'choose', cards: true,
  start: function (g) { g.deck = new Deck(g.rng); g.c1 = g.deck.draw(); g.phase = 'pick'; },
  actions: function (g) { return [{ id: 'low', label: 'Lower', style: 'danger' }, { id: 'equal', label: 'Equal', style: 'secondary' }, { id: 'high', label: 'Higher', style: 'success' }]; },
  view: function (g) { return { rows: [{ label: '1. Card', cards: [g.c1] }, { label: '2. Card', cards: g.c2 ? [g.c2] : [], hidden: g.c2 ? 0 : 1 }], hint: 'Ace = 2, 10 = Jack = Queen = King' }; },
  act: function (g, id) {
    if (['low','equal','high'].indexOf(id) < 0) return;
    g.c2 = g.deck.draw(); var a = valueOf(g.c1, HL), b = valueOf(g.c2, HL);
    var fin = b < a ? 'low' : (b === a ? 'equal' : 'high');
    var reward = id === 'equal' ? g.bet * 2 + Math.floor(g.bet / 2) : Math.floor(g.bet / 2) + g.bet;
    if (fin === id) settle(g, { won: true, payout: reward, xp: Math.floor(g.bet / 7) });
    else settle(g, { won: false, payout: 0, footer: 'The house always wins...' });
  } });

def('blackjack', { gameID: 4, name: 'Blackjack', bet: 'choose', cards: true,
  start: function (g) { g.deck = new Deck(g.rng); g.player = []; g.dealer = []; for (var i = 0; i < 2; i++) { g.player.push(g.deck.draw()); g.dealer.push(g.deck.draw()); } g.phase = 'play'; g.doubled = false;
    if (bjPoints(g.player) === 21) { g.extra = true; finishBJ(g); } },
  actions: function (g) { return [{ id: 'hit', label: 'Hit', style: 'danger' }, { id: 'stand', label: 'Stand', style: 'success' }, { id: 'double', label: 'Double Down', style: 'secondary', disabled: g.doubled || g.p.chips < g.bet }]; },
  view: function (g) { var done = g.phase === 'done'; return { rows: [ { label: "Dealer's hand", cards: done ? g.dealer : [g.dealer[0]], hidden: done ? 0 : 1, points: done ? bjPoints(g.dealer) : null }, { label: 'Your hand', cards: g.player, points: bjPoints(g.player) } ], hint: g.doubled ? 'Doubled! Total bet ' + g.bet * 2 : '' }; },
  act: function (g, id) {
    if (id === 'stand') return finishBJ(g);
    if (id === 'double') { if (g.doubled || g.p.chips < g.bet) return 'You can\'t afford that!'; g.p.chips -= g.bet; g.p.active.bet += g.bet; g.doubled = true; }
    else if (id !== 'hit') return;
    if (bjPoints(g.player) === 17) give(g.p, 404, g.newBadges);
    g.player.push(g.deck.draw());
    if (bjPoints(g.player) > 21) { g.busted = true; return finishBJ(g); }
    if (g.doubled || bjPoints(g.player) === 21) return finishBJ(g);
  } });
function finishBJ(g) {
  var stake = g.doubled ? g.bet * 2 : g.bet;
  var pNat = g.player.length === 2 && bjPoints(g.player) === 21, dNat = g.dealer.length === 2 && bjPoints(g.dealer) === 21;
  if (!g.busted && !pNat) while (bjPoints(g.dealer) < 17) g.dealer.push(g.deck.draw());
  var pp = bjPoints(g.player), dp = bjPoints(g.dealer), xp = Math.floor(g.bet / 7);
  if (g.busted) return settle(g, { won: false, payout: 0, title: 'Bust!', footer: 'The house always wins...' });
  if (pNat && dNat) return settle(g, { push: true, payout: stake, title: 'Push!', footer: 'Two Blackjacks. Boring.' });
  if (pNat) return settle(g, { won: true, payout: stake * 2, xp: xp, title: 'Blackjack!', footer: 'Ace & 10. Fine, take it.' });
  if (dp > 21) return settle(g, { won: true, payout: stake * 2, xp: xp });
  if (dNat) return settle(g, { won: false, payout: 0, footer: 'Dealer has a Blackjack!' });
  if (pp > dp) return settle(g, { won: true, payout: stake * 2, xp: xp });
  if (pp === dp) return settle(g, { push: true, payout: stake, title: 'Push!', footer: 'Lucky...' });
  return settle(g, { won: false, payout: 0, footer: 'The house always wins...' });
}

def('baccarat', { gameID: 3, name: 'Baccarat', bet: 'choose', cards: true,
  start: function (g) { g.deck = new Deck(g.rng); g.first = g.deck.draw(); g.toburn = valueOf(g.first, BAC); g.phase = 'pick'; },
  actions: function (g) { return [{ id: 'bank', label: 'Bank', style: 'primary' }, { id: 'player', label: 'Player', style: 'primary' }]; },
  view: function (g) { var r = [{ label: 'Burn card: ' + g.toburn + ' card' + (g.toburn === 1 ? '' : 's') + ' will be burnt', cards: [g.first] }];
    if (g.bank) { r.push({ label: 'Bank', cards: g.bank, points: g.bp }); r.push({ label: 'Player', cards: g.pl, points: g.pp }); } return { rows: r, hint: 'Only the last digit counts. Tie = you lose.' }; },
  act: function (g, id) {
    if (id !== 'bank' && id !== 'player') return;
    g.deck.burn(g.toburn); g.bank = []; g.pl = []; g.bp = 0; g.pp = 0;
    var d = function (who) { var c = g.deck.draw(); if (who === 'p') { g.pl.push(c); g.pp = (g.pp + valueOf(c, BAC)) % 10; } else { g.bank.push(c); g.bp = (g.bp + valueOf(c, BAC)) % 10; } };
    for (var i = 0; i < 2; i++) { d('p'); d('b'); }
    while (g.pp < 8 && g.bp < 8) { d('p'); d('b'); }
    var outcome = g.pp > g.bp ? 'player' : (g.pp === g.bp ? 'tie' : 'bank');
    if (outcome === id) settle(g, { won: true, payout: g.bet * 2, xp: Math.floor(g.bet / 7), text: (outcome === 'bank' ? 'Bank' : 'Player') + ' wins ' + Math.max(g.pp, g.bp) + ' to ' + Math.min(g.pp, g.bp) + '.' });
    else settle(g, { won: false, payout: 0, text: outcome === 'tie' ? 'It\'s a tie at ' + g.pp + '. Ties go to the house.' : (outcome === 'bank' ? 'Bank' : 'Player') + ' wins ' + Math.max(g.pp, g.bp) + ' to ' + Math.min(g.pp, g.bp) + '.', footer: 'The house always wins...' });
  } });

def('roulette', { gameID: 2, name: 'Roulette', bet: 'choose', pick: 'roulette', anim: 'loading',
  start: function (g) { var n = g.rng.integer(0, 36); g.number = n; g.type = rouletteType(n);
    var won = rouletteWins(g.opt.field, n);
    if (won) settle(g, { won: true, payout: roulettePayout(g.opt.field, g.bet), xp: Math.floor(g.bet / 7) });
    else { if (g.bet === 1000) give(g.p, 204, g.newBadges); settle(g, { won: false, payout: 0, footer: 'Nobody won' }); }
    g.result.text = 'The ball landed on ' + n + ' (' + (g.type === 'green' ? 'zero' : g.type) + ').'; },
  view: function (g) { return { roulette: { n: g.number, type: g.type } }; } });

def('horse', { gameID: 5, name: 'Horse Race', bet: 'choose', pick: 'horse', anim: 'horses',
  start: function (g) { var n = g.rng.integer(0, 6); g.winner = n; var h = HORSES[n];
    if (h.value === g.opt.horse) { if (h.value === 'yellow') give(g.p, 503, g.newBadges); settle(g, { won: true, payout: g.bet * 7, xp: Math.floor(g.bet / 7) }); }
    else { if (g.bet >= 1000) give(g.p, 502, g.newBadges); settle(g, { won: false, payout: 0, footer: 'Glue factory is hiring.' }); }
    g.result.text = h.name + ' won the race!'; },
  view: function (g) { return { horse: g.winner }; } });

def('number', { gameID: 16, name: 'Lucky Number', bet: 'choose', pick: 'number',
  start: function (g) { g.phase = 'pick'; },
  actions: function (g) { var n = g.opt.number; return [{ id: 'low', label: 'Lower', style: 'danger', disabled: n <= 1 }, { id: 'high', label: 'Higher', style: 'success', disabled: n >= 99 }]; },
  view: function (g) { return { big: 'Your number: ' + g.opt.number + (g.dealer ? '\nDealer\'s number: ' + g.dealer : ''), hint: 'Will the dealer\'s number (1-99) be lower or higher?' }; },
  act: function (g, id) {
    if (id !== 'low' && id !== 'high') return; var n = g.opt.number; if ((id === 'low' && n <= 1) || (id === 'high' && n >= 99)) return 'That can\'t win.';
    g.dealer = g.rng.integer(1, 99); var won = (id === 'high' && g.dealer > n) || (id === 'low' && g.dealer < n);
    var chance = id === 'high' ? (100 - n) / 100 : n / 100; var reward = Math.floor(g.bet * (1 / chance) + 1e-9);
    if (won) settle(g, { won: true, payout: reward, footer: 'My new favorite number!' }); else settle(g, { won: false, payout: 0, footer: 'Not such a lucky number now is it' });
  } });

def('regular', { gameID: 8, name: "Casino Hold'em", bet: 'choose', cards: true, poker: true,
  start: function (g) { pokerDeal(g, 'standard', 2, 3); },
  actions: function () { return [{ id: 'call', label: 'Call', style: 'success' }, { id: 'fold', label: 'Fold', style: 'danger' }]; },
  view: pokerView, act: function (g, id) { pokerAct(g, id, true, true); } });
def('royal', { gameID: 8, name: 'Royal Poker', bet: 'choose', cards: true, poker: true,
  start: function (g) { pokerDeal(g, 'royal', 2, 3); },
  actions: function () { return [{ id: 'call', label: 'Call', style: 'success' }, { id: 'fold', label: 'Fold', style: 'danger' }]; },
  view: pokerView, act: function (g, id) { pokerAct(g, id, false, false); } });
def('threecard', { gameID: 8, name: 'Three Card Poker', bet: 'choose', cards: true, poker: true,
  start: function (g) { pokerDeal(g, 'standard', 3, 0); },
  actions: function () { return [{ id: 'call', label: 'Call', style: 'success' }, { id: 'fold', label: 'Fold', style: 'danger' }]; },
  view: pokerView,
  act: function (g, id) {
    if (id === 'fold') return settle(g, { won: false, folded: true, payout: Math.floor(g.bet / 2), title: 'You folded!', text: 'Probably for the better..', footer: "Calling isn't always the best move!" });
    if (id !== 'call') return; g.deck.burn(1); g.ph = eval3(g.hand); g.dh = eval3(g.dhand); var c = compareHands(g.ph, g.dh);
    if (c > 0) settle(g, { won: true, payout: g.bet * 2, xp: Math.floor(g.bet / 7) }); else if (c === 0) settle(g, { push: true, payout: g.bet, title: 'Tied!', footer: 'Lucky...' }); else settle(g, { won: false, payout: 0, footer: "Calling isn't always a good move!" });
  } });
def('pinapple', { gameID: 8, name: 'Pineapple Poker', bet: 'choose', cards: true, poker: true,
  start: function (g) { pokerDeal(g, 'standard', 3, 3); g.discardPhase = true; },
  actions: function (g) { return g.hand.map(function (c, i) { return { id: 'd' + i, label: 'Discard', card: c, style: 'secondary' }; }); },
  view: pokerView,
  act: function (g, id) {
    var m = /^d([0-2])$/.exec(id || ''); if (!m) return; var i = Number(m[1]);
    g.dhand.splice(g.rng.integer(0, 2), 1); g.discarded = g.hand.splice(i, 1)[0]; g.discardPhase = false;
    g.deck.burn(1); g.board.push(g.deck.draw(), g.deck.draw());
    pokerResolve(g, true, false);
  } });
function pokerDeal(g, tpl, hole, board) { g.deck = new Deck(g.rng, tpl); g.hand = []; g.dhand = []; g.board = []; for (var i = 0; i < hole; i++) { g.hand.push(g.deck.draw()); g.dhand.push(g.deck.draw()); } if (board) { g.deck.burn(1); for (var j = 0; j < board; j++) g.board.push(g.deck.draw()); } g.phase = 'play'; }
function pokerView(g) { var done = g.phase === 'done' && !g.folded;
  var r = [{ label: 'Dealer' + (done && g.dh ? ' - ' + g.dh.hand : ''), cards: done ? g.dhand : [], hidden: done ? 0 : g.dhand.length }];
  if (g.board.length) r.push({ label: 'Community cards', cards: g.board });
  r.push({ label: 'You' + (g.ph ? ' - ' + g.ph.hand : ''), cards: g.hand, pick: g.discardPhase && g.phase !== 'done' });
  return { rows: r, hint: g.discardPhase && g.phase !== 'done' ? 'Tap a card to discard it' : '' }; }
function pokerAct(g, id, qualify, paytable) {
  if (id === 'fold') { g.folded = true; return settle(g, { won: false, folded: true, payout: Math.floor(g.bet / 2), title: 'You folded!', text: 'Probably for the better..', footer: "Calling isn't always the best move!" }); }
  if (id !== 'call') return; g.deck.burn(1); g.board.push(g.deck.draw(), g.deck.draw()); pokerResolve(g, qualify, paytable);
}
function pokerResolve(g, qualify, paytable) {
  g.ph = evalPoker(g.hand.concat(g.board)); g.dh = evalPoker(g.dhand.concat(g.board));
  if (qualify && g.ph.rank === 1) return settle(g, { won: false, payout: 0, title: "You didn't qualify!", text: 'You need at least a Pair.', footer: 'Unlucky...' });
  var c = compareHands(g.ph, g.dh);
  if (c > 0) { if (POKER_BADGE[g.ph.hand] && g.key !== 'royal') give(g.p, POKER_BADGE[g.ph.hand], g.newBadges); return settle(g, { won: true, payout: paytable ? POKER_MULT[g.ph.hand] * g.bet + g.bet : g.bet * 2, xp: Math.floor(g.bet / 7) }); }
  if (c === 0) return settle(g, { push: true, payout: g.bet, title: 'Tied!', footer: 'Lucky...' });
  return settle(g, { won: false, payout: 0, footer: "Calling isn't always a good move!" });
}

def('cardrush', { gameID: 9, name: 'Card Rush', bet: 'choose', cards: true,
  start: function (g) { g.deck = new Deck(g.rng); g.round = 1; crNext(g); },
  actions: function (g) { if (g.phase === 'cash') return [{ id: 'cash', label: 'Cash out (' + g.reward + ')', style: 'success' }, { id: 'next', label: 'Next round', style: 'danger' }];
    return [{ id: 'low', label: 'Lower', style: 'danger' }, { id: 'equal', label: 'Equal', style: 'secondary' }, { id: 'high', label: 'Higher', style: 'success' }]; },
  view: function (g) { return { rows: [{ label: '1. Card', cards: [g.c1] }, { label: '2. Card', cards: g.c2 ? [g.c2] : [], hidden: g.c2 ? 0 : 1 }], big: 'Round ' + g.round, hint: g.phase === 'cash' ? 'You won round ' + (g.round - 1) + '. Cash out ' + g.reward + ' Chips or risk it all.' : (g.round <= 3 ? 'Win 3 rounds before you can cash out.' : 'Lose and you lose everything.') + ' Cards left: ' + g.deck.remaining() }; },
  act: function (g, id) {
    if (g.phase === 'cash') { if (id === 'cash') return crPay(g, false); if (id === 'next') return crNext(g); return; }
    if (['low','equal','high'].indexOf(id) < 0) return;
    g.c2 = g.deck.draw(); var a = valueOf(g.c1, HL), b = valueOf(g.c2, HL); var fin = b < a ? 'low' : (b === a ? 'equal' : 'high');
    g.reward = (g.bet * 2) + (g.bet * g.round); if (id === 'equal') g.reward = (g.bet * 2 + Math.floor(g.bet / 2)) + (g.bet * g.round);
    if (fin !== id) return settle(g, { won: false, payout: 0, text: 'You lost on round ' + g.round + '.', footer: 'The house always wins...' });
    g.round++;
    if (g.round - 1 < 3) return crNext(g);
    if (g.deck.remaining() <= 10) return crPay(g, true);
    g.phase = 'cash';
  } });
function crNext(g) { g.c1 = g.deck.draw(); g.c2 = null; g.phase = 'pick'; }
function crPay(g, force) { var r = g.reward + (force ? g.bet * 100 : 0); settle(g, { won: true, payout: r, xp: Math.floor(g.bet / 7), title: "Game's over", text: 'You cashed out after ' + (g.round - 1) + ' rounds & won ' + r + ' Chips.', footer: force ? 'You did it, the stack was done.' : '' }); }

def('diceroll', { gameID: 10, name: 'Dice Roll', bet: 'choose',
  start: function (g) { g.phase = 'pick'; },
  actions: function () { var a = []; for (var i = 1; i <= 6; i++) a.push({ id: 'n' + i, label: String(i), dice: i, style: 'secondary' }); a.push({ id: 'even', label: 'Even', style: 'primary' }, { id: 'odd', label: 'Odd', style: 'primary' }); return a; },
  view: function (g) { return { dice: g.n || 0, hint: 'Number pays 5x, even/odd pays 2x' }; },
  act: function (g, id) {
    var m = /^n([1-6])$/.exec(id || ''); if (!m && id !== 'even' && id !== 'odd') return;
    g.n = g.rng.integer(1, 6); var reward = 0;
    if (m && Number(m[1]) === g.n) reward = g.bet * 5; else if (id === 'even' && g.n % 2 === 0) reward = g.bet * 2; else if (id === 'odd' && g.n % 2 === 1) reward = g.bet * 2;
    if (reward) settle(g, { won: true, payout: reward, xp: 5, text: 'The dice shows ' + g.n + '.' }); else settle(g, { won: false, payout: 0, text: 'The dice shows ' + g.n + '.', footer: 'One more roll...' });
  } });

def('coinflip', { gameID: 6, name: 'Coinflip', bet: 'fixed', anim: 'coins',
  start: function (g) { g.phase = 'pick'; },
  actions: function () { return [{ id: 'heads', label: 'Heads', style: 'primary' }, { id: 'tails', label: 'Tails', style: 'primary' }]; },
  view: function (g) { return { coin: g.n === undefined ? null : g.n, hint: 'Guess right: win 50 Chips. Guess wrong: lose 50.' }; },
  act: function (g, id) { if (id !== 'heads' && id !== 'tails') return; var c = id === 'tails' ? 1 : 0; g.n = g.rng.integer(0, 1);
    if (g.n === c) { give(g.p, c === 0 ? 601 : 602, g.newBadges); settle(g, { won: true, payout: g.bet + 50, xp: Math.floor((g.bet + 50) / 7), text: 'It landed on ' + (g.n ? 'tails' : 'heads') + '.' }); }
    else settle(g, { won: false, payout: 0, text: 'It landed on ' + (g.n ? 'tails' : 'heads') + '.', footer: 'One more flip...' }); } });

def('slots', { gameID: 7, name: 'Slots', bet: 'fixed', anim: 'slots',
  start: function (g) { var line = []; for (var i = 0; i < 3; i++) line.push(g.rng.integer(0, 5)); var r;
    if (g.rng.bool(0.001)) r = 1000; else if (line[0] === line[1] && line[0] === line[2]) r = 500; else if (line[0] === line[1] || line[1] === line[2] || line[0] === line[2]) r = 75; else r = 0;
    if (r > 500) { line = [6, 6, 6]; give(g.p, 702, g.newBadges); } g.line = line;
    if (r > 0) settle(g, { won: true, payout: r, xp: Math.floor(r / 7), footer: (r > 500 ? 'Found secret fih! ' : r === 75 ? 'Twins! ' : 'Full row! ') + 'You won ' + r + ' Chips' });
    else settle(g, { won: false, payout: 0, footer: 'One more spin...' }); },
  view: function (g) { return { slots: g.line }; } });

def('war', { gameID: 11, name: 'War', bet: 'fixed', cards: true,
  start: function (g) { g.deck = new Deck(g.rng); g.c1 = g.deck.draw(); g.phase = 'pick'; },
  actions: function () { return [{ id: 'fold', label: 'Surrender', style: 'secondary' }, { id: 'war', label: 'Go to war', style: 'danger' }]; },
  view: function (g) { return { rows: [{ label: "Dealer's card", cards: g.c2 ? [g.c2] : [], hidden: g.c2 ? 0 : 1 }, { label: 'Your card', cards: [g.c1] }], hint: 'Face cards = 10, Ace = 2. Ties go to the house.' }; },
  act: function (g, id) {
    if (id === 'fold') return settle(g, { won: false, folded: true, payout: Math.floor(g.bet / 2), title: 'You lost!', text: 'You decided not to go to war and got back half your bet.', footer: 'The house always wins...' });
    if (id !== 'war') return; g.c2 = g.deck.draw();
    if (valueOf(g.c2, HL) < valueOf(g.c1, HL)) settle(g, { won: true, payout: g.bet * 2, xp: Math.floor(g.bet / 7) }); else settle(g, { won: false, payout: 0, footer: 'The house always wins...' });
  } });

def('crash', { gameID: 13, name: 'Crash', bet: 'fixed',
  start: function (g) { g.m = g.rng.integer(1, 20); g.phase = 'play'; },
  actions: function () { return [{ id: 'try', label: 'Try your luck', style: 'danger' }, { id: 'out', label: 'Cash out', style: 'success' }]; },
  view: function (g) { return { big: 'x' + (g.m / 10).toFixed(1), hint: 'Cash out: ' + Math.floor(g.bet * g.m / 10) + ' Chips' }; },
  act: function (g, id) {
    if (id === 'out') { var r = Math.floor(g.bet * g.m / 10); return settle(g, { won: r > g.bet, push: r === g.bet, payout: r, title: r > g.bet ? 'Cashed out!' : (r === g.bet ? 'Cashed out' : 'Cashed out (ouch)'), text: 'You cashed out at x' + (g.m / 10).toFixed(1) + ' for ' + r + ' Chips.' }); }
    if (id !== 'try') return;
    if (g.rng.bool(0.2)) g.m = 0; else if (g.rng.bool(0.3)) g.m -= g.rng.integer(1, 10); else g.m += g.rng.integer(1, 10);
    if (g.m <= 0) { g.m = 0; settle(g, { won: false, payout: 0, title: 'Crashed!', text: 'The multiplier crashed to 0.', footer: 'Samir, you broke the mult!' }); }
  } });

def('limbo', { gameID: 15, name: 'Limbo', bet: 'fixed',
  start: function (g) { g.max = g.rng.integer(11, 100); g.guess = 10; g.phase = 'play'; },
  actions: function () { return [{ id: 'p1', label: '+0.1', style: 'primary' }, { id: 'p5', label: '+0.5', style: 'primary' }, { id: 'out', label: 'Cash out', style: 'success' }]; },
  view: function (g) { return { big: 'x' + (g.guess / 10).toFixed(1), hint: g.phase === 'done' ? 'The max was x' + (g.max / 10).toFixed(1) : 'There is a hidden limit between x1.1 and x10. Go over it and you lose.' }; },
  act: function (g, id) {
    if (id === 'out') { var r = Math.floor(g.bet * g.guess / 10); return settle(g, { won: r > g.bet, push: r === g.bet, payout: r, title: 'Cashed out!', text: 'Successfully cashed out at x' + (g.guess / 10).toFixed(1) + ' and won ' + r + ' Chips. The max was x' + (g.max / 10).toFixed(1) + '!' }); }
    if (id !== 'p1' && id !== 'p5') return; g.guess += id === 'p1' ? 1 : 5;
    if (g.guess > g.max) settle(g, { won: false, payout: 0, title: 'Too greedy!', text: "You greedy person! That's above the limit. The max was x" + (g.max / 10).toFixed(1) + '.', footer: 'You lose your bet.' });
  } });

def('rage', { gameID: 14, name: 'Rage', bet: 'fixed', cards: true,
  start: function (g) { g.deck = new Deck(g.rng); g.c = [g.deck.draw(), g.deck.draw()]; g.phase = 'pick'; },
  actions: function () { return [{ id: 'yes', label: 'Between', style: 'success' }, { id: 'no', label: 'Outside', style: 'danger' }]; },
  view: function (g) { var r = [{ label: 'Your two cards', cards: g.c }, { label: 'Next card', cards: g.c3 ? [g.c3] : [], hidden: g.c3 ? 0 : 1 }]; return { rows: r, hint: 'Ace = 1, J = 11, Q = 12, K = 13. Equal counts as outside.' }; },
  act: function (g, id) {
    if (id !== 'yes' && id !== 'no') return; g.c3 = g.deck.draw(); var a = valueOf(g.c[0], RAGE), b = valueOf(g.c[1], RAGE), v = valueOf(g.c3, RAGE);
    var between = (v < a && v > b) || (v > a && v < b);
    if ((between && id === 'yes') || (!between && id === 'no')) settle(g, { won: true, payout: 100, xp: 5 }); else settle(g, { won: false, payout: 0, footer: 'Calm down man.' });
  } });

def('luckyseven', { gameID: 12, name: 'Lucky Seven', bet: 'fixed', anim: 'luckyseven',
  start: function (g) { var f = LUCKY_WHEEL[g.rng.integer(0, LUCKY_WHEEL.length - 1)]; g.final = f; var r = luckyReward(f, g.bet);
    if (f === 7) settle(g, { won: true, payout: r, xp: 5, text: 'You won ' + r + ' Chips' });
    else if (f === 6) settle(g, { push: true, payout: r, title: 'Meh.', text: 'You won nothing, but also lost nothing' });
    else settle(g, { won: false, payout: r, text: 'You lost ' + (g.bet - r) + ' Chips' });
    g.result.footer = 'The wheel landed on ' + f; },
  view: function (g) { return { lucky: g.final }; } });

def('vs_coinflip', { gameID: 17, name: 'Challenge: Coinflip', bet: 'choose', anim: 'coins', vs: true,
  start: function (g) { g.call = g.rng.integer(0, 1); g.n = g.rng.integer(0, 1);
    if (g.n === g.call) settle(g, { won: false, payout: 0, title: 'Chippy wins!', text: 'Chippy called ' + (g.call ? 'tails' : 'heads') + ' and it landed on ' + (g.n ? 'tails' : 'heads') + '.', footer: 'Did you really think you could beat me?' });
    else settle(g, { won: true, payout: g.bet * 2, xp: Math.floor(g.bet / 7), title: 'You win!', text: 'Chippy called ' + (g.call ? 'tails' : 'heads') + ' but it landed on ' + (g.n ? 'tails' : 'heads') + '.', footer: 'Ugh. Fine. Take it.' }); },
  view: function (g) { return { coin: g.n }; } });
def('vs_war', { gameID: 17, name: 'Challenge: War', bet: 'choose', cards: true, vs: true,
  start: function (g) { g.deck = new Deck(g.rng); g.c1 = g.deck.draw(); var v = valueOf(g.c1, HL);
    g.fold = v >= 9 ? g.rng.bool(0.6) : (v >= 7 ? g.rng.bool(0.3) : g.rng.bool(0.05));
    if (g.fold) return settle(g, { won: true, payout: g.bet + Math.floor(g.bet / 2), title: 'Chippy surrendered!', text: 'Chippy saw your card and chickened out. You get half his wager.', footer: 'I have a business to run, okay?' });
    g.c2 = g.deck.draw(); var a = valueOf(g.c1, HL), b = valueOf(g.c2, HL);
    if (a > b) settle(g, { won: true, payout: g.bet * 2, xp: Math.floor(g.bet / 7), title: 'You win!', footer: 'Rigged. Clearly rigged.' });
    else if (a < b) settle(g, { won: false, payout: 0, title: 'Chippy wins!', footer: 'Did you really think you could beat me?' });
    else settle(g, { won: false, payout: 0, title: '..war never changes..!', text: 'Equal cards, the house takes both wagers.', footer: 'The house always wins...' }); },
  view: function (g) { var r = [{ label: 'Your card', cards: [g.c1] }]; if (g.c2) r.unshift({ label: "Chippy's card", cards: [g.c2] }); return { rows: r }; } });

/* ---------- running games ---------- */
function startGame(p, key, bet, opt, rng, now) {
  var D = GAMES[key]; if (!D) return { error: 'Unknown game' };
  if (D.bet === 'fixed') bet = FIXED_BET;
  var noMax = !!(opt && opt.highroller);
  var err = canBet(p, bet, noMax); if (err) return { error: err };
  if (D.pick === 'roulette' && !(opt && ROULETTE_FIELDS.some(function (f) { return f.value === opt.field; }))) return { error: 'Pick a field first.' };
  if (D.pick === 'horse' && !(opt && HORSES.some(function (h) { return h.value === opt.horse; }))) return { error: 'Pick a horse first.' };
  if (D.pick === 'number' && !(opt && isNat(opt.number) && opt.number >= 1 && opt.number <= 99)) return { error: 'Pick a number from 1 to 99.' };
  p.chips -= bet; p.active = { key: key, bet: bet, gameID: D.gameID };
  var g = { key: key, def: D, gameID: D.gameID, bet: bet, opt: opt || {}, rng: rng || makeRng(), p: p, phase: 'start', newBadges: [], result: null };
  D.start(g);
  return { game: g };
}
function gameActions(g) { if (g.phase === 'done' || !g.def.actions) return []; return g.def.actions(g); }
function gameView(g) { return g.def.view ? g.def.view(g) : {}; }
function act(g, id, arg) {
  if (g.phase === 'done') return 'Game is over.';
  var a = gameActions(g).filter(function (x) { return x.id === id; })[0];
  if (!a) return 'Not available.'; if (a.disabled) return 'Not available.';
  return g.def.act(g, id, arg);
}
function settle(g, o) {
  if (g.phase === 'done') return; // never settle twice
  var p = g.p, payout = Math.max(0, Math.floor(o.payout || 0));
  p.chips += payout; g.phase = 'done';
  var gid = g.gameID; if (!p.games[gid]) p.games[gid] = { won: 0, played: 0, earned: 0 };
  var st = p.games[gid]; st.played++; if (o.won) { st.won++; st.earned += payout; }
  if (o.xp) leveling(p, o.xp, g.newBadges);
  PLAY_BADGES.forEach(function (b) { if (b[0] === gid && st.played >= b[1] && st.won >= b[2]) give(p, b[3], g.newBadges); });
  if (!o.won && !o.push && p.chips === 0) give(p, 14, g.newBadges);
  chipBadges(p, g.newBadges);
  var stake = p.active ? p.active.bet : g.bet; p.active = null;
  g.result = { won: !!o.won, push: !!o.push, payout: payout, stake: stake, net: payout - stake,
    title: o.title || (o.won ? 'You won!' : (o.push ? 'Push!' : 'You lost!')),
    text: o.text || (o.won ? 'You won ' + payout + ' Chips' : (o.push ? (payout === stake ? "You didn't lose any Chips" : '') : (payout > 0 ? 'You got ' + payout + ' Chips back' : "You've lost " + stake + ' Chips'))),
    footer: o.footer || '' };
}
function forfeit(p) { // app closed or player left mid-round: the bet stays with the house
  if (!p.active) return null; var a = p.active; p.active = null;
  if (a.gameID) { if (!p.games[a.gameID]) p.games[a.gameID] = { won: 0, played: 0, earned: 0 }; p.games[a.gameID].played++; }
  return a;
}

/* ---------- other commands ---------- */
function beg(p, rng, now) {
  if (now - p.lastbeg < BEG_COOLDOWN && now >= p.lastbeg) return { error: 'Give it a bit until you can beg again', wait: BEG_COOLDOWN - (now - p.lastbeg) };
  var n = rng.integer(10, 100), lucky = rng.integer(1, 10) === 7; if (lucky) n *= 2;
  p.chips += n; p.lastbeg = now; var nb = []; leveling(p, 5, nb); chipBadges(p, nb);
  return { amount: n, lucky: lucky, newBadges: nb };
}
var ITEMS = [ { id: 'i1', name: 'Blank Round', price: 500, description: "Lets you play Russian Roulette without the risk of dying." },
  { id: 'i2', name: 'Platinum Chip', price: 99, description: 'Doubles your bet on Roulette for free.', wip: true },
  { id: 'i3', name: 'Golden Carrot', price: 99, description: 'Raises the chance of your horse to win the race.', wip: true },
  { id: 'i4', name: 'Egge', price: 10000, description: "I wonder what's inside.. crack it in Companion." } ];
function buy(p, id) {
  var it = ITEMS.filter(function (x) { return x.id === id; })[0]; if (!it) return { error: 'Unknown item' };
  if (it.wip) return { error: 'Still WIP in the bot. Not for sale yet.' };
  if (p.active) return { error: 'Finish your game first.' };
  if (p.chips < it.price) return { error: "You can't afford that!" };
  p.chips -= it.price; p.inventory.push(id); var nb = []; chipBadges(p, nb); return { item: it, newBadges: nb };
}
function count(p, id) { return p.inventory.filter(function (x) { return x === id; }).length; }
function resetStats(p, keepBadges, now) { var n = newProfile(now); n.achievements = keepBadges ? p.achievements.slice() : []; return n; }
function russian(p, rng, now) {
  if (p.active) return { error: 'You are already playing a game!' };
  if (p.inventory.indexOf('i1') >= 0) { p.inventory.splice(p.inventory.indexOf('i1'), 1); return { outcome: 'blank', profile: p }; }
  if (rng.bool(0.16)) { var n = resetStats(p, true, now); n.dead = true; var nb = []; give(n, 90, nb); return { outcome: 'dead', profile: n, newBadges: nb }; }
  p.chips += 500; var nb2 = []; chipBadges(p, nb2); return { outcome: 'won', profile: p, newBadges: nb2 };
}
function reset(p, now) { var n = resetStats(p, false, now); n.achievements = ['16']; return n; }
var PARTS = ['body', 'accents', 'eyes', 'hats']; var PART_FILES = [7, 8, 8, 10]; var EGG_AMOUNTS = [6, 7, 8, 10];
function crackEgg(p, rng) {
  var i = p.inventory.indexOf('i4'); if (i < 0) return { error: "You don't have an Egge. Buy one in the shop." };
  p.inventory.splice(i, 1); var type = rng.integer(0, 3), rew = rng.integer(1, EGG_AMOUNTS[type] - 1), anim = rng.integer(0, 9);
  var isNew = p.companion.unlocked[type].indexOf(rew) < 0; if (isNew) p.companion.unlocked[type].push(rew);
  return { type: type, part: rew, isNew: isNew, anim: anim };
}
function cyclePart(p, slot, dir) { var u = p.companion.unlocked[slot].slice().sort(function (a, b) { return a - b; }); var i = u.indexOf(p.companion.build[slot]); i = (i + dir + u.length) % u.length; p.companion.build[slot] = u[i]; return u[i]; }
function highroller(p, mode, rng) {
  if (p.active) return { error: 'You are already playing a game!' };
  if (p.chips < HIGHROLLER_MIN) return { error: 'You need to have at least 50k, brokie' };
  var bet = mode === 'allin' ? p.chips : Math.floor(p.chips / 10); var games = ['regular', 'blackjack', 'baccarat'];
  return { key: games[rng.integer(0, 2)], bet: bet };
}

var API = { MAX_BET: MAX_BET, DEFAULT_BET: DEFAULT_BET, FIXED_BET: FIXED_BET, START_CHIPS: START_CHIPS, HIGHROLLER_MIN: HIGHROLLER_MIN, BEG_COOLDOWN: BEG_COOLDOWN,
  makeRng: makeRng, Deck: Deck, TEMPLATES: TEMPLATES, cardRank: cardRank, cardSuit: cardSuit, valueOf: valueOf, HL: HL, BAC: BAC, RAGE: RAGE,
  evalPoker: evalPoker, eval3: eval3, compareHands: compareHands, POKER_MULT: POKER_MULT, bjPoints: bjPoints,
  newProfile: newProfile, sanitize: sanitize, BADGES: BADGES, PUBLIC_BADGES: PUBLIC_BADGES, SECRET_BADGES: SECRET_BADGES, GAME_NAMES: GAME_NAMES,
  leveling: leveling, xpProgress: xpProgress, canBet: canBet, GAMES: GAMES, HORSES: HORSES, ROULETTE_FIELDS: ROULETTE_FIELDS, rouletteType: rouletteType, rouletteWins: rouletteWins, roulettePayout: roulettePayout,
  LUCKY_WHEEL: LUCKY_WHEEL, luckyReward: luckyReward, startGame: startGame, gameActions: gameActions, gameView: gameView, act: act, forfeit: forfeit,
  beg: beg, ITEMS: ITEMS, buy: buy, count: count, russian: russian, reset: reset, PARTS: PARTS, PART_FILES: PART_FILES, crackEgg: crackEgg, cyclePart: cyclePart, highroller: highroller };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Chippy = API;
})(typeof window !== 'undefined' ? window : globalThis);
