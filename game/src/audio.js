// Synthesised underwater audio: bubble chimes, sonar pings, a low
// trench hum. No audio files — everything is WebAudio oscillators.

let context = null;
let masterGain = null;
let muted = false;
let humNodes = null;

export function ensureAudio() {
  if (context) {
    if (context.state === 'suspended') context.resume();
    return context;
  }
  const AudioCtor = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AudioCtor) return null;
  context = new AudioCtor();
  masterGain = context.createGain();
  masterGain.gain.value = muted ? 0 : 0.5;
  masterGain.connect(context.destination);
  startHum();
  return context;
}

export function setMuted(value) {
  muted = value;
  if (masterGain) masterGain.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() {
  return muted;
}

function startHum() {
  const osc = context.createOscillator();
  const gain = context.createGain();
  const filter = context.createBiquadFilter();
  osc.type = 'sine';
  osc.frequency.value = 58;
  filter.type = 'lowpass';
  filter.frequency.value = 220;
  gain.gain.value = 0.05;
  const lfo = context.createOscillator();
  const lfoGain = context.createGain();
  lfo.frequency.value = 0.09;
  lfoGain.gain.value = 0.025;
  lfo.connect(lfoGain);
  lfoGain.connect(gain.gain);
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);
  osc.start();
  lfo.start();
  humNodes = { osc, lfo };
}

function tone(freq, duration, type = 'sine', volume = 0.22, slideTo = null, delay = 0) {
  if (!ensureAudio()) return;
  const start = context.currentTime + delay;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(start);
  osc.stop(start + duration + 0.05);
}

export function playPearl() {
  tone(1180, 0.16, 'sine', 0.14, 1560);
}

export function playPrism() {
  tone(784, 0.22, 'triangle', 0.2);
  tone(1175, 0.3, 'triangle', 0.18, null, 0.07);
  tone(1568, 0.36, 'sine', 0.14, null, 0.14);
}

export function playKey() {
  tone(659, 0.18, 'triangle', 0.22);
  tone(880, 0.24, 'triangle', 0.22, null, 0.09);
  tone(1318, 0.4, 'sine', 0.2, null, 0.18);
}

export function playSonar() {
  tone(1420, 0.7, 'sine', 0.2, 710);
  tone(1420, 0.7, 'sine', 0.1, 710, 0.35);
}

export function playHurt() {
  tone(220, 0.32, 'sawtooth', 0.18, 110);
  tone(164, 0.4, 'triangle', 0.2, 82, 0.05);
}

export function playHatch() {
  tone(392, 0.2, 'square', 0.1);
  tone(523, 0.28, 'square', 0.1, null, 0.1);
  tone(784, 0.44, 'triangle', 0.2, null, 0.2);
}

export function playWin() {
  [523, 659, 784, 1046, 1318].forEach((freq, i) =>
    tone(freq, 0.5, 'triangle', 0.2, null, i * 0.11));
}

export function playLose() {
  [392, 330, 262, 196].forEach((freq, i) =>
    tone(freq, 0.55, 'triangle', 0.2, null, i * 0.16));
}

export function playBossWarn() {
  tone(98, 0.8, 'sawtooth', 0.16, 73);
  tone(147, 0.8, 'triangle', 0.14, 110, 0.1);
}

export function playBubble() {
  tone(600 + Math.random() * 500, 0.12, 'sine', 0.05, 1200);
}
