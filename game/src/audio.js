// audio.js — tiny WebAudio oscillator sound effects. No audio files: every
// sound is synthesised, so the game stays a handful of static files.

let audioContext = null;
let muted = false;

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

function ensureContext() {
  if (typeof window === "undefined") return null;
  if (!audioContext) {
    const Factory = window.AudioContext || window.webkitAudioContext;
    if (!Factory) return null;
    audioContext = new Factory();
  }
  if (audioContext.state === "suspended") audioContext.resume();
  return audioContext;
}

// One shaped oscillator note: quick attack, smooth decay.
function playTone(frequency, startOffset, duration, type, volume) {
  const context = ensureContext();
  if (!context || muted) return;
  const start = context.currentTime + startOffset;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.05);
}

export function soundSelect() {
  playTone(660, 0, 0.09, "sine", 0.08);
}

export function soundPlayCard() {
  playTone(392, 0, 0.12, "triangle", 0.14);
  playTone(587, 0.05, 0.14, "triangle", 0.12);
}

export function soundRecall() {
  playTone(523, 0, 0.1, "sine", 0.09);
  playTone(349, 0.05, 0.12, "sine", 0.09);
}

export function soundClash() {
  playTone(147, 0, 0.22, "sawtooth", 0.1);
  playTone(220, 0.03, 0.2, "square", 0.06);
}

export function soundHurt() {
  playTone(196, 0, 0.25, "sawtooth", 0.12);
  playTone(131, 0.08, 0.3, "sawtooth", 0.1);
}

export function soundHeal() {
  playTone(523, 0, 0.16, "sine", 0.1);
  playTone(784, 0.09, 0.2, "sine", 0.1);
}

export function soundError() {
  playTone(165, 0, 0.16, "square", 0.07);
}

export function soundVictory() {
  [523, 659, 784, 1047, 784, 1047].forEach((note, index) =>
    playTone(note, index * 0.13, 0.34, "triangle", 0.15),
  );
}

export function soundDefeat() {
  [392, 330, 262, 196].forEach((note, index) =>
    playTone(note, index * 0.2, 0.42, "triangle", 0.13),
  );
}
