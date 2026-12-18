// render.js — every card face is drawn here as inline SVG; no image files.
import { SUIT_BY_ID, cardTitle, rankLabel, specialOf } from "./cards.js";

/** Original suit emblems: a rayed sun, a veined leaf, a crescent, a comet-star. */
export function suitArt(suitId) {
  const color = SUIT_BY_ID[suitId].color;
  if (suitId === "sun") {
    const rays = Array.from({ length: 8 }, (_, i) => {
      const a = (i * Math.PI) / 4;
      const x1 = 32 + Math.cos(a) * 15, y1 = 32 + Math.sin(a) * 15;
      const x2 = 32 + Math.cos(a) * 26, y2 = 32 + Math.sin(a) * 26;
      return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="5" stroke-linecap="round"/>`;
    }).join("");
    return `<svg viewBox="0 0 64 64" aria-hidden="true">${rays}<circle cx="32" cy="32" r="13" fill="${color}"/><circle cx="27" cy="30" r="2.2" fill="#fff6e3"/><circle cx="37" cy="30" r="2.2" fill="#fff6e3"/><path d="M26 37 Q32 42 38 37" stroke="#fff6e3" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>`;
  }
  if (suitId === "leaf") {
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M50 8 C26 12 12 26 12 50 C36 50 50 36 50 8 Z" fill="${color}"/><path d="M16 48 C26 34 36 24 47 13" stroke="#eafff1" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M24 40 L34 40 M30 31 L41 31 M37 22 L46 22" stroke="#eafff1" stroke-width="2.2" stroke-linecap="round" opacity="0.75"/><path d="M13 51 C10 55 8 57 5 59" stroke="${color}" stroke-width="4" fill="none" stroke-linecap="round"/></svg>`;
  }
  if (suitId === "moon") {
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M44 6 A27 27 0 1 0 44 58 A21 21 0 1 1 44 6 Z" fill="${color}"/><circle cx="47" cy="16" r="3" fill="${color}"/><circle cx="53" cy="30" r="2.2" fill="${color}"/><circle cx="46" cy="45" r="2.6" fill="${color}"/><circle cx="24" cy="26" r="2" fill="#dbe7ff"/><circle cx="19" cy="38" r="1.6" fill="#dbe7ff"/></svg>`;
  }
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 4 L39 24 L60 24 L43 37 L49 58 L32 45 L15 58 L21 37 L4 24 L25 24 Z" fill="${color}"/><path d="M32 14 L36 26 L48 26 L38 34 L42 46 L32 38 L22 46 L26 34 L16 26 L28 26 Z" fill="#ffd7f0" opacity="0.85"/><circle cx="32" cy="32" r="4" fill="#fff6e3"/></svg>`;
}

function cornerHtml(card, side) {
  return `<span class="corner ${side}"><span class="rank">${rankLabel(card.rank)}</span><span class="pip">${SUIT_BY_ID[card.suit].glyph}</span></span>`;
}

/**
 * Build one card element. `options`: interactive (a real button), legal,
 * guarded (rival card the intent line is about), dimmed, keyHint (1-6),
 * dealt (deal-in animation), extraClass.
 */
export function cardElement(card, options = {}) {
  const el = document.createElement(options.interactive ? "button" : "div");
  el.className = `card suit-${card.suit}`;
  if (options.interactive) {
    el.type = "button";
    el.classList.add(options.legal ? "legal" : "illegal");
    el.disabled = !options.legal;
  }
  if (options.guarded) el.classList.add("guarded");
  if (options.dimmed) el.classList.add("dimmed");
  if (options.dealt) el.classList.add("dealt");
  if (options.extraClass) el.classList.add(options.extraClass);
  el.dataset.cardId = card.id;
  el.title = cardTitle(card);
  el.setAttribute("aria-label", cardTitle(card));

  const special = specialOf(card);
  const tag = special ? `<span class="special-tag tag-${special.id}">${special.label}</span>` : "";
  const pips = Array.from(
    { length: Math.min(card.rank, 10) },
    () => "<i></i>",
  ).join("");
  const key = options.keyHint ? `<span class="key-hint">${options.keyHint}</span>` : "";
  el.innerHTML =
    cornerHtml(card, "tl") +
    tag +
    `<span class="art">${suitArt(card.suit)}</span>` +
    `<span class="pips">${pips}</span>` +
    key +
    `<span class="card-name">${SUIT_BY_ID[card.suit].name}</span>` +
    cornerHtml(card, "br");
  return el;
}

/** A face-down-feeling empty trick slot. */
export function emptySlotElement() {
  const el = document.createElement("span");
  el.className = "slot-empty";
  el.textContent = "◐";
  return el;
}

/** Scatter the twinkling backdrop stars once, deterministically. */
export function scatterStars(container, count = 90) {
  let seed = 1234567;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < count; i += 1) {
    const star = document.createElement("i");
    star.style.left = `${(rand() * 100).toFixed(2)}%`;
    star.style.top = `${(rand() * 52).toFixed(2)}%`;
    star.style.animationDelay = `${(rand() * 2.6).toFixed(2)}s`;
    const size = rand() > 0.85 ? 4 : 3;
    star.style.width = `${size}px`;
    star.style.height = `${size}px`;
    container.appendChild(star);
  }
}

/** Confetti in the four suit colours for the win screen. */
export function launchConfetti(container, colors) {
  container.innerHTML = "";
  for (let i = 0; i < 130; i += 1) {
    const piece = document.createElement("i");
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = colors[i % colors.length];
    piece.style.animationDuration = `${2.4 + Math.random() * 2.2}s`;
    piece.style.animationDelay = `${Math.random() * 0.9}s`;
    piece.style.transform = `rotate(${Math.random() * 360}deg)`;
    container.appendChild(piece);
  }
}
