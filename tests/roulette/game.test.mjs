import test from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../../src/lib/roulette/game.js';

const song = (id) => ({ id, title: `T${id}`, artist: 'A', art: null });
const player = (id, songs = [`${id}1`, `${id}2`, `${id}3`]) => ({
  id,
  name: id,
  avatar: 'x',
  tokenHash: `secret-${id}`,
  genres: [{ id: '1', name: 'Pop' }],
  artists: [{ id: '1', name: 'A' }],
  songs: songs.map(song),
});

const roomWith = (ids, capacity = 10) =>
  ids.reduce(
    (room, id) => g.joinRoom(room, typeof id === 'string' ? player(id) : id),
    g.createRoom({ code: 'ABCD', name: 'Fiesta', capacity, adminHash: 'secret-admin', now: 0 })
  );

let counter = 0;
const drawSinger = (room, random = Math.random) =>
  g.spin(room, { previousTurnId: room.turn?.id ?? null, turnId: `t${++counter}`, now: 0, random });
const spin = (room, random = Math.random) => {
  const ready = drawSinger(room, random);
  return g.spinSong(ready, { turnId: ready.turn.id, now: 0, random });
};

const rate = (room, stars) => {
  const turnId = room.turn.id;
  const singing = room.turn.voters.reduce(
    (acc, id) => g.vote(acc, { turnId, playerId: id, stars: typeof stars === 'object' ? stars[id] : stars }),
    room
  );
  return g.finishSinging(singing, { turnId, now: 0 });
};

const playRound = (room, stars = 4) => {
  let current = room;
  while (current.pending.length + current.deferred.length) current = rate(spin(current), stars);
  return current;
};

test('capacity, duplicate names and minimum players', () => {
  assert.throws(() => g.joinRoom(roomWith(['a', 'b'], 2), player('c')), /llena/);
  assert.throws(() => g.joinRoom(roomWith(['a']), player('A')), /ese nombre/);
  assert.throws(() => g.startGame(roomWith(['a'])), /al menos 2/);
  assert.throws(() => g.updateSettings(roomWith(['a', 'b', 'c']), { capacity: 2 }), /3 personas/);
});

test('everyone sings exactly once per round', () => {
  const room = playRound(g.startGame(roomWith(['a', 'b', 'c', 'd', 'e'])));
  assert.deepEqual(room.history.map((h) => h.playerId).sort(), ['a', 'b', 'c', 'd', 'e']);
  assert.throws(() => spin(room), /cantaron todos/);
});

test('whoever closed a round does not open the next one', () => {
  for (let i = 0; i < 50; i += 1) {
    const first = playRound(g.startGame(roomWith(['a', 'b', 'c'])));
    const second = spin(g.nextRound(first));
    assert.notEqual(second.turn.playerId, first.history.at(-1).playerId);
  }
});

test('personal mode sings the three own songs before repeating', () => {
  let room = g.startGame(roomWith(['a', 'b', 'c']));
  room = playRound(g.nextRound(playRound(g.nextRound(playRound(room)))));
  for (const id of ['a', 'b', 'c']) {
    const own = room.history.filter((h) => h.playerId === id).map((h) => h.song.id);
    assert.deepEqual(own.sort(), [`${id}1`, `${id}2`, `${id}3`]);
  }
  const last = room.history.at(-1);
  const fourth = playRound(g.nextRound(room)).history.slice(9).find((h) => h.playerId === last.playerId);
  assert.notEqual(fourth.song.id, last.song.id);
});

test('fifteen songs last fifteen rounds without repeating', () => {
  const fifteen = Array.from({ length: 15 }, (_, i) => `n${i}`).sort();
  let room = g.startGame(roomWith([player('a', fifteen), player('b')]));
  for (let round = 1; round <= 15; round += 1) {
    room = playRound(room);
    if (round < 15) room = g.nextRound(room);
  }
  const own = room.history.filter((h) => h.playerId === 'a').map((h) => h.song.id);
  assert.deepEqual(own.sort(), fifteen);
});

test('global mode uses the whole bag once, shared songs count once, then restarts', () => {
  const shared = ['s1', 's2', 's3'];
  let room = g.updateSettings(roomWith([player('a', shared), player('b', shared)]), { mode: 'global' });
  room = playRound(g.nextRound(playRound(g.startGame(room))));
  const ids = room.history.map((h) => h.song.id);
  assert.deepEqual(ids.slice(0, 3).sort(), shared);
  assert.notEqual(ids[3], ids[2]);
});

test('the switch waits for the next round once somebody sang', () => {
  const lobby = g.startGame(roomWith(['a', 'b', 'c']));
  assert.equal(g.updateSettings(lobby, { mode: 'global' }).roundMode, 'global');
  const midRound = g.updateSettings(rate(spin(lobby), 3), { mode: 'global' });
  assert.equal(midRound.roundMode, 'personal');
  assert.equal(g.nextRound(playRound(midRound)).roundMode, 'global');
  const spun = spin(lobby);
  const skipped = g.skipTurn(spun, { turnId: spun.turn.id });
  assert.equal(g.updateSettings(skipped, { mode: 'global' }).roundMode, 'personal');
});

test('a double tap cannot spin twice', () => {
  const room = rate(spin(g.startGame(roomWith(['a', 'b', 'c']))), 3);
  const stale = { previousTurnId: 'old', turnId: 'x', now: 0, random: Math.random };
  assert.throws(() => g.spin(room, stale), /ya giró/);
  assert.throws(() => spin(spin(room)), /cantando/);
});

test('voting stays open while singing and votes can change', () => {
  let room = spin(g.startGame(roomWith(['a', 'b', 'c'])));
  const [v1, v2] = room.turn.voters;
  const turnId = room.turn.id;
  room = g.vote(room, { turnId, playerId: v1, stars: 1 });
  room = g.vote(room, { turnId, playerId: v2, stars: 5 });
  assert.equal(room.turn.status, 'singing');
  room = g.vote(room, { turnId, playerId: v1, stars: 4 });
  room = g.finishSinging(room, { turnId, now: 0 });
  assert.equal(room.turn.status, 'closed');
  assert.equal(room.history[0].stars, 9);
  assert.throws(() => g.vote(room, { turnId, playerId: v1, stars: 5 }), /ya cerró/);
  assert.throws(() => g.changeSong(room, { turnId, random: Math.random }), /ya cerró/);
});

test('singers cannot rate themselves, nor finish for others', () => {
  const room = spin(g.startGame(roomWith(['a', 'b'])));
  const { id: turnId, playerId, voters } = room.turn;
  assert.throws(() => g.vote(room, { turnId, playerId, stars: 5 }), /propio turno/);
  assert.throws(() => g.finishSinging(room, { turnId, now: 0, byPlayerId: voters[0] }), /Solo quien canta/);
});

test('voting closes by itself after 45 seconds, even with no votes', () => {
  const started = spin(g.startGame(roomWith(['a', 'b'])));
  const rating = g.finishSinging(started, { turnId: started.turn.id, now: 1000 });
  assert.equal(g.settle(rating, 45_999).turn.status, 'rating');
  const closed = g.settle(rating, 46_000);
  assert.equal(closed.turn.status, 'closed');
  assert.ok(g.ranking(closed).every((row) => row.score === null && row.place === null));
  assert.equal(g.publicView(closed).turn.result.score, null);
});

test('one wildcard per match; the rejected song does not come back', () => {
  const room = spin(g.startGame(roomWith(['a', 'b'])));
  const { id: turnId, playerId, song: first, voters } = room.turn;
  const voted = g.vote(room, { turnId, playerId: voters[0], stars: 2 });
  const changed = g.changeSong(voted, { turnId, random: Math.random, byPlayerId: playerId });
  assert.notEqual(changed.turn.song.id, first.id);
  assert.deepEqual(changed.turn.votes, {});
  const again = { turnId, random: Math.random, byPlayerId: playerId };
  assert.throws(() => g.changeSong(changed, again), /comodín/);
  const byAdmin = g.changeSong(changed, { turnId, random: Math.random });
  assert.equal(new Set([first.id, changed.turn.song.id, byAdmin.turn.song.id]).size, 3);
  assert.ok(g.changeSong(byAdmin, { turnId, random: Math.random }).turn.song);
});

test('a skipped singer goes last; skipped twice sits the round out', () => {
  let room = spin(g.startGame(roomWith(['a', 'b', 'c'])));
  const skipped = room.turn.playerId;
  room = g.skipTurn(room, { turnId: room.turn.id });
  room = rate(spin(room), 3);
  room = rate(spin(room), 3);
  room = spin(room);
  assert.equal(room.turn.playerId, skipped);
  room = g.skipTurn(room, { turnId: room.turn.id });
  assert.equal(room.pending.length + room.deferred.length, 0);
  assert.equal(g.nextRound(room).round, 2);
});

test('late players sing at the end and vote from the next turn', () => {
  let room = spin(g.startGame(roomWith(['a', 'b', 'c'])));
  room = g.joinRoom(room, player('z'));
  assert.throws(() => g.vote(room, { turnId: room.turn.id, playerId: 'z', stars: 5 }), /siguiente/);
  room = playRound(rate(room, 3));
  assert.equal(room.history.at(-1).playerId, 'z');
  assert.ok(!g.joinRoom(room, player('y')).deferred.includes('y'));
});

test('removing people: last missing voter closes the turn, the singer voids it', () => {
  let room = spin(g.startGame(roomWith(['a', 'b', 'c'])));
  const [v1, v2] = room.turn.voters;
  room = g.vote(room, { turnId: room.turn.id, playerId: v1, stars: 5 });
  room = g.finishSinging(room, { turnId: room.turn.id, now: 0 });
  assert.equal(room.turn.status, 'rating');
  assert.equal(g.removePlayer(room, v2).turn.status, 'closed');
  const voided = g.removePlayer(room, room.turn.playerId);
  assert.equal(voided.turn, null);
  assert.equal(voided.history.length, 0);
});

test('ranking weighs votes, needs half the rounds, and shares ties', () => {
  const entry = (playerId, round, stars, votes) => ({ id: `${playerId}${round}`, round, playerId, song: song('x'), stars, votes });
  const room = {
    ...roomWith(['a', 'b', 'late', 'c']),
    history: [
      entry('a', 1, 27, 9), entry('a', 2, 5, 1),
      entry('b', 1, 36, 9), entry('b', 2, 34, 9),
      entry('c', 1, 32, 10), entry('c', 2, 0, 0),
      entry('b', 3, 35, 9), entry('late', 3, 5, 1),
    ],
  };
  const rows = Object.fromEntries(g.ranking(room).map((row) => [row.playerId, row]));
  assert.equal(rows.b.place, 1);
  assert.equal(rows.a.score, 3.2);
  assert.equal(rows.a.place, 2);
  assert.equal(rows.c.place, 2);
  assert.equal(rows.late.place, null);
});

test('finish mid-round, resume, restart and clear', () => {
  const room = rate(spin(g.startGame(roomWith(['a', 'b', 'c']))), 5);
  const done = g.finishGame(room);
  assert.equal(done.phase, 'finished');
  assert.ok(spin(g.resumeGame(done)).turn);
  assert.equal(g.restartMatch(room).players.length, 3);
  assert.equal(g.restartMatch(room).history.length, 0);
  assert.equal(g.clearRoom(room).players.length, 0);
});

test('the public view hides secrets, other votes and upcoming songs', () => {
  let room = spin(g.startGame(roomWith(['a', 'b', 'c'])));
  const [v1, v2] = room.turn.voters;
  room = g.vote(room, { turnId: room.turn.id, playerId: v1, stars: 2 });
  const view = g.publicView(room, { playerId: v2 });
  assert.ok(!JSON.stringify(view).includes('secret-'));
  assert.equal(view.turn.votes, undefined);
  assert.equal(view.me.vote, null);
  assert.ok(view.players.every((p) => p.songs === undefined));
  assert.equal(g.publicView(room, { playerId: v1 }).me.vote, 2);
});

test('the singer spins their own song; nobody else can, except the host', () => {
  const ready = drawSinger(g.startGame(roomWith(['a', 'b', 'c'])));
  const { id: turnId, playerId, options } = ready.turn;
  const other = ready.players.find((p) => p.id !== playerId).id;
  const spinAs = (byPlayerId) => g.spinSong(ready, { turnId, now: 5, random: Math.random, byPlayerId });

  assert.equal(ready.turn.status, 'ready');
  assert.equal(ready.turn.song, null);
  assert.deepEqual(options.map((o) => o.id).sort(), [`${playerId}1`, `${playerId}2`, `${playerId}3`]);
  assert.throws(() => spinAs(other), /quien tiene el turno/);
  assert.throws(() => g.vote(ready, { turnId, playerId: other, stars: 5 }), /no sale la canción/);
  assert.throws(() => g.finishSinging(ready, { turnId, now: 0 }), /no sale la canción/);
  assert.throws(() => g.changeSong(ready, { turnId, now: 0, random: Math.random }), /no sale la canción/);

  for (const spun of [spinAs(playerId), spinAs(null)]) {
    assert.ok(options.some((o) => o.id === spun.turn.song.id));
    assert.equal(spun.turn.songAt, 5);
    assert.throws(() => g.spinSong(spun, { turnId, now: 6, random: Math.random }), /ya giró/);
  }
  assert.equal(g.skipTurn(ready, { turnId }).turn, null);
});

test('the global wheel mixes songs from everyone, fifteen at most, and forgets people who left', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
  const room = drawSinger(g.startGame(g.updateSettings(roomWith(ids), { mode: 'global' })));
  assert.equal(room.turn.options.length, 15);
  assert.ok(new Set(room.turn.options.map((o) => o.id[0])).size > 1);
  const gone = ids.filter((id) => id !== room.turn.playerId).reduce((acc, id) => g.removePlayer(acc, id), room);
  const spun = g.spinSong(gone, { turnId: room.turn.id, now: 0, random: Math.random });
  assert.equal(spun.turn.song.id[0], room.turn.playerId);
});

test('turns saved by the previous version can still be shown', () => {
  const room = spin(g.startGame(roomWith(['a', 'b'])));
  const { options, songAt, ...oldTurn } = room.turn;
  const view = g.publicView({ ...room, turn: oldTurn });
  assert.equal(view.turn.options[0].id, room.turn.song.id);
  assert.equal(view.turn.songAt, room.turn.startedAt);
});
