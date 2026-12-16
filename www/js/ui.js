/* Chippy Mobile - UI layer */
(function () {
'use strict';
var C = window.Chippy;
var SAVE_KEY = 'chippy_save_v1';
var $ = function (s) { return document.querySelector(s); };
function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function fmt(n) { return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
var A = 'assets/';
var rng = C.makeRng();
function now() { return Date.now(); }

/* ---------- storage ---------- */
var Store = {
  load: function () { var raw = null; try { if (window.Android && Android.loadFile) raw = Android.loadFile(); } catch (e) {} if (!raw) try { raw = localStorage.getItem(SAVE_KEY); } catch (e) {}
    var data = null; try { data = raw ? JSON.parse(raw) : null; } catch (e) { data = null; } return C.sanitize(data, now()); },
  save: function (p) { var s = JSON.stringify(p); try { localStorage.setItem(SAVE_KEY, s); } catch (e) {} try { if (window.Android && Android.saveFile) Android.saveFile(s); } catch (e) {} }
};
var P = Store.load();
var S = { tab: 'casino', screen: 'lobby', lastBet: C.DEFAULT_BET, busy: false, shownChips: P.chips };
var forfeited = C.forfeit(P); if (forfeited) { Store.save(P); setTimeout(function () { toast('You left mid-game last time. The house kept your ' + fmt(forfeited.bet) + ' Chips.', null, true); }, 600); }
function save() { Store.save(P); }
function vib(ms) { try { if (window.Android && Android.vibrate) Android.vibrate(ms); else if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }
function openUrl(u) { try { if (window.Android && Android.openUrl) { Android.openUrl(u); return; } } catch (e) {} window.__opened = (window.__opened || []).concat([u]); try { window.open(u, '_blank'); } catch (e) {} }

/* ---------- Chippy's voice ---------- */
var QUIPS = ["Oh, you're back. Your wallet missed me.", 'Welcome to my place. Touch nothing, bet everything.', 'I used to deal here. Now I own the joint. Guess who paid for it? You.', 'Remember, the house always wins.',
  "Max bet's 1.000 Chips. Calm down, high roller.", 'No real money here. Just your dignity on the line.', "Don't look at me like that. I'm adorable AND correct.", 'Pick a table. Any table. They all love you equally. (They don\'t.)',
  "Let's go gambling!", "I'm not rude, I'm honest. There's a difference. Kind of."];
var BROKE = ['Yikes. Go beg, brokie.', "Your pockets are emptier than my sympathy. Beg button's right there.", 'Broke already? That was fast. Even for you.'];
var WIN = ['Ugh. Fine. Take it.', "Beginner's luck. Probably.", "Don't get used to it.", 'Enjoy it while it lasts.'];
var LOSE = ['The house always wins...', 'Thanks for the donation!', 'Aww. Anyway.', 'One more? You know you want to.'];
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

/* ---------- games catalog ---------- */
var CAT = [
  { t: 'Cards', g: [ ['highorlow', 'High or Low', { img: 'badges/101.png' }], ['blackjack', 'Blackjack', { img: 'badges/401.png' }], ['baccarat', 'Baccarat', { img: 'badges/301.png' }], ['war', 'War', { img: 'badges/1101.png' }], ['rage', 'Rage', { img: 'cards/Kingh.png' }], ['cardrush', 'Card Rush', { img: 'badges/901.png' }] ] },
  { t: 'Poker', g: [ ['regular', "Hold'em", { img: 'cards/Aces.png' }], ['royal', 'Royal Poker', { img: 'cards/Queenh.png' }], ['threecard', 'Three Card', { img: 'cards/3c.png' }], ['pinapple', 'Pineapple', { img: 'cards/Jackd.png' }] ] },
  { t: 'Luck', g: [ ['slots', 'Slots', { img: 'slots/slots_static_3.png' }], ['roulette', 'Roulette', { img: 'badges/201.png' }], ['horse', 'Horse Race', { img: 'h_winner_3.png' }], ['luckyseven', 'Lucky Seven', { txt: '7' }], ['coinflip', 'Coinflip', { img: 'coin0.png' }], ['diceroll', 'Dice Roll', { img: 'dice_5.png' }], ['number', 'Lucky Number', { txt: '42' }], ['crash', 'Crash', { txt: 'x2.0' }], ['limbo', 'Limbo', { txt: 'x?' }] ] }
];
var NAMES = {}; CAT.forEach(function (c) { c.g.forEach(function (x) { NAMES[x[0]] = x[1]; }); }); NAMES.vs_coinflip = 'Challenge: Coinflip'; NAMES.vs_war = 'Challenge: War';
var RULES = {
  highorlow: 'You draw a card, then you must guess whether the next card will be lower than, higher than, or equal to the first.\nThe values are: Ace = 2, 2-9, 10 = Jack = Queen = King.\nHigher/Lower pays 1.5x your bet, Equal pays 2.5x.\nPlayed with a standard deck of 52 cards.',
  blackjack: 'Your goal is to get as close to 21 as possible without going over.\nYou win if you have more than the dealer, the dealer busts (goes over 21), or you get an Ace & 10 as your first two cards (Blackjack).\nYou and the dealer get two cards, you only see one of his.\nHit to get another card, Stand to end your turn, Double Down to double your bet and take exactly one more card.\nGo over 21 and you lose immediately. The dealer draws until 17.\nAce = 1 or 11, whichever helps you most. Wins pay 2x.\nPlayed with a standard deck of 52 cards.',
  baccarat: 'Choose the winning side.\nOne card is drawn, which decides how many cards are burnt from the pile.\nThen each side gets two cards, and both keep getting cards until one side has at least 8 points.\nOnly the last digit counts, so 18 is 8 points and 9 is the highest.\nIf it lands on a tie, you still lose.\n"Banker" and "Player" have nothing to do with you or the house. Think of them as side A and side B.\nWins pay 2x. Played with a standard deck of 52 cards.',
  roulette: 'Pick a field, the wheel decides.\nRed / Black / Even / Odd pay 2x, a dozen (1st/2nd/3rd 12) pays 2.5x, Zero pays 10x.\n0 is neither even nor odd.',
  horse: 'The horse you bet on must win the race.\nEssentially a 1/7 chance to win. A win pays 7x.',
  slots: 'You must get at least two of the same symbols in order to win.\nThey do not have to be next to each other.\nTwins pay 75, a full row pays 500. There may be a secret...\nFixed bet: 50 Chips.',
  regular: "Casino Hold'em.\nYour goal is to have a better five-card poker hand than the dealer.\nYou & the dealer get two cards, plus three community cards. You can't see the dealer's cards.\nFold to get half your bet back, or Call to see the last two community cards.\nYou need at least a Pair to qualify.\nPays: Pair 2x, Two Pair 3x, Three Of A Kind 4x, Straight 6x, Flush 9x, Full House 11x, Four Of A Kind 16x, Straight Flush 21x, Royal Flush 101x.\nPlayed with a standard deck of 52 cards.",
  royal: 'Rankings are the same as poker, but the deck only includes 10s, Jacks, Queens, Kings & Aces.\nNo qualifying hand needed. Wins pay 2x, fold returns half.',
  threecard: 'Rankings are the same as poker, but you get dealt three cards & those are your hand. There are no community cards!\n"Four of a kind" & "Full house" are not possible. In three card poker a Straight beats a Flush and Three Of A Kind beats a Straight.\nWins pay 2x, fold returns half.',
  pinapple: 'Rankings are the same as poker, but you get dealt three cards and must discard one.\nThe dealer discards one too (at random).\nYou need at least a Pair to qualify. Wins pay 2x.',
  cardrush: 'Same as High or Low, but you must win three rounds before you can cash out.\nAfter that you can cash out after each round, securing your winnings: 2x your bet plus 1x your bet per round.\nIf you lose, you lose everything you earned up to that point.\nGo long enough (until the deck is almost empty) to be cashed out automatically, granting you a huge reward (+100x).',
  coinflip: 'Extremely simple, pick which side the coin will show.\nGuess right, you win 50 Chips. Guess wrong, you lose 50.',
  diceroll: 'Guess which number the dice will show, or play it safe and guess even or odd.\nA number pays 5x your bet, even/odd pays 2x.',
  war: 'Try to have a higher card than the dealer.\nYou may surrender & get back half your bet, or go to war.\nIf you win, you double your bet. If you lose (ties included), you lose it all.\nFace cards have a value of 10, Ace = 2.\nFixed bet: 50 Chips.',
  crash: 'Try to get the highest multiplier. You may cash out at any time.\n"Try your luck" tries to increase the multiplier, but it can also go down a bit or crash to 0.\nIf it falls to 0, you lose your bet.\nFixed bet: 50 Chips.',
  rage: 'Predict the next card: will it fall between the two you already drew, or not?\nAce = 1, Jack = 11, Queen = 12, King = 13. A card equal to one of yours counts as outside.\nGuess correctly and you win 50 Chips, guess wrong and you lose 50.',
  luckyseven: 'Spin the lucky wheel!\n7 doubles your bet, 6 gives it back, everything lower gives back a part of it (1 gives nothing).\nFixed bet: 50 Chips.',
  limbo: 'There is a hidden limit somewhere between x1.1 and x10.\nRaise your guess with +0.1 or +0.5 and cash out whenever you like.\nGo above the limit and you lose your bet.\nFixed bet: 50 Chips.',
  number: '99 numbers but 100 ain\'t one.\nPick your lucky number from 1 to 99, then guess if the dealer\'s number will be lower or higher.\nThe riskier your guess, the bigger the payout (bet / chance).',
  vs_coinflip: 'You challenge Chippy. He gets to call heads or tails.\nIf the coin lands on his side, he takes your wager. If not, you win his.',
  vs_war: 'Same as War, except you are the dealer. Chippy sees your card and decides to surrender (you get half his wager) or go to war.\nWhoever has the higher card wins the pot. Equal cards: the house keeps both wagers.',
  russian: 'Pull the trigger: a 1/6 chance to lose everything (chips, level, XP, items & companion; badges stay).\nSurvive and you get 500 Chips. A Blank Round from the shop saves you once.',
  highroller: 'Games for the rich. You need at least 50.000 Chips.\nCheapo bets 10% of your chips, All in bets everything, on a random game: Hold\'em, Blackjack or Baccarat. No 1.000 limit here.'
};

/* ---------- rendering helpers ---------- */
function cardImg(id) { return '<img src="' + A + 'cards/' + id + '.png" alt="' + esc(id) + '">'; }
function backImg() { return '<img src="' + A + 'cards/secret.png" alt="hidden">'; }
function chipsPill() { return '<div class="pill" id="chips"><img src="' + A + 'chippy.png" alt="">' + fmt(S.shownChips) + '</div>'; }
function badgeIcon(id) { return '<img src="' + A + 'badges/' + id + '.png" alt="">'; }
function toast(msg, img, err) { var t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.innerHTML = (img ? '<img src="' + img + '" alt="">' : '') + '<span>' + esc(msg) + '</span>'; $('#toasts').appendChild(t); setTimeout(function () { t.remove(); }, 3200); }
function badgeToasts(list) { (list || []).forEach(function (id, i) { var b = C.BADGES[id]; if (b) setTimeout(function () { toast('New badge: ' + b[0], A + 'badges/' + id + '.png'); vib(30); }, 400 + i * 500); }); }
function setChips() { S.shownChips = P.chips; var el = $('#chips'); if (el) el.innerHTML = '<img src="' + A + 'chippy.png" alt="">' + fmt(P.chips); }

function renderTop() {
  var t = $('#top');
  if (S.screen === 'lobby') { var lv = C.xpProgress(P); t.innerHTML = '<img class="logo" src="' + A + 'chippy.png" alt=""><div class="title">Chippy\'s</div><div class="pill lvl">Lv ' + P.level + '</div>' + chipsPill(); }
  else t.innerHTML = '<button class="back" data-a="back" aria-label="Back">&#8592;</button><div class="title">' + esc(S.title || '') + '</div>' + chipsPill();
}
function renderNav() {
  var n = $('#nav'); n.classList.toggle('hidden', S.screen !== 'lobby');
  var tabs = [['casino', '\u2660', 'Casino'], ['shop', '\u{1F6D2}', 'Shop'], ['companion', '\u25CF', 'Companion'], ['me', '\u2605', 'Me'], ['more', '\u2630', 'More']];
  n.innerHTML = tabs.map(function (x) { return '<button data-a="tab" data-v="' + x[0] + '" class="' + (S.tab === x[0] ? 'on' : '') + '"><span class="i">' + x[1] + '</span>' + x[2] + '</button>'; }).join('');
}
function render() { renderTop(); renderNav(); var m = $('#main'); var h = '';
  if (S.screen === 'lobby') h = ({ casino: vCasino, shop: vShop, companion: vCompanion, me: vMe, more: vMore })[S.tab]();
  else h = ({ game: vGame, russian: vRussian, badges: vBadges, stats: vStats, rules: vRulesList, credits: vCredits, egg: vEgg, customize: vCustomize })[S.screen]();
  m.innerHTML = h; }
function go(screen, title) { S.screen = screen; S.title = title || ''; $('#main').scrollTop = 0; render(); }

/* ---------- lobby tabs ---------- */
function vCasino() {
  var broke = P.chips < 50; S.quip = S.quip || pick(QUIPS);
  var h = '<div class="hero"><img src="' + A + 'chippy.png" alt="Chippy"><div class="bubble" id="quip">' + esc(broke ? pick(BROKE) : S.quip) + '</div></div>';
  h += '<div class="row" style="margin-top:8px"><button class="btn gold" data-a="beg">\u{1F97A} Beg</button><button class="btn danger" data-a="russian">\u{1F52B} Russian Roulette</button></div>';
  CAT.forEach(function (c) { h += '<h2>' + c.t + '</h2><div class="grid">' + c.g.map(function (x) { var ic = x[2].img ? '<img src="' + A + x[2].img + '" alt="">' : x[2].txt; var fixed = C.GAMES[x[0]].bet === 'fixed'; return '<button class="tile" data-a="game" data-v="' + x[0] + '"><span class="ic">' + ic + '</span>' + x[1] + (fixed ? '<small>bet 50</small>' : '') + '</button>'; }).join('') + '</div>'; });
  h += '<h2>Specials</h2><div class="grid"><button class="tile" data-a="game" data-v="vs_coinflip"><span class="ic"><img src="' + A + 'coin1.png" alt=""></span>Challenge Coinflip</button><button class="tile" data-a="game" data-v="vs_war"><span class="ic"><img src="' + A + 'badges/1103.png" alt=""></span>Challenge War</button><button class="tile" data-a="highroller"><span class="ic"><img src="' + A + 'badges/13.png" alt=""></span>High Roller<small>50k+</small></button></div>';
  return h;
}
function vShop() {
  var h = '<div class="hero"><img src="' + A + 'chippy.png" alt=""><div class="bubble">Welcome in. Check out all the nice things we got.</div></div><h2>Items</h2><div class="card-panel list">';
  C.ITEMS.forEach(function (it) { var own = C.count(P, it.id); h += '<div class="it"><span class="q">' + ({ i1: '\u{1F4A5}', i2: '\u{1FA99}', i3: '\u{1F955}', i4: '\u{1F95A}' })[it.id] + '</span><div class="t"><b>' + esc(it.name) + ' - ' + fmt(it.price) + ' Chips</b><span>' + esc(it.description) + (own ? ' You own ' + own + '.' : '') + '</span></div>' + (it.wip ? '<button class="btn small" disabled>WIP</button>' : '<button class="btn small success" data-a="buy" data-v="' + it.id + '"' + (P.chips < it.price ? ' disabled' : '') + '>Buy</button>') + '</div>'; });
  h += '</div><p class="muted center">Chips can\'t be bought with money. Chippy is and always will be 100% free.</p>';
  return h;
}
function compHtml(build) { return '<div class="comp">' + C.PARTS.map(function (pt, i) { return '<img src="' + A + 'comp/' + pt + '_' + build[i] + '.png" alt="">'; }).join('') + '</div>'; }
function vCompanion() {
  var c = P.companion; var eggs = C.count(P, 'i4');
  var h = '<div class="card-panel center">' + compHtml(c.build) + '<h3 style="margin:6px 0 2px">' + esc(c.name) + '</h3><div class="muted">Unlocked parts: ' + c.unlocked.reduce(function (a, l) { return a + l.length; }, 0) + ' / ' + C.PART_FILES.reduce(function (a, n) { return a + n; }, 0) + '</div></div>';
  h += '<div class="controls"><button class="btn primary" data-a="customize">Customize</button><button class="btn secondary" data-a="rename">Rename</button><button class="btn gold" data-a="egg"' + (eggs ? '' : ' disabled') + '>\u{1F95A} Crack an Egge (' + eggs + ')</button></div>';
  if (!eggs) h += '<p class="muted center">Buy an Egge in the shop (10.000 Chips) to unlock new accessories.</p>';
  return h;
}
function vMe() {
  var x = C.xpProgress(P); var h = '<div class="card-panel"><div class="row" style="align-items:center"><div style="flex:0 0 auto">' + compHtml(P.companion.build).replace('class="comp"', 'class="comp" style="width:84px"') + '</div><div><div class="big" style="font-size:26px;text-shadow:none">' + fmt(P.chips) + ' Chips</div><div class="muted">Level ' + P.level + ' \u00B7 ' + fmt(P.xp) + ' / ' + fmt(x.req) + ' XP</div><div class="bar"><i style="width:' + (x.frac * 100).toFixed(1) + '%"></i></div></div></div></div>';
  h += '<h2>Your badges (' + P.achievements.length + ')</h2><div class="card-panel">' + (P.achievements.length ? '<div class="badges">' + P.achievements.map(function (b) { return badgeIcon(b); }).join('') + '</div>' : '<span class="muted">No badges yet. Go play something.</span>') + '</div>';
  h += '<div class="controls"><button class="btn secondary" data-a="open" data-v="badges">All badges</button><button class="btn secondary" data-a="open" data-v="stats">Stats</button></div>';
  var inv = ['i1', 'i4'].filter(function (i) { return C.count(P, i); }); h += '<h2>Inventory</h2><div class="card-panel">' + (inv.length ? inv.map(function (i) { return C.count(P, i) + 'x ' + C.ITEMS.filter(function (t) { return t.id === i; })[0].name; }).join('<br>') : '<span class="muted">Empty. Buy using the shop.</span>') + '</div>';
  return h;
}
function vMore() {
  return '<div class="controls"><button class="btn secondary" data-a="open" data-v="rules">\u{1F4D6} Rules</button><button class="btn secondary" data-a="open" data-v="credits">\u2B50 Credits</button><button class="btn danger" data-a="reset">Reset progress</button></div>' +
    '<p class="muted center" style="margin-top:20px">Chippy Mobile \u00B7 prototype v0.1<br>Based on Chippy, the Discord bot by xGraron.<br>Remember, the house always wins.</p>';
}
function vBadges() {
  var h = '<p class="muted">Badges with a \u2753 are badges you haven\'t earned yet. There are also a few secret badges that only show up once earned.</p><h2>Public badges</h2><div class="card-panel list">';
  C.PUBLIC_BADGES.forEach(function (b) { var has = P.achievements.indexOf(String(b)) >= 0; h += '<div class="it' + (has ? '' : ' locked') + '">' + (has ? badgeIcon(b) : '<span class="q">\u2753</span>') + '<div class="t"><b>' + esc(C.BADGES[b][0]) + '</b><span>' + esc(C.BADGES[b][1]) + '</span></div></div>'; });
  var sec = C.SECRET_BADGES.filter(function (b) { return P.achievements.indexOf(String(b)) >= 0; });
  h += '</div><h2>Secret badges (' + sec.length + '/' + C.SECRET_BADGES.length + ')</h2><div class="card-panel list">' + (sec.length ? sec.map(function (b) { return '<div class="it">' + badgeIcon(b) + '<div class="t"><b>' + esc(C.BADGES[b][0]) + '</b><span>' + esc(C.BADGES[b][1]) + '</span></div></div>'; }).join('') : '<span class="muted">None yet. They\'re secret for a reason.</span>') + '</div>';
  return h;
}
function vStats() {
  var keys = Object.keys(P.games).sort(function (a, b) { return a - b; });
  if (!keys.length) return '<div class="card-panel muted">No games played yet.</div>';
  return '<div class="card-panel list">' + keys.map(function (k) { var s = P.games[k]; return '<div class="it"><div class="t"><b>' + esc(C.GAME_NAMES[k] || 'Game') + '</b><span>' + s.won + '/' + s.played + ' games played were won \u00B7 won a total of ' + fmt(s.earned) + ' Chips</span></div></div>'; }).join('') + '</div>';
}
function vRulesList() {
  var keys = Object.keys(NAMES).concat(['russian', 'highroller']); var nm = function (k) { return NAMES[k] || (k === 'russian' ? 'Russian Roulette' : 'High Roller'); };
  return '<p class="muted">Maximum bet for each game is 1.000 Chips! If you close the app in the middle of a round, the house keeps your bet.</p>' + keys.map(function (k) { return '<div class="card-panel"><b>' + esc(nm(k)) + '</b><div class="rules muted" style="margin-top:4px">' + esc(RULES[k]) + '</div></div>'; }).join('');
}
var LINKS = [
  ['https://github.com/xGraron', 'xGraron on GitHub', 'Profile of Gran, the creator of Chippy'],
  ['https://github.com/xGraron/chippy', 'Chippy (Discord bot)', 'The source code this game is based on'],
  ['https://xgraron.github.io/chippy_site/', 'Chippy website', 'Games, rules & assets'],
  ['https://discord.gg/3Tfh4rY4dX', 'Chippy on Discord: The House', 'More news on Discord'],
  ['https://github.com/xGraron/chippy_site', 'Chippy website source', 'Art & animations used in this app'],
  ['https://github.com/xGraron/mobile', 'Chippy, but on phone', "xGraron's own mobile mockup (card art used here)"],
  ['https://github.com/xGraron/simulation', 'Chippy balancing simulation', 'Simulates games to balance Chippy'],
  ['https://xgraron.github.io/darts/', 'Darts score tracker', 'Simple website to keep track of scores in darts'],
  ['https://github.com/xGraron/chartthing', 'chartthing', 'Creates a chart from an array of numbers']
];
function vCredits() {
  var h = '<div class="hero"><img src="' + A + 'chippy.png" alt=""><div class="bubble">Yes, I have a dad. No, you can\'t borrow chips from him.</div></div>';
  h += '<div class="card-panel" style="margin-top:10px"><b>Chippy was created by xGraron (Gran)</b><p class="muted" style="margin:6px 0 0">Every game, rule, badge, payout and piece of art in this app comes from Chippy, the Discord gambling bot by xGraron. This app is an unofficial mobile prototype of his work.</p></div>';
  h += '<h2>Links</h2><div class="card-panel">' + LINKS.map(function (l) { return '<a class="link" href="' + l[0] + '" data-a="link" data-v="' + l[0] + '">\u{1F517}<div>' + esc(l[1]) + '<span>' + esc(l[2]) + ' \u00B7 ' + esc(l[0].replace('https://', '')) + '</span></div></a>'; }).join('') + '</div>';
  h += '<h2>Chippy contributors</h2><div class="card-panel muted">Gran / xGraron (Developer)<br>Ryzah (Bughunting, Financing, Advertising)<br>Via & Nia (Playtesting)<br>Josephi, Crabs, Stefanescu & the Community &lt;3 (Ideas, Encouragement)</div>';
  h += '<h2>License</h2><div class="card-panel muted">Chippy\'s code is published under the ISC license (as declared in its package.json; the repo has no separate LICENSE file). Its README says Chippy is 100% open-source and invites you to clone it and make your own version, credit appreciated. Chips are not real money and can\'t be bought.</div>';
  h += '<h2>This prototype</h2><div class="card-panel muted">Mobile port: single-player, offline. Discord-only features (multiplayer tables, leaderboard, referrals, timeouts) are left out or played against Chippy.</div>';
  return h;
}

/* ---------- game screen ---------- */
function openGame(key, opts) {
  S.g = null; S.gameKey = key; S.stage = 'setup'; S.opt = S.opt || {}; S.hr = opts && opts.hr || null; S.result = null; S.say = null;
  if (!S.opt.field) S.opt.field = 'red'; if (!S.opt.horse) S.opt.horse = 'red'; if (!S.opt.number) S.opt.number = 50;
  go('game', NAMES[key] || C.GAMES[key].name);
  if (S.hr) startRound();
}
function curBet() { var D = C.GAMES[S.gameKey]; if (S.hr) return S.hr.bet; if (D.bet === 'fixed') return C.FIXED_BET; return S.lastBet; }
function clampBet(b) { var mx = Math.min(C.MAX_BET, P.chips); if (mx < 1) return 1; return Math.max(1, Math.min(mx, Math.floor(b) || 1)); }
function vGame() {
  var D = C.GAMES[S.gameKey], g = S.g, v = g ? C.gameView(g) : {}; var h = '<div class="table" id="table">';
  if (!g) h += setupTable(D); else h += tableHtml(D, g, v);
  h += '</div>';
  var say = S.say || (g ? '' : (P.chips < curBet() ? pick(BROKE) : ({ fixed: 'Fixed bet: 50 Chips. Ready when you are.', choose: 'Place your bet. Max 1.000.' })[D.bet]));
  if (S.hr) say = say || 'High roller! ' + fmt(S.hr.bet) + ' Chips on the line.';
  if (say) h += '<div class="say"><img src="' + A + 'chippy.png" alt=""><div class="bubble" id="say">' + esc(say) + '</div></div>';
  h += '<div class="controls" id="controls">' + controlsHtml(D, g, v) + '</div>';
  return h;
}
function setupTable(D) {
  var k = S.gameKey;
  if (k === 'roulette') return '<img class="anim" src="' + A + 'anim/loading.webp" alt=""><div class="hint">Bet on a field and spin</div>';
  if (k === 'horse') return '<img class="anim" src="' + A + 'anim/horses.webp" alt=""><div class="hint">The horses are getting into starting position</div>';
  if (k === 'slots') return '<div class="reels">' + [0, 2, 4].map(function (i) { return '<div><img src="' + A + 'slots/slots_static_' + (i + 1) + '.png" alt=""></div>'; }).join('') + '</div><div class="hint">Let\'s go gambling!</div>';
  if (k === 'coinflip' || k === 'vs_coinflip') return '<img class="anim" src="' + A + 'anim/coins.webp" alt=""><div class="hint">' + (k === 'vs_coinflip' ? 'Chippy gets to call it' : 'Which side will it land on?') + '</div>';
  if (k === 'luckyseven') return '<img class="anim" src="' + A + 'anim/luckyseven.webp" alt=""><div class="hint">Spin the lucky wheel!</div>';
  if (k === 'diceroll') return '<img class="anim" src="' + A + 'dice_6.png" alt="" style="width:110px;height:110px"><div class="hint">Even, Odd, Anything?</div>';
  if (k === 'number') return '<div class="big">' + S.opt.number + '</div><div class="hint">Pick your lucky number</div>';
  if (k === 'crash') return '<div class="big">x?.?</div><div class="hint">Samir, you are breaking the mult!</div>';
  if (k === 'limbo') return '<div class="big">x1.0</div><div class="hint">Sir, get down</div>';
  return '<div class="cards">' + backImg() + backImg() + '</div><div class="hint">' + esc(({ highorlow: 'Which one will it be?', blackjack: 'A casino classic!', baccarat: 'Lucky number, 9?!', war: 'Fight the casino!', rage: 'Calm down man', cardrush: "Can't stop now!", regular: "Casino Hold'em", royal: 'Your majesty', threecard: 'Three cards, one chance', pinapple: 'That weird thing with the pineapple', vs_war: 'Fight Chippy!' })[k] || '') + '</div>';
}
function tableHtml(D, g, v) {
  var h = '', reveal = S.stage !== 'anim';
  if (v.rows) v.rows.forEach(function (r) { var n = r.cards.length + (r.hidden || 0); h += '<div><div class="lab">' + esc(r.label) + (r.points != null ? '<span class="pts">' + r.points + '</span>' : '') + '</div><div class="cards' + (n > 4 ? ' many' : '') + '">' + r.cards.map(cardImg).join('') + new Array((r.hidden || 0) + 1).join(backImg()) + '</div></div>'; });
  if (v.roulette) h += reveal ? '<div class="rnum ' + v.roulette.type + '">' + v.roulette.n + '</div><div class="hint">You bet on ' + esc(fieldName(g.opt.field)) + '</div>' : '<img class="anim" src="' + A + 'anim/loading.webp" alt=""><div class="hint">The wheel is spinning...</div>';
  if (v.horse != null) h += reveal ? '<img class="anim" src="' + A + 'h_winner_' + (v.horse + 1) + '.png" alt=""><div class="hint">You bet on ' + esc(horseName(g.opt.horse)) + '</div>' : '<img class="anim" src="' + A + 'anim/horses.webp" alt=""><div class="hint">The race is on!</div>';
  if (v.slots) h += '<div class="reels" id="reels">' + v.slots.map(function (s) { return '<div><img src="' + A + 'slots/slots_static_' + (s + 1) + '.png" alt=""></div>'; }).join('') + '</div>';
  if (S.gameKey === 'coinflip' || S.gameKey === 'vs_coinflip') h += (reveal && v.coin != null) ? '<img class="anim" src="' + A + 'coin' + v.coin + '.png" alt=""><div class="hint">' + (v.coin ? 'Tails' : 'Heads') + '</div>' : '<img class="anim" src="' + A + 'anim/coins.webp" alt=""><div class="hint">' + (v.coin == null ? 'Which side will it land on?' : 'Flipping...') + '</div>';
  if (S.gameKey === 'diceroll') h += '<img class="anim" id="dice" src="' + A + 'dice_' + (reveal && v.dice ? v.dice : 6) + '.png" alt="" style="width:110px;height:110px"><div class="hint">' + esc(v.dice && reveal ? 'The dice shows ' + v.dice : v.hint) + '</div>';
  if (v.lucky) h += reveal ? '<div class="big" style="font-size:72px">' + v.lucky + '</div><div class="hint">The wheel landed on ' + v.lucky + '</div>' : '<img class="anim" src="' + A + 'anim/luckyseven.webp" alt=""><div class="hint">The wheel is spinning</div>';
  if (v.big) h += '<div class="big">' + esc(v.big) + '</div>';
  if (v.hint && S.gameKey !== 'diceroll') h += '<div class="hint">' + esc(v.hint) + '</div>';
  return h;
}
function fieldName(v) { return C.ROULETTE_FIELDS.filter(function (f) { return f.value === v; })[0].name; }
function horseName(v) { return C.HORSES.filter(function (f) { return f.value === v; })[0].name; }
function controlsHtml(D, g, v) {
  if (S.stage === 'anim') return '<button class="btn" disabled>...</button>';
  if (g && g.phase === 'done') return resultHtml(g.result);
  if (g) { var acts = C.gameActions(g); var dice = S.gameKey === 'diceroll';
    return '<div class="actions' + (dice ? ' dice' : '') + '">' + acts.map(function (a) { var inner = a.card ? '<img src="' + A + 'cards/' + a.card + '.png" alt="">' + esc(a.label) : (a.dice ? '<img src="' + A + 'dice_' + a.dice + '.png" alt="' + a.dice + '">' : esc(a.label)); return '<button class="btn ' + (a.style || '') + (a.card ? ' cardbtn' : '') + '" data-a="act" data-v="' + a.id + '"' + (a.disabled ? ' disabled' : '') + '>' + inner + '</button>'; }).join('') + '</div>'; }
  // setup
  var h = '', bet = curBet();
  if (D.bet === 'choose' && !S.hr) { S.lastBet = clampBet(S.lastBet);
    h += '<div class="betbox"><div class="betline"><button class="btn round secondary" data-a="bet" data-v="-">\u2212</button><div class="betval" id="betval">' + fmt(S.lastBet) + '<small>your bet</small></div><button class="btn round secondary" data-a="bet" data-v="+">+</button></div><div class="quick">' + [10, 50, 100, 500].map(function (q) { return '<button class="btn small secondary" data-a="bet" data-v="=' + q + '">' + q + '</button>'; }).join('') + '<button class="btn small secondary" data-a="bet" data-v="max">Max</button></div>';
    if (S.gameKey === 'roulette') h += '<div class="opts">' + C.ROULETTE_FIELDS.map(function (f) { return '<button class="opt' + (S.opt.field === f.value ? ' on' : '') + '" data-a="opt" data-k="field" data-v="' + f.value + '">' + f.name + '</button>'; }).join('') + '</div>';
    if (S.gameKey === 'horse') h += '<div class="opts horses">' + C.HORSES.map(function (f) { return '<button class="opt' + (S.opt.horse === f.value ? ' on' : '') + '" data-a="opt" data-k="horse" data-v="' + f.value + '"><span class="sw" style="background:' + f.color + '"></span>' + f.name + '</button>'; }).join('') + '</div>';
    if (S.gameKey === 'number') h += '<div class="betline" style="margin-top:8px"><button class="btn round secondary" data-a="num" data-v="-10">\u00AB</button><button class="btn round secondary" data-a="num" data-v="-1">\u2212</button><div class="betval">' + S.opt.number + '<small>lucky number</small></div><button class="btn round secondary" data-a="num" data-v="1">+</button><button class="btn round secondary" data-a="num" data-v="10">\u00BB</button></div>';
    h += '</div>'; }
  var can = P.chips >= (D.bet === 'fixed' ? C.FIXED_BET : 1);
  h += '<div class="row"><button class="btn secondary" style="flex:0 0 56px" data-a="rules" aria-label="Rules">?</button><button class="btn success" data-a="start"' + (can ? '' : ' disabled') + '>' + (({ roulette: 'Spin', slots: 'Spin', luckyseven: 'Spin', horse: 'Start race', coinflip: 'Flip', vs_coinflip: 'Challenge', vs_war: 'Challenge', diceroll: 'Roll', crash: 'Start', limbo: 'Start', number: 'Play' })[S.gameKey] || 'Deal') + (D.bet === 'fixed' ? ' (50)' : '') + '</button></div>';
  if (!can) h += '<button class="btn gold" data-a="beg">\u{1F97A} Beg for chips</button>';
  return h;
}
function resultHtml(r) {
  var cls = r.won ? 'win' : (r.push ? 'push' : 'lose'); var net = r.net;
  var again = S.hr ? '' : '<button class="btn success" data-a="again">Again' + (C.GAMES[S.gameKey].bet === 'fixed' ? ' (50)' : ' (' + fmt(Math.min(S.lastBet, Math.max(1, Math.min(C.MAX_BET, P.chips)))) + ')') + '</button>';
  return '<div class="result ' + cls + '" id="result"><h3>' + esc(r.title) + '</h3><div class="net">' + (net > 0 ? '+' : net < 0 ? '\u2212' : '\u00B1') + fmt(Math.abs(net)) + '</div><div>' + esc(r.text) + '</div>' + (r.footer ? '<div class="foot">' + esc(r.footer) + '</div>' : '') + '</div><div class="row">' + again + '<button class="btn secondary" data-a="lobby">Lobby</button></div>';
}
var ANIM_MS = { roulette: 2600, horse: 3000, slots: 2200, coinflip: 1600, vs_coinflip: 1600, luckyseven: 2600, diceroll: 900 };
function startRound() {
  var D = C.GAMES[S.gameKey]; var bet = curBet();
  var opt = { field: S.opt.field, horse: S.opt.horse, number: S.opt.number, highroller: !!S.hr };
  var before = P.chips; var r = C.startGame(P, S.gameKey, bet, opt, rng, now());
  if (r.error) { toast(r.error, null, true); var t = $('#table'); if (t) { t.classList.remove('shake'); void t.offsetWidth; t.classList.add('shake'); } return false; }
  S.g = r.game; S.say = null; S.shownChips = before - bet; save(); vib(15);
  if (S.g.phase === 'done') { var ms = ANIM_MS[S.gameKey]; if (ms) { animate(ms); return true; } }
  afterAct(); return true;
}
function animate(ms) { S.stage = 'anim'; S.busy = true; render();
  if (S.gameKey === 'slots') spinReels(ms); if (S.gameKey === 'diceroll') rollDice(ms);
  setTimeout(function () { S.busy = false; S.stage = 'play'; afterAct(); }, ms); }
function spinReels(ms) { var reels = document.querySelectorAll('#reels img'); var line = C.gameView(S.g).slots; var t0 = now(); var id = setInterval(function () { var el = now() - t0; for (var i = 0; i < reels.length; i++) { var stopAt = ms * (0.5 + i * 0.22); if (el < stopAt) reels[i].src = A + 'slots/slots_static_' + (Math.floor(Math.random() * 6) + 1) + '.png'; else reels[i].src = A + 'slots/slots_static_' + (line[i] + 1) + '.png'; } if (el > ms) clearInterval(id); }, 80); }
function rollDice(ms) { var d = document.getElementById('dice'); var t0 = now(); var id = setInterval(function () { if (!d || now() - t0 > ms) return clearInterval(id); d.src = A + 'dice_' + (Math.floor(Math.random() * 6) + 1) + '.png'; }, 90); }
function afterAct() {
  var g = S.g; if (g && g.phase === 'done') { S.stage = 'done'; setChips(); var r = g.result; S.say = r.footer ? null : (r.won ? pick(WIN) : r.push ? 'Lucky...' : pick(LOSE)); if (r.won) vib(40); badgeToasts(g.newBadges); S.hr = null; }
  else S.stage = 'play';
  save(); render();
}
function doAct(id) {
  var g = S.g; if (!g || S.busy) return; var key = S.gameKey;
  var err = C.act(g, id); if (err) { toast(err, null, true); return; }
  vib(10);
  if (g.phase === 'done' && (key === 'diceroll' || key === 'coinflip')) return animate(ANIM_MS[key]);
  if (g.phase !== 'done') { S.shownChips = P.chips; save(); }
  afterAct();
}

/* ---------- russian roulette ---------- */
function vRussian() {
  var st = S.rr || 'intro'; var h = '<div class="table">';
  if (st === 'intro') h += '<img class="anim" src="' + A + 'anim/cylinder_spin.webp" alt="" style="width:128px;height:128px"><div class="hint">A round of Russian Roulette. Win big or lose it all...</div><div class="hint">If you lose, you lose all your money, XP, level, items & companion! If you win, you get 500 Chips.</div>';
  if (st === 'spin') h += '<img class="anim" src="' + A + 'anim/cylinder_spin.webp" alt="" style="width:128px;height:128px"><div class="hint">*click*...</div>';
  if (st === 'blank') h += '<img class="anim" src="' + A + 'blank.png" alt=""><div class="big" style="font-size:24px">Well well well...</div><div class="hint">Your blank saved you!</div>';
  if (st === 'dead') h += '<img class="anim" src="' + A + 'dead.png" alt=""><div class="big" style="font-size:22px">Truth is, the game was rigged from the start.</div><div class="hint">Your progress has been reset</div>';
  if (st === 'won') h += '<div class="big">+500</div><div class="big" style="font-size:24px">Lucky bastard.</div><div class="hint">You made it! Here, have your reward.</div>';
  if (st === 'coward') h += '<div class="big" style="font-size:28px">Coward.</div><div class="hint">Probably the right choice...</div>';
  h += '</div><div class="say"><img src="' + A + 'chippy.png" alt=""><div class="bubble">' + esc(({ intro: 'Do it, coward.' + (C.count(P, 'i1') ? ' (You have a Blank Round.)' : ''), spin: 'No take-backs.', blank: 'Cheater. I respect it.', dead: 'Welp. New player, who dis?', won: 'Ugh. Fine. Take it.', coward: 'Bawk bawk.' })[st]) + '</div></div><div class="controls">';
  if (st === 'intro') h += '<div class="row"><button class="btn secondary" data-a="rrno">Chicken out</button><button class="btn danger" data-a="rryes">Pull the trigger</button></div>';
  else if (st !== 'spin') h += '<div class="row"><button class="btn danger" data-a="russian">Again</button><button class="btn secondary" data-a="lobby">Lobby</button></div>';
  return h + '</div>';
}
function pullTrigger() {
  if (S.busy) return; var r = C.russian(P, rng, now()); if (r.error) return toast(r.error, null, true);
  P = r.profile; save(); S.rr = 'spin'; S.busy = true; render(); vib(20);
  setTimeout(function () { S.busy = false; S.rr = r.outcome; setChips(); if (r.outcome === 'dead') vib(300); badgeToasts(r.newBadges); render(); }, 3000);
}

/* ---------- companion extras ---------- */
function vCustomize() {
  var c = P.companion; S.draft = S.draft || c.build.slice();
  return '<div class="card-panel">' + compHtml(S.draft) + '</div><div class="card-panel">' + C.PARTS.map(function (pt, i) { var u = c.unlocked[i].slice().sort(function (a, b) { return a - b; }); return '<div class="partrow"><button class="btn round secondary" data-a="part" data-k="' + i + '" data-v="-1"' + (u.length < 2 ? ' disabled' : '') + '>\u2039</button><div class="nm">' + pt + ' <span class="muted">' + (u.indexOf(S.draft[i]) + 1) + '/' + u.length + '</span></div><button class="btn round secondary" data-a="part" data-k="' + i + '" data-v="1"' + (u.length < 2 ? ' disabled' : '') + '>\u203A</button></div>'; }).join('') + '</div><div class="row"><button class="btn secondary" data-a="tabgo" data-v="companion">Cancel</button><button class="btn success" data-a="savecomp">\u{1F4BE} Save</button></div>';
}
function vEgg() {
  var e = S.egg; var h = '<div class="table">';
  if (e.stage === 'anim') h += '<img class="anim" src="' + A + 'anim/eggs_' + e.res.anim + '.webp" alt="" style="width:200px;height:200px"><div class="hint">Crackin\' an egge...</div>';
  else h += '<img class="anim" src="' + A + 'comp/' + C.PARTS[e.res.type] + '_' + e.res.part + '.png" alt="" style="background:#0003;border-radius:20px"><div class="big" style="font-size:24px">' + (e.res.isNew ? 'Unlocked something new!' : 'You already have this..') + '</div><div class="hint">' + (e.res.isNew ? 'It has been added to your ' + C.PARTS[e.res.type] + ' collection.' : 'Really sucks man... Better luck next time <3') + '</div>';
  h += '</div><div class="controls" style="margin-top:12px">' + (e.stage === 'anim' ? '<button class="btn" disabled>...</button>' : '<div class="row"><button class="btn secondary" data-a="tabgo" data-v="companion">Done</button>' + (e.res.isNew ? '<button class="btn primary" data-a="customize">Customize</button>' : '') + '</div>') + '</div>';
  return h;
}

/* ---------- modal ---------- */
function modal(html) { var m = $('#modal'); m.innerHTML = '<div class="sheet">' + html + '</div>'; m.classList.remove('hidden'); }
function closeModal() { var m = $('#modal'); if (m.classList.contains('hidden')) return false; m.classList.add('hidden'); m.innerHTML = ''; return true; }
function confirmBox(title, text, okLabel, cb) { S.confirmCb = cb; modal('<h3>' + esc(title) + '</h3><p class="muted">' + esc(text) + '</p><div class="row"><button class="btn secondary" data-a="mclose">Cancel</button><button class="btn danger" data-a="mok">' + esc(okLabel) + '</button></div>'); }

/* ---------- navigation ---------- */
function inRound() { return S.screen === 'game' && S.g && S.g.phase !== 'done'; }
function back() {
  if (closeModal()) return true;
  if (S.busy) return true;
  if (inRound()) { confirmBox('Leave the table?', 'The round is still running. If you leave now, the house keeps your bet.', 'Leave', function () { C.forfeit(P); S.g = null; save(); setChips(); toLobby(); }); return true; }
  if (S.screen === 'customize' || S.screen === 'egg') { S.draft = null; S.tab = 'companion'; toLobby(); return true; }
  if (['badges', 'stats'].indexOf(S.screen) >= 0) { S.tab = 'me'; toLobby(); return true; }
  if (['rules', 'credits'].indexOf(S.screen) >= 0) { S.tab = 'more'; toLobby(); return true; }
  if (S.screen !== 'lobby') { toLobby(); return true; }
  if (S.tab !== 'casino') { S.tab = 'casino'; render(); return true; }
  return false;
}
function toLobby() { S.g = null; S.hr = null; S.rr = null; S.stage = null; setChips(); go('lobby'); }
window.__back = back;
window.__onPause = function () { save(); };
window.__onResume = function () { setChips(); };

/* ---------- input ---------- */
document.addEventListener('click', function (ev) {
  var el = ev.target.closest('[data-a]'); if (!el || el.disabled) return; var a = el.getAttribute('data-a'), v = el.getAttribute('data-v');
  if (a === 'link') { ev.preventDefault(); openUrl(v); return; }
  if (S.busy && ['mclose'].indexOf(a) < 0) return;
  switch (a) {
    case 'tab': S.tab = v; S.quip = null; render(); $('#main').scrollTop = 0; break;
    case 'tabgo': S.tab = v; S.draft = null; toLobby(); break;
    case 'back': back(); break;
    case 'lobby': toLobby(); break;
    case 'game': openGame(v); break;
    case 'bet': { var mx = Math.min(C.MAX_BET, P.chips); var b = S.lastBet; var step = b < 100 ? 10 : (b < 500 ? 50 : 100);
      if (v === '+') b = b < 10 ? b + 1 : b + step; else if (v === '-') b = b <= 10 ? b - 1 : b - step; else if (v === 'max') b = mx; else b = Number(v.slice(1));
      S.lastBet = clampBet(b); var bv = $('#betval'); if (bv) bv.innerHTML = fmt(S.lastBet) + '<small>your bet</small>'; break; }
    case 'opt': S.opt[el.getAttribute('data-k')] = v; render(); break;
    case 'num': S.opt.number = Math.max(1, Math.min(99, S.opt.number + Number(v))); render(); break;
    case 'start': startRound(); break;
    case 'again': S.g = null; S.stage = 'setup'; S.say = null; if (!startRound()) render(); break;
    case 'act': doAct(v); break;
    case 'rules': modal('<h3>' + esc(NAMES[S.gameKey] || '') + '</h3><div class="rules">' + esc(RULES[S.gameKey] || '') + '</div><div class="spacer"></div><button class="btn secondary" style="width:100%" data-a="mclose">Got it</button>'); break;
    case 'mclose': closeModal(); break;
    case 'mok': { var cb = S.confirmCb; S.confirmCb = null; closeModal(); if (cb) cb(); break; }
    case 'beg': { var r = C.beg(P, rng, now()); if (r.error) { toast(r.error + ' (' + Math.ceil(r.wait / 1000) + 's)', null, true); break; } save(); setChips(); toast((r.lucky ? 'A generous stranger! ' : 'Brokey... ') + 'You begged for ' + r.amount + ' Chips', A + 'chippy.png'); badgeToasts(r.newBadges); vib(15); if (S.screen === 'lobby') { S.quip = r.lucky ? 'Wow. Someone actually felt sorry for you.' : 'Pathetic. I love it.'; render(); } else render(); break; }
    case 'russian': if (P.active) { toast('You are already playing a game!', null, true); break; } S.rr = 'intro'; go('russian', 'Russian Roulette'); break;
    case 'rryes': pullTrigger(); break;
    case 'rrno': S.rr = 'coward'; render(); break;
    case 'highroller': modal('<h3>High Roller</h3><div class="rules muted">' + esc(RULES.highroller) + '</div><p>You have <b>' + fmt(P.chips) + '</b> Chips.</p><div class="row"><button class="btn secondary" data-a="hr" data-v="cheapo"' + (P.chips < C.HIGHROLLER_MIN ? ' disabled' : '') + '>Cheapo (10%)</button><button class="btn danger" data-a="hr" data-v="allin"' + (P.chips < C.HIGHROLLER_MIN ? ' disabled' : '') + '>All in</button></div>' + (P.chips < C.HIGHROLLER_MIN ? '<p class="muted center">You need to have at least 50k, brokie.</p>' : '') + '<button class="btn secondary" style="width:100%" data-a="mclose">Close</button>'); break;
    case 'hr': { closeModal(); var h = C.highroller(P, v, rng); if (h.error) { toast(h.error, null, true); break; } openGame(h.key, { hr: { bet: h.bet } }); break; }
    case 'buy': { var it = C.ITEMS.filter(function (x) { return x.id === v; })[0]; confirmBox('Buy ' + it.name + '?', 'This costs ' + fmt(it.price) + ' Chips.', 'Buy', function () { var r = C.buy(P, v); if (r.error) return toast(r.error, null, true); save(); setChips(); toast('Bought ' + r.item.name + '. Thank you and come again.'); badgeToasts(r.newBadges); render(); }); break; }
    case 'customize': S.draft = P.companion.build.slice(); go('customize', 'Customize'); break;
    case 'part': { var i = Number(el.getAttribute('data-k')); var u = P.companion.unlocked[i].slice().sort(function (a, b) { return a - b; }); var j = u.indexOf(S.draft[i]); j = (j + Number(v) + u.length) % u.length; S.draft[i] = u[j]; render(); break; }
    case 'savecomp': P.companion.build = S.draft.slice(); S.draft = null; save(); toast('Saved successfully.'); S.tab = 'companion'; toLobby(); break;
    case 'rename': modal('<h3>Rename your companion</h3><input id="nm" maxlength="24" value="' + esc(P.companion.name) + '" style="width:100%;font-size:18px;padding:12px;border-radius:10px;border:0;margin:6px 0 12px;user-select:text;-webkit-user-select:text"><div class="row"><button class="btn secondary" data-a="mclose">Cancel</button><button class="btn success" data-a="dorename">Save</button></div>'); setTimeout(function () { var n = $('#nm'); if (n) n.focus(); }, 50); break;
    case 'dorename': { var nm = ($('#nm').value || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 24); if (!nm) { toast('A name, please.', null, true); break; } P.companion.name = nm; save(); closeModal(); toast('Successfully renamed your companion'); render(); break; }
    case 'egg': { var r2 = C.crackEgg(P, rng); if (r2.error) { toast(r2.error, null, true); break; } save(); S.egg = { stage: 'anim', res: r2 }; S.busy = true; go('egg', "Crackin' an egge"); setTimeout(function () { S.busy = false; S.egg.stage = 'done'; render(); vib(30); }, 5000); break; }
    case 'open': go(v, ({ badges: 'Your badges', stats: 'Your stats', rules: 'Rules', credits: 'Credits' })[v]); break;
    case 'reset': confirmBox('ATTENTION', 'THIS IS IRREVERSIBLE. This will delete your entire progress: chips, level, badges, items and companion.', 'RESET PROGRESS', function () { P = C.reset(P, now()); save(); setChips(); toast('Your progress has been reset.'); badgeToasts(['16']); S.tab = 'casino'; toLobby(); }); break;
  }
});
document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
document.addEventListener('visibilitychange', function () { if (document.hidden) save(); });
window.addEventListener('error', function (e) { window.__errors = (window.__errors || []).concat([String(e.message)]); });
window.__game = { get P() { return P; }, set P(v) { P = v; }, S: S, C: C, render: render, save: save, back: back, toLobby: toLobby };
render();
})();
