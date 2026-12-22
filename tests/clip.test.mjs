import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPoster, parseClip } from 'asciility';
import { preset, presets, torus } from 'asciility/presets';
import { repel } from 'asciility/effects';
import { timeline } from '../dist/clip.js';

test('legacy frames keep their origin, blank rows, and code point width', () => {
  const clip = parseClip(['\r\n  X\r\n', 'A🌕B']);
  assert.deepEqual(getPoster(clip), { width: 3, height: 3, text: '\n  X\n' });
  assert.equal(clip.fps, 10);
  assert.equal(clip.loop, true);
  assert.equal(clip.version, 1);
});
test('the original short video export round trips without changing delays', () => {
  const input = JSON.parse(readFileSync('playground/drift.json', 'utf8'));
  const clip = parseClip(input);
  assert.deepEqual(clip, input);
  assert.equal(timeline(clip).duration, 4000);
  assert.equal(getPoster(clip).text, clip.frames[23].text);
});
test('variable frame boundaries and remaining time after late ticks', () => {
  const { sample, duration } = timeline({
    frames: [{ text: 'a', durationMs: 40 }, { text: 'b', durationMs: 110 }, 'c'],
    fps: 20,
  });
  assert.equal(duration, 200);
  assert.deepEqual(sample(39), { text: 'a', next: 1 });
  assert.deepEqual(sample(40), { text: 'b', next: 110 });
  assert.deepEqual(sample(97), { text: 'b', next: 53 });
  assert.deepEqual(sample(150), { text: 'c', next: 50 });
});
test('invalid clips fail before mounting', () => {
  for (const invalid of [
    [],
    null,
    { frames: [null] },
    ...[
      { width: 1 },
      { height: -1 },
      { version: 2 },
      { posterFrame: 1 },
      { loop: 'yes' },
      { fps: NaN },
      { frames: [{ text: 'x', durationMs: 0 }] },
    ].map((overrides) => ({ frames: ['hello'], ...overrides })),
  ])
    assert.throws(() => parseClip(invalid));
});
test('the generator is deterministic and loops', () => {
  const source = torus({ columns: 72 });
  assert.equal(source.render(0), source.render(0));
  assert.notEqual(source.render(0), source.render(1100));
  assert.equal(source.render(0).split('\n').length, source.height);
  assert.equal(timeline(source).duration, 8000);
});
test('pointer displacement preserves the grid and stops when the pointer leaves', () => {
  const effect = repel({ radius: 2 });
  const frame = { width: 6, height: 1, pointer: { x: 2, y: 0.5 }, timeMs: 0 };
  assert.equal(effect('  x', frame), '   x');
  assert.equal(effect('  x', { ...frame, pointer: null }), '  x');
});
test('every preset ends its loop where it began', () => {
  for (const id of Object.keys(presets)) {
    const { render, durationMs, width } = preset(id, { columns: 78 });
    const cells = (ms) =>
      render(ms)
        .split('\n')
        .map((row) => row.padEnd(width))
        .join('');
    const start = cells(0),
      end = cells(durationMs);
    // Allow a few cells for floating-point rounding.
    const changed = Array.from(start).filter((c, i) => c !== end[i]).length;
    assert(changed < 10, `${id}: ${changed} cells jump`);
  }
});
