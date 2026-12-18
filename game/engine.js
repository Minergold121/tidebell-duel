// engine.js — pure Tidebell rules: no DOM, so node can simulate whole duels.
// One original mechanic drives everything: the TIDE SHIFT. A creature that
// lands in a lane pushes the enemy across from it one lane along its tide
// arrow — into a neighbour (both splash) or off the lagoon edge entirely.
// Playing cards of one suit in a turn builds RESONANCE: the bell tolls
// louder, energy refunds, cards draw, and every point of score multiplies.

import { byId, PLAYER_DECK, BOSS_DECK, BOSS, PLAYER } from './cards.js';

let uidSeq = 1;
const uid = () => uidSeq++;

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(ids, rng) {
  const deck = ids.map((cardId) => ({ uid: uid(), cardId }));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function hero(deckIds, hp, rng) {
  return {
    hp, maxHp: hp, shield: 0, energy: 0, maxEnergy: 3,
    deck: shuffled(deckIds, rng), hand: [], discard: [],
    board: [null, null, null], fatigue: 0,
  };
}

export function newGame(seed = 20261218) {
  const rng = mulberry(seed);
  const state = {
    rng, round: 1, phase: 'title', winner: null,
    player: hero(PLAYER_DECK, PLAYER.hp, rng),
    boss: hero(BOSS_DECK, BOSS.hp, rng),
    suitsPlayed: {}, resonance: 0, score: 0, bestResonance: 0,
    intent: [], log: [], stats: { pushed: 0, splashed: 0, kills: 0, tolls: 0 },
  };
  draw(state, 'player', 5, []);
  draw(state, 'boss', 4, []);
  state.player.energy = state.player.maxEnergy;
  planBoss(state);
  log(state, 'Mother Brine surfaces. The Sunken Bell tolls once.');
  return state;
}

export function log(state, text) {
  state.log.unshift(text);
  state.log = state.log.slice(0, 7);
}

export function draw(state, side, n, events) {
  const h = state[side];
  for (let i = 0; i < n; i++) {
    if (h.deck.length === 0) {
      h.fatigue += 1;
      hurtHero(state, side, h.fatigue, events, 'fatigue');
      continue;
    }
    if (h.hand.length >= 8) { h.discard.push(h.deck.pop()); continue; }
    h.hand.push(h.deck.pop());
    events.push({ type: 'draw', side });
  }
}

export function hurtHero(state, side, amount, events, why = 'hit') {
  const h = state[side];
  const absorbed = Math.min(h.shield, amount);
  h.shield -= absorbed;
  const dealt = amount - absorbed;
  h.hp -= dealt;
  events.push({ type: 'heroHit', side, amount: dealt, absorbed, why });
  if (side === 'boss' && dealt > 0) {
    state.score += dealt * 10 * Math.max(1, state.resonance);
  }
  if (h.hp <= 0 && !state.winner) {
    state.winner = side === 'boss' ? 'player' : 'boss';
    state.phase = 'over';
    if (state.winner === 'player') state.score += 500 + state.player.hp * 15;
    events.push({ type: 'gameOver', winner: state.winner });
    log(state, state.winner === 'player'
      ? 'The Sunken Bell rings clear — Mother Brine bows!'
      : 'The bell sinks. Mother Brine keeps the lagoon.');
  }
  return dealt;
}

function hurtCreature(state, side, lane, amount, events, why) {
  const h = state[side];
  const c = h.board[lane];
  if (!c) return;
  c.hp -= amount;
  events.push({ type: 'creatureHit', side, lane, amount, why, uid: c.uid });
  if (c.hp <= 0) {
    h.board[lane] = null;
    h.discard.push({ uid: c.uid, cardId: c.cardId });
    events.push({ type: 'death', side, lane, uid: c.uid, name: byId[c.cardId].name });
    log(state, `${byId[c.cardId].name} sinks beneath the lagoon.`);
    if (side === 'boss') { state.stats.kills += 1; state.score += 60; }
  }
}

// The tide shift itself: push the enemy across from `lane` along `tide`.
export function tidePush(state, side, lane, tide, events) {
  const foe = side === 'player' ? 'boss' : 'player';
  const enemy = state[foe];
  if (tide === 'anchor') {
    state[side].shield += 2;
    events.push({ type: 'shield', side, amount: 2 });
    return;
  }
  const victim = enemy.board[lane];
  if (!victim) return;
  const dir = tide === 'left' ? -1 : 1;
  const dest = lane + dir;
  const name = byId[victim.cardId].name;
  if (side === 'player') state.stats.pushed += 1;
  if (dest < 0 || dest > 2) {
    enemy.board[lane] = null;
    enemy.discard.push({ uid: victim.uid, cardId: victim.cardId });
    events.push({ type: 'pushedOff', side: foe, lane, dir, uid: victim.uid, name });
    log(state, `🌊 ${name} is swept off the lagoon edge!`);
    if (side === 'player') { state.stats.splashed += 1; state.score += 150; }
    hurtHero(state, foe, 3, events, 'splash');
    return;
  }
  if (!enemy.board[dest]) {
    enemy.board[dest] = victim;
    enemy.board[lane] = null;
    events.push({ type: 'pushed', side: foe, from: lane, to: dest, uid: victim.uid, name });
    log(state, `🌊 The tide shoves ${name} ${dir < 0 ? '◀' : '▶'} a lane.`);
    return;
  }
  events.push({ type: 'collision', side: foe, lane, dest, uid: victim.uid, name });
  log(state, `💥 ${name} crashes into its neighbour — both splash!`);
  if (side === 'player') state.score += 40;
  hurtCreature(state, foe, dest, 2, events, 'collision');
  hurtCreature(state, foe, lane, 2, events, 'collision');
}

function noteSuit(state, suit, events) {
  state.suitsPlayed[suit] = (state.suitsPlayed[suit] || 0) + 1;
  const count = state.suitsPlayed[suit];
  state.resonance = Math.max(state.resonance, count);
  state.bestResonance = Math.max(state.bestResonance, state.resonance);
  if (count === 2) {
    state.player.energy += 1;
    events.push({ type: 'resonance', level: 2, suit });
    log(state, '🔔 Resonance ×2 — the bell refunds 1 energy!');
  }
  if (count === 3) {
    state.stats.tolls += 1;
    events.push({ type: 'resonance', level: 3, suit });
    log(state, '🔔🔔 Resonance ×3 — full toll! Draw a card.');
    draw(state, 'player', 1, events);
  }
  if (count >= 4) state.score += 100;
}

export function canPlay(state, handUid) {
  const card = state.player.hand.find((c) => c.uid === handUid);
  if (!card || state.phase !== 'play') return false;
  return byId[card.cardId].cost <= state.player.energy;
}

export function playCreature(state, handUid, lane) {
  const events = [];
  const h = state.player;
  const idx = h.hand.findIndex((c) => c.uid === handUid);
  if (idx < 0 || h.board[lane] || state.phase !== 'play') return events;
  const def = byId[h.hand[idx].cardId];
  if (def.kind !== 'creature' || def.cost > h.energy) return events;
  h.energy -= def.cost;
  const [card] = h.hand.splice(idx, 1);
  h.board[lane] = {
    uid: card.uid, cardId: def.id, atk: def.atk, hp: def.hp,
    maxHp: def.hp, suit: def.suit, tide: def.tide, fresh: true,
  };
  events.push({ type: 'play', side: 'player', lane, uid: card.uid, name: def.name });
  log(state, `You play ${def.name} into ${['DAWN', 'MIDDAY', 'DUSK'][lane]}.`);
  noteSuit(state, def.suit, events);
  tidePush(state, 'player', lane, def.tide, events);
  return events;
}

export function playSpell(state, handUid) {
  const events = [];
  const h = state.player;
  const idx = h.hand.findIndex((c) => c.uid === handUid);
  if (idx < 0 || state.phase !== 'play') return events;
  const def = byId[h.hand[idx].cardId];
  if (def.kind !== 'spell' || def.cost > h.energy) return events;
  h.energy -= def.cost;
  const [card] = h.hand.splice(idx, 1);
  h.discard.push(card);
  events.push({ type: 'spell', side: 'player', name: def.name, suit: def.suit });
  log(state, `You cast ${def.name}.`);
  noteSuit(state, def.suit, events);
  castFx(state, 'player', def, events);
  return events;
}

function castFx(state, side, def, events) {
  const foe = side === 'player' ? 'boss' : 'player';
  const fx = def.fx || {};
  if (fx.splash) {
    for (let lane = 0; lane < 3; lane++) hurtCreature(state, foe, lane, fx.splash, events, 'splash');
  }
  if (fx.blast) {
    let best = -1;
    state[foe].board.forEach((c, lane) => {
      if (c && (best < 0 || c.atk > state[foe].board[best].atk)) best = lane;
    });
    if (best >= 0) hurtCreature(state, foe, best, fx.blast, events, 'blast');
    else hurtHero(state, foe, fx.blast, events, 'blast');
  }
  if (fx.mend) {
    const h = state[side];
    h.hp = Math.min(h.maxHp, h.hp + fx.mend);
    events.push({ type: 'mend', side, amount: fx.mend });
  }
  if (fx.shield) {
    state[side].shield += fx.shield;
    events.push({ type: 'shield', side, amount: fx.shield });
  }
  if (fx.draw) draw(state, side, fx.draw, events);
  if (fx.toll) {
    const dmg = Math.max(2, state.resonance * 2);
    events.push({ type: 'toll', side, amount: dmg });
    hurtHero(state, foe, dmg, events, 'toll');
  }
}

// One side's board strikes: creature vs creature trades, empty lane = hero.
function strikePhase(state, side, events) {
  const foe = side === 'player' ? 'boss' : 'player';
  for (let lane = 0; lane < 3; lane++) {
    if (state.winner) return;
    const atk = state[side].board[lane];
    if (!atk) continue;
    const def = state[foe].board[lane];
    events.push({ type: 'strike', side, lane, uid: atk.uid, name: byId[atk.cardId].name });
    if (def) {
      const retaliation = def.atk;
      hurtCreature(state, foe, lane, atk.atk, events, 'strike');
      hurtCreature(state, side, lane, retaliation, events, 'retaliation');
    } else {
      hurtHero(state, foe, atk.atk, events, 'strike');
      log(state, `${byId[atk.cardId].name} strikes ${foe === 'boss' ? 'Mother Brine' : 'you'} for ${atk.atk}!`);
    }
  }
}

// Mother Brine telegraphs her whole turn: readable, counterable intent.
export function planBoss(state) {
  const boss = state.boss;
  const energy = Math.min(7, 3 + state.round);
  const hand = [...boss.hand];
  const board = [...boss.board];
  const plan = [];
  let spent = 0;
  for (let pick = 0; pick < 2; pick++) {
    let best = null;
    for (const card of hand) {
      const def = byId[card.cardId];
      if (def.cost > energy - spent) continue;
      if (def.kind === 'spell') {
        let value = 2;
        if (def.fx?.splash) value = state.player.board.filter(Boolean).length * 3;
        if (def.fx?.mend) value = boss.hp <= 14 ? 7 : 0;
        if (def.fx?.blast) value = state.player.board.some((c) => c && c.atk >= 4) ? 8 : 3;
        if (def.fx?.toll) value = 4;
        if (def.fx?.draw) value = 3;
        if (def.fx?.shield) value = boss.hp <= 18 ? 4 : 1;
        if (!best || value > best.value) best = { card, def, lane: -1, value };
        continue;
      }
      for (let lane = 0; lane < 3; lane++) {
        if (board[lane]) continue;
        let value = def.atk + def.hp * 0.6;
        const threat = state.player.board[lane];
        if (threat) value += threat.atk * 1.2; // block the scary lane
        const dir = def.tide === 'left' ? -1 : def.tide === 'right' ? 1 : 0;
        if (threat && dir !== 0) {
          const dest = lane + dir;
          if (dest < 0 || dest > 2) value += 9; // sweep you off the edge
          else if (state.player.board[dest]) value += 4;
          else value += 2;
        }
        if (!best || value > best.value) best = { card, def, lane, value };
      }
    }
    if (!best || best.value <= 0) break;
    plan.push({ uid: best.card.uid, cardId: best.def.id, lane: best.lane });
    spent += best.def.cost;
    hand.splice(hand.indexOf(best.card), 1);
    if (best.lane >= 0) board[best.lane] = { cardId: best.def.id };
  }
  state.intent = plan;
  return plan;
}

function bossTurn(state, events) {
  const boss = state.boss;
  boss.maxEnergy = Math.min(7, 3 + state.round);
  boss.energy = boss.maxEnergy;
  strikePhase(state, 'boss', events); // last turn's creatures strike first
  if (state.winner) return;
  for (const step of state.intent) {
    const idx = boss.hand.findIndex((c) => c.uid === step.uid);
    if (idx < 0) continue;
    const def = byId[step.cardId];
    if (def.cost > boss.energy) continue;
    boss.energy -= def.cost;
    const [card] = boss.hand.splice(idx, 1);
    if (def.kind === 'creature') {
      let lane = step.lane;
      if (boss.board[lane]) lane = boss.board.findIndex((c) => !c);
      if (lane < 0) { boss.discard.push(card); continue; }
      boss.board[lane] = {
        uid: card.uid, cardId: def.id, atk: def.atk, hp: def.hp,
        maxHp: def.hp, suit: def.suit, tide: def.tide, fresh: true,
      };
      events.push({ type: 'play', side: 'boss', lane, uid: card.uid, name: def.name });
      log(state, `Mother Brine plays ${def.name} into ${['DAWN', 'MIDDAY', 'DUSK'][lane]}.`);
      tidePush(state, 'boss', lane, def.tide, events);
    } else {
      boss.discard.push(card);
      events.push({ type: 'spell', side: 'boss', name: def.name, suit: def.suit });
      log(state, `Mother Brine casts ${def.name}.`);
      castFx(state, 'boss', def, events);
    }
    if (state.winner) return;
  }
  draw(state, 'boss', 1, events);
}

export function endTurn(state) {
  const events = [];
  if (state.phase !== 'play' || state.winner) return events;
  strikePhase(state, 'player', events);
  if (state.winner) return events;
  state.phase = 'boss';
  bossTurn(state, events);
  if (state.winner) return events;
  state.round += 1;
  state.suitsPlayed = {};
  state.resonance = 0;
  state.player.maxEnergy = Math.min(7, 3 + state.round);
  state.player.energy = state.player.maxEnergy;
  draw(state, 'player', 1, events);
  state.phase = 'play';
  planBoss(state);
  log(state, `— Round ${state.round}: your tide rises (${state.player.energy} energy).`);
  return events;
}

export function startDuel(state) {
  state.phase = 'play';
  return state;
}
