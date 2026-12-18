// rules.js — trick law, combo scoring, and the rival Keeper's readable brain.
import { SUIT_BY_ID, nextSuitId, rankLabel, specialOf } from "./cards.js";

export const TARGET_SEALS = 28;
export const MAX_TRICKS = 10;
export const HAND_SIZE = 6;

/**
 * How strongly a card stands in this trick: trump outranks the led suit,
 * the led suit outranks an off-suit throwaway, rank breaks ties inside a tier.
 */
export function trickPower(card, ledSuit, trumpSuit) {
  const tier = card.suit === trumpSuit ? 2 : card.suit === ledSuit ? 1 : 0;
  return tier * 100 + card.rank;
}

/** Cards a follower may legally answer with: follow suit, or break in with trump. */
export function legalAnswers(hand, ledSuit, trumpSuit) {
  const following = hand.filter((card) => card.suit === ledSuit || card.suit === trumpSuit);
  return following.length > 0 ? following : hand.slice();
}

/**
 * Resolve one trick. `leader`/`follower` are "player" or "rival";
 * `chainSuit` maps each side to the suit they last won with (or null).
 * Returns the winner, seal changes for both sides, combo chips for the
 * banner, and the trump the next hour will use (a losing Spark rewrites it).
 */
export function resolveTrick({ leader, leadCard, followCard, trumpSuit, chainSuit }) {
  const follower = leader === "player" ? "rival" : "player";
  const leadPower = trickPower(leadCard, leadCard.suit, trumpSuit);
  const followPower = trickPower(followCard, leadCard.suit, trumpSuit);
  const leaderWins = leadPower > followPower;
  const winner = leaderWins ? leader : follower;
  const loser = leaderWins ? follower : leader;
  const winCard = leaderWins ? leadCard : followCard;
  const loseCard = leaderWins ? followCard : leadCard;

  const seals = { player: 0, rival: 0 };
  const combos = [];
  seals[winner] += 3;

  if (chainSuit[winner] === winCard.suit) {
    seals[winner] += 2;
    combos.push({ id: "chain", label: `⛓ CHAIN +2 · ${SUIT_BY_ID[winCard.suit].name} again` });
  }
  if (!leaderWins && followCard.suit === trumpSuit && leadCard.suit !== trumpSuit) {
    seals[winner] += 2;
    combos.push({ id: "break", label: "⚡ BREAK +2 · trump steals the lead" });
  }
  if (winCard.suit === loseCard.suit && winCard.rank - loseCard.rank === 1) {
    seals[winner] += 3;
    combos.push({ id: "needle", label: "🪡 NEEDLE +3 · won by a single rank" });
  }

  let nextTrump = nextSuitId(trumpSuit);
  const winSpecial = specialOf(winCard);
  if (winSpecial?.id === "bell") {
    seals[winner] += 2;
    combos.push({ id: "bell", label: "🔔 BELL +2 · the hour rings" });
  }
  if (winSpecial?.id === "crown") {
    seals[winner] += 2;
    seals[loser] -= 2;
    combos.push({ id: "crown", label: "♛ CROWN · steals 2 seals" });
  }
  const loseSpecial = specialOf(loseCard);
  if (loseSpecial?.id === "spark") {
    seals[loser] += 2;
    nextTrump = loseCard.suit;
    combos.push({
      id: "spark",
      label: `✦ SPARK · loser +2, next trump ${SUIT_BY_ID[loseCard.suit].glyph} ${SUIT_BY_ID[loseCard.suit].name}`,
    });
  }

  return { winner, loser, winCard, loseCard, seals, combos, nextTrump };
}

/** What keeping a card is worth to the rival — Crowns and trump are guarded. */
function keepValue(card, trumpSuit, grand) {
  let value = card.rank * 0.55;
  if (card.suit === trumpSuit) value += grand ? 5.5 : 4;
  if (card.rank === 11) value += grand ? 7 : 5;
  if (card.rank === 7) value += 2.2;
  if (card.rank === 2) value += 1.6; // a Spark is a profitable loss later
  return value;
}

/**
 * Score every legal answer by the seal swing it produces, minus the value
 * of the card it spends. The Grand Keeper also prices the next hour: a
 * Spark that hands them a trump they hold deeply is worth extra.
 */
export function rankAnswers({ hand, leadCard, trumpSuit, chainSuit, scores, grand }) {
  return legalAnswers(hand, leadCard.suit, trumpSuit)
    .map((card) => {
      const outcome = resolveTrick({
        leader: "player", leadCard, followCard: card, trumpSuit, chainSuit,
      });
      const swing = outcome.seals.rival - outcome.seals.player;
      let value = swing * 4.5 - keepValue(card, trumpSuit, grand) * 0.55;
      if (grand) {
        const nextTrumpDepth = hand.filter((c) => c.suit === outcome.nextTrump && c.id !== card.id).length;
        value += nextTrumpDepth * 0.9;
        if (outcome.winner === "rival") value += 2.5; // press every winnable trick
        if (card.rank === 2 && outcome.winner === "player") value += 2; // cash the Spark
        if (scores.rival + outcome.seals.rival >= TARGET_SEALS) value += 60;
        if (scores.player + outcome.seals.player >= TARGET_SEALS) value -= 60;
      }
      return { card, value, outcome };
    })
    .sort((a, b) => b.value - a.value);
}

/** Pick the rival's answer. Apprentices wobble; Keepers play the best line. */
export function chooseAnswer(state, difficulty, rng) {
  const ranked = rankAnswers({ ...state, grand: difficulty === "grand" });
  if (difficulty === "apprentice" && ranked.length > 1 && rng() < 0.45) {
    return ranked[Math.min(ranked.length - 1, 1 + Math.floor(rng() * 2))].card;
  }
  return ranked[0].card;
}

/**
 * Pick the rival's lead: press a suit the player is short in, keep the
 * Crown sheathed until the endgame, and never waste trump on a lead
 * unless the match is on the line.
 */
export function chooseLead({ hand, playerHand, trumpSuit, scores, trick, difficulty, rng }) {
  const grand = difficulty === "grand";
  const endgame = trick >= MAX_TRICKS - 1 || scores.rival >= TARGET_SEALS - 6;
  const scored = hand.map((card) => {
    const playerDepth = playerHand.filter((c) => c.suit === card.suit).length;
    const playerBeats = playerHand.some(
      (c) => trickPower(c, card.suit, trumpSuit) > trickPower(card, card.suit, trumpSuit),
    );
    let value = card.rank * 1.1 - keepValue(card, trumpSuit, grand) * 0.45;
    value += (3 - Math.min(playerDepth, 3)) * 1.4; // attack their short suit
    if (!playerBeats) value += 6; // an unanswerable lead banks the trick
    if (card.suit === trumpSuit && !endgame) value -= 5;
    if (card.rank === 11 && !endgame) value -= 6;
    if (card.rank === 2) value += 1.2; // leading a Spark threatens the next hour
    return { card, value };
  }).sort((a, b) => b.value - a.value);
  if (difficulty === "apprentice" && scored.length > 1 && rng() < 0.4) {
    return scored[1].card;
  }
  return scored[0].card;
}

/** The intent line: what the open hand tells you the rival is guarding. */
export function rivalIntent({ hand, trumpSuit, scores }) {
  const trumpCount = hand.filter((c) => c.suit === trumpSuit).length;
  const crown = hand.find((c) => c.rank === 11);
  const spark = hand.find((c) => c.rank === 2);
  const parts = [];
  if (crown) parts.push(`guards the ${SUIT_BY_ID[crown.suit].glyph} Crown`);
  if (trumpCount >= 2) parts.push(`holds ${trumpCount} trump`);
  else if (trumpCount === 1) parts.push("holds 1 trump");
  else parts.push("no trump — strike now");
  if (spark) parts.push(`a ${SUIT_BY_ID[spark.suit].glyph} Spark waits`);
  if (scores.rival >= TARGET_SEALS - 6) parts.push("close to the clock!");
  return `Intent: ${parts.join(" · ")}`;
}

export function describeCard(card) {
  return `${rankLabel(card.rank)}${SUIT_BY_ID[card.suit].glyph}`;
}
