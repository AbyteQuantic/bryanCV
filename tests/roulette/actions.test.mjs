import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAction } from '../../src/lib/roulette/actions.js';
import { cleanWord } from '../../src/lib/roulette/validation.js';
import { createRoom, lockedView, publicView } from '../../src/lib/roulette/game.js';

const room = createRoom({ code: 'ABCDEF', name: 'Fiesta', capacity: 4, word: 'mango', adminHash: 'h', now: 0 });
const trio = (make) => ['1', '2', '3'].map(make);
const picks = {
  genres: trio((id) => ({ id, name: `G${id}` })),
  artists: trio((id) => ({ id, name: `A${id}` })),
  songs: trio((id) => ({ id, title: `T${id}`, artist: 'X', art: 'https://evil.example/x.png' })),
};
const run = (current, action, { payload, playerId = null, isAdmin = false, canEnter = true, id = 'p1' } = {}) =>
  applyAction(current, {
    action,
    payload,
    playerId,
    isAdmin,
    canEnter,
    context: { now: 0, turnId: 't1', random: Math.random, newPlayer: { id, tokenHash: 'h' } },
  });
const status = (code) => (error) => error.status === code;

test('players cannot run the host actions, and strangers cannot vote', () => {
  for (const action of ['start', 'spin', 'remove', 'clear', 'restart', 'settings', 'closeVoting']) {
    assert.throws(() => run(room, action, { playerId: 'p1' }), status(403));
  }
  assert.throws(() => run(room, 'vote', { payload: { turnId: 't1', stars: 5 } }), status(403));
});

test('unknown or malformed actions are rejected', () => {
  for (const action of ['constructor', ['join'], null, undefined]) {
    assert.throws(() => run(room, action, { payload: { name: 'Ana', ...picks } }), status(400));
  }
});

test('joining needs the nine picks and only keeps Apple covers', () => {
  const joined = run(room, 'join', { payload: { name: '  Ana  ', ...picks } });
  assert.equal(joined.players[0].name, 'Ana');
  assert.equal(joined.players[0].songs[0].art, null);
  assert.throws(() => run(room, 'join', { payload: { name: 'Ana', ...picks, songs: [] } }), status(400));
  const repeated = [picks.songs[0], picks.songs[0], picks.songs[1]];
  assert.throws(() => run(room, 'join', { payload: { name: 'Ana', ...picks, songs: repeated } }), status(400));
  assert.throws(() => run(joined, 'join', { playerId: 'p1', payload: { name: 'Eva', ...picks } }), /Ya estás inscrito/);
});

test('settings and stars are validated', () => {
  assert.throws(() => run(room, 'settings', { isAdmin: true, payload: { mode: ['global'] } }), status(400));
  assert.throws(() => run(room, 'settings', { isAdmin: true, payload: { capacity: 31 } }), status(400));
  assert.throws(() => run(room, 'vote', { playerId: 'p1', payload: { turnId: 't1', stars: 6 } }), status(400));
});

test('the meeting word guards the room and only the host sees or changes it', () => {
  const payload = { name: 'Ana', ...picks };
  assert.throws(() => run(room, 'join', { payload, canEnter: false }), status(403));
  assert.deepEqual(Object.keys(lockedView(room)).sort(), ['code', 'locked', 'name', 'v']);
  assert.equal(publicView(room, { playerId: 'p1' }).word, undefined);
  assert.equal(publicView(room, { isAdmin: true }).word, 'mango');

  const joined = run(room, 'join', { payload });
  const changed = run(joined, 'settings', { isAdmin: true, payload: { word: ' Maracuyá ' } });
  assert.equal(changed.word, 'maracuya');
  assert.equal(changed.players.length, 1);
  assert.throws(() => run(room, 'settings', { playerId: 'p1', payload: { word: 'otra' } }), status(403));
  for (const word of ['', 'ab', 'a'.repeat(21), 'no-vale', 7]) assert.throws(() => cleanWord(word), status(400));
});

test('songs go from three to fifteen, genres and artists stay at three', () => {
  const songs = (count) => Array.from({ length: count }, (_, i) => ({ id: `s${i}`, title: `T${i}`, artist: 'X' }));
  const join = (change) => run(room, 'join', { payload: { name: 'Ana', ...picks, ...change } });
  for (const count of [3, 9, 15]) assert.equal(join({ songs: songs(count) }).players[0].songs.length, count);
  for (const count of [2, 16]) assert.throws(() => join({ songs: songs(count) }), status(400));
  const genres = ['1', '2', '3', '4'].map((id) => ({ id, name: id }));
  assert.throws(() => join({ genres }), status(400));
});

test('control characters and odd cover links are dropped before saving', () => {
  const [first, ...rest] = picks.songs;
  const host = 'https://is1-ssl.mzstatic.com/image/';
  const join = (art) =>
    run(room, 'join', { payload: { name: 'Ana', ...picks, songs: [{ ...first, title: 'A\u0001\u0002B', art }, ...rest] } });
  const [song] = join(`${host}a/300x300bb.jpg`).players[0].songs;
  assert.equal(song.title, 'A B');
  assert.equal(song.art, `${host}a/300x300bb.jpg`);
  assert.equal(join(`${host}\u0001"x`).players[0].songs[0].art, null);
});
