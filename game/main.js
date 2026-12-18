// main.js — rendering, mouse + keyboard input, and the duel's presentation.
// Rules live in engine.js; this file only shows state and forwards intent.

import { byId, SUITS, TIDES, LANES } from './cards.js';
import { newGame, startDuel, playCreature, playSpell, endTurn, canPlay, planBoss } from './engine.js';
import { initFx, burst, confettiRain, floatText, sfx } from './fx.js';

const $ = (id) => document.getElementById(id);
let state = newGame((Math.random() * 1e9) | 0);
let selectedUid = null;
let busy = false;

const BOSS_SVG = `<svg viewBox="0 0 100 100"><circle cx="50" cy="46" r="34" fill="#f472b6"/><circle cx="50" cy="46" r="34" fill="none" stroke="#9f1239" stroke-width="3"/>
<path d="M22 70 q-8 18 4 24 M38 78 q-4 16 6 20 M62 78 q4 16-6 20 M78 70 q8 18-4 24" stroke="#db2777" stroke-width="9" fill="none" stroke-linecap="round"/>
<circle cx="38" cy="42" r="6" fill="#fff"/><circle cx="62" cy="42" r="6" fill="#fff"/><circle cx="38" cy="43" r="3" fill="#173a3a"/><circle cx="62" cy="43" r="3" fill="#173a3a"/>
<path d="M40 60 q10 7 20 0" stroke="#9f1239" stroke-width="3.5" fill="none" stroke-linecap="round"/>
<path d="M30 22 l20-14 20 14-6 8H36z" fill="#f59e0b" stroke="#b45309" stroke-width="2.5"/><circle cx="50" cy="16" r="6" fill="#fde68a" stroke="#b45309" stroke-width="2"/>
<circle cx="28" cy="54" r="5" fill="#fbcfe8"/><circle cx="72" cy="54" r="5" fill="#fbcfe8"/></svg>`;
const PLAYER_SVG = `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="36" fill="#fde68a"/><circle cx="50" cy="50" r="36" fill="none" stroke="#0f766e" stroke-width="4"/>
<rect x="22" y="36" width="56" height="22" rx="11" fill="#0ea5e9" stroke="#075985" stroke-width="3"/>
<circle cx="39" cy="47" r="4.5" fill="#173a3a"/><circle cx="61" cy="47" r="4.5" fill="#173a3a"/>
<path d="M40 70 q10 8 20 0" stroke="#b45309" stroke-width="3.5" fill="none" stroke-linecap="round"/>
<path d="M50 14 v-8 M50 6 h14" stroke="#e11d48" stroke-width="5" stroke-linecap="round"/>
<circle cx="28" cy="64" r="5" fill="#fda4af"/><circle cx="72" cy="64" r="5" fill="#fda4af"/>
<path d="M18 84 q32 12 64 0" stroke="#0d9488" stroke-width="7" fill="none" stroke-linecap="round"/></svg>`;

function cardHTML(def, { cls = '', hp = null, extra = '' } = {}) {
  const suit = SUITS[def.suit];
  const tide = def.kind === 'creature'
    ? `<div class="tide" style="background:${suit.soft};color:${suit.deep}">${TIDES[def.tide].glyph} ${TIDES[def.tide].label.replace('Tide pushes ', 'push ')}</div>`
    : `<div class="tide" style="background:${suit.soft};color:${suit.deep}">${suit.glyph} ${suit.name} spell</div>`;
  const stats = def.kind === 'creature'
    ? `<div class="stats"><span class="atk">⚔ ${def.atk}</span><span class="hp${hp !== null && hp < def.hp ? ' hurt' : ''}">♥ ${hp ?? def.hp}</span></div>`
    : `<div class="stats"><span style="color:${suit.deep}">✦ cast</span><span>${suit.glyph}</span></div>`;
  return `<div class="card ${cls}" ${extra} style="border-color:${suit.color}">
    <div class="cost">${def.cost}</div>
    <div class="suit-badge" style="background:${suit.color}">${suit.glyph}</div>
    <div class="art" style="background:linear-gradient(160deg, ${suit.soft}, ${suit.color})">
      <span class="glyph">${suit.glyph}</span><span class="creature">${def.art}</span>
    </div>
    <div class="name">${def.name}</div>${tide}
    ${cls.includes('hand-card') ? `<div class="text">${def.text}</div>` : ''}
    ${stats}</div>`;
}

function slotHTML(side, lane) {
  const c = state[side].board[lane];
  const targetable = side === 'player' && selectedUid !== null && !c && state.phase === 'play';
  if (!c) {
    return `<div class="slot${targetable ? ' targetable' : ''}" data-side="${side}" data-lane="${lane}">
      <div class="slot-ghost">${side === 'player' ? '＋' : '≈'}<small>${LANES[lane]}${targetable ? ' · play here' : ''}</small></div></div>`;
  }
  const def = byId[c.cardId];
  return `<div class="slot" data-side="${side}" data-lane="${lane}">
    ${cardHTML(def, { cls: `board-card ${side}-side`, hp: c.hp, extra: `data-uid="${c.uid}"` })}</div>`;
}

function render() {
  $('boss-board').innerHTML = [0, 1, 2].map((l) => slotHTML('boss', l)).join('');
  $('player-board').innerHTML = [0, 1, 2].map((l) => slotHTML('player', l)).join('');

  const intentUids = new Set(state.intent.map((s) => s.uid));
  $('boss-hand').innerHTML = state.boss.hand.map((c) =>
    cardHTML(byId[c.cardId], { cls: `mini-card${intentUids.has(c.uid) ? ' telegraphed' : ''}` })).join('')
    || '<div class="hand-label">her hand is empty — the tide is yours</div>';

  $('hand').innerHTML = state.player.hand.map((c) => {
    const def = byId[c.cardId];
    const afford = canPlay(state, c.uid);
    return cardHTML(def, {
      cls: `hand-card${selectedUid === c.uid ? ' selected' : ''}${afford ? '' : ' unaffordable'}`,
      extra: `data-hand-uid="${c.uid}"`,
    });
  }).join('') || '<div class="hand-label">no cards — end the turn to draw</div>';

  const p = state.player, b = state.boss;
  $('boss-hp-fill').style.width = `${Math.max(0, (b.hp / b.maxHp) * 100)}%`;
  $('boss-hp-text').textContent = `♥ ${Math.max(0, b.hp)} / ${b.maxHp}`;
  $('player-hp-fill').style.width = `${Math.max(0, (p.hp / p.maxHp) * 100)}%`;
  $('player-hp-text').textContent = `♥ ${Math.max(0, p.hp)} / ${p.maxHp}`;
  $('boss-shield').textContent = `🛡 ${b.shield}`;
  $('player-shield').textContent = `🛡 ${p.shield}`;
  $('boss-energy').textContent = `⚡ ${Math.min(7, 3 + state.round)} next`;
  $('energy-orbs').innerHTML = Array.from({ length: p.maxEnergy }, (_, i) =>
    `<span class="orb${i < p.energy ? ' on' : ''}">⚡</span>`).join('');
  $('hud-round').textContent = state.round;
  $('hud-score').textContent = state.score.toLocaleString();
  $('hud-deck').textContent = p.deck.length;
  $('hud-discard').textContent = p.discard.length;
  $('hud-combo').textContent = `×${Math.max(1, state.resonance)}`;
  $('resonance-pips').innerHTML = Object.entries(SUITS).map(([key, s]) => {
    const n = state.suitsPlayed[key] || 0;
    return `<div class="pip ${key}${n >= 2 ? ' on' : ''}" title="${s.name}">${s.glyph}${n ? ` ${n}` : ''}</div>`;
  }).join('');
  $('intent-list').innerHTML = state.intent.length
    ? state.intent.map((s) => {
        const def = byId[s.cardId];
        const where = s.lane >= 0 ? `→ ${LANES[s.lane]} lane` : '→ cast at you';
        return `<div class="intent-item"><span>${def.art}</span><span>${def.name}</span><span class="arrow">${where}</span></div>`;
      }).join('')
    : '<div class="intent-item">🌅 She plays nothing — strike freely!</div>';
  $('log').innerHTML = state.log.map((line) => `<li>${line}</li>`).join('');
  $('btn-end').disabled = state.phase !== 'play' || busy;
  const sel = p.hand.find((c) => c.uid === selectedUid);
  $('hand-hint').textContent = sel
    ? `${byId[sel.cardId].name} selected — click a glowing lane (Q/W/E), tide ${TIDES[byId[sel.cardId].tide].glyph}`
    : 'YOUR HAND — click a card · spells cast at once';
}

function centreOf(el) {
  const r = el.getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
}
function laneEl(side, lane) {
  return document.querySelector(`.slot[data-side="${side}"][data-lane="${lane}"]`);
}

function playEvents(events) {
  for (const ev of events) {
    if (ev.type === 'play') {
      const el = document.querySelector(`[data-uid="${ev.uid}"]`);
      if (el) { el.classList.add('dealt'); burst(...centreOf(el), ev.side === 'player' ? '#2dd4bf' : '#f472b6', 18, 4); }
      sfx.play();
    }
    if (ev.type === 'spell') { sfx.spell(); burst(innerWidth / 2, innerHeight * 0.42, '#f59e0b', 34, 6); }
    if (ev.type === 'pushed' || ev.type === 'pushedOff' || ev.type === 'collision') {
      sfx.push();
      const el = laneEl(ev.side, ev.to ?? ev.lane);
      if (el) {
        burst(...centreOf(el), '#38bdf8', 30, 6);
        floatText(...centreOf(el), ev.type === 'pushedOff' ? '🌊 SWEPT AWAY! +150' : '🌊 TIDE SHIFT!', '#0369a1', ev.type === 'pushedOff');
      }
    }
    if (ev.type === 'strike') {
      const el = document.querySelector(`[data-uid="${ev.uid}"]`);
      if (el) el.classList.add(ev.side === 'player' ? 'striking-up' : 'striking-down');
    }
    if (ev.type === 'creatureHit' && ev.amount > 0) {
      const el = laneEl(ev.side, ev.lane);
      if (el) { el.querySelector('.card')?.classList.add('shaking'); floatText(...centreOf(el), `-${ev.amount} ♥`, '#be123c'); }
      sfx.hit();
    }
    if (ev.type === 'heroHit' && ev.amount > 0) {
      const el = ev.side === 'boss' ? document.querySelector('.boss-hero') : document.querySelector('.player-hero');
      floatText(...centreOf(el), `-${ev.amount} ♥`, '#be123c', ev.amount >= 5);
      burst(...centreOf(el), '#fb7185', 22, 5);
      sfx.hit();
    }
    if (ev.type === 'resonance') {
      sfx.bell(ev.level);
      floatText(innerWidth / 2, innerHeight * 0.3, `🔔 RESONANCE ×${ev.level}!`, '#b45309', true);
      burst(innerWidth / 2, innerHeight * 0.3, '#fbbf24', 44, 7);
    }
    if (ev.type === 'mend') floatText(innerWidth / 2, innerHeight * 0.72, `+${ev.amount} ♥`, '#059669', true);
    if (ev.type === 'toll') { sfx.bell(3); floatText(innerWidth / 2, 150, `🔔 BELL TOLL -${ev.amount}`, '#7c3aed', true); }
    if (ev.type === 'gameOver') setTimeout(() => showEnd(ev.winner), 900);
  }
}

function act(events) {
  render();
  playEvents(events);
}

function chooseCard(handUid) {
  if (busy || state.phase !== 'play') return;
  const card = state.player.hand.find((c) => c.uid === handUid);
  if (!card || !canPlay(state, handUid)) return;
  if (byId[card.cardId].kind === 'spell') {
    selectedUid = null;
    act(playSpell(state, handUid));
  } else {
    selectedUid = selectedUid === handUid ? null : handUid;
    render();
  }
}

function chooseLane(lane) {
  if (busy || selectedUid === null || state.phase !== 'play') return;
  const uidToPlay = selectedUid;
  selectedUid = null;
  act(playCreature(state, uidToPlay, lane));
}

function doEndTurn() {
  if (busy || state.phase !== 'play') return;
  busy = true;
  selectedUid = null;
  render();
  setTimeout(() => {
    const events = endTurn(state);
    busy = false;
    act(events);
  }, 260);
}

function showTitle() {
  $('overlay-card').innerHTML = `
    <span class="big-bell">🔔</span>
    <h1>TIDEBELL <span class="coral">DUEL</span></h1>
    <h2>Mother Brine &amp; the Sunken Bell · a card duel in the Aurora Lagoon</h2>
    <p>Deep under the bright lagoon hangs a bell that rings the tide in and out.
    <b>Mother Brine</b>, its keeper, will not let you ring it. Out-play her across
    three lanes — <b>DAWN, MIDDAY, DUSK</b> — and sink her 50 ♥ before she sinks yours.</p>
    <div class="rules-strip">
      <div class="rule-chip">🌊 <b>TIDE SHIFT</b><br>Your creature shoves the enemy across from it ◀ ▶ — off the edge, or into its neighbour!</div>
      <div class="rule-chip">🔔 <b>RESONANCE</b><br>2 cards of a suit ☀≈♣★ refund energy. 3 draw a card and multiply your score.</div>
      <div class="rule-chip">⚠ <b>READ HER INTENT</b><br>Her hand is face-up and her next plays are telegraphed. Block, shove, or race.</div>
    </div>
    <button class="big-button" id="btn-start">▶ &nbsp;RING THE BELL — DUEL!</button>
    <p style="margin-top:12px;font-size:13px;opacity:.75">Mouse or keys 1–5 + Q/W/E · Space ends turn · R restarts · M mutes</p>`;
  $('overlay').classList.remove('hidden');
  $('btn-start').onclick = () => {
    $('overlay').classList.add('hidden');
    startDuel(state);
    sfx.bell(3);
    render();
  };
}

function showEnd(winner) {
  const won = winner === 'player';
  if (won) { sfx.win(); confettiRain(); } else sfx.lose();
  $('overlay-card').innerHTML = `
    <span class="big-bell">${won ? '🏆' : '🌊'}</span>
    <h1>${won ? 'THE BELL RINGS <span class="coral">CLEAR!</span>' : 'THE BELL <span class="coral">SINKS…</span>'}</h1>
    <h2>${won
      ? 'Mother Brine bows beneath the Aurora Lagoon. The tide is yours, Bell-Diver.'
      : 'Mother Brine keeps her lagoon — this time. The tide always comes back.'}</h2>
    <div class="final-stats">
      <div><label>SCORE</label><strong>${state.score.toLocaleString()}</strong></div>
      <div><label>ROUNDS</label><strong>${state.round}</strong></div>
      <div><label>BEST RESONANCE</label><strong>×${Math.max(1, state.bestResonance)}</strong></div>
      <div><label>TIDE SHOVES</label><strong>${state.stats.pushed}</strong></div>
      <div><label>SWEPT AWAY</label><strong>${state.stats.splashed}</strong></div>
      <div><label>CARDS SUNK</label><strong>${state.stats.kills}</strong></div>
    </div>
    <button class="big-button" id="btn-again">↻ &nbsp;DUEL AGAIN</button>`;
  $('overlay').classList.remove('hidden');
  $('btn-again').onclick = restart;
}

function restart() {
  state = newGame((Math.random() * 1e9) | 0);
  selectedUid = null;
  busy = false;
  $('overlay').classList.add('hidden');
  startDuel(state);
  render();
  sfx.bell(2);
}

// Deterministic tableaux for the entry screenshots (?shot=battle|title|win|lose):
// real renders of this same code, frozen at the duel's loudest moments.
function shotTableau(kind) {
  state = newGame(20261218);
  startDuel(state);
  const put = (side, lane, cardId, hp) => {
    const def = byId[cardId];
    state[side].board[lane] = {
      uid: 9000 + lane * 10 + (side === 'boss' ? 5 : 0), cardId,
      atk: def.atk, hp: hp ?? def.hp, maxHp: def.hp, suit: def.suit, tide: def.tide, fresh: false,
    };
  };
  const hand = (side, ids) => ids.map((cardId, i) => ({ uid: 9500 + i + (side === 'boss' ? 50 : 0), cardId }));
  put('boss', 0, 'ray', 3); put('boss', 1, 'whale', 5); put('boss', 2, 'jelly', 2);
  put('player', 0, 'gull', 2); put('player', 1, 'turtle', 4); put('player', 2, 'heron', 3);
  state.player.hand = hand('player', ['phoenix', 'splash', 'owl', 'toll', 'crab']);
  state.boss.hand = hand('boss', ['eel', 'flare', 'otter', 'chart']);
  state.player.hp = 23; state.player.shield = 4;
  state.boss.hp = 19; state.boss.shield = 2;
  state.round = 6; state.score = 2840;
  state.player.maxEnergy = 6; state.player.energy = 5;
  state.suitsPlayed = { sun: 2, wave: 1 };
  state.resonance = 2; state.bestResonance = 3;
  state.stats = { pushed: 5, splashed: 2, kills: 4, tolls: 1 };
  state.log = [
    '🔔 Resonance ×2 — the bell refunds 1 energy!',
    '🌊 Star Jelly is swept off the lagoon edge!',
    'You play Dawn Gull into DAWN.',
    'Mother Brine casts Breaking Wave.',
    'Jade Heron strikes Mother Brine for 4!',
    '— Round 6: your tide rises (6 energy).',
  ];
  planBoss(state);
  if (kind === 'win') { state.winner = 'player'; state.boss.hp = 0; state.phase = 'over'; state.score = 4910; }
  if (kind === 'lose') { state.winner = 'boss'; state.player.hp = 0; state.phase = 'over'; state.score = 1730; }
  render();
  if (kind === 'title') showTitle();
  if (kind === 'win' || kind === 'lose') showEnd(state.winner);
  if (kind === 'battle') {
    setTimeout(() => {
      burst(innerWidth * 0.52, innerHeight * 0.4, '#38bdf8', 40, 7);
      burst(innerWidth * 0.38, innerHeight * 0.62, '#fbbf24', 30, 6);
      floatText(innerWidth * 0.52, innerHeight * 0.34, '🌊 TIDE SHIFT!', '#0369a1', true);
    }, 60);
  }
}

function init() {
  $('boss-portrait').innerHTML = BOSS_SVG;
  $('player-portrait').innerHTML = PLAYER_SVG;
  initFx($('fx'));
  $('hand').addEventListener('click', (e) => {
    const el = e.target.closest('[data-hand-uid]');
    if (el) chooseCard(Number(el.dataset.handUid));
  });
  $('player-board').addEventListener('click', (e) => {
    const el = e.target.closest('.slot');
    if (el) chooseLane(Number(el.dataset.lane));
  });
  $('btn-end').onclick = doEndTurn;
  $('btn-restart').onclick = restart;
  $('btn-sound').onclick = () => { $('btn-sound').textContent = sfx.toggleMute() ? '🔇' : '🔊'; };
  addEventListener('keydown', (e) => {
    if (e.key === ' ') { e.preventDefault(); doEndTurn(); }
    else if (e.key >= '1' && e.key <= '8') {
      const card = state.player.hand[Number(e.key) - 1];
      if (card) chooseCard(card.uid);
    } else if ('qwe'.includes(e.key.toLowerCase())) chooseLane('qwe'.indexOf(e.key.toLowerCase()));
    else if (e.key.toLowerCase() === 'r') restart();
    else if (e.key.toLowerCase() === 'm') $('btn-sound').click();
    else if (e.key === 'Enter' && !$('overlay').classList.contains('hidden')) {
      document.querySelector('#overlay-card .big-button')?.click();
    }
  });
  const shot = new URLSearchParams(location.search).get('shot');
  if (shot) shotTableau(shot);
  else { render(); showTitle(); }
}
init();
