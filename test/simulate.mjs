// simulate.mjs — headless proof the duel terminates and the tide rules bite.
import { newGame, startDuel, playCreature, playSpell, endTurn, mulberry } from '../game/engine.js';
import { byId } from '../game/cards.js';
import assert from 'node:assert';

// 1. Tide push off the edge: enemy in DAWN, play a left-tide creature across.
{
  const s = startDuel(newGame(7));
  s.boss.board[0] = { uid: 1, cardId: 'jelly', atk: 2, hp: 2, maxHp: 2, suit: 'star', tide: 'left' };
  s.player.hand = [{ uid: 2, cardId: 'crab' }]; // Lantern Crab, tide left
  s.player.energy = 5;
  const hpBefore = s.boss.hp;
  const ev = playCreature(s, 2, 0);
  assert.equal(s.boss.board[0], null, 'jelly swept off');
  assert.ok(ev.some(e => e.type === 'pushedOff'));
  assert.equal(s.boss.hp, hpBefore - 3, 'splash damage to boss');
  assert.equal(s.stats.splashed, 1);
}
// 2. Collision: push into an occupied lane hurts both.
{
  const s = startDuel(newGame(8));
  s.boss.board[1] = { uid: 1, cardId: 'ray', atk: 3, hp: 4, maxHp: 4, suit: 'wave', tide: 'left' };
  s.boss.board[2] = { uid: 3, cardId: 'owl', atk: 4, hp: 3, maxHp: 3, suit: 'star', tide: 'right' };
  s.player.hand = [{ uid: 2, cardId: 'gull' }]; // tide right
  s.player.energy = 5;
  playCreature(s, 2, 1);
  assert.equal(s.boss.board[1].hp, 2);
  assert.equal(s.boss.board[2].hp, 1);
}
// 3. Resonance: second Sun card refunds energy, third draws.
{
  const s = startDuel(newGame(9));
  s.player.hand = [{ uid: 1, cardId: 'crab' }, { uid: 2, cardId: 'gull' }, { uid: 3, cardId: 'flare' }];
  s.player.energy = 6; const handBefore = s.player.hand.length;
  playCreature(s, 1, 0); playCreature(s, 2, 1);
  assert.equal(s.resonance, 2);
  assert.equal(s.player.energy, 6 - 1 - 2 + 1, 'resonance refund');
  playSpell(s, 3);
  assert.equal(s.resonance, 3);
  assert.equal(s.player.hand.length, handBefore - 3 + 1, 'resonance draw');
}
// 4. Full duels: a greedy random player vs Mother Brine always finish.
let wins = 0, rounds = 0;
for (let seed = 1; seed <= 300; seed++) {
  const s = startDuel(newGame(seed * 7919));
  const rng = mulberry(seed);
  let guard = 0;
  while (!s.winner && guard++ < 200) {
    let acted = true;
    while (acted && !s.winner) {
      acted = false;
      for (const card of [...s.player.hand]) {
        const def = byId[card.cardId];
        if (def.cost > s.player.energy) continue;
        if (def.kind === 'spell') { playSpell(s, card.uid); acted = true; }
        else {
          const lane = s.player.board.findIndex(c => !c);
          if (lane >= 0 && rng() < 0.9) { playCreature(s, card.uid, lane); acted = true; }
        }
        if (s.winner) break;
      }
    }
    if (!s.winner) endTurn(s);
  }
  assert.ok(s.winner, `seed ${seed} must finish`);
  assert.ok(s.round < 60, `seed ${seed} rounds sane: ${s.round}`);
  if (s.winner === 'player') wins++;
  rounds += s.round;
}
console.log(`OK tide/resonance/collision; 300 duels finished, greedy-random win rate ${(wins/3).toFixed(1)}%, avg rounds ${(rounds/300).toFixed(1)}`);
