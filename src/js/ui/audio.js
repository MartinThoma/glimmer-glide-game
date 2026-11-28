/**
 * All sound is synthesized live with the Web Audio API: there are no audio
 * files, so there is nothing that could infringe anyone's copyright, and the
 * download stays tiny. See DESIGN.md → Audio.
 */

const PENTATONIC = [0, 2, 4, 7, 9]; // major pentatonic, in semitones
const BASE_NOTE = 76; // E5 (MIDI)
const MASTER_GAIN = 0.8;
const EFFECTS_GAIN = 0.55;

let context = null;
let master = null;
let effects = null;
let musicBus = null;
let noiseBuffer = null;
let soundEnabled = true;
let musicEnabled = false;
let musicTimer = null;
let musicStep = 0;
let lastCrackAt = -Infinity;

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
  master.gain.value = MASTER_GAIN;
  master.connect(context.destination);
  effects = context.createGain();
  effects.gain.value = EFFECTS_GAIN;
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

/** All effect names, for tools and tests that go through every sound. */
export const SOUND_NAMES = Object.freeze([
  'slide', 'bump', 'snow', 'collect', 'lit', 'win', 'crack', 'splash', 'push', 'sink', 'turn', 'teleport', 'tap', 'undo', 'snuff',
]);

/** Play a named sound effect. `options` depend on the sound. */
export function playSound(name, options = {}) {
  if (!soundEnabled || !context || context.state !== 'running') return;
  scheduleSound(name, options, context.currentTime);
}

/**
 * Render one effect offline into an AudioBuffer (mono, 44.1 kHz), through the
 * same gain stages as live playback. Used by `make sounds` and the browser
 * tests, so sounds can be heard and measured without playing the game.
 */
export async function renderSound(name, options = {}, { seconds = 2, repeat = 1, spacing = 0.05 } = {}) {
  const live = { context, master, effects, noiseBuffer, lastCrackAt };
  const offline = new OfflineAudioContext(1, Math.ceil(44100 * seconds), 44100);
  try {
    context = offline;
    master = offline.createGain();
    master.gain.value = MASTER_GAIN;
    master.connect(offline.destination);
    effects = offline.createGain();
    effects.gain.value = EFFECTS_GAIN;
    effects.connect(master);
    noiseBuffer = createNoiseBuffer();
    lastCrackAt = -Infinity;
    // `repeat` plays the sound several times, like cracks along a slide.
    for (let i = 0; i < repeat; i += 1) scheduleSound(name, options, i * spacing);
  } finally {
    // Scheduling is synchronous, so live playback is never routed offline.
    ({ context, master, effects, noiseBuffer, lastCrackAt } = live);
  }
  return offline.startRendering();
}

function scheduleSound(name, options, now) {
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
      playIceCrack(now);
      break;
    case 'splash':
      playSplash(now);
      break;
    case 'snuff':
      // Glim's light going out, like a candle being blown out.
      playNoise({ start: now, duration: 0.3, type: 'lowpass', from: 1600, to: 220, gain: 0.16, attack: 0.006 });
      playTone({ start: now, frequency: 440, endFrequency: 150, duration: 0.32, type: 'sine', gain: 0.1, attack: 0.008 });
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

/**
 * Thin ice giving way. Instead of filtered noise (which sounds electronic),
 * the crack is built sample by sample: a front-loaded cluster of tiny
 * impulses (the fracture running through the ice) rings a few brittle
 * resonances, with a low thunk from the plate and a short tinkle of shards.
 * A slide over a row of cracked tiles breaks one every 30 to 80 ms; cracks
 * that follow closely are lighter, so the run sounds like one long fracture.
 */
function playIceCrack(start) {
  const followUp = start - lastCrackAt < 0.15;
  lastCrackAt = start;
  const samples = createIceCrackSamples(context.sampleRate, { light: followUp });
  playSamples(samples, start, followUp ? 0.28 : 0.5);
}

/** Mono samples (peak at most 1) of one ice crack. `light` is a smaller follow-up crack. */
function createIceCrackSamples(sampleRate, { light = false } = {}) {
  const length = Math.round(sampleRate * (light ? 0.12 : 0.3));
  const excitation = new Float32Array(length);
  const impulses = light ? 8 : 28;
  const spread = light ? 0.03 : 0.055;
  let time = 0;
  for (let i = 0; i < impulses; i += 1) {
    const amplitude = (i === 0 ? 1 : 0.12 + Math.random() * 0.55) * Math.exp(-time / spread);
    const first = Math.round(time * sampleRate);
    const grain = Math.max(4, Math.round(sampleRate * (0.0002 + Math.random() * 0.001)));
    for (let n = 0; n < grain && first + n < length; n += 1) {
      excitation[first + n] += amplitude * (Math.random() * 2 - 1) * Math.exp(-n / (grain * 0.3));
    }
    // Mostly short gaps with an occasional longer pause, growing over time.
    time += 0.0012 + Math.random() ** 2.5 * (light ? 0.01 : 0.018) * (1 + i * 0.06);
  }
  const output = new Float32Array(length);
  for (let n = 0; n < length; n += 1) output[n] = excitation[n] * 0.6;
  const modes = light
    ? [[1700, 0.005], [3100, 0.004], [5200, 0.003]]
    : [[240, 0.016], [720, 0.012], [1550, 0.009], [2700, 0.007], [4300, 0.005], [6600, 0.004]];
  for (const [frequency, decay] of modes) {
    addResonance(output, excitation, frequency * (0.88 + Math.random() * 0.24), decay, sampleRate);
  }
  if (!light) {
    // Shards of ice tinkling against each other.
    for (let i = 0; i < 3; i += 1) {
      const at = Math.round(sampleRate * (0.05 + Math.random() * 0.14));
      const frequency = 2800 + Math.random() * 3600;
      const decay = 0.006 + Math.random() * 0.008;
      const level = 0.04 + Math.random() * 0.05;
      for (let n = 0; at + n < length; n += 1) {
        const t = n / sampleRate;
        output[at + n] += level * Math.sin(2 * Math.PI * frequency * t) * Math.exp(-t / decay);
      }
    }
  }
  return normalizeSamples(output, sampleRate);
}

/** Two-pole resonator: adds `input` ringing at `frequency` to `output`. */
function addResonance(output, input, frequency, decay, sampleRate) {
  const r = Math.exp(-1 / (decay * sampleRate));
  const c = 2 * r * Math.cos((2 * Math.PI * frequency) / sampleRate);
  const gain = 1 - r * r;
  let previous = 0;
  let beforePrevious = 0;
  for (let n = 0; n < input.length; n += 1) {
    const value = input[n] + c * previous - r * r * beforePrevious;
    output[n] += value * gain * 3;
    beforePrevious = previous;
    previous = value;
  }
}

/**
 * Scale to a fixed energy (RMS over the first 0.1 s) rather than to the peak:
 * the random impulses make peaks vary a lot, and equal energy keeps every
 * crack equally loud. The peak is then capped at 1, and the end faded out.
 */
function normalizeSamples(samples, sampleRate) {
  const window = Math.min(samples.length, Math.round(sampleRate * 0.1));
  let energy = 0;
  for (let n = 0; n < window; n += 1) energy += samples[n] * samples[n];
  let scale = 0.18 / (Math.sqrt(energy / window) || 1);
  let peak = 0;
  for (const value of samples) peak = Math.max(peak, Math.abs(value * scale));
  if (peak > 1) scale /= peak;
  const fadeLength = Math.min(samples.length, 220);
  for (let n = 0; n < samples.length; n += 1) {
    const fade = n >= samples.length - fadeLength ? (samples.length - n) / fadeLength : 1;
    samples[n] *= scale * fade;
  }
  return samples;
}

function playSamples(samples, start, gain) {
  const buffer = context.createBuffer(1, samples.length, context.sampleRate);
  buffer.copyToChannel(samples, 0);
  const source = context.createBufferSource();
  source.buffer = buffer;
  const level = context.createGain();
  level.gain.value = gain;
  source.connect(level).connect(effects);
  source.start(start);
}

/**
 * Glim dropping into open water: a soft impact, a wash of falling noise, a
 * low plunk, then bubbles that rise in pitch as they surface, and a couple of
 * late droplets. The main body is over in about 0.45 s, before the dialog.
 */
function playSplash(start) {
  playNoise({ start, duration: 0.08, type: 'bandpass', from: 1600, to: 900, gain: 0.32, attack: 0.002 });
  playNoise({ start: start + 0.01, duration: 0.45, type: 'lowpass', from: 3200, to: 300, gain: 0.26, attack: 0.012 });
  playTone({ start, frequency: 190, endFrequency: 85, duration: 0.24, type: 'sine', gain: 0.22, attack: 0.004 });
  for (let i = 0; i < 7; i += 1) {
    const at = start + 0.06 + Math.random() * 0.42;
    const pitch = 380 + Math.random() * 700;
    playTone({ start: at, frequency: pitch, endFrequency: pitch * 1.7, duration: 0.05 + Math.random() * 0.04, type: 'sine', gain: 0.07 + Math.random() * 0.05, attack: 0.003 });
  }
  for (const delay of [0.38, 0.52]) {
    const pitch = 1100 + Math.random() * 600;
    playTone({ start: start + delay + Math.random() * 0.06, frequency: pitch, endFrequency: pitch * 1.5, duration: 0.035, type: 'sine', gain: 0.045, attack: 0.002 });
  }
}

function getScaleOffset(index) {
  const octave = Math.floor(index / PENTATONIC.length);
  return PENTATONIC[index % PENTATONIC.length] + octave * 12;
}

function getFrequency(midiNote) {
  return 440 * 2 ** ((midiNote - 69) / 12);
}

function playTone({ start, frequency, endFrequency = frequency, duration, type, gain, attack = 0.01, destination = effects }) {
  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), start + duration);
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(gain, start + attack);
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

function playNoise({ start, duration, type, from, to, gain, attack = 0.015 }) {
  const source = context.createBufferSource();
  source.buffer = noiseBuffer;
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + duration);
  filter.Q.value = type === 'bandpass' ? 1.2 : 0.7;
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(gain, start + Math.min(attack, duration * 0.5));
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
  feedback.gain.value = 0.28;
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
 * Music themes: calm pad chords (MIDI notes), each held for one bar, with now
 * and then a soft melody note on top. Melody notes are chosen to sit well
 * over every chord of their theme. Each world has its own theme and one
 * signature layer; everything else uses the default theme.
 */
const MUSIC_THEMES = {
  default: {
    chords: [[52, 59, 66, 68], [49, 56, 59, 64], [45, 52, 59, 61], [47, 54, 59, 64]], // E add9, C♯m7, A add9, B sus4
    melody: [64, 66, 68, 71, 73, 76],
    bar: 9,
    cutoff: 1100,
  },
  'crackling-pond': {
    chords: [[50, 57, 64, 66], [47, 54, 57, 62], [43, 50, 57, 59], [45, 52, 57, 62]], // D add9, Bm7, G add9, A sus4
    melody: [62, 64, 66, 69, 71, 74],
    bar: 8,
    cutoff: 1300,
    layer: 'drops',
  },
  'whirlwind-hollow': {
    chords: [[45, 52, 59, 60], [41, 48, 57, 64], [48, 55, 62, 64], [43, 50, 59, 64]], // Am9, Fmaj7, C add9, G6
    melody: [64, 67, 69, 72, 74, 76],
    bar: 10,
    cutoff: 900,
    layer: 'wind',
  },
  'starlight-gates': {
    chords: [[48, 55, 59, 64], [45, 52, 59, 60], [41, 48, 57, 64], [43, 50, 57, 62]], // Cmaj7, Am9, Fmaj7, G sus2
    melody: [72, 74, 76, 79, 81, 84],
    bar: 11,
    cutoff: 1500,
    layer: 'sparkles',
  },
  'boulder-bay': {
    chords: [[43, 50, 59, 62], [40, 47, 55, 62], [48, 55, 62, 64], [38, 45, 50, 55]], // G, Em7, C add9, D sus4
    melody: [55, 57, 59, 62, 64, 67],
    bar: 9,
    cutoff: 800,
  },
  'twilight-fen': {
    chords: [[40, 47, 54, 55], [48, 55, 59, 66], [45, 52, 55, 60], [47, 52, 54, 57]], // Em9, Cmaj7♯11, Am7, B7 sus4
    melody: [64, 67, 69, 71, 74, 76],
    bar: 10,
    cutoff: 900,
    layer: 'drone',
  },
};
const MUSIC_LEVEL = 0.25;
let musicTheme = 'default';

/** Switch the music to a world's theme (unknown ids use the default theme). */
export function setMusicTheme(id) {
  const next = id in MUSIC_THEMES ? id : 'default';
  if (next === musicTheme) return;
  musicTheme = next;
  // Start the new theme right away; the old chord fades out underneath.
  if (musicTimer) {
    clearTimeout(musicTimer);
    musicTimer = null;
    startMusic();
  }
}

/**
 * Ambient music: slow, quiet pad chords that fade into each other, and now
 * and then a single soft note on top. Sparse on purpose: it should sit in the
 * background, not ask for attention.
 */
function startMusic() {
  if (musicTimer || !context) return;
  musicBus.gain.cancelScheduledValues(context.currentTime);
  musicBus.gain.setTargetAtTime(MUSIC_LEVEL, context.currentTime, 1.5);
  const tick = () => {
    const theme = MUSIC_THEMES[musicTheme];
    if (context.state === 'running') {
      scheduleMusicBar(theme, musicStep, context.currentTime + 0.05);
      musicStep += 1;
    }
    musicTimer = setTimeout(tick, theme.bar * 1000);
  };
  tick();
}

function scheduleMusicBar(theme, bar, start) {
  const chord = theme.chords[bar % theme.chords.length];
  const length = theme.bar;
  const tone = context.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = theme.cutoff;
  tone.connect(musicBus);
  const voices = [];
  for (const note of chord) {
    voices.push([note, 'sine', -5, 0.03], [note, 'triangle', 5, 0.012]);
  }
  if (theme.layer === 'drone') voices.push([chord[0] - 12, 'sine', 0, 0.035]);
  for (const [note, type, detune, level] of voices) {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = getFrequency(note);
    oscillator.detune.value = detune;
    // Slow swell in, long fade out that overlaps the next chord.
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(level, start + 3);
    envelope.gain.setValueAtTime(level, start + length - 0.5);
    envelope.gain.linearRampToValueAtTime(0, start + length + 3.5);
    oscillator.connect(envelope).connect(tone);
    oscillator.start(start);
    oscillator.stop(start + length + 3.6);
  }
  if (Math.random() < 0.7) {
    let index = Math.floor(Math.random() * theme.melody.length);
    let at = start + 1.5 + Math.random() * (length - 5);
    const notes = Math.random() < 0.35 ? 2 : 1;
    for (let i = 0; i < notes; i += 1) {
      playSoftNote(at, getFrequency(theme.melody[index]), 0.05);
      index = Math.max(0, Math.min(theme.melody.length - 1, index + (Math.random() < 0.5 ? -1 : 1)));
      at += 0.9 + Math.random() * 0.8;
    }
  }
  if (theme.layer === 'sparkles') {
    for (let i = 0; i < 2; i += 1) {
      const note = theme.melody[Math.floor(Math.random() * theme.melody.length)] + 12;
      playSoftNote(start + 1 + Math.random() * (length - 2), getFrequency(note), 0.018);
    }
  } else if (theme.layer === 'drops') {
    for (let i = 0; i < 2; i += 1) {
      // A water drop: a short sine that jumps upwards.
      const at = start + 0.5 + Math.random() * (length - 1);
      const pitch = 700 + Math.random() * 500;
      playTone({ start: at, frequency: pitch, endFrequency: pitch * 1.9, duration: 0.09, type: 'sine', gain: 0.03, attack: 0.004, destination: musicBus });
    }
  } else if (theme.layer === 'wind') {
    // A slow gust of filtered noise rising and falling over the bar.
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.5;
    filter.frequency.setValueAtTime(380, start);
    filter.frequency.linearRampToValueAtTime(820, start + length / 2);
    filter.frequency.linearRampToValueAtTime(420, start + length);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(0.05, start + length / 2);
    envelope.gain.linearRampToValueAtTime(0, start + length + 1);
    source.connect(filter).connect(envelope).connect(musicBus);
    source.start(start, Math.random());
    source.stop(start + length + 1.1);
  }
}

/** A round, soft note (sine with a little second harmonic), no bell ping. */
function playSoftNote(start, frequency, gain) {
  for (const [ratio, level] of [[1, 1], [2, 0.18]]) {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency * ratio;
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(gain * level, start + 0.08);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + 2.8 / ratio);
    oscillator.connect(envelope).connect(musicBus);
    oscillator.start(start);
    oscillator.stop(start + 3);
  }
}

/** Names of the music themes, for `make sounds` and the tests. */
export const MUSIC_THEME_NAMES = Object.freeze(Object.keys(MUSIC_THEMES));

/** Render `seconds` of a music theme offline (mono, 44.1 kHz), for `make sounds`. */
export async function renderMusic(seconds = 36, themeName = 'default') {
  const live = { context, master, musicBus, noiseBuffer };
  const offline = new OfflineAudioContext(1, Math.ceil(44100 * seconds), 44100);
  const theme = MUSIC_THEMES[themeName] ?? MUSIC_THEMES.default;
  try {
    context = offline;
    master = offline.createGain();
    master.gain.value = MASTER_GAIN;
    master.connect(offline.destination);
    musicBus = createEchoBus();
    musicBus.gain.value = MUSIC_LEVEL;
    noiseBuffer = createNoiseBuffer();
    for (let bar = 0; bar * theme.bar < seconds; bar += 1) scheduleMusicBar(theme, bar, bar * theme.bar);
  } finally {
    ({ context, master, musicBus, noiseBuffer } = live);
  }
  return offline.startRendering();
}

function stopMusic() {
  clearTimeout(musicTimer);
  musicTimer = null;
  if (musicBus && context) musicBus.gain.setTargetAtTime(0, context.currentTime, 0.4);
}
