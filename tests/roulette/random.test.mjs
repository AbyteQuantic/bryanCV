import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMITS } from '../../src/lib/roulette/game.js';
import { cleanPicks } from '../../src/lib/roulette/validation.js';
import { drawRandom, fillAtRandom, fitText, gatherPool, planLimits, startingPlan } from '../../src/lib/roulette/random.js';

const song = (n, extra = {}) => ({ id: String(n), title: `Canción ${n}`, artist: `Banda ${n % 4}`, art: null, ...extra });
const songs = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => song(from + i));
const named = (n) => ({ id: String(n), name: `Nombre ${n}` });
const NO_LUCK = { genres: [], artists: [], songs: [] };
const ids = (list) => list.map((item) => item.id);

test('a draw never repeats an item nor one already picked, even with another id', () => {
  const pool = [song(1), song(1), song(2, { id: '90', title: 'CANCION 2', artist: 'banda 2' }), song(3)];
  const drawn = drawRandom(pool, 10, { kept: [song(2)] });
  assert.deepEqual(ids(drawn).sort(), ['1', '3']);
});

test('a new mix brings different items first, and repeats only when there are no more', () => {
  const pool = songs(1, 8);
  const avoid = songs(1, 4);
  assert.deepEqual(ids(drawRandom(pool, 4, { avoid })).sort(), ['5', '6', '7', '8']);
  assert.equal(drawRandom(pool, 6, { avoid }).length, 6);
});

test('completing keeps everything already picked', () => {
  const draft = { artists: [named(1)], lucky: NO_LUCK };
  const next = fillAtRandom(draft, 'artists', [named(1), named(2), named(3), named(4)], { count: 2, max: 3 });
  assert.equal(next.artists.length, 3);
  assert.equal(next.artists[0].id, '1');
  assert.deepEqual(next.lucky.artists, ids(next.artists.slice(1)));
});

test('changing the random ones leaves the ones the person picked', () => {
  const draft = { songs: songs(1, 5), lucky: { ...NO_LUCK, songs: ['3', '4', '5'] } };
  const next = fillAtRandom(draft, 'songs', songs(1, 30), { count: 6, max: 15, replace: true });
  assert.deepEqual(ids(next.songs.slice(0, 2)), ['1', '2']);
  assert.equal(next.songs.length, 8);
  assert.ok(!next.lucky.songs.some((id) => ['3', '4', '5'].includes(id)));
});

test('picks made while the random ones were loading are kept and the limit holds', () => {
  const draft = { songs: songs(1, 12), lucky: NO_LUCK };
  const next = fillAtRandom(draft, 'songs', songs(20, 60), { count: 10, max: LIMITS.maxSongs, replace: true });
  assert.equal(next.songs.length, LIMITS.maxSongs);
  assert.deepEqual(ids(next.songs.slice(0, 12)), ids(draft.songs));
});

test('every reachable plan stays between the minimum and the maximum', () => {
  for (let mine = 0; mine < LIMITS.maxSongs; mine += 1) {
    const seen = new Set();
    const queue = [startingPlan(mine)];
    while (queue.length) {
      const plan = queue.pop();
      const key = `${plan.lucky}-${plan.own}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const total = plan.lucky + plan.own;
      assert.ok(total >= LIMITS.picks && total <= LIMITS.maxSongs, `${mine}: ${key}`);
      assert.ok(plan.own >= mine && plan.lucky >= 1, `${mine}: ${key}`);
      const { lucky, own } = planLimits(plan, mine);
      if (plan.lucky > lucky.min) queue.push({ ...plan, lucky: plan.lucky - 1 });
      if (plan.lucky < lucky.max) queue.push({ ...plan, lucky: plan.lucky + 1 });
      if (plan.own > own.min) queue.push({ ...plan, own: plan.own - 1 });
      if (plan.own < own.max) queue.push({ ...plan, own: plan.own + 1 });
    }
    assert.ok(seen.has(`${LIMITS.maxSongs - mine}-${mine}`), `all the rest at random with ${mine} picked`);
  }
});

test('a saved plan is adjusted to what the person has picked since', () => {
  assert.deepEqual(startingPlan(6, { lucky: 10, own: 5 }), { lucky: 9, own: 6 });
  assert.deepEqual(startingPlan(0, { lucky: 15, own: 0 }), { lucky: 15, own: 0 });
});

test('the pool goes on to the next source when one fails or falls short', async () => {
  const sources = [async () => { throw new Error('down'); }, async () => songs(1, 2), async () => songs(3, 9), async () => assert.fail('not needed')];
  const pool = await gatherPool(sources, (found) => found.length >= 5);
  assert.equal(pool.length, 9);
});

test('the pool fails only when nothing arrived, and stops when it is cancelled', async () => {
  const down = async () => { throw new Error('down'); };
  await assert.rejects(gatherPool([down, down], () => false), /down/);
  assert.deepEqual(await gatherPool([async () => songs(1, 1), down], () => false), songs(1, 1));
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(gatherPool([async () => songs(1, 9)], () => true, controller.signal), { name: 'AbortError' });
});

test('very long catalog names are shortened to what the room accepts', () => {
  const long = { id: '1', title: '🎵 larga '.repeat(60), artist: 'b'.repeat(400), art: null };
  const fitted = [fitText(long), ...songs(2, 3)];
  const named3 = [fitText({ id: '7', name: 'x'.repeat(300) }), named(2), named(3)];
  assert.doesNotThrow(() => cleanPicks({ genres: named3, artists: named3, songs: fitted }));
  assert.deepEqual(fitText(song(2)), song(2));
});
