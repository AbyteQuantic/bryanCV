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

const playRounds = (room, total) => {
  let current = playRound(room);
  for (let round = 1; round < total; round += 1) current = playRound(g.nextRound(current));
  return current;
};
const withPicks = (room, id, ids) => g.updatePicks(room, id, { ...player(id, ids) });

test('personal mode sings the own songs first, then borrows, and nobody repeats', () => {
  const room = playRounds(g.startGame(roomWith(['a', 'b', 'c'])), 4);
  for (const id of ['a', 'b', 'c']) {
    const sung = room.history.filter((h) => h.playerId === id).map((h) => h.song.id);
    assert.deepEqual(sung.slice(0, 3).sort(), [`${id}1`, `${id}2`, `${id}3`]);
    assert.notEqual(sung[3][0], id);
  }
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

test('a song is sung twice at most, by different people, and then new ones are needed', () => {
  const shared = ['s1', 's2', 's3'];
  for (const mode of ['personal', 'global']) {
    const lobby = g.updateSettings(roomWith([player('a', shared), player('b', shared)]), { mode });
    const room = playRounds(g.startGame(lobby), 3);
    const pairs = room.history.map((h) => `${h.playerId}:${h.song.id}`);
    assert.equal(new Set(pairs).size, 6);
    if (mode === 'global') assert.deepEqual(room.history.slice(0, 3).map((h) => h.song.id).sort(), shared);

    assert.throws(() => g.nextRound(room), /Se acabaron las canciones/);
    assert.equal(g.finishGame(room).phase, 'finished');
    const resumed = g.resumeGame(g.finishGame(room));
    const fed = g.nextRound(withPicks(resumed, 'a', [...shared, 'new']));
    assert.equal(spin(fed).turn.song.id, 'new');
    assert.equal(playRound(fed).history.length, 8);
  }
});

test('a third person is never offered a song that was already repeated', () => {
  const shared = ['s1', 's2', 's3'];
  const started = g.startGame(roomWith(['a', 'b', 'c'].map((id) => player(id, shared))));
  const entry = (id, playerId) => ({ id, round: 1, playerId, song: song('s1'), stars: 0, votes: 0 });
  const room = { ...started, pending: ['c'], history: [entry('x', 'a'), entry('y', 'b')] };
  assert.deepEqual(drawSinger(room).turn.options.map((o) => o.id).sort(), ['s2', 's3']);
});

test('one person without songs does not block the round for the others', () => {
  const started = g.startGame(roomWith(['a', 'b', 'c']));
  const sungByC = ['a', 'b', 'c'].flatMap((id) => [1, 2, 3].map((n) => ({
    id: `${id}${n}`, round: 1, playerId: 'c', song: song(`${id}${n}`), stars: 0, votes: 0,
  })));
  const room = { ...started, pending: ['c'], history: sungByC };
  assert.throws(() => drawSinger(room), /Se acabaron/);
  assert.deepEqual(g.publicView(room).pending, []);
  assert.deepEqual(g.publicView(room).outOfSongs, ['c']);
  const next = g.nextRound(room);
  for (let i = 0; i < 20; i += 1) assert.notEqual(drawSinger(next).turn.playerId, 'c');
});

test('a discarded song does not come back from somebody else\'s album', () => {
  const besame = (id) => ({ id, title: 'Bésame', artist: 'R', art: null });
  const own = (id, songs) => ({ ...player(id), songs });
  const lobby = roomWith([own('a', [besame('x1'), song('n1'), song('n2')]), own('b', [besame('x2'), song('m1'), song('m2')])]);
  let room = { ...g.startGame(lobby), pending: ['a'] };
  room = spin(room);
  const titles = [room.turn.song.title];
  for (let i = 0; i < 4; i += 1) {
    room = g.changeSong(room, { turnId: room.turn.id, now: 0, random: Math.random });
    titles.push(room.turn.song.title);
  }
  assert.equal(new Set(titles).size, 5);
  assert.throws(() => g.changeSong(room, { turnId: room.turn.id, now: 0, random: Math.random }), /No queda otra/);
});

test('in global mode anybody\'s edit refreshes the open wheel', () => {
  const ready = drawSinger(g.startGame(g.updateSettings(roomWith(['a', 'b']), { mode: 'global' })));
  const other = ready.turn.playerId === 'a' ? 'b' : 'a';
  assert.ok(withPicks(ready, other, ['n1', 'n2', 'n3']).turn.options.some((o) => o.id === 'n1'));
});

test('the same song from another album counts as the same song', () => {
  const version = (id) => ({ id, title: id === 'x1' ? 'Bésame' : 'besame ', artist: 'Ricardo Montaner', art: null });
  const ledger = g.songLedger([{ playerId: 'a', song: version('x1') }], 'a');
  assert.equal(ledger.statusOf(version('x2')), 'mine');
  assert.equal(ledger.statusOf(song('other')), 'free');
});

test('the switch works at any moment, and the song already drawn stays', () => {
  const owners = (room) => new Set(room.turn.options.map((o) => o.id[0]));
  const ready = drawSinger(g.startGame(roomWith(['a', 'b', 'c'])));
  const global = g.updateSettings(ready, { mode: 'global' });
  assert.equal(global.turn.id, ready.turn.id);
  assert.equal(owners(global).size, 3);
  assert.deepEqual([...owners(g.updateSettings(global, { mode: 'personal' }))], [ready.turn.playerId]);

  const singing = spin(g.startGame(roomWith(['a', 'b', 'c'])));
  const changed = g.updateSettings(singing, { mode: 'global' });
  assert.deepEqual(changed.turn, singing.turn);
  assert.equal(owners(drawSinger(rate(changed, 3))).size, 3);
});

test('songs can be added and removed during the match', () => {
  const ready = drawSinger(g.startGame(roomWith(['a', 'b', 'c'])));
  const singer = ready.turn.playerId;
  const other = ready.players.find((p) => p.id !== singer).id;
  const edited = withPicks(ready, singer, ['n1', 'n2', 'n3', 'n4']);
  assert.deepEqual(edited.turn.options.map((o) => o.id).sort(), ['n1', 'n2', 'n3', 'n4']);
  assert.deepEqual(withPicks(ready, other, ['n1', 'n2', 'n3']).turn, ready.turn);

  const singing = g.spinSong(ready, { turnId: ready.turn.id, now: 0, random: Math.random });
  const swapped = withPicks(singing, singer, ['n1', 'n2', 'n3']);
  assert.deepEqual(swapped.turn, singing.turn);

  const sung = rate(singing, 4).history[0].song.id;
  const back = withPicks(rate(swapped, 4), singer, [sung, 'n1', 'n2']);
  const songs = playRounds(back, 3).history.filter((h) => h.playerId === singer).map((h) => h.song.id);
  assert.deepEqual(songs.sort(), [sung, 'n1', 'n2'].sort());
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
  const borrowed = g.changeSong(byAdmin, { turnId, random: Math.random });
  assert.equal(borrowed.turn.song.id[0], voters[0]);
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

test('someone who joins during the last turn still sings in that round', () => {
  let room = g.startGame(roomWith(['a', 'b']));
  room = spin(rate(spin(room), 3));
  assert.equal(room.pending.length + room.deferred.length, 0);
  room = g.joinRoom(room, player('z'));
  assert.ok(g.publicView(room).isRoundOpen);
  room = rate(room, 3);
  assert.throws(() => g.nextRound(room), /Faltan personas/);
  room = rate(spin(room), 3);
  assert.equal(room.history.at(-1).playerId, 'z');
  assert.equal(room.history.at(-1).round, 1);
  assert.ok(!g.publicView(room).isRoundOpen);
  assert.equal(g.nextRound(room).round, 2);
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
