// main.js — Ember Duel game flow: title, rounds, playing cards into lanes,
// the clash, and the win/loss screens. Rules live in battle.js, Vex's brain
// in opponent.js, DOM building in render.js; this file wires them together.

import {
  buildDeck, cardByName, describeCombo, drawUpTo, kindredBonuses, makeSeededRandom,
} from "./deck.js";
import {
  LANE_NAMES, STARTING_LIFE, duelOutcome, energyForRound, resolveRound,
} from "./battle.js";
import { describeIntent, planOpponentRound } from "./opponent.js";
import {
  buildCardElement, buildWheelDiagram, drawFrozenConfetti, launchConfetti, spawnFloater,
} from "./render.js";
import { bindKeyboard } from "./input.js";
import {
  isMuted, soundClash, soundDefeat, soundError, soundHeal, soundHurt, soundPlayCard,
  soundRecall, soundSelect, soundVictory, toggleMute,
} from "./audio.js";

const $ = (id) => document.getElementById(id);
const els = {
  stage: $("stage"), confetti: $("confetti"),
  title: $("title-screen"), table: $("table-screen"), end: $("end-screen"),
  help: $("help-overlay"), titleFan: $("title-fan"),
  opponentLifeFill: $("opponent-life-fill"), opponentLifeText: $("opponent-life-text"),
  playerLifeFill: $("player-life-fill"), playerLifeText: $("player-life-text"),
  opponentHand: $("opponent-hand"), roundText: $("round-text"), energyText: $("energy-text"),
  intentText: $("intent-text"), wheel: $("wheel-diagram"), log: $("duel-log"),
  lanes: $("lanes"), scoreOpponent: $("score-opponent"), scorePlayer: $("score-player"),
  energyPips: $("energy-pips"), comboText: $("combo-text"),
  redrawButton: $("redraw-button"), endTurnButton: $("end-turn-button"),
  helpButton: $("help-button"), muteButton: $("mute-button"),
  handLabel: $("hand-label"), playerHand: $("player-hand"), floaterLayer: $("floater-layer"),
  endKicker: $("end-kicker"), endTitle: $("end-title"), endSubtitle: $("end-subtitle"),
  endStats: $("end-stats"),
};

let state = null;

function freshDuelist(random) {
  return {
    life: STARTING_LIFE, energy: 0, hand: [], lanes: [null, null, null],
    deck: buildDeck(random), discard: [],
  };
}

function newGame(seed) {
  const random = makeSeededRandom(seed);
  state = {
    random, round: 1, phase: "play",
    player: freshDuelist(random), opponent: freshDuelist(random),
    selectedUid: null, highlightLane: 1, redrawUsed: false,
    intent: "", log: [], verdicts: [null, null, null], laneGlow: [null, null, null],
    anim: { deal: true, reveal: true, snapUid: null, shakeLane: null },
    stats: { damageDealt: 0, damageTaken: 0, lanesWon: 0, bestCombo: 0 },
  };
  startRound();
}

function addLog(line) {
  state.log.push(line);
  if (state.log.length > 30) state.log.shift();
}

function startRound() {
  const energy = energyForRound(state.round);
  state.player.energy = energy;
  state.opponent.energy = energy;
  state.player.lanes = [null, null, null];
  state.verdicts = [null, null, null];
  state.laneGlow = [null, null, null];
  state.selectedUid = null;
  state.redrawUsed = false;
  drawUpTo(state, "player", 5);
  drawUpTo(state, "opponent", 5);
  state.intent = planOpponentRound(state);
  state.anim = { deal: true, reveal: true, snapUid: null, shakeLane: null };
  addLog("Round " + state.round + " — energy " + energy + ". Vex commits face-up.");
  renderAll();
}

function selectedCard() {
  return state.player.hand.find((card) => card.uid === state.selectedUid) || null;
}

function selectHand(index) {
  if (!state || state.phase !== "play") return;
  const card = state.player.hand[index];
  if (!card) return;
  state.selectedUid = state.selectedUid === card.uid ? null : card.uid;
  soundSelect();
  renderAll();
}

function playSelectedToLane(lane) {
  if (!state || state.phase !== "play") return;
  state.highlightLane = lane;
  const card = selectedCard();
  if (!card) { renderAll(); return; }
  if (state.player.lanes[lane]) {
    addLog(LANE_NAMES[lane] + " is occupied — click your card there to take it back.");
    soundError(); renderAll(); return;
  }
  if (card.cost > state.player.energy) {
    addLog(card.name + " costs " + card.cost + " energy; you have " + state.player.energy + ".");
    soundError(); renderAll(); return;
  }
  state.player.hand = state.player.hand.filter((held) => held.uid !== card.uid);
  state.player.lanes[lane] = card;
  state.player.energy -= card.cost;
  state.selectedUid = null;
  state.anim.snapUid = card.uid;
  const combo = describeCombo(state.player.lanes);
  if (combo) state.stats.bestCombo = Math.max(state.stats.bestCombo, combo.count);
  soundPlayCard();
  renderAll();
}

function recallLaneCard(lane) {
  if (!state || state.phase !== "play") return;
  const card = state.player.lanes[lane];
  if (!card) return;
  state.player.lanes[lane] = null;
  state.player.hand.push(card);
  state.player.energy += card.cost;
  state.selectedUid = card.uid;
  soundRecall();
  renderAll();
}

function redrawSelected() {
  if (!state || state.phase !== "play") return;
  const card = selectedCard();
  if (state.redrawUsed) { addLog("Redraw already used this round."); soundError(); renderAll(); return; }
  if (!card) { addLog("Select a hand card first, then redraw it."); soundError(); renderAll(); return; }
  state.player.hand = state.player.hand.filter((held) => held.uid !== card.uid);
  state.player.discard.push(card);
  state.selectedUid = null;
  state.redrawUsed = true;
  drawUpTo(state, "player", state.player.hand.length + 1);
  addLog("You redraw " + card.name + " for a fresh card.");
  soundRecall();
  renderAll();
}

function laneCenter(lane) {
  const laneEl = els.lanes.children[lane];
  const stageRect = els.stage.getBoundingClientRect();
  const rect = laneEl.getBoundingClientRect();
  const scale = stageRect.width / 1280;
  return {
    x: (rect.left + rect.width / 2 - stageRect.left) / scale,
    y: (rect.top + rect.height / 2 - stageRect.top) / scale,
  };
}

function endTurn() {
  if (!state || state.phase !== "play") return;
  state.phase = "clash";
  state.selectedUid = null;
  const results = resolveRound(state);
  renderAll();
  let lane = 0;
  const clashNextLane = () => {
    if (lane >= 3) { finishClash(); return; }
    const result = results[lane];
    state.verdicts[lane] = result.verdict;
    state.laneGlow[lane] = result.winner === "draw" ? null : result.winner;
    state.anim.shakeLane = result.winner === "draw" ? null : lane;
    const center = laneCenter(lane);
    if (result.winner === "player") {
      state.opponent.life -= result.damage;
      state.stats.damageDealt += result.damage;
      state.stats.lanesWon += 1;
      if (result.heal) state.player.life = Math.min(STARTING_LIFE, state.player.life + result.heal);
      spawnFloater(els.floaterLayer, center.x, center.y - 90, "−" + result.damage + " Vex", "hurt");
      soundClash();
    } else if (result.winner === "opponent") {
      state.player.life -= result.damage;
      state.stats.damageTaken += result.damage;
      if (result.heal) state.opponent.life = Math.min(STARTING_LIFE, state.opponent.life + result.heal);
      spawnFloater(els.floaterLayer, center.x, center.y + 90, "−" + result.damage + " you", "hurt");
      soundHurt();
    } else {
      spawnFloater(els.floaterLayer, center.x, center.y, "held", "");
      soundClash();
    }
    if (result.heal) {
      spawnFloater(els.floaterLayer, center.x + 70, center.y, "+" + result.heal + " heal", "heal");
      soundHeal();
    }
    addLog(LANE_NAMES[lane] + ": " + result.verdict + ".");
    lane += 1;
    renderAll();
    window.setTimeout(clashNextLane, 780);
  };
  window.setTimeout(clashNextLane, 350);
}

function finishClash() {
  for (const side of ["player", "opponent"]) {
    for (const card of state[side].lanes) {
      if (card) state[side].discard.push(card);
    }
  }
  const outcome = duelOutcome(state);
  if (outcome) {
    state.phase = "over";
    window.setTimeout(() => showEndScreen(outcome), 850);
    renderAll();
    return;
  }
  state.round += 1;
  state.phase = "play";
  startRound();
}

function showEndScreen(outcome, frozenConfettiRandom) {
  const won = outcome === "win";
  els.endKicker.textContent = won ? "THE LANTERNS BOW TO YOU" : outcome === "draw" ? "BOTH LANTERNS GUTTER" : "YOUR LANTERN GOES DARK";
  els.endTitle.textContent = won ? "VICTORY" : outcome === "draw" ? "DRAW" : "DEFEAT";
  els.endTitle.className = won ? "" : "defeat";
  els.endSubtitle.textContent = won
    ? "Vex's lantern gutters out — the table is yours, Ember Duelist."
    : outcome === "draw"
      ? "Two lanterns, one breath of wind. Neither duelist yields."
      : "Vex smiles behind her lantern. Shuffle up and read her better.";
  const stats = [
    [Math.max(0, state.player.life) + " – " + Math.max(0, state.opponent.life), "FINAL LIFE"],
    [state.round, "ROUNDS"],
    [state.stats.damageDealt, "DAMAGE DEALT"],
    [state.stats.lanesWon, "LANES WON"],
    [state.stats.bestCombo >= 2 ? "×" + state.stats.bestCombo : "—", "BEST KINDRED"],
  ];
  els.endStats.innerHTML = stats
    .map(([num, label]) => '<div class="stat-chip"><div class="stat-num">' + num +
      '</div><div class="stat-label">' + label + "</div></div>")
    .join("");
  els.end.classList.remove("hidden");
  if (won) {
    if (frozenConfettiRandom) drawFrozenConfetti(els.confetti, frozenConfettiRandom);
    else { launchConfetti(els.confetti, Math.random); soundVictory(); }
  } else if (!frozenConfettiRandom) {
    soundDefeat();
  }
}

function showScreen(name) {
  els.title.classList.toggle("hidden", name !== "title");
  els.table.classList.toggle("hidden", name !== "table");
  if (name !== "table") els.end.classList.add("hidden");
}

function renderHeader() {
  const setLife = (fill, text, life) => {
    fill.style.width = Math.max(0, (life / STARTING_LIFE) * 100) + "%";
    text.textContent = Math.max(0, life) + " / " + STARTING_LIFE;
  };
  setLife(els.opponentLifeFill, els.opponentLifeText, state.opponent.life);
  setLife(els.playerLifeFill, els.playerLifeText, state.player.life);
  els.roundText.textContent = "ROUND " + state.round;
  els.energyText.textContent = "Energy " + state.player.energy + " / " + energyForRound(state.round);
  els.scoreOpponent.textContent = Math.max(0, state.opponent.life);
  els.scorePlayer.textContent = Math.max(0, state.player.life);
  els.energyPips.innerHTML = "";
  for (let i = 0; i < energyForRound(state.round); i++) {
    const pip = document.createElement("div");
    pip.className = "pip" + (i < state.player.energy ? " full" : "");
    els.energyPips.appendChild(pip);
  }
  els.opponentHand.innerHTML = "";
  state.opponent.hand.forEach((card, index) => {
    els.opponentHand.appendChild(buildCardElement(card, {
      mini: true,
      extraClass: state.anim.deal ? "dealt" : "",
      dealDelay: index * 70,
    }));
  });
}

function renderLanes() {
  const playerBonuses = kindredBonuses(state.player.lanes);
  const opponentBonuses = kindredBonuses(state.opponent.lanes);
  els.lanes.innerHTML = "";
  for (let lane = 0; lane < 3; lane++) {
    const laneEl = document.createElement("div");
    laneEl.className = "lane" +
      (state.highlightLane === lane && state.phase === "play" ? " highlighted" : "") +
      (state.laneGlow[lane] === "player" ? " won-hero" : "") +
      (state.laneGlow[lane] === "opponent" ? " won-foe" : "");
    const name = document.createElement("div");
    name.className = "lane-name";
    name.textContent = LANE_NAMES[lane].toUpperCase() + " · " + "QWE"[lane];
    laneEl.appendChild(name);

    const opponentSlot = document.createElement("div");
    opponentSlot.className = "lane-slot";
    const opponentCard = state.opponent.lanes[lane];
    if (opponentCard) {
      opponentSlot.appendChild(buildCardElement(opponentCard, {
        comboBonus: opponentBonuses.get(opponentCard.uid),
        extraClass: (state.anim.reveal ? "revealed" : "") +
          (state.anim.shakeLane === lane && state.laneGlow[lane] === "player" ? " shake" : ""),
        dealDelay: lane * 130,
      }));
    } else {
      opponentSlot.innerHTML = '<div class="slot-empty">Vex leaves<br>this lane open</div>';
    }
    laneEl.appendChild(opponentSlot);

    const badge = document.createElement("div");
    badge.className = "vs-badge";
    badge.textContent = "VS";
    laneEl.appendChild(badge);

    const playerSlot = document.createElement("div");
    playerSlot.className = "lane-slot";
    const playerCard = state.player.lanes[lane];
    if (playerCard) {
      const cardEl = buildCardElement(playerCard, {
        comboBonus: playerBonuses.get(playerCard.uid),
        extraClass: (state.anim.snapUid === playerCard.uid ? "played-snap" : "") +
          (state.anim.shakeLane === lane && state.laneGlow[lane] === "opponent" ? " shake" : ""),
      });
      cardEl.title += " — click to take back";
      cardEl.addEventListener("click", () => recallLaneCard(lane));
      playerSlot.appendChild(cardEl);
    } else {
      const playable = state.phase === "play" && selectedCard() &&
        selectedCard().cost <= state.player.energy;
      playerSlot.innerHTML = '<div class="slot-empty' + (playable ? " playable" : "") + '">' +
        (playable ? "Play " + selectedCard().name + " here" : "Your card<br>goes here") + "</div>";
    }
    playerSlot.addEventListener("click", () => {
      if (!state.player.lanes[lane]) playSelectedToLane(lane);
    });
    laneEl.appendChild(playerSlot);

    const verdict = document.createElement("div");
    verdict.className = "lane-verdict";
    verdict.textContent = state.verdicts[lane] || "";
    laneEl.appendChild(verdict);
    els.lanes.appendChild(laneEl);
  }
}

function renderHand() {
  els.playerHand.innerHTML = "";
  state.player.hand.forEach((card, index) => {
    const cardEl = buildCardElement(card, {
      keyHint: index + 1,
      extraClass: state.anim.deal ? "dealt" : "",
      dealDelay: index * 80,
    });
    if (card.uid === state.selectedUid) cardEl.classList.add("selected");
    if (card.cost > state.player.energy) cardEl.classList.add("unaffordable");
    cardEl.addEventListener("click", () => selectHand(index));
    els.playerHand.appendChild(cardEl);
  });
  const card = selectedCard();
  els.handLabel.textContent = state.phase === "clash"
    ? "The lanes clash…"
    : card
      ? card.name + " selected — click a lane slot, or press Q / W / E"
      : "Your hand — click a card, then a lane slot";
}

function renderRails() {
  els.intentText.textContent = state.intent;
  els.log.innerHTML = state.log.slice(-3).map((line) => "<li>" + line + "</li>").join("");
  const combo = describeCombo(state.player.lanes);
  if (combo) {
    els.comboText.textContent = "Kindred " + combo.suit.toUpperCase() + " ×" + combo.count +
      " lit: +" + combo.bonus + " power on each of those cards this clash.";
    els.comboText.classList.add("lit");
  } else {
    els.comboText.textContent = "Play two cards of one suit this round: +2 power each. Three of a suit: +4 each.";
    els.comboText.classList.remove("lit");
  }
  els.redrawButton.disabled = state.phase !== "play" || state.redrawUsed;
  els.redrawButton.textContent = state.redrawUsed ? "Redraw used" : "Redraw selected (X)";
  els.endTurnButton.disabled = state.phase !== "play";
}

function renderAll() {
  if (!state) return;
  renderHeader();
  renderLanes();
  renderHand();
  renderRails();
  state.anim = { deal: false, reveal: false, snapUid: null, shakeLane: state.anim.shakeLane };
}

function buildTitleFan() {
  const showcase = ["Ember Herald", "Tide Monarch", "Thorn Herald", "Eclipse Lord"];
  const tilts = [-7, -2.5, 2.5, 7];
  els.titleFan.innerHTML = "";
  showcase.forEach((name, index) => {
    const cardEl = buildCardElement(cardByName(name), { extraClass: "dealt", dealDelay: index * 120 });
    cardEl.style.setProperty("--tilt", tilts[index] + "deg");
    cardEl.style.setProperty("--lift", Math.abs(index - 1.5) * 9 + "px");
    els.titleFan.appendChild(cardEl);
  });
}

// Deterministic screenshot poses (?shot=table|title|win|loss&seed=7): real
// game state rendered by the same code paths as live play.
function poseTable(seed) {
  const random = makeSeededRandom(seed);
  state = {
    random, round: 6, phase: "play",
    player: freshDuelist(random), opponent: freshDuelist(random),
    selectedUid: null, highlightLane: 2, redrawUsed: false,
    intent: "", log: [], verdicts: [null, null, null], laneGlow: [null, null, null],
    anim: { deal: false, reveal: false, snapUid: null, shakeLane: null },
    stats: { damageDealt: 19, damageTaken: 7, lanesWon: 8, bestCombo: 2 },
  };
  state.player.life = 17;
  state.opponent.life = 13;
  state.player.energy = 3;
  state.opponent.energy = 0;
  state.opponent.lanes = [cardByName("Magma Ox"), cardByName("River Serpent"), cardByName("Bramble Fox")];
  state.opponent.hand = [cardByName("Eclipse Lord"), cardByName("Coal Hound"), cardByName("Sprout Sprite")];
  state.player.lanes = [cardByName("Brook Otter"), cardByName("Storm Caller"), null];
  state.player.hand = [
    cardByName("Ash Archer"), cardByName("Moon Herald"), cardByName("Moss Guardian"),
    cardByName("Cinder Sprite"), cardByName("Comet Sprite"),
  ];
  state.selectedUid = state.player.hand[0].uid;
  state.intent = describeIntent(state, state.opponent.lanes);
  state.log = [
    "Round 6 — energy 8. Vex commits face-up.",
    "Middle lane: 9 beats 6 — Vex takes 3.",
    "You play Brook Otter to the left lane.",
    "Kindred TIDE ×2 lit: +2 power each.",
  ];
  showScreen("table");
  renderAll();
}

function poseEnd(seed, outcome) {
  poseTable(seed);
  if (outcome === "win") {
    state.player.life = 14;
    state.opponent.life = 0;
    state.stats = { damageDealt: 31, damageTaken: 10, lanesWon: 13, bestCombo: 3 };
  } else {
    state.player.life = 0;
    state.opponent.life = 9;
    state.stats = { damageDealt: 15, damageTaken: 24, lanesWon: 6, bestCombo: 2 };
  }
  state.phase = "over";
  state.selectedUid = null;
  renderAll();
  showEndScreen(outcome, makeSeededRandom(seed * 31 + 5));
}

function fitStage() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  els.stage.style.transform = "scale(" + scale + ")";
}

function startDuel() {
  els.end.classList.add("hidden");
  showScreen("table");
  newGame((Math.random() * 1e9) >>> 0);
}

function boot() {
  buildWheelDiagram(els.wheel);
  buildTitleFan();
  fitStage();
  window.addEventListener("resize", fitStage);
  $("start-button").addEventListener("click", startDuel);
  $("rematch-button").addEventListener("click", startDuel);
  $("title-button").addEventListener("click", () => { showScreen("title"); buildTitleFan(); });
  els.endTurnButton.addEventListener("click", endTurn);
  els.redrawButton.addEventListener("click", redrawSelected);
  els.helpButton.addEventListener("click", () => els.help.classList.remove("hidden"));
  $("help-close-button").addEventListener("click", () => els.help.classList.add("hidden"));
  els.muteButton.addEventListener("click", () => {
    els.muteButton.textContent = toggleMute() ? "Sound: off (M)" : "Sound: on (M)";
  });
  bindKeyboard({
    selectHand,
    playToLane: playSelectedToLane,
    confirm: () => {
      if (!els.title.classList.contains("hidden")) startDuel();
      else if (!els.end.classList.contains("hidden")) startDuel();
      else if (state && selectedCard()) playSelectedToLane(state.highlightLane);
    },
    moveHighlight: (delta) => {
      if (!state) return;
      state.highlightLane = (state.highlightLane + delta + 3) % 3;
      renderAll();
    },
    endTurn,
    redrawSelected,
    toggleHelp: () => els.help.classList.toggle("hidden"),
    toggleMute: () => els.muteButton.click(),
    closeOverlays: () => els.help.classList.add("hidden"),
  });

  const params = new URLSearchParams(window.location.search);
  const seed = Number(params.get("seed") || 7);
  const shot = params.get("shot");
  if (shot === "table") poseTable(seed);
  else if (shot === "win") poseEnd(seed, "win");
  else if (shot === "loss") poseEnd(seed, "loss");
  else showScreen("title");
}

boot();
