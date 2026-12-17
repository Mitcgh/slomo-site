// Run with: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const touchMoments = require('../tts-moments.js');

// Plays a list of [seconds, speed] steps from a starting place, the way a page's frame loop does.
function play(m, start, steps, dt = 0.05) {
  let pos = start, slow = 0, rewinds = 0, back = false;
  for (const [secs, speed] of steps) {
    for (let t = 0; t < secs - 1e-9; t += dt) {
      m.tick(dt, pos, speed);
      if (speed < 0) { if (!back) rewinds++; } else if (speed > 0 && speed < 0.98) slow += dt;
      back = speed < 0;
      pos = Math.max(0, pos + speed * dt);
    }
  }
  m.tick(dt, pos, 1);
  return { pos, slowMs: Math.round(slow * 1000), rewinds };
}

test('slowed time lands in the quarter second it happened in, and never adds up to more than the viewing', () => {
  const m = touchMoments();
  const r = play(m, 1.0, [[1, 1], [2, 0.25], [1, 1]]);
  const list = m.take(10, r.slowMs, 0);
  assert.deepEqual(list.map((x) => x[0]), [8, 9]);
  const sum = list.reduce((t, x) => t + x[1], 0);
  assert.ok(sum <= r.slowMs && sum >= r.slowMs - list.length);
  assert.ok(list.every((x) => Number.isInteger(x[0]) && Number.isInteger(x[1]) && x[2] === 0));
  // Full speed, a freeze and a rewind are not slowed time.
  play(m, 0, [[1, 1], [1, 0]]);
  assert.deepEqual(m.take(10, 0, 0), []);
});

test('the place a rewind ends, and the place a jump back lands, are counted as run back to', () => {
  const m = touchMoments();
  const r = play(m, 3.0, [[1, -1]]);
  assert.equal(r.rewinds, 1);
  m.jump(0.6);
  assert.deepEqual(m.take(10, 0, 2), [[2, 0, 1], [8, 0, 1]]);
  // Taking the list starts afresh.
  assert.deepEqual(m.take(10, 0, 2), []);
});

test('a list is never past the end of the clip, never more than 480 places, and never claims more than the viewing', () => {
  const m = touchMoments();
  m.tick(0.1, 2.0, 0.5);
  m.jump(2.3);
  // A 2 second clip has 8 quarter seconds, 0 to 7: a place at the very end is counted in the last one.
  assert.deepEqual(m.take(2, 100, 1), [[7, 100, 1]]);
  m.tick(0.1, 1.0, 0.5);
  assert.deepEqual(m.take(10, 50, 0), []);
  m.jump(1.0);
  assert.deepEqual(m.take(10, 0, 0), []);
  for (let i = 0; i < 600; i++) m.tick(0.01, i * 0.25, 0.5);
  m.tick(1, 599 * 0.25, 0.5);
  const list = m.take(0, 1e9, 0);
  assert.equal(list.length, 480);
  assert.equal(list[479][0], 599);
  // Nonsense places are ignored.
  m.tick(0.1, NaN, 0.5); m.tick(0.1, -1, 0.5); m.jump(Infinity);
  assert.deepEqual(m.take(10, 1000, 5), []);
});
