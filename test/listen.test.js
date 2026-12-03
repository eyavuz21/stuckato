// Unit tests for listen.js: the Listen back tools (speed, loop a bit) under every recording.
import { test } from 'node:test';
import assert from 'node:assert';
import '../listen.js';
const L = globalThis.Listen;

test('times read as minutes and seconds', () => {
  assert.strictEqual(L.fmt(0), '0:00');
  assert.strictEqual(L.fmt(75.9), '1:15');
  assert.strictEqual(L.fmt(-3), '0:00');
  assert.strictEqual(L.fmt(NaN), '0:00');
  assert.strictEqual(L.fmt(0.87, true), '0:00.9');
  assert.strictEqual(L.fmt(72.04, true), '1:12.0');
  assert.strictEqual(L.fmt(59.97, true), '1:00.0');
});

test('a loop works with the marks in either order and stays inside the recording', () => {
  assert.deepStrictEqual(L.makeLoop(2, 5, 60), { s: 2, e: 5 });
  assert.deepStrictEqual(L.makeLoop(5, 2, 60), { s: 2, e: 5 });
  assert.deepStrictEqual(L.makeLoop(50, 70, 60), { s: 50, e: 60 });
});

test('a loop too short to hear, or missing a mark, is refused', () => {
  assert.strictEqual(L.makeLoop(2, 2.3, 60), null);
  assert.strictEqual(L.makeLoop(null, 4, 60), null);
  assert.strictEqual(L.makeLoop(3, Infinity, 60), null);
});

test('the player jumps back to the start at the end of the loop, and only then', () => {
  const loop = { s: 2, e: 5 };
  assert.strictEqual(L.nextPos(3, loop), null);
  assert.strictEqual(L.nextPos(5, loop), 2);
  assert.strictEqual(L.nextPos(0.5, loop), 2);
  assert.strictEqual(L.nextPos(3, null), null);
});

test('speeds are normal, three quarters and half', () => {
  assert.deepStrictEqual(L.SPEEDS, [1, 0.75, 0.5]);
});
