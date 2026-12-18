// main.js — RONDE JAM match flow: deal, lead, answer, resolve, turn the hour.
import {
  SUITS, SUIT_BY_ID, buildDeck, cardTitle, makeRng, nextSuitId, shuffled, sortHand,
} from "./cards.js";
import {
  HAND_SIZE, MAX_TRICKS, TARGET_SEALS,
  chooseAnswer, chooseLead, describeCard, legalAnswers, resolveTrick, rivalIntent,
} from "./rules.js";
import { cardElement, emptySlotElement, launchConfetti, scatterStars } from "./render.js";
import {
  isMuted, playBellSound, playCardSound, playEndSound, playHourSound, playTrickSound, toggleMute,
} from "./audio.js";

const RIVALS = {
  apprentice: { name: "Bimo", title: "Keeper Bimo", blurb: "the apprentice" },
  keeper: { name: "Sinta", title: "Keeper Sinta", blurb: "the keeper" },
  grand: { name: "Laras", title: "Grand Keeper Laras", blurb: "the grand keeper" },
};

const $ = (id) => document.getElementById(id);
const els = {
  rivalHand: $("rival-hand"), playerHand: $("player-hand"),
  rivalSlot: $("rival-slot"), playerSlot: $("player-slot"),
  banner: $("banner"), comboLine: $("combo-line"),
  rivalScore: $("rival-score"), playerScore: $("player-score"),
  rivalTrack: $("rival-track"), playerTrack: $("player-track"),
  rivalStat: $("rival-stat"), playerStat: $("player-stat"),
  rivalChain: $("rival-chain"), playerChain: $("player-chain"),
  rivalIntent: $("rival-intent"), legalHint: $("legal-hint"),
  trickLabel: $("trick-label"), deckLabel: $("deck-label"),
  trumpName: $("trump-name"), trumpNext: $("trump-next"), wheelHand: $("wheel-hand"),
  logList: $("log-list"), titleScreen: $("title-screen"), endScreen: $("end-screen"),
  helpScreen: $("help-screen"), rivalName: $("rival-name"),
};

const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed")) || (Date.now() % 1000000000);
const shot = params.get("shot");

const game = {
  difficulty: "keeper",
  rng: makeRng(seed),
  deck: [],
  hands: { player: [], rival: [] },
  scores: { player: 0, rival: 0 },
  tricksWon: { player: 0, rival: 0 },
  chainSuit: { player: null, rival: null },
  trump: "sun",
  trick: 1,
  leader: "player",
  leadCard: null,
  busy: true,
  over: false,
  focusIndex: 0,
  stats: { combos: 0, crowns: 0, sparks: 0, bestTrick: 0 },
  log: [],
};

function fitStage() {
  const scale = Math.min(innerWidth / 1280, innerHeight / 720);
  $("stage").style.transform = `scale(${scale})`;
}
addEventListener("resize", fitStage);
fitStage();
scatterStars($("stars"));

function logLine(text) {
  game.log.unshift(text);
  game.log = game.log.slice(0, 5);
  els.logList.innerHTML = game.log.map((line) => `<li>${line}</li>`).join("");
}

function setBanner(text) {
  els.banner.textContent = text;
}

function showCombos(combos) {
  els.comboLine.innerHTML = combos
    .map((combo) => `<span class="combo-chip">${combo.label}</span>`)
    .join("");
}

function chainLabel(side) {
  const suit = game.chainSuit[side];
  return suit ? `⛓ Chain: ${SUIT_BY_ID[suit].glyph} ${SUIT_BY_ID[suit].name} +2` : "No chain";
}

function renderScores(popSide) {
  for (const side of ["player", "rival"]) {
    const scoreEl = side === "player" ? els.playerScore : els.rivalScore;
    const trackEl = side === "player" ? els.playerTrack : els.rivalTrack;
    scoreEl.textContent = Math.max(0, game.scores[side]);
    trackEl.style.width = `${Math.min(100, (Math.max(0, game.scores[side]) / TARGET_SEALS) * 100)}%`;
    const tower = scoreEl.closest(".seal-total");
    if (popSide === side) {
      tower.classList.remove("pop");
      void tower.offsetWidth;
      tower.classList.add("pop");
    }
  }
  els.playerStat.textContent = `Tricks won ${game.tricksWon.player}`;
  els.rivalStat.textContent = `Tricks won ${game.tricksWon.rival}`;
  els.playerChain.textContent = chainLabel("player");
  els.rivalChain.textContent = chainLabel("rival");
  els.playerChain.classList.toggle("lit", Boolean(game.chainSuit.player));
  els.rivalChain.classList.toggle("lit", Boolean(game.chainSuit.rival));
  els.trickLabel.textContent = `Trick ${Math.min(game.trick, MAX_TRICKS)} / ${MAX_TRICKS}`;
  els.deckLabel.textContent = `Deck ${game.deck.length}`;
}

function renderWheel() {
  const trump = SUIT_BY_ID[game.trump];
  const next = SUIT_BY_ID[nextSuitId(game.trump)];
  els.trumpName.textContent = `${trump.glyph} ${trump.name}`;
  els.trumpName.style.color = trump.color;
  els.trumpNext.textContent = `next ${next.glyph} ${next.name} · trump beats the lead`;
  document.querySelectorAll(".wheel-suit").forEach((node) => {
    node.classList.toggle("active", node.dataset.wheel === game.trump);
  });
  const index = SUITS.findIndex((suit) => suit.id === game.trump);
  els.wheelHand.style.transform = `rotate(${180 + index * 90}deg)`;
}

function legalPlayerCards() {
  if (game.busy || game.over) return [];
  if (game.leader === "player" && !game.leadCard) return game.hands.player.slice();
  if (game.leader === "rival" && game.leadCard) {
    return legalAnswers(game.hands.player, game.leadCard.suit, game.trump);
  }
  return [];
}

function renderHands(dealtSide) {
  const legal = new Set(legalPlayerCards().map((card) => card.id));
  els.playerHand.innerHTML = "";
  game.hands.player.forEach((card, i) => {
    const el = cardElement(card, {
      interactive: true,
      legal: legal.has(card.id),
      keyHint: i + 1,
      dealt: dealtSide === "player",
    });
    if (i === game.focusIndex && legal.has(card.id)) el.classList.add("focused");
    el.addEventListener("click", () => playPlayerCard(card));
    el.addEventListener("mouseenter", () => {
      game.focusIndex = i;
      setBanner(legal.has(card.id)
        ? `${cardTitle(card)} — click to play`
        : `${cardTitle(card)} — must follow ${SUIT_BY_ID[game.leadCard?.suit || game.trump].name} or trump`);
    });
    els.playerHand.appendChild(el);
  });

  els.rivalHand.innerHTML = "";
  for (const card of game.hands.rival) {
    const guarded = card.rank === 11 || card.suit === game.trump;
    els.rivalHand.appendChild(cardElement(card, {
      guarded,
      dimmed: !guarded,
      dealt: dealtSide === "rival",
    }));
  }
  els.rivalIntent.textContent = rivalIntent({
    hand: game.hands.rival, trumpSuit: game.trump, scores: game.scores,
  });

  if (game.over) els.legalHint.textContent = "The clock has struck";
  else if (game.leader === "player" && !game.leadCard) {
    els.legalHint.textContent = "You lead — any card may open";
  } else if (game.leadCard && game.leader === "rival") {
    const led = SUIT_BY_ID[game.leadCard.suit];
    els.legalHint.textContent = `Answer ${led.glyph} ${led.name} or trump`;
  } else els.legalHint.textContent = "Rival is thinking…";
}

function renderSlots(leadCard, followCard, winner) {
  const bySide = { player: null, rival: null };
  if (leadCard) bySide[game.leader] = leadCard;
  if (followCard) bySide[game.leader === "player" ? "rival" : "player"] = followCard;
  for (const side of ["player", "rival"]) {
    const slot = side === "player" ? els.playerSlot : els.rivalSlot;
    slot.innerHTML = "";
    const card = bySide[side];
    if (!card) {
      slot.appendChild(emptySlotElement());
    } else {
      const el = cardElement(card, { extraClass: "played" });
      if (winner) el.classList.add(winner === side ? "trick-winner" : "trick-loser");
      slot.appendChild(el);
    }
  }
}

function renderAll(dealtSide) {
  renderScores();
  renderWheel();
  renderHands(dealtSide);
}

function drawUp() {
  for (const side of ["player", "rival"]) {
    while (game.hands[side].length < HAND_SIZE && game.deck.length > 0) {
      game.hands[side].push(game.deck.pop());
    }
    game.hands[side] = sortHand(game.hands[side]);
  }
}

function startMatch() {
  // Screenshot poses replay from the seed alone; live matches mix in the clock.
  game.rng = makeRng(shot ? seed : seed + (Date.now() % 9973));
  game.deck = shuffled(buildDeck(), game.rng);
  game.hands = { player: [], rival: [] };
  game.scores = { player: 0, rival: 0 };
  game.tricksWon = { player: 0, rival: 0 };
  game.chainSuit = { player: null, rival: null };
  game.trump = SUITS[Math.floor(game.rng() * 4)].id;
  game.trick = 1;
  game.leader = "player";
  game.leadCard = null;
  game.over = false;
  game.busy = false;
  game.stats = { combos: 0, crowns: 0, sparks: 0, bestTrick: 0 };
  game.log = [];
  els.rivalName.textContent = RIVALS[game.difficulty].title;
  drawUp();
  showCombos([]);
  logLine(`The clock opens on ${SUIT_BY_ID[game.trump].glyph} ${SUIT_BY_ID[game.trump].name}. First to ${TARGET_SEALS}.`);
  renderSlots(null, null, null);
  renderAll("player");
  setBanner(`Hour of ${SUIT_BY_ID[game.trump].name} — you lead. Read ${RIVALS[game.difficulty].name}'s open hand.`);
  playHourSound();
}

function removeFromHand(side, card) {
  game.hands[side] = game.hands[side].filter((c) => c.id !== card.id);
}

function playPlayerCard(card) {
  if (game.busy || game.over) return;
  if (!legalPlayerCards().some((c) => c.id === card.id)) return;
  playCardSound(card);
  removeFromHand("player", card);
  if (game.leader === "player") {
    game.leadCard = card;
    game.busy = true;
    renderSlots(card, null, null);
    renderHands();
    setBanner(`You lead ${describeCard(card)}. ${RIVALS[game.difficulty].name} weighs the answer…`);
    setTimeout(rivalAnswers, 780);
  } else {
    game.busy = true;
    renderSlots(game.leadCard, card, null);
    renderHands();
    setTimeout(() => finishTrick(card), 620);
  }
}

function rivalAnswers() {
  const card = chooseAnswer({
    hand: game.hands.rival,
    leadCard: game.leadCard,
    trumpSuit: game.trump,
    chainSuit: game.chainSuit,
    scores: game.scores,
  }, game.difficulty, game.rng);
  removeFromHand("rival", card);
  playCardSound(card);
  renderSlots(game.leadCard, card, null);
  renderHands();
  setBanner(`${RIVALS[game.difficulty].name} answers with ${describeCard(card)}.`);
  setTimeout(() => finishTrick(card), 760);
}

function rivalLeads() {
  const card = chooseLead({
    hand: game.hands.rival,
    playerHand: game.hands.player,
    trumpSuit: game.trump,
    scores: game.scores,
    trick: game.trick,
    difficulty: game.difficulty,
    rng: game.rng,
  });
  removeFromHand("rival", card);
  game.leadCard = card;
  game.busy = false;
  playCardSound(card);
  renderSlots(card, null, null);
  renderAll();
  const led = SUIT_BY_ID[card.suit];
  setBanner(`${RIVALS[game.difficulty].name} leads ${describeCard(card)} — follow ${led.glyph} ${led.name} or break with trump.`);
}

function finishTrick(followCard) {
  const outcome = resolveTrick({
    leader: game.leader,
    leadCard: game.leadCard,
    followCard,
    trumpSuit: game.trump,
    chainSuit: game.chainSuit,
  });
  game.scores.player = Math.max(0, game.scores.player + outcome.seals.player);
  game.scores.rival = Math.max(0, game.scores.rival + outcome.seals.rival);
  game.tricksWon[outcome.winner] += 1;
  game.chainSuit[outcome.winner] = outcome.winCard.suit;
  game.chainSuit[outcome.loser] = null;
  if (outcome.winner === "player") {
    game.stats.combos += outcome.combos.length;
    game.stats.bestTrick = Math.max(game.stats.bestTrick, outcome.seals.player);
    if (outcome.combos.some((c) => c.id === "crown")) game.stats.crowns += 1;
    if (outcome.combos.some((c) => c.id === "spark")) game.stats.sparks += 1;
  }
  renderSlots(game.leadCard, followCard, outcome.winner);
  renderScores(outcome.winner);
  renderHands();
  showCombos(outcome.combos);
  const winnerName = outcome.winner === "player" ? "You take" : `${RIVALS[game.difficulty].name} takes`;
  const gained = outcome.seals[outcome.winner];
  setBanner(`${winnerName} the trick with ${describeCard(outcome.winCard)} · +${gained} seals`);
  logLine(`T${game.trick}: ${describeCard(game.leadCard)} vs ${describeCard(followCard)} → ${outcome.winner === "player" ? "you" : RIVALS[game.difficulty].name} +${gained}`);
  playTrickSound(outcome.winner === "player");
  if (outcome.combos.some((c) => c.id === "bell")) setTimeout(playBellSound, 260);

  const matchDone =
    game.scores.player >= TARGET_SEALS ||
    game.scores.rival >= TARGET_SEALS ||
    game.trick >= MAX_TRICKS;
  setTimeout(() => {
    if (matchDone) return endMatch();
    game.trick += 1;
    game.trump = outcome.nextTrump;
    game.leader = game.leader === "player" ? "rival" : "player";
    game.leadCard = null;
    drawUp();
    showCombos([]);
    renderSlots(null, null, null);
    playHourSound();
    if (game.leader === "rival") {
      renderAll("player");
      setBanner(`The hour turns to ${SUIT_BY_ID[game.trump].glyph} ${SUIT_BY_ID[game.trump].name}. ${RIVALS[game.difficulty].name} leads…`);
      game.busy = true;
      setTimeout(rivalLeads, 820);
    } else {
      game.busy = false;
      renderAll("player");
      setBanner(`The hour turns to ${SUIT_BY_ID[game.trump].glyph} ${SUIT_BY_ID[game.trump].name} — you lead.`);
    }
  }, 1650);
}

function endMatch() {
  game.over = true;
  game.busy = true;
  let won;
  if (game.scores.player !== game.scores.rival) {
    won = game.scores.player > game.scores.rival;
  } else {
    won = game.tricksWon.player >= game.tricksWon.rival;
  }
  const rival = RIVALS[game.difficulty];
  els.endScreen.classList.remove("hidden");
  els.endScreen.classList.toggle("lost", !won);
  $("end-kicker").textContent = won ? "THE GARDEN CLOCK BOWS" : "THE HOUR BELONGS TO THE KEEPER";
  $("end-title").textContent = won ? "YOU WIN" : "YOU LOSE";
  $("end-story").textContent = won
    ? `You out-read ${rival.name}, ${rival.blurb}, and the clock strikes in your colours.`
    : `${rival.name}, ${rival.blurb}, keeps the clock — study the open hand and strike again.`;
  $("end-player").textContent = game.scores.player;
  $("end-rival").textContent = game.scores.rival;
  $("end-rival-name").textContent = rival.name.toUpperCase();
  $("end-stats").innerHTML = [
    `Tricks won ${game.tricksWon.player}–${game.tricksWon.rival}`,
    `Combos landed ${game.stats.combos}`,
    `Best trick +${game.stats.bestTrick} seals`,
    `Crowns stolen with ${game.stats.crowns}`,
    `Sparks cashed ${game.stats.sparks}`,
  ].map((stat) => `<li>${stat}</li>`).join("");
  if (won) launchConfetti($("confetti"), SUITS.map((suit) => suit.color).concat("#f2b544"));
  else $("confetti").innerHTML = "";
  renderAll();
  playEndSound(won);
}

function showTitle() {
  els.endScreen.classList.add("hidden");
  els.titleScreen.classList.remove("hidden");
  buildTitleFan();
}

function beginFromTitle() {
  els.titleScreen.classList.add("hidden");
  els.endScreen.classList.add("hidden");
  startMatch();
}

/** A decorative fan of real card faces behind the title panel. */
function buildTitleFan() {
  const fan = $("title-fan");
  fan.innerHTML = "";
  const showcase = [
    { card: { id: "sun-11", suit: "sun", rank: 11 }, left: 52, top: 300, rot: -14 },
    { card: { id: "leaf-7", suit: "leaf", rank: 7 }, left: 118, top: 408, rot: -6 },
    { card: { id: "moon-2", suit: "moon", rank: 2 }, left: 1062, top: 408, rot: 7 },
    { card: { id: "star-10", suit: "star", rank: 10 }, left: 1128, top: 292, rot: 15 },
    { card: { id: "moon-9", suit: "moon", rank: 9 }, left: 84, top: 120, rot: -9 },
    { card: { id: "sun-8", suit: "sun", rank: 8 }, left: 1096, top: 112, rot: 10 },
  ];
  for (const spot of showcase) {
    const el = cardElement(spot.card, {});
    el.style.left = `${spot.left}px`;
    el.style.top = `${spot.top}px`;
    el.style.transform = `rotate(${spot.rot}deg)`;
    fan.appendChild(el);
  }
}

document.querySelectorAll(".rival-choice").forEach((button) => {
  button.addEventListener("click", () => {
    game.difficulty = button.dataset.rival;
    document.querySelectorAll(".rival-choice").forEach((b) => {
      b.classList.toggle("chosen", b === button);
    });
    playHourSound();
  });
});
$("start-button").addEventListener("click", beginFromTitle);
$("again-button").addEventListener("click", beginFromTitle);
$("menu-button").addEventListener("click", showTitle);
$("restart-button").addEventListener("click", () => {
  els.titleScreen.classList.add("hidden");
  els.endScreen.classList.add("hidden");
  startMatch();
});
$("help-button").addEventListener("click", () => els.helpScreen.classList.remove("hidden"));
$("help-close").addEventListener("click", () => els.helpScreen.classList.add("hidden"));
$("sound-button").addEventListener("click", () => {
  const nowMuted = toggleMute();
  $("sound-button").textContent = nowMuted ? "♪ Sound off" : "♪ Sound on";
});

addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (!els.helpScreen.classList.contains("hidden")) {
    if (key === "escape" || key === "h") els.helpScreen.classList.add("hidden");
    return;
  }
  if (key === "h") return els.helpScreen.classList.remove("hidden");
  if (key === "m") return $("sound-button").click();
  if (!els.titleScreen.classList.contains("hidden")) {
    if (key === " " || key === "enter") { event.preventDefault(); beginFromTitle(); }
    return;
  }
  if (!els.endScreen.classList.contains("hidden")) {
    if (key === "r" || key === "enter" || key === " ") beginFromTitle();
    return;
  }
  if (key === "r") return startMatch();
  const legal = legalPlayerCards();
  if (/^[1-6]$/.test(key)) {
    const card = game.hands.player[Number(key) - 1];
    if (card) playPlayerCard(card);
    return;
  }
  if (key === "arrowright" || key === "arrowleft") {
    const dir = key === "arrowright" ? 1 : -1;
    for (let step = 1; step <= game.hands.player.length; step += 1) {
      const next = (game.focusIndex + dir * step + game.hands.player.length * 2) % game.hands.player.length;
      if (legal.some((c) => c.id === game.hands.player[next].id)) {
        game.focusIndex = next;
        break;
      }
    }
    renderHands();
    return;
  }
  if (key === "enter" || key === " ") {
    event.preventDefault();
    const card = game.hands.player[game.focusIndex];
    if (card) playPlayerCard(card);
  }
});

/**
 * Screenshot poses (?shot=table|title|win|loss): real game states, staged
 * deterministically so the cover shows a rich mid-duel table every time.
 */
function stageShotPose() {
  if (shot === "title") {
    startMatch();
    showTitle();
    return true;
  }
  if (!shot) return false;
  startMatch();
  els.titleScreen.classList.add("hidden");
  const pick = (suit, rank) => ({ id: `${suit}-${rank}`, suit, rank });
  if (shot === "table") {
    game.trick = 6;
    game.trump = "moon";
    game.leader = "rival";
    game.scores = { player: 14, rival: 11 };
    game.tricksWon = { player: 3, rival: 2 };
    game.chainSuit = { player: "moon", rival: null };
    game.deck = game.deck.slice(0, 16);
    game.hands.rival = sortHand([
      pick("sun", 11), pick("moon", 9), pick("star", 7),
      pick("leaf", 5), pick("star", 2), pick("sun", 4),
    ]);
    game.hands.player = sortHand([
      pick("sun", 10), pick("leaf", 11), pick("moon", 7),
      pick("moon", 3), pick("star", 9), pick("leaf", 2),
    ]);
    game.leadCard = pick("leaf", 8);
    game.busy = false;
    game.log = [
      "T5: 9☾ vs 6☾ → you +6",
      "T4: ♛★ vs 10★ → Sinta +5",
      "T3: 2❧ vs 9❧ → you +2 spark",
    ];
    els.logList.innerHTML = game.log.map((line) => `<li>${line}</li>`).join("");
    renderSlots(game.leadCard, null, null);
    renderAll();
    showCombos([{ id: "chain", label: "⛓ CHAIN armed · win with ☾ MOON for +2" }]);
    setBanner("Sinta leads 8❧ — follow Leaf, or break in with Moon trump.");
    return true;
  }
  if (shot === "win" || shot === "loss") {
    const won = shot === "win";
    game.trick = 9;
    game.trump = "star";
    game.scores = won ? { player: 30, rival: 19 } : { player: 17, rival: 29 };
    game.tricksWon = won ? { player: 6, rival: 3 } : { player: 3, rival: 6 };
    game.stats = won ? { combos: 5, crowns: 1, sparks: 2, bestTrick: 8 } : { combos: 2, crowns: 0, sparks: 1, bestTrick: 5 };
    game.deck = game.deck.slice(0, 10);
    game.hands.player = sortHand([pick("sun", 6), pick("leaf", 4), pick("moon", 10)]);
    game.hands.rival = sortHand([pick("star", 5), pick("sun", 3), pick("leaf", 9)]);
    game.leader = "player";
    renderSlots(pick("star", 11), pick("star", 8), won ? "player" : "rival");
    endMatch();
    return true;
  }
  return false;
}

if (!stageShotPose()) {
  startMatch();
  showTitle();
}
