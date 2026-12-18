// cards.js — the Tidebell card pool: four suits, creatures and bell-spells.
// Every card carries a TIDE arrow. When a creature lands in a lane, the tide
// pushes the enemy card across from it one lane that way: into a neighbour
// (a splash collision) or clean off the lagoon's edge. Anchor cards hold
// their ground instead and raise a shield.

export const SUITS = {
  sun:  { glyph: '☀', name: 'Sun',  color: '#f59e0b', deep: '#b45309', soft: '#fef3c7' },
  wave: { glyph: '≈', name: 'Wave', color: '#0d9488', deep: '#115e59', soft: '#ccfbf1' },
  leaf: { glyph: '♣', name: 'Leaf', color: '#65a30d', deep: '#3f6212', soft: '#ecfccb' },
  star: { glyph: '★', name: 'Star', color: '#7c3aed', deep: '#5b21b6', soft: '#ede9fe' },
};

export const TIDES = {
  left:   { glyph: '◀◀', label: 'Tide pushes ◀' },
  right:  { glyph: '▶▶', label: 'Tide pushes ▶' },
  anchor: { glyph: '⚓',  label: 'Anchor · +2 shield' },
};

// kind: 'creature' (needs a lane) or 'spell' (fires at once).
// fx: splash n (hit every enemy creature), mend n, draw n, shield n,
//     blast n (strongest enemy, else the boss), toll (damage = resonance).
export const CARD_POOL = [
  { id: 'crab',    name: 'Lantern Crab',   suit: 'sun',  kind: 'creature', cost: 1, atk: 2, hp: 2, tide: 'left',   art: '🦀', text: 'Snips first, asks later.' },
  { id: 'gull',    name: 'Dawn Gull',      suit: 'sun',  kind: 'creature', cost: 2, atk: 3, hp: 2, tide: 'right',  art: '🕊', text: 'Steals the sunrise, and fries.' },
  { id: 'turtle',  name: 'Sunback Turtle', suit: 'sun',  kind: 'creature', cost: 3, atk: 2, hp: 6, tide: 'anchor', art: '🐢', text: 'A warm rock that fights back.' },
  { id: 'phoenix', name: 'Lagoon Phoenix', suit: 'sun',  kind: 'creature', cost: 5, atk: 6, hp: 5, tide: 'right',  art: '🦩', text: 'It rose from the shallows, glowing.' },
  { id: 'eel',     name: 'Riptide Eel',    suit: 'wave', kind: 'creature', cost: 1, atk: 3, hp: 1, tide: 'right',  art: '🐍', text: 'All current, no patience.' },
  { id: 'ray',     name: 'Manta Herald',   suit: 'wave', kind: 'creature', cost: 3, atk: 3, hp: 4, tide: 'left',   art: '🦈', text: 'Its wings ring the deep bell.' },
  { id: 'whale',   name: 'Bell Whale',     suit: 'wave', kind: 'creature', cost: 5, atk: 5, hp: 7, tide: 'anchor', art: '🐋', text: 'The lagoon itself, surfacing.' },
  { id: 'splash',  name: 'Breaking Wave',  suit: 'wave', kind: 'spell',    cost: 2, tide: 'left',   art: '🌊', fx: { splash: 2 }, text: '2 damage to every enemy card.' },
  { id: 'frog',    name: 'Pond Piper',     suit: 'leaf', kind: 'creature', cost: 1, atk: 1, hp: 3, tide: 'anchor', art: '🐸', text: 'Plays the reeds like a flute.' },
  { id: 'otter',   name: 'Reed Otter',     suit: 'leaf', kind: 'creature', cost: 2, atk: 2, hp: 3, tide: 'right',  art: '🦦', text: 'Juggles shells. And enemies.' },
  { id: 'heron',   name: 'Jade Heron',     suit: 'leaf', kind: 'creature', cost: 4, atk: 4, hp: 4, tide: 'left',   art: '🦢', text: 'One strike, perfectly still water.' },
  { id: 'mend',    name: 'Mangrove Mend',  suit: 'leaf', kind: 'spell',    cost: 2, tide: 'anchor', art: '🌿', fx: { mend: 6 }, text: 'Heal 6. The roots remember you.' },
  { id: 'jelly',   name: 'Star Jelly',     suit: 'star', kind: 'creature', cost: 2, atk: 2, hp: 2, tide: 'left',   art: '🪼', text: 'A fallen star, still stinging.' },
  { id: 'owl',     name: 'Tide Owl',       suit: 'star', kind: 'creature', cost: 3, atk: 4, hp: 3, tide: 'right',  art: '🦉', text: 'It reads the water like a chart.' },
  { id: 'chart',   name: 'Star Chart',     suit: 'star', kind: 'spell',    cost: 1, tide: 'right',  art: '✦', fx: { draw: 2 }, text: 'Draw 2 cards.' },
  { id: 'toll',    name: 'Bell Toll',      suit: 'star', kind: 'spell',    cost: 3, tide: 'anchor', art: '🔔', fx: { toll: true }, text: 'Damage = your Resonance × 2.' },
  { id: 'flare',   name: 'Solar Flare',    suit: 'sun',  kind: 'spell',    cost: 3, tide: 'right',  art: '☄', fx: { blast: 5 }, text: '5 damage to the strongest enemy.' },
  { id: 'aegis',   name: 'Coral Aegis',    suit: 'wave', kind: 'spell',    cost: 1, tide: 'anchor', art: '🪸', fx: { shield: 5 }, text: 'Gain 5 shield.' },
];

export const byId = Object.fromEntries(CARD_POOL.map((c) => [c.id, c]));

// The player's 26-card deck and Mother Brine's meaner 26.
export const PLAYER_DECK = [
  'crab', 'crab', 'gull', 'gull', 'turtle', 'phoenix', 'eel', 'eel', 'ray', 'ray',
  'whale', 'splash', 'splash', 'frog', 'frog', 'otter', 'otter', 'heron', 'mend',
  'jelly', 'jelly', 'owl', 'chart', 'chart', 'toll', 'flare', 'aegis',
];
export const BOSS_DECK = [
  'eel', 'eel', 'crab', 'gull', 'gull', 'ray', 'ray', 'jelly', 'jelly', 'owl',
  'heron', 'whale', 'phoenix', 'turtle', 'splash', 'splash', 'flare', 'otter',
  'frog', 'chart', 'toll', 'aegis', 'mend', 'crab', 'eel', 'owl',
];

export const LANES = ['DAWN', 'MIDDAY', 'DUSK'];
export const BOSS = {
  name: 'MOTHER BRINE',
  title: 'Keeper of the Sunken Bell',
  realm: 'the Aurora Lagoon',
  hp: 50,
};
export const PLAYER = { name: 'YOU · BELL-DIVER', hp: 30 };
