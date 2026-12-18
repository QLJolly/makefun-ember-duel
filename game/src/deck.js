// deck.js — suits, the card catalogue, seeded randomness, and deck handling.
// Everything about what a card *is* lives here; battle.js decides what it does.

export const SUITS = {
  ember: { id: "ember", label: "EMBER", beats: "thorn", colorName: "flame orange" },
  thorn: { id: "thorn", label: "THORN", beats: "tide", colorName: "leaf green" },
  tide: { id: "tide", label: "TIDE", beats: "ember", colorName: "deep blue" },
  star: { id: "star", label: "STAR", beats: null, colorName: "violet" },
};

export const ABILITIES = {
  surge: { id: "surge", label: "Surge", text: "Surge: +3 if behind" },
  guard: { id: "guard", label: "Guard", text: "Guard: halve lane dmg" },
  drain: { id: "drain", label: "Drain", text: "Drain: heal 2 on win" },
  pierce: { id: "pierce", label: "Pierce", text: "Pierce: ignore −2" },
};

// name, suit, power, energy cost, ability (or null)
const CATALOGUE = [
  ["Cinder Sprite", "ember", 3, 1, null],
  ["Spark Dancer", "ember", 2, 1, "surge"],
  ["Coal Hound", "ember", 4, 2, null],
  ["Lantern Wisp", "ember", 5, 2, "drain"],
  ["Ash Archer", "ember", 6, 3, "pierce"],
  ["Magma Ox", "ember", 7, 3, null],
  ["Furnace Knight", "ember", 8, 4, "guard"],
  ["Ember Herald", "ember", 9, 4, "surge"],
  ["Puddle Sprite", "tide", 3, 1, null],
  ["Brook Otter", "tide", 4, 2, "drain"],
  ["Mist Archer", "tide", 5, 2, "pierce"],
  ["Reef Turtle", "tide", 5, 3, "guard"],
  ["River Serpent", "tide", 7, 3, null],
  ["Storm Caller", "tide", 6, 3, "surge"],
  ["Abyss Warden", "tide", 8, 4, "guard"],
  ["Tide Monarch", "tide", 9, 5, null],
  ["Sprout Sprite", "thorn", 3, 1, "drain"],
  ["Bramble Fox", "thorn", 5, 2, null],
  ["Moss Guardian", "thorn", 6, 3, "guard"],
  ["Thorn Archer", "thorn", 6, 2, "pierce"],
  ["Elder Treant", "thorn", 8, 4, null],
  ["Rose Duelist", "thorn", 7, 3, "surge"],
  ["Briar Wolf", "thorn", 4, 2, null],
  ["Thorn Herald", "thorn", 9, 4, "drain"],
  ["Comet Sprite", "star", 4, 2, null],
  ["Moon Herald", "star", 6, 3, "drain"],
  ["Nova Sage", "star", 7, 4, "surge"],
  ["Eclipse Lord", "star", 8, 4, "guard"],
];

let nextCardUid = 1;

export function makeCard(name, suit, power, cost, ability) {
  return { uid: nextCardUid++, name, suit, power, cost, ability: ability || null };
}

export function cardByName(name) {
  const row = CATALOGUE.find((entry) => entry[0] === name);
  if (!row) throw new Error("unknown card: " + name);
  return makeCard(row[0], row[1], row[2], row[3], row[4]);
}

// Small deterministic PRNG so screenshot poses and tests are reproducible.
export function makeSeededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function buildDeck(random) {
  const deck = [];
  for (const row of CATALOGUE) {
    deck.push(makeCard(row[0], row[1], row[2], row[3], row[4]));
    // Cheap commons appear twice so hands curve smoothly in early rounds.
    if (row[3] <= 2) deck.push(makeCard(row[0], row[1], row[2], row[3], row[4]));
  }
  return shuffleDeck(deck, random);
}

export function shuffleDeck(deck, random) {
  const cards = deck.slice();
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const swap = cards[i];
    cards[i] = cards[j];
    cards[j] = swap;
  }
  return cards;
}

// Draw until the hand holds `target` cards; reshuffle the discard pile if needed.
export function drawUpTo(state, side, target) {
  const duelist = state[side];
  while (duelist.hand.length < target) {
    if (duelist.deck.length === 0) {
      if (duelist.discard.length === 0) break;
      duelist.deck = shuffleDeck(duelist.discard, state.random);
      duelist.discard = [];
    }
    duelist.hand.push(duelist.deck.pop());
  }
}

// Kindred combo: how much bonus power each played card of a suit earns.
// Two of a suit: +2 each. Three of a suit: +4 each. Returns a Map uid -> bonus.
export function kindredBonuses(playedCards) {
  const counts = {};
  for (const card of playedCards) {
    if (!card) continue;
    counts[card.suit] = (counts[card.suit] || 0) + 1;
  }
  const bonuses = new Map();
  for (const card of playedCards) {
    if (!card) continue;
    const count = counts[card.suit];
    bonuses.set(card.uid, count >= 3 ? 4 : count === 2 ? 2 : 0);
  }
  return bonuses;
}

export function describeCombo(playedCards) {
  const counts = {};
  for (const card of playedCards) {
    if (!card) continue;
    counts[card.suit] = (counts[card.suit] || 0) + 1;
  }
  let best = null;
  for (const suit of Object.keys(counts)) {
    if (counts[suit] >= 2 && (!best || counts[suit] > best.count)) {
      best = { suit, count: counts[suit], bonus: counts[suit] >= 3 ? 4 : 2 };
    }
  }
  return best;
}
