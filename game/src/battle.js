// battle.js — pure clash mathematics: the counter wheel, effective power,
// and lane resolution. No DOM here, so the rules can be unit-tested in Node.

import { SUITS, kindredBonuses } from "./deck.js";

export const STARTING_LIFE = 30;
export const LANE_DAMAGE_CAP = 6; // the lantern shield blunts any single lane
export const MAX_ROUNDS = 12;
export const LANE_NAMES = ["Left lane", "Middle lane", "Right lane"];

// How one suit fares against another: "counter" (I beat them), "countered"
// (they beat me), "wild" (a star is involved), or "even".
export function suitMatchup(mySuit, theirSuit) {
  if (!theirSuit) return "even";
  if (mySuit === "star" || theirSuit === "star") {
    return mySuit === theirSuit ? "even" : "wild";
  }
  if (SUITS[mySuit].beats === theirSuit) return "counter";
  if (SUITS[theirSuit].beats === mySuit) return "countered";
  return "even";
}

export function counterSuitFor(suit) {
  // The suit that beats `suit` (what the player should answer with).
  for (const candidate of Object.values(SUITS)) {
    if (candidate.beats === suit) return candidate.id;
  }
  return "star";
}

// Effective power of one card in a lane, with every modifier itemised so the
// UI (and the log) can explain the number instead of just showing it.
export function effectivePower(card, opposingCard, context) {
  const notes = [];
  let power = card.power;
  if (context.comboBonus) {
    power += context.comboBonus;
    notes.push("kindred +" + context.comboBonus);
  }
  if (card.ability === "surge" && context.behindOnLife) {
    power += 3;
    notes.push("surge +3");
  }
  if (opposingCard) {
    const matchup = suitMatchup(card.suit, opposingCard.suit);
    if (matchup === "counter") {
      const boosted = Math.ceil(power * 1.5);
      notes.push("counter " + power + "→" + boosted);
      power = boosted;
    } else if (matchup === "countered") {
      if (card.ability === "pierce") {
        notes.push("pierce shrugs off −2");
      } else {
        power = Math.max(1, power - 2);
        notes.push("countered −2");
      }
    } else if (matchup === "wild" && card.suit === "star") {
      power += 2;
      notes.push("star wild +2");
    }
  }
  return { power, notes };
}

// Resolve one lane. Returns who won, the damage dealt to the loser, any
// drain healing, and a human-readable verdict line.
export function resolveLane(playerCard, opponentCard, context) {
  const playerBonus = context.playerBonuses.get(playerCard ? playerCard.uid : -1) || 0;
  const opponentBonus = context.opponentBonuses.get(opponentCard ? opponentCard.uid : -1) || 0;
  const playerSide = playerCard
    ? effectivePower(playerCard, opponentCard, { comboBonus: playerBonus, behindOnLife: context.playerLife < context.opponentLife })
    : { power: 0, notes: [] };
  const opponentSide = opponentCard
    ? effectivePower(opponentCard, playerCard, { comboBonus: opponentBonus, behindOnLife: context.opponentLife < context.playerLife })
    : { power: 0, notes: [] };

  let winner = "draw";
  let damage = 0;
  let heal = 0;
  if (playerSide.power > opponentSide.power) {
    winner = "player";
    damage = playerSide.power - opponentSide.power;
    if (opponentCard && opponentCard.ability === "guard") damage = Math.ceil(damage / 2);
    if (playerCard && playerCard.ability === "drain") heal = 2;
  } else if (opponentSide.power > playerSide.power) {
    winner = "opponent";
    damage = opponentSide.power - playerSide.power;
    if (playerCard && playerCard.ability === "guard") damage = Math.ceil(damage / 2);
    if (opponentCard && opponentCard.ability === "drain") heal = 2;
  }

  damage = Math.min(damage, LANE_DAMAGE_CAP);

  const verdict =
    winner === "draw"
      ? playerSide.power + " vs " + opponentSide.power + " — lane held"
      : winner === "player"
        ? playerSide.power + " beats " + opponentSide.power + " — Vex takes " + damage
        : opponentSide.power + " beats " + playerSide.power + " — you take " + damage;

  return {
    winner,
    damage,
    heal,
    playerPower: playerSide.power,
    opponentPower: opponentSide.power,
    playerNotes: playerSide.notes,
    opponentNotes: opponentSide.notes,
    verdict,
  };
}

// Resolve all three lanes at once (the UI then animates them one by one).
export function resolveRound(state) {
  const context = {
    playerBonuses: kindredBonuses(state.player.lanes),
    opponentBonuses: kindredBonuses(state.opponent.lanes),
    playerLife: state.player.life,
    opponentLife: state.opponent.life,
  };
  return state.player.lanes.map((playerCard, lane) =>
    resolveLane(playerCard, state.opponent.lanes[lane], context),
  );
}

export function energyForRound(round) {
  return Math.min(2 + round, 8);
}

export function duelOutcome(state) {
  if (state.opponent.life <= 0 && state.player.life <= 0) {
    // Mutual knockout: the lantern that fell less far below zero wins.
    if (state.player.life === state.opponent.life) return "draw";
    return state.player.life > state.opponent.life ? "win" : "loss";
  }
  if (state.opponent.life <= 0) return "win";
  if (state.player.life <= 0) return "loss";
  if (state.round > MAX_ROUNDS) {
    if (state.player.life === state.opponent.life) return "draw";
    return state.player.life > state.opponent.life ? "win" : "loss";
  }
  return null;
}
