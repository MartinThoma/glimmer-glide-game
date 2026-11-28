/**
 * All sound is synthesized live with the Web Audio API: there are no audio
 * files, so there is nothing that could infringe anyone's copyright, and the
 * download stays tiny. See DESIGN.md → Audio.
 */

const PENTATONIC = [0, 2, 4, 7, 9]; // major pentatonic, in semitones
const BASE_NOTE = 76; // E5 (MIDI)

let context = null;
let master = null;
let effects = null;
let musicBus = null;
let noiseBuffer = null;
let soundEnabled = true;
let musicEnabled = false;
let musicTimer = null;
let musicStep = 0;

/** Create the audio graph. Must be called from a user gesture (autoplay rules). */
export function unlockAudio() {
  if (context) {
    if (context.state === 'suspended') context.resume().catch(() => {});
    return;
  }
  const AudioContextClass = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!AudioContextClass) return;
  context = new AudioContextClass();
  master = context.createGain();
  master.gain.value = 0.8;
  master.connect(context.destination);
  effects = context.createGain();
  effects.gain.value = 0.55;
  effects.connect(master);
  musicBus = createEchoBus();
  noiseBuffer = createNoiseBuffer();
  if (musicEnabled) startMusic();
}

export function setSoundEnabled(enabled) {
  soundEnabled = enabled;
}

export function setMusicEnabled(enabled) {
  musicEnabled = enabled;
  if (!context) return;
  if (enabled) startMusic();
  else stopMusic();
}

/** Pause everything while the app is hidden, resume afterwards. */
export function setAudioSuspended(suspended) {
  if (!context) return;
  if (suspended) context.suspend().catch(() => {});
  else context.resume().catch(() => {});
}

/** Play a named sound effect. `options` depend on the sound. */
export function playSound(name, options = {}) {
  if (!soundEnabled || !context || context.state !== 'running') return;
  const now = context.currentTime;
  switch (name) {
    case 'slide':
      playNoise({ start: now, duration: 0.12 + Math.min(options.distance ?? 1, 8) * 0.045, type: 'bandpass', from: 900, to: 2400, gain: 0.08 });
      break;
    case 'bump':
      playTone({ start: now, frequency: 140, endFrequency: 60, duration: 0.14, type: 'sine', gain: 0.35 });
      break;
    case 'snow':
      playNoise({ start: now, duration: 0.12, type: 'lowpass', from: 1400, to: 400, gain: 0.12 });
      break;
    case 'collect': {
      const note = BASE_NOTE + getScaleOffset(options.index ?? 0);
      playBell(now, getFrequency(note), 0.22);
      break;
    }
    case 'lit':
      [0, 4, 7].forEach((offset, i) => playBell(now + i * 0.06, getFrequency(BASE_NOTE - 12 + offset), 0.16));
      break;
    case 'win':
      [0, 2, 4, 7, 9, 12].forEach((offset, i) => playBell(now + i * 0.09, getFrequency(BASE_NOTE - 12 + offset), 0.2));
      playNoise({ start: now + 0.5, duration: 0.9, type: 'highpass', from: 6000, to: 9000, gain: 0.03 });
      break;
    case 'crack':
      playNoise({ start: now, duration: 0.05, type: 'highpass', from: 3000, to: 5000, gain: 0.25 });
      playTone({ start: now, frequency: 1800, endFrequency: 900, duration: 0.05, type: 'square', gain: 0.04 });
      break;
    case 'splash':
      playNoise({ start: now, duration: 0.6, type: 'lowpass', from: 2500, to: 200, gain: 0.35 });
      playTone({ start: now, frequency: 300, endFrequency: 80, duration: 0.35, type: 'sine', gain: 0.2 });
      break;
    case 'push':
      playNoise({ start: now, duration: 0.3, type: 'lowpass', from: 500, to: 150, gain: 0.3 });
      break;
    case 'sink':
      playNoise({ start: now, duration: 0.4, type: 'lowpass', from: 1200, to: 150, gain: 0.25 });
      playBell(now + 0.25, getFrequency(BASE_NOTE - 24 + 7), 0.12);
      break;
    case 'turn':
      playNoise({ start: now, duration: 0.18, type: 'bandpass', from: 600, to: 1800, gain: 0.1 });
      break;
    case 'teleport':
      playTone({ start: now, frequency: 400, endFrequency: 1600, duration: 0.22, type: 'sine', gain: 0.12 });
      playBell(now + 0.12, getFrequency(BASE_NOTE + 12), 0.08);
      break;
    case 'tap':
      playTone({ start: now, frequency: 900, endFrequency: 700, duration: 0.04, type: 'triangle', gain: 0.06 });
      break;
    case 'undo':
      playTone({ start: now, frequency: 500, endFrequency: 350, duration: 0.08, type: 'triangle', gain: 0.08 });
      break;
    default:
      break;
  }
}

function getScaleOffset(index) {
  const octave = Math.floor(index / PENTATONIC.length);
  return PENTATONIC[index % PENTATONIC.length] + octave * 12;
}

function getFrequency(midiNote) {
  return 440 * 2 ** ((midiNote - 69) / 12);
}

function playTone({ start, frequency, endFrequency = frequency, duration, type, gain, destination = effects }) {
  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), start + duration);
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(gain, start + 0.01);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(envelope).connect(destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.05);
}

/** A soft bell: sine fundamental plus a quiet inharmonic partial. */
function playBell(start, frequency, gain, destination = effects, length = 1.2) {
  for (const [ratio, level] of [[1, 1], [2.76, 0.25], [5.4, 0.08]]) {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency * ratio;
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(gain * level, start + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + length / ratio);
    oscillator.connect(envelope).connect(destination);
    oscillator.start(start);
    oscillator.stop(start + length + 0.1);
  }
}

function playNoise({ start, duration, type, from, to, gain }) {
  const source = context.createBufferSource();
  source.buffer = noiseBuffer;
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + duration);
  filter.Q.value = type === 'bandpass' ? 1.2 : 0.7;
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(gain, start + 0.015);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter).connect(envelope).connect(effects);
  source.start(start, Math.random() * 1.5);
  source.stop(start + duration + 0.05);
}

function createNoiseBuffer() {
  const length = context.sampleRate * 2;
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) channel[i] = Math.random() * 2 - 1;
  return buffer;
}

/** Music goes through a gentle feedback echo for a wide, icy feel. */
function createEchoBus() {
  const input = context.createGain();
  input.gain.value = 0.0;
  const delay = context.createDelay(2);
  delay.delayTime.value = 0.42;
  const feedback = context.createGain();
  feedback.gain.value = 0.38;
  const tone = context.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 2600;
  input.connect(master);
  input.connect(delay);
  delay.connect(tone).connect(feedback).connect(delay);
  tone.connect(master);
  return input;
}

/**
 * Generative ambient music: a slow random walk over a pentatonic scale, so it
 * never repeats exactly and never gets annoying.
 */
function startMusic() {
  if (musicTimer || !context) return;
  musicBus.gain.cancelScheduledValues(context.currentTime);
  musicBus.gain.setTargetAtTime(0.5, context.currentTime, 1.5);
  let degree = 5;
  const tick = () => {
    if (context.state === 'running') {
      const now = context.currentTime;
      degree = Math.max(0, Math.min(9, degree + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]));
      const note = BASE_NOTE - 24 + getScaleOffset(degree);
      playBell(now, getFrequency(note), 0.07, musicBus, 3.2);
      if (musicStep % 4 === 0) playBell(now, getFrequency(BASE_NOTE - 36 + getScaleOffset(musicStep % 8 === 0 ? 0 : 3)), 0.05, musicBus, 5);
      musicStep += 1;
    }
    musicTimer = setTimeout(tick, 900 + Math.random() * 900);
  };
  tick();
}

function stopMusic() {
  clearTimeout(musicTimer);
  musicTimer = null;
  if (musicBus && context) musicBus.gain.setTargetAtTime(0, context.currentTime, 0.4);
}
