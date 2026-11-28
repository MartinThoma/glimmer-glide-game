#!/usr/bin/env node
/**
 * Propose level ideas. Prints candidate levels in the level text format, best
 * first, so an author can copy one into levels/ and polish it by hand.
 *
 *   node tools/generate-levels.mjs --features snow,cracked --count 5
 *   node tools/generate-levels.mjs --features arrows --min-par 8 --max-par 12 \
 *        --width 7 --height 9 --seed my-idea --tries 200
 *
 * Features: snow, cracked, water, arrows, portals, blocks.
 * A candidate is only shown when every requested feature (except snow)
 * matters: replacing those tiles with plain ice must change the solution.
 */

import { parseArgs } from 'node:util';

import { generateLevel, checkFeaturesMatter } from '../src/js/core/generator.js';
import { getGridRows } from '../src/js/core/level.js';

const { values } = parseArgs({
  options: {
    features: { type: 'string', default: 'snow' },
    count: { type: 'string', default: '5' },
    'min-par': { type: 'string', default: '6' },
    'max-par': { type: 'string', default: '14' },
    width: { type: 'string', default: '8' },
    height: { type: 'string', default: '10' },
    sparks: { type: 'string', default: '2-4' },
    seed: { type: 'string', default: 'idea' },
    tries: { type: 'string', default: '120' },
  },
});

const features = values.features.split(',').map((name) => name.trim()).filter(Boolean);
const [minSparks, maxSparks] = values.sparks.split('-').map(Number);
const options = {
  features,
  width: Number(values.width),
  height: Number(values.height),
  minPar: Number(values['min-par']),
  maxPar: Number(values['max-par']),
  sparks: [minSparks, maxSparks ?? minSparks],
  attempts: 40,
  maxStates: 60000,
};

const candidates = [];
for (let i = 0; i < Number(values.tries) && candidates.length < Number(values.count) * 4; i += 1) {
  const result = generateLevel(`${values.seed}-${i}`, options);
  if (!result || result.par < options.minPar || result.par > options.maxPar) continue;
  if (!checkFeaturesMatter(result, features)) continue;
  candidates.push(result);
}

candidates.sort((a, b) => b.par - a.par);
for (const { level, par } of candidates.slice(0, Number(values.count))) {
  console.log(`// par ${par}, features: ${features.join(', ')}`);
  console.log(`author: ${process.env.LEVEL_AUTHOR ?? 'Glimmerglide contributors'}`);
  console.log('---');
  console.log(getGridRows(level).join('\n'));
  console.log('');
}
if (candidates.length === 0) {
  console.error('No candidates found. Try more --tries, a wider par range or a bigger board.');
  process.exit(1);
}
