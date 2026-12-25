import test from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../../src/lib/roulette/game.js';

const MATCHES = 400;
const STEPS = 160;

function seeded(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const newPlayer = (id, random) => {
  const songs = new Set();
  const total = 3 + Math.floor(random() * 13);
  while (songs.size < total) songs.add(`s${Math.floor(random() * 20)}`);
  return {
    id,
    name: id,
    avatar: 'x',
    tokenHash: 'h',
    genres: [],
    artists: [],
    songs: [...songs].map((song) => ({ id: song, title: song, artist: '', art: null })),
  };
};

const hostMoves = {
  lobby: ['start'],
  playing: ['spin', 'spinSong', 'finishSinging', 'closeVoting', 'skip', 'nextRound', 'finish'],
  finished: ['resume', 'nextRound'],
};

function checkRoom(room) {
  const ids = room.players.map((player) => player.id);
  const waiting = [...room.pending, ...room.deferred];
  assert.equal(new Set(waiting).size, waiting.length, 'nobody waits twice');
  assert.ok(waiting.every((id) => ids.includes(id)), 'only present players wait');
  if (room.turn) assert.ok(ids.includes(room.turn.playerId), 'the singer is in the room');
  const sung = room.history.map((entry) => `${entry.round}:${entry.playerId}`);
  assert.equal(new Set(sung).size, sung.length, 'one song per person and round');
  const songs = room.history.map((entry) => `${entry.playerId}:${entry.song.id}`);
  assert.equal(new Set(songs).size, songs.length, 'nobody repeats a song');
  const ledger = g.songLedger(room.history, null);
  assert.ok(room.history.every((entry) => ledger.timesSung(entry.song) <= 2), 'a song is sung twice at most');
  for (const row of g.ranking(room)) assert.ok(row.score === null || (row.score >= 1 && row.score <= 5));
  g.publicView(room, { playerId: ids[0], isAdmin: true });
}

test('random matches never break the rules nor leave the host without a move', () => {
  for (let seed = 1; seed <= MATCHES; seed += 1) {
    const random = seeded(seed);
    let ids = 0;
    let turns = 0;
    let now = 0;
    let room = g.createRoom({ code: 'A', name: 'x', capacity: 8, word: 'w', adminHash: 'h', now });
    const anyone = () => room.players[Math.floor(random() * room.players.length)]?.id;
    const turnId = () => room.turn?.id;
    const moves = {
      join: () => g.joinRoom(room, newPlayer(`p${++ids}`, random)),
      edit: () => {
        const { id, songs } = newPlayer(anyone(), random);
        return id ? g.updatePicks(room, id, { songs }, random) : null;
      },
      remove: () => g.removePlayer(room, anyone()),
      start: () => g.startGame(room),
      spin: () => g.spin(room, { previousTurnId: turnId() ?? null, turnId: `t${++turns}`, now, random }),
      spinSong: () => g.spinSong(room, { turnId: turnId(), now, random }),
      vote: () => g.vote(room, { turnId: turnId(), playerId: anyone(), stars: 1 + Math.floor(random() * 5) }),
      finishSinging: () => g.finishSinging(room, { turnId: turnId(), now }),
      closeVoting: () => g.closeVoting(room, { turnId: turnId() }),
      changeSong: () => g.changeSong(room, { turnId: turnId(), now, random }),
      wildcard: () => g.changeSong(room, { turnId: turnId(), now, random, byPlayerId: room.turn?.playerId }),
      skip: () => g.skipTurn(room, { turnId: turnId() }),
      mode: () => g.updateSettings(room, { mode: random() < 0.5 ? 'personal' : 'global' }, random),
      nextRound: () => g.nextRound(room),
      finish: () => g.finishGame(room),
      resume: () => g.resumeGame(room),
    };
    const attempt = (name) => {
      try {
        return moves[name]();
      } catch (error) {
        if (!(error instanceof g.GameError)) throw error;
        return null;
      }
    };

    const names = [...Object.keys(moves), 'join', 'join', 'vote', 'vote', 'spin', 'spinSong', 'spinSong', 'finishSinging'];
    for (let step = 0; step < STEPS; step += 1) {
      now += Math.floor(random() * 20_000);
      const before = JSON.stringify(room);
      const next = attempt(names[Math.floor(random() * names.length)]);
      assert.equal(JSON.stringify(room), before, 'moves do not mutate the room');
      room = g.settle(next ?? room, now);
      checkRoom(room);
      if (room.players.length >= g.LIMITS.minPlayers) {
        const open = hostMoves[room.phase].some((name) => attempt(name));
        const between = room.phase === 'playing' && (!room.turn || room.turn.status === 'closed');
        const isFree = (id, song) => g.songLedger(room.history, id).statusOf(song) === 'free';
        const songs = room.players.flatMap((player) => player.songs);
        if (between && room.players.some(({ id }) => songs.some((song) => isFree(id, song)))) {
          assert.ok(attempt('spin') || attempt('nextRound'), `the match cannot go on (seed ${seed}, step ${step})`);
        }
        assert.ok(open, `the host is stuck in ${room.phase} (seed ${seed}, step ${step})`);
      }
    }
  }
});
