// audio.js — tiny WebAudio synth: card plucks, the Bell, win and loss chimes.

let context = null;
let muted = false;

function ensureContext() {
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
  }
  if (context.state === "suspended") context.resume();
  return context;
}

function tone(freq, { at = 0, dur = 0.22, type = "sine", gain = 0.12 } = {}) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const start = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

const SUIT_PITCH = { sun: 523.25, leaf: 587.33, moon: 440, star: 659.25 };

export function playCardSound(card) {
  const base = SUIT_PITCH[card.suit] || 523.25;
  tone(base * (0.8 + card.rank / 28), { type: "triangle", dur: 0.18, gain: 0.1 });
  tone(base * 2, { at: 0.03, dur: 0.1, gain: 0.035 });
}

export function playTrickSound(won) {
  if (won) {
    tone(659.25, { type: "triangle" });
    tone(783.99, { at: 0.09, type: "triangle" });
    tone(1046.5, { at: 0.18, type: "triangle", dur: 0.34 });
  } else {
    tone(392, { type: "triangle" });
    tone(329.63, { at: 0.11, type: "triangle", dur: 0.32 });
  }
}

export function playBellSound() {
  tone(1318.5, { dur: 0.7, gain: 0.09 });
  tone(1975.5, { at: 0.02, dur: 0.5, gain: 0.045 });
}

export function playHourSound() {
  tone(880, { type: "sine", dur: 0.16, gain: 0.06 });
  tone(1174.7, { at: 0.08, type: "sine", dur: 0.2, gain: 0.05 });
}

export function playEndSound(won) {
  const notes = won
    ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
    : [440, 392, 329.63, 261.63];
  notes.forEach((freq, i) => tone(freq, { at: i * 0.16, type: "triangle", dur: 0.5, gain: 0.11 }));
  if (won) tone(1568, { at: 0.85, dur: 0.8, gain: 0.07 });
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}
