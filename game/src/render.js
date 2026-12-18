// render.js — turning cards and state into DOM. Suit glyphs are hand-drawn
// inline SVG shapes (flame, leaf, drop, star) so suits read by shape and
// colour together, never by text alone.

import { SUITS, ABILITIES } from "./deck.js";

const SUIT_ART = {
  ember:
    '<svg viewBox="0 0 64 64" aria-hidden="true">' +
    '<path d="M32 4 C38 16 50 22 50 38 A18 18 0 1 1 14 38 C14 27 21 20 26 12 C27 19 30 22 33 24 C31 16 31 9 32 4 Z" fill="#e8590c"/>' +
    '<path d="M32 26 C36 33 42 36 42 44 A10 10 0 1 1 22 44 C22 37 27 32 32 26 Z" fill="#ffb347"/>' +
    '<path d="M32 40 C34 44 37 46 37 50 A5 5 0 1 1 27 50 C27 46 30 43 32 40 Z" fill="#ffe9bd"/>' +
    "</svg>",
  tide:
    '<svg viewBox="0 0 64 64" aria-hidden="true">' +
    '<path d="M32 4 C32 4 12 30 12 42 A20 20 0 0 0 52 42 C52 30 32 4 32 4 Z" fill="#1d86b8"/>' +
    '<path d="M32 16 C32 16 20 33 20 42 A12 12 0 0 0 44 42 C44 33 32 16 32 16 Z" fill="#5ec2e8"/>' +
    '<ellipse cx="25" cy="42" rx="4.5" ry="7" fill="#d8f6ff" transform="rotate(-18 25 42)"/>' +
    "</svg>",
  thorn:
    '<svg viewBox="0 0 64 64" aria-hidden="true">' +
    '<path d="M54 8 C34 10 14 22 12 44 C11 52 14 56 14 56 C14 56 20 58 28 55 C46 48 54 30 54 8 Z" fill="#2f8f3a"/>' +
    '<path d="M16 52 C26 36 38 24 50 14" stroke="#cdeeb4" stroke-width="4" fill="none" stroke-linecap="round"/>' +
    '<path d="M28 38 L36 38 M34 30 L42 29 M23 45 L30 46" stroke="#cdeeb4" stroke-width="3" stroke-linecap="round"/>' +
    "</svg>",
  star:
    '<svg viewBox="0 0 64 64" aria-hidden="true">' +
    '<path d="M32 3 L39 24 L61 24 L43 37 L50 59 L32 45 L14 59 L21 37 L3 24 L25 24 Z" fill="#8e4fd6" stroke="#5b2d8f" stroke-width="2.5" stroke-linejoin="round"/>' +
    '<path d="M32 14 L36 26 L48 26 L38 34 L42 46 L32 38 L22 46 L26 34 L16 26 L28 26 Z" fill="#d8b4ff"/>' +
    "</svg>",
};

export function suitGlyph(suit) {
  return SUIT_ART[suit];
}

export function suitChip(suit) {
  const chip = document.createElement("span");
  chip.className = "wheel-row";
  chip.innerHTML =
    '<span style="display:inline-block;width:18px;height:18px">' + SUIT_ART[suit] + "</span>" +
    "<span>" + SUITS[suit].label + "</span>";
  return chip;
}

// Build one card element. Options: mini (opponent hand), comboBonus badge,
// keyHint number, extraClass for animations, title tooltip text.
export function buildCardElement(card, options = {}) {
  const element = document.createElement("div");
  element.className =
    "card suit-" + card.suit +
    (options.mini ? " mini" : "") +
    (options.extraClass ? " " + options.extraClass : "");
  element.dataset.uid = String(card.uid);
  const abilityText = card.ability ? ABILITIES[card.ability].text : "No ability — raw power";
  element.title = card.name + " · " + SUITS[card.suit].label + " · power " + card.power +
    " · cost " + card.cost + " · " + abilityText;
  element.innerHTML =
    '<div class="card-top"><div class="power">' + card.power + '</div>' +
    '<div class="cost" title="energy cost">' + card.cost + "</div></div>" +
    '<div class="suit-art">' + SUIT_ART[card.suit] + "</div>" +
    '<div class="card-name">' + card.name + "</div>" +
    '<div class="card-suit">' + SUITS[card.suit].label + "</div>" +
    (card.ability && !options.mini
      ? '<div class="card-ability">' + abilityText + "</div>"
      : "");
  if (options.comboBonus) {
    const badge = document.createElement("div");
    badge.className = "combo-badge";
    badge.textContent = "Kindred +" + options.comboBonus;
    element.appendChild(badge);
  }
  if (options.keyHint) {
    const hint = document.createElement("div");
    hint.className = "key-hint";
    hint.textContent = String(options.keyHint);
    element.appendChild(hint);
  }
  if (options.dealDelay !== undefined) {
    element.style.animationDelay = options.dealDelay + "ms";
  }
  return element;
}

// The counter wheel, as four readable rows for the left rail.
export function buildWheelDiagram(container) {
  container.innerHTML = "";
  const rows = [
    ["ember", "thorn"],
    ["thorn", "tide"],
    ["tide", "ember"],
  ];
  for (const [winner, loser] of rows) {
    const row = document.createElement("div");
    row.className = "wheel-row";
    row.innerHTML =
      '<span style="display:inline-block;width:18px;height:18px">' + SUIT_ART[winner] + "</span>" +
      "<span>" + SUITS[winner].label + '</span><span class="arrow">▶</span>' +
      '<span style="display:inline-block;width:18px;height:18px">' + SUIT_ART[loser] + "</span>" +
      "<span>" + SUITS[loser].label + "</span>";
    container.appendChild(row);
  }
  const starRow = document.createElement("div");
  starRow.className = "wheel-row";
  starRow.innerHTML =
    '<span style="display:inline-block;width:18px;height:18px">' + SUIT_ART.star + "</span>" +
    "<span>STAR</span><span class=\"arrow\">wild +2 vs any</span>";
  container.appendChild(starRow);
}

// Floating damage / heal numbers over the table.
export function spawnFloater(layer, x, y, text, kind) {
  const floater = document.createElement("div");
  floater.className = "floater" + (kind ? " " + kind : "");
  floater.textContent = text;
  floater.style.left = x + "px";
  floater.style.top = y + "px";
  layer.appendChild(floater);
  window.setTimeout(() => floater.remove(), 1600);
}

// Victory confetti on the full-stage canvas. `seededRandom` keeps the
// screenshot pose deterministic; live play passes Math.random.
export function launchConfetti(canvas, seededRandom, pieceCount = 170) {
  const context = canvas.getContext("2d");
  const colors = ["#ffb347", "#ff7a1a", "#5ec2e8", "#a5d98a", "#d8b4ff", "#ffe9bd"];
  const pieces = [];
  for (let i = 0; i < pieceCount; i++) {
    pieces.push({
      x: seededRandom() * canvas.width,
      y: -30 - seededRandom() * canvas.height * 0.55,
      width: 7 + seededRandom() * 8,
      height: 10 + seededRandom() * 12,
      speed: 130 + seededRandom() * 190,
      drift: (seededRandom() - 0.5) * 90,
      angle: seededRandom() * Math.PI,
      spin: (seededRandom() - 0.5) * 7,
      color: colors[Math.floor(seededRandom() * colors.length)],
    });
  }
  let lastTime = performance.now();
  let elapsed = 0;
  function frame(now) {
    const delta = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    elapsed += delta;
    context.clearRect(0, 0, canvas.width, canvas.height);
    for (const piece of pieces) {
      piece.y += piece.speed * delta;
      piece.x += piece.drift * delta;
      piece.angle += piece.spin * delta;
      context.save();
      context.translate(piece.x, piece.y);
      context.rotate(piece.angle);
      context.fillStyle = piece.color;
      context.fillRect(-piece.width / 2, -piece.height / 2, piece.width, piece.height);
      context.restore();
    }
    if (elapsed < 4.2) {
      requestAnimationFrame(frame);
    } else {
      context.clearRect(0, 0, canvas.width, canvas.height);
    }
  }
  requestAnimationFrame(frame);
}

// Draw one frozen confetti frame (for the deterministic win screenshot).
export function drawFrozenConfetti(canvas, seededRandom, pieceCount = 150) {
  const context = canvas.getContext("2d");
  const colors = ["#ffb347", "#ff7a1a", "#5ec2e8", "#a5d98a", "#d8b4ff", "#ffe9bd"];
  context.clearRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < pieceCount; i++) {
    const x = seededRandom() * canvas.width;
    const y = seededRandom() * canvas.height * 0.82;
    context.save();
    context.translate(x, y);
    context.rotate(seededRandom() * Math.PI);
    context.fillStyle = colors[Math.floor(seededRandom() * colors.length)];
    context.fillRect(-5, -8, 7 + seededRandom() * 8, 10 + seededRandom() * 12);
    context.restore();
  }
}
