// cards.js — the Clockround deck: four hour-suits, ranks 2..Crown, seeded shuffling.

export const SUITS = [
  { id: "sun", name: "SUN", glyph: "☀", color: "#e8871e", hour: "Dawn" },
  { id: "leaf", name: "LEAF", glyph: "❧", color: "#2e9e5b", hour: "Morning" },
  { id: "moon", name: "MOON", glyph: "☾", color: "#4a6fd4", hour: "Dusk" },
  { id: "star", name: "STAR", glyph: "★", color: "#b03a8c", hour: "Midnight" },
];

export const SUIT_BY_ID = Object.fromEntries(SUITS.map((suit) => [suit.id, suit]));

/** Trump rotates one step around the wheel every trick. */
export function nextSuitId(suitId) {
  const index = SUITS.findIndex((suit) => suit.id === suitId);
  return SUITS[(index + 1) % SUITS.length].id;
}

/** Rank 11 is the Crown; 2 is the Spark; 7 is the Bell. */
export function rankLabel(rank) {
  return rank === 11 ? "♛" : String(rank);
}

export function specialOf(card) {
  if (card.rank === 2) return { id: "spark", label: "SPARK", blurb: "lose with it: +2, sets next trump" };
  if (card.rank === 7) return { id: "bell", label: "BELL", blurb: "win with it: +2 seals" };
  if (card.rank === 11) return { id: "crown", label: "CROWN", blurb: "win with it: steal 2 seals" };
  return null;
}

/** A fresh 40-card deck: four suits, ranks 2 through Crown. */
export function buildDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (let rank = 2; rank <= 11; rank += 1) {
      deck.push({ id: `${suit.id}-${rank}`, suit: suit.id, rank });
    }
  }
  return deck;
}

/** Small deterministic PRNG so screenshot seeds and tests replay exactly. */
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

export function shuffled(deck, rng) {
  const copy = deck.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Hands read best sorted by suit around the wheel, then rank descending. */
export function sortHand(hand) {
  const order = Object.fromEntries(SUITS.map((suit, i) => [suit.id, i]));
  return hand.slice().sort((a, b) => order[a.suit] - order[b.suit] || b.rank - a.rank);
}

export function cardTitle(card) {
  const special = specialOf(card);
  const base = `${rankLabel(card.rank)} of ${SUIT_BY_ID[card.suit].name}`;
  return special ? `${base} — ${special.label}: ${special.blurb}` : base;
}
