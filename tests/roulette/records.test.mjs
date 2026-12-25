import test from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../../src/lib/roulette/game.js';
import { applyAction } from '../../src/lib/roulette/actions.js';
import { matchesAround, matchSummary, overallRecords, shouldSaveMatch, withoutPerson } from '../../src/lib/roulette/records.js';
import { cleanPhone } from '../../src/lib/roulette/validation.js';

const player = (id, person = `person-${id}`) => ({
  id, person, name: id, avatar: 'x', tokenHash: 'h', genres: [], artists: [],
  songs: [1, 2, 3].map((n) => ({ id: `${id}${n}`, title: `${id}${n}`, artist: 'X' })),
});
const entry = (playerId, round, stars, votes) => ({
  id: `${playerId}${round}`, round, playerId, stars, votes, song: { id: 's', title: `${playerId}-${round}`, artist: 'X' },
});
const base = g.createRoom({ code: 'ABCDEF', name: 'Navidad', capacity: 9, word: 'w', adminHash: 'h', now: 1 });
const match = (at, phase, history, players = ['a', 'b'].map((id) => player(id))) =>
  matchSummary({ ...base, matchAt: at, phase, history, players });

test('phones are normalized to one number per person', () => {
  for (const phone of ['300 123 4567', '+57 300-123-4567', '573001234567', '0057 3001234567']) {
    assert.equal(cleanPhone(phone), '573001234567');
  }
  assert.equal(cleanPhone('+34 612 345 678'), '34612345678');
  for (const phone of ['', '12345', '6011234567', '30012345678', null, 3001234567]) {
    assert.throws(() => cleanPhone(phone), (error) => error.status === 400);
  }
});

test('overall records add wins, stars and votes from every room', () => {
  const first = match(1, 'finished', [entry('a', 1, 10, 2), entry('b', 1, 6, 2)]);
  const second = match(2, 'finished', [entry('a', 1, 4, 2), entry('b', 1, 8, 2), entry('b', 2, 10, 2)]);
  const { people, turns, matches } = overallRecords([second, first], 'person-b');
  const [b, a] = people;
  assert.equal(matches, 2);
  assert.deepEqual([a.wins, a.games, a.turns, a.votes, a.score], [1, 2, 2, 4, 3.5]);
  assert.deepEqual([b.wins, b.games, b.turns, b.votes, b.score], [1, 2, 3, 6, 4]);
  assert.ok(b.isMe && !a.isMe);
  assert.deepEqual(turns.slice(0, 2).map((t) => t.score), [5, 5]);
  assert.ok(!JSON.stringify({ people, turns }).includes('person-'));
});

test('nobody wins an unfinished match, and guests without a phone are not recorded', () => {
  const open = match(1, 'playing', [entry('a', 1, 10, 2)]);
  assert.equal(overallRecords([open]).people[0].wins, 0);
  const anonymous = match(1, 'finished', [entry('a', 1, 10, 2), entry('b', 1, 2, 2)], [player('a', null), player('b')]);
  assert.deepEqual(anonymous.players.map((row) => row.name), ['b']);
  assert.equal(anonymous.players[0].won, false);
  assert.equal(overallRecords([withoutPerson(open, 'person-a')]).people.length, 0);
});

test('one seat per phone, and linking later respects it', () => {
  const room = g.joinRoom(g.joinRoom(base, player('a')), player('b', null));
  assert.throws(() => g.joinRoom(room, player('c', 'person-a')), /ya está inscrito/);
  assert.throws(() => g.linkPerson(room, 'b', 'person-a'), /otra persona/);
  assert.equal(g.linkPerson(room, 'b', 'person-b').players[1].person, 'person-b');
  const view = g.publicView(room, { playerId: 'a' });
  assert.equal(view.me.isRegistered, true);
  assert.ok(!JSON.stringify(view).includes('person-'));
});

test('only the host names co-admins; they run the match but cannot erase it', () => {
  const room = ['a', 'b'].reduce((acc, id) => g.joinRoom(acc, player(id)), base);
  const run = (action, who, payload = {}, current = room) =>
    applyAction(current, { action, payload, canEnter: true, ...who, context: { now: 0, turnId: 't', random: Math.random } });
  const promote = { playerId: 'b', isCoAdmin: true };
  assert.throws(() => run('coAdmin', { isAdmin: true, playerId: 'a' }, promote), (error) => error.status === 403);
  const promoted = run('coAdmin', { isHost: true, isAdmin: true }, promote);
  assert.deepEqual(promoted.coAdmins, ['b']);
  assert.equal(run('start', { isAdmin: true, playerId: 'b' }, {}, promoted).phase, 'playing');
  assert.throws(() => run('clear', { isAdmin: true, playerId: 'b' }, {}, promoted), (error) => error.status === 403);
  assert.deepEqual(g.removePlayer(promoted, 'b').coAdmins, []);
  assert.deepEqual(run('coAdmin', { isHost: true, isAdmin: true }, { ...promote, isCoAdmin: false }, promoted).coAdmins, []);
});

test('taking a seat back by phone does not bring co-admin rights', () => {
  const room = g.setCoAdmin(g.joinRoom(base, player('a')), 'a', true);
  const taken = g.giveSeat(room, 'a', 'new-hash');
  assert.deepEqual(taken.coAdmins, []);
  assert.equal(taken.players[0].tokenHash, 'new-hash');
});

test('leaving after the podium does not hand the win to someone else', () => {
  const playing = { ...base, players: ['a', 'b'].map((id) => player(id)), history: [entry('a', 1, 5, 1), entry('b', 1, 3, 1)], phase: 'playing' };
  const finished = { ...playing, phase: 'finished' };
  assert.ok(shouldSaveMatch(playing, finished, 'finish'));
  assert.ok(!shouldSaveMatch(finished, g.removePlayer(finished, 'a'), 'leave'));
  assert.ok(shouldSaveMatch(playing, g.removePlayer(playing, 'a'), 'remove'));
  assert.ok(!shouldSaveMatch(playing, g.restartMatch(playing), 'restart'));
});

test('overall records only reach people connected to this room', () => {
  const pair = (at, x, y) => match(at, 'finished', [entry(x, 1, 4, 1), entry(y, 1, 3, 1)], [player(x), player(y)]);
  const matches = [pair(1, 'a', 'b'), pair(2, 'b', 'c'), pair(3, 'x', 'y')];
  assert.equal(matchesAround(matches, ['person-a']).length, 2);
  assert.equal(matchesAround(matches, []).length, 0);
});
