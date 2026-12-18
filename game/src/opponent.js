// opponent.js — Vex, the Lantern Keeper. She commits her whole plan face-up
// at the start of every round, so the duel is about reading and countering
// her, never about guessing. Her choices still have teeth: she hunts kindred
// combos, spreads threats across lanes, and presses harder when ahead.

import { SUITS, kindredBonuses } from "./deck.js";
import { LANE_NAMES, counterSuitFor } from "./battle.js";

// Score a candidate set of cards Vex might commit this round.
function scoreCommitment(cards, state) {
  let score = 0;
  const bonuses = kindredBonuses(cards);
  for (const card of cards) {
    score += card.power + (bonuses.get(card.uid) || 0);
    if (card.ability === "drain") score += 1.5;
    if (card.ability === "surge" && state.opponent.life < state.player.life) score += 3;
    if (card.ability === "guard") score += 0.8;
  }
  // Prefer spending most of the energy pool; unspent energy is wasted.
  const spent = cards.reduce((sum, card) => sum + card.cost, 0);
  score -= Math.max(0, state.opponent.energy - spent) * 0.6;
  // A third lane of pressure is worth extra: it forces the player to spread.
  score += cards.length * 1.2;
  return score;
}

// Choose up to three cards within her energy that maximise scoreCommitment.
// Hand size is five, so an exhaustive subset search is cheap and exact.
export function chooseOpponentCommitment(state) {
  const hand = state.opponent.hand;
  let best = [];
  let bestScore = -Infinity;
  const subsets = 1 << hand.length;
  for (let mask = 0; mask < subsets; mask++) {
    const cards = hand.filter((_, index) => mask & (1 << index));
    if (cards.length === 0 || cards.length > 3) continue;
    const cost = cards.reduce((sum, card) => sum + card.cost, 0);
    if (cost > state.opponent.energy) continue;
    const score = scoreCommitment(cards, state) + state.random() * 0.9;
    if (score > bestScore) {
      bestScore = score;
      best = cards;
    }
  }
  return best;
}

// Assign committed cards to lanes: strongest threat takes the lane Vex most
// wants to win this round (rotating, so she is readable but not robotic).
export function assignOpponentLanes(state, committed) {
  const lanes = [null, null, null];
  const ordered = committed.slice().sort((a, b) => b.power - a.power);
  const laneOrder = [0, 1, 2].sort(
    (a, b) => ((a + state.round) % 3) - ((b + state.round) % 3),
  );
  ordered.forEach((card, index) => {
    lanes[laneOrder[index]] = card;
  });
  return lanes;
}

export function planOpponentRound(state) {
  const committed = chooseOpponentCommitment(state);
  const lanes = assignOpponentLanes(state, committed);
  state.opponent.lanes = lanes;
  state.opponent.hand = state.opponent.hand.filter((card) => !committed.includes(card));
  state.opponent.energy -= committed.reduce((sum, card) => sum + card.cost, 0);
  return describeIntent(state, lanes);
}

// The telegraph: one plain sentence naming her biggest threat and its answer.
export function describeIntent(state, lanes) {
  const threats = lanes
    .map((card, lane) => ({ card, lane }))
    .filter((entry) => entry.card)
    .sort((a, b) => b.card.power - a.card.power);
  if (threats.length === 0) return "Vex holds back, saving her strength. Punish the empty lanes!";
  const top = threats[0];
  const answer = counterSuitFor(top.card.suit);
  const totalPower = threats.reduce((sum, entry) => sum + entry.card.power, 0);
  const laneWord = LANE_NAMES[top.lane].toLowerCase();
  const answerText =
    top.card.suit === "star"
      ? "Star is wild — answer with raw power or a kindred combo."
      : SUITS[answer].label + " counters it.";
  const combo = threats.length >= 2 && threats[0].card.suit === threats[1].card.suit;
  const comboText = combo ? " She is chasing a kindred combo — break a lane to blunt both." : "";
  return (
    "Vex commits " + threats.length + (threats.length === 1 ? " card" : " cards") +
    " (" + totalPower + " power). Threat: " + top.card.name + ", " +
    top.card.power + " " + SUITS[top.card.suit].label + " in the " + laneWord + ". " +
    answerText + comboText
  );
}
