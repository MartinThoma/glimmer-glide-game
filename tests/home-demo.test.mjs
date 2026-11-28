import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createDemoScript, DEMO_LEVEL_TEXT } from '../src/js/ui/home-demo.js';
import { parseLevel, countSparks } from '../src/js/core/level.js';

test('The start screen demo replays a solution that collects every spark and wins', () => {
  const script = createDemoScript();
  assert.ok(script, 'the demo level must stay solvable');
  const collected = script.moves.flatMap((move) => move.collects.map((collect) => collect.index));
  assert.equal(new Set(collected).size, countSparks(parseLevel(DEMO_LEVEL_TEXT).tiles));
  assert.equal(script.moves.at(-1).won, true);
  // Every slide starts where the previous one ended, so the animation never jumps.
  for (let i = 1; i < script.moves.length; i += 1) {
    assert.equal(script.moves[i].cells[0], script.moves[i - 1].cells.at(-1));
  }
});

for (const { id, text } of [
  { id: 'unsolvable', text: ['#######', '#@#*.O#', '#######'].join('\n') },
  { id: 'unparsable', text: '#@?#' },
]) {
  test(`The start screen demo is left out instead of failing (${id})`, () => {
    assert.equal(createDemoScript(text), null);
  });
}
