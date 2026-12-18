// input.js — keyboard controls. Mouse handling lives with the rendering
// callbacks in main.js; this module only translates keys into intents.

export const LANE_KEYS = { q: 0, w: 1, e: 2 };

// Bind the duel keyboard map. `actions` supplies the verbs:
// selectHand(index), playToLane(lane), playHighlighted(), moveHighlight(delta),
// endTurn(), redrawSelected(), toggleHelp(), toggleMute(), confirm().
export function bindKeyboard(actions) {
  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (key >= "1" && key <= "5") {
      actions.selectHand(Number(key) - 1);
    } else if (key in LANE_KEYS) {
      actions.playToLane(LANE_KEYS[key]);
    } else if (key === "enter") {
      actions.confirm();
    } else if (key === " ") {
      event.preventDefault();
      actions.endTurn();
    } else if (key === "arrowleft" || key === "a") {
      actions.moveHighlight(-1);
    } else if (key === "arrowright" || key === "d") {
      actions.moveHighlight(1);
    } else if (key === "x") {
      actions.redrawSelected();
    } else if (key === "h") {
      actions.toggleHelp();
    } else if (key === "m") {
      actions.toggleMute();
    } else if (key === "escape") {
      actions.closeOverlays();
    }
  });
}
