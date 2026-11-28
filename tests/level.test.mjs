import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  parseLevel,
  serializeLevel,
  encodeLevelForUrl,
  decodeLevelFromUrl,
  getLocalizedMeta,
} from '../src/js/core/level.js';

const SAMPLE = `title.en: Slippery Start
title.de: Rutschiger Start
hint.en: Tip: slide right.
author: Test Author
---
#######
#@.*.O#
#..B..#
#######
`;

test('Level text with a header is parsed into grid, start, blocks and metadata', () => {
  const level = parseLevel(SAMPLE, 'pack/01');
  assert.equal(level.id, 'pack/01');
  assert.equal(level.width, 7);
  assert.equal(level.height, 4);
  assert.equal(level.start, 8);
  assert.deepEqual(level.blocks, [17]);
  assert.equal(level.tiles[8], '.');
  assert.equal(level.meta.title.de, 'Rutschiger Start');
  assert.equal(level.meta.hint.en, 'Tip: slide right.');
  assert.equal(level.meta.author, 'Test Author');
});

test('Short rows are padded with void tiles', () => {
  const level = parseLevel('#####\n#@O#\n####');
  assert.equal(level.width, 5);
  assert.equal(level.tiles[9], ' ');
});

test('A level survives a serialize and parse round trip', () => {
  const level = parseLevel(SAMPLE);
  const again = parseLevel(serializeLevel(level));
  assert.deepEqual(again.tiles, level.tiles);
  assert.equal(again.start, level.start);
  assert.deepEqual(again.blocks, level.blocks);
  assert.deepEqual(again.meta, level.meta);
});

test('Level text survives the share-link encoding, including non-ASCII text', () => {
  const text = 'title.de: Größte Übung\n---\n#####\n#@*O#\n#####\n';
  const encoded = encodeLevelForUrl(text);
  assert.match(encoded, /^[A-Za-z0-9_-]+$/);
  assert.equal(decodeLevelFromUrl(encoded), text);
});

test('Localized metadata falls back to English and then to the given default', () => {
  const meta = { title: { en: 'Hello', de: 'Hallo' } };
  assert.equal(getLocalizedMeta(meta, 'title', 'de'), 'Hallo');
  assert.equal(getLocalizedMeta(meta, 'title', 'id'), 'Hello');
  assert.equal(getLocalizedMeta(meta, 'hint', 'id', 'none'), 'none');
});

for (const { id, text, message } of [
  { id: 'error-no-start', text: '#####\n#..O#\n#####', message: /start tile/ },
  { id: 'error-two-starts', text: '#####\n#@@O#\n#####', message: /exactly one start/ },
  { id: 'error-no-lantern', text: '#####\n#@..#\n#####', message: /lantern/ },
  { id: 'error-unknown-tile', text: '#####\n#@xO#\n#####', message: /Unknown tile "x"/ },
  { id: 'error-single-portal', text: '#####\n#@1O#\n#####', message: /Portal 1/ },
  { id: 'error-too-small', text: '@O', message: /at least/ },
  { id: 'error-bad-header', text: 'nonsense\n---\n#####\n#@.O#\n#####', message: /key: value/ },
  { id: 'error-empty-grid', text: 'title.en: x\n---\n\n', message: /no grid/ },
]) {
  test(`Invalid level text is rejected with a helpful message (${id})`, () => {
    assert.throws(() => parseLevel(text), message);
  });
}
