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

test('a viewing pass is asked for once for each viewing, and only a pass for the same clip is sent back', async () => {
  const { viewingPass } = touchMoments;
  const sent = [];
  let answer = { pass: 'ab'.repeat(16) };
  const pass = viewingPass('https://api.test/', (url, text) => { sent.push([url, JSON.parse(text)]); return Promise.resolve(answer); });
  const settle = () => new Promise((r) => setTimeout(r, 0));
  // Asked once, however many times the page ticks.
  for (let i = 0; i < 50; i++) pass.want('sm_key', 'zone:ao:clip1');
  assert.deepEqual(sent, [['https://api.test/sdk/pass', { key: 'sm_key', clipRef: 'zone:ao:clip1' }]]);
  await settle();
  // Taken with the viewing, for the clip it was asked for, and gone after.
  assert.equal(pass.take('zone:ao:clip2'), null);
  pass.want('sm_key', 'zone:ao:clip1'); await settle();
  assert.equal(pass.take('zone:ao:clip1'), 'ab'.repeat(16));
  assert.equal(pass.take('zone:ao:clip1'), null);
  assert.equal(sent.length, 2);
  // An answer that arrives after the viewing has ended is not used for the next one.
  const waiting = [];
  const slow = viewingPass('https://api.test', () => new Promise((r) => { waiting.push(r); }));
  slow.want('k', 'a'); assert.equal(slow.take('a'), null);
  slow.want('k', 'b'); waiting[0]({ pass: 'cd'.repeat(16) }); await settle();
  assert.equal(slow.take('b'), null);
  // No pass, a pass of the wrong shape, a failed request or no key: the page carries on with none.
  for (const bad of [{ pass: null }, { pass: '<b>' }, {}, null]) { answer = bad; pass.want('sm_key', 'x'); await settle(); assert.equal(pass.take('x'), null); }
  const broken = viewingPass('https://api.test', () => Promise.reject(new Error('offline')));
  broken.want('k', 'x'); await settle(); assert.equal(broken.take('x'), null);
  const thrown = viewingPass('https://api.test', () => { throw new Error('blocked'); });
  thrown.want('k', 'x'); assert.equal(thrown.take('x'), null);
  const before = sent.length; pass.want('', 'x'); pass.want('k', ''); assert.equal(sent.length, before);
});
