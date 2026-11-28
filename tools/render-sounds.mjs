/**
 * Render every sound effect to a WAV file, so sounds can be listened to and
 * compared without playing the game: `make sounds` → sounds-preview/*.wav.
 *
 * The sounds are synthesized by the Web Audio API in src/js/ui/audio.js, so
 * this builds the site, opens it in Chromium (Playwright, the dev dependency
 * used by the browser tests) and renders each effect offline. It also prints
 * peak and RMS levels, which helps keep new sounds in balance.
 */

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { ROOT, buildSite, startServer, launchBrowser, createTempDir, removeDir } from '../tests/e2e/helpers.mjs';

const OUT_DIR = path.join(ROOT, 'sounds-preview');

const directory = await createTempDir();
let server;
let browser;
try {
  buildSite(directory);
  server = await startServer(directory);
  browser = await launchBrowser();
  const page = await browser.newPage();
  await page.goto(server.url);
  const sounds = await page.evaluate(async () => {
    // Import audio.js with the same build id as the running app.
    const main = new URL([...document.scripts].find((script) => script.src.includes('/js/main.js')).src);
    const audio = await import(new URL(`ui/audio.js${main.search}`, main).href);
    const results = [];
    for (const name of audio.SOUND_NAMES) {
      const buffer = await audio.renderSound(name, { index: 2, distance: 4 });
      results.push({ name, sampleRate: buffer.sampleRate, samples: Array.from(buffer.getChannelData(0)) });
    }
    // A slide across five cracked tiles, about 52 ms apart as in the game.
    const run = await audio.renderSound('crack', {}, { repeat: 5, spacing: 0.052 });
    results.push({ name: 'crack-run', sampleRate: run.sampleRate, samples: Array.from(run.getChannelData(0)) });
    for (const theme of audio.MUSIC_THEME_NAMES) {
      const music = await audio.renderMusic(30, theme);
      results.push({ name: `music-${theme}`, sampleRate: music.sampleRate, samples: Array.from(music.getChannelData(0)) });
    }
    return results;
  });
  await mkdir(OUT_DIR, { recursive: true });
  console.log('sound        peak    RMS (dBFS, sounding part)   length');
  for (const { name, sampleRate, samples } of sounds) {
    const trimmed = trimSilence(samples);
    await writeFile(path.join(OUT_DIR, `${name}.wav`), createWav(trimmed, sampleRate));
    const { peak, rms } = measureLevels(trimmed);
    console.log(`${name.padEnd(12)} ${peak.toFixed(2).padStart(5)}   ${formatDecibels(rms).padStart(6)} dB                ${(trimmed.length / sampleRate).toFixed(2)} s`);
  }
  console.log(`\nWrote ${sounds.length} files to ${path.relative(ROOT, OUT_DIR)}/`);
} finally {
  await browser?.close();
  server?.stop();
  await removeDir(directory);
}

/** Cut trailing silence (below -60 dBFS) but keep a short tail. */
function trimSilence(samples) {
  let end = samples.length;
  while (end > 0 && Math.abs(samples[end - 1]) < 0.001) end -= 1;
  return samples.slice(0, Math.min(samples.length, end + 2205));
}

function measureLevels(samples) {
  let peak = 0;
  let sum = 0;
  let count = 0;
  for (const sample of samples) {
    const magnitude = Math.abs(sample);
    peak = Math.max(peak, magnitude);
    // Only the part that is actually sounding counts towards loudness.
    if (magnitude > 0.003) {
      sum += sample * sample;
      count += 1;
    }
  }
  return { peak, rms: count ? Math.sqrt(sum / count) : 0 };
}

function formatDecibels(value) {
  return value > 0 ? (20 * Math.log10(value)).toFixed(1) : '-inf';
}

/** 16-bit PCM mono WAV. */
function createWav(samples, sampleRate) {
  const buffer = Buffer.alloc(44 + samples.length * 2);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + samples.length * 2, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((sample, i) => {
    buffer.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sample)) * 32767), 44 + i * 2);
  });
  return buffer;
}
