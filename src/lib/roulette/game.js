export const LIMITS = {
  minPlayers: 2,
  maxPlayers: 30,
  picks: 3,
  maxSongs: 15,
  wheelSongs: 15,
  timesPerSong: 2,
  ratingMs: 45_000,
};

export const MODES = { personal: 'personal', global: 'global' };

export class GameError extends Error {
  constructor(message, status = 409) {
    super(message);
    this.name = 'GameError';
    this.status = status;
  }
}

const fail = (message, status) => {
  throw new GameError(message, status);
};

const without = (list, id) => list.filter((item) => item !== id);
const pick = (list, random) => list[Math.floor(random() * list.length)];

const plain = (text) =>
  (text ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
export const songKey = (song) => `${plain(song.title)}|${plain(song.artist)}`;

export function songLedger(history, playerId) {
  const times = new Map();
  const mine = new Set();
  history.forEach((entry) => {
    const key = songKey(entry.song);
    times.set(key, (times.get(key) ?? 0) + 1);
    if (entry.playerId === playerId) mine.add(key);
  });
  const timesSung = (song) => times.get(songKey(song)) ?? 0;
  const statusOf = (song) => {
    if (mine.has(songKey(song))) return 'mine';
    return timesSung(song) >= LIMITS.timesPerSong ? 'spent' : 'free';
  };
  return { timesSung, statusOf };
}

export const findPlayer = (room, id) => room.players.find((player) => player.id === id) || null;

export function createRoom({ code, name, capacity, word, adminHash, now }) {
  return {
    v: 1,
    code,
    name,
    capacity,
    word,
    adminHash,
    createdAt: now,
    mode: MODES.personal,
    players: [],
    coAdmins: [],
    ...freshMatch(),
  };
}

const freshMatch = () => ({
  matchId: null,
  matchAt: null,
  phase: 'lobby',
  round: 0,
  pending: [],
  deferred: [],
  skipped: [],
  turn: null,
  history: [],
  wildcards: [],
});

export function updateSettings(room, { capacity, mode, word }, random = Math.random) {
  if (capacity !== undefined && capacity < room.players.length) {
    fail(`Ya hay ${room.players.length} personas inscritas`);
  }
  const next = { ...room, capacity: capacity ?? room.capacity, mode: mode ?? room.mode, word: word ?? room.word };
  return next.mode === room.mode ? next : refreshWheel(next, random);
}

const refreshWheel = (room, random) =>
  room.turn?.status === 'ready'
    ? { ...room, turn: { ...room.turn, options: songOptions(room, room.turn.playerId, [], random) } }
    : room;

const roundHasStarted = (room) =>
  room.turn?.round === room.round || room.history.some((entry) => entry.round === room.round);

export function joinRoom(room, player) {
  if (room.players.length >= room.capacity) fail('La sala ya está llena');
  if (player.person && room.players.some((other) => other.person === player.person)) {
    fail('Ese celular ya está inscrito. Vuelve al primer paso para recuperar tu lugar');
  }
  const sameName = room.players.some(
    (other) => other.name.toLowerCase() === player.name.toLowerCase()
  );
  if (sameName) fail('Ya hay alguien con ese nombre. Agrega una inicial');

  return {
    ...room,
    players: [...room.players, player],
    deferred: isRoundOpen(room) ? [...room.deferred, player.id] : room.deferred,
  };
}

const changePlayer = (room, playerId, change) => ({
  ...room,
  players: room.players.map((player) => (player.id === playerId ? { ...player, ...change } : player)),
});

export const giveSeat = (room, playerId, tokenHash) => ({
  ...changePlayer(room, playerId, { tokenHash }),
  coAdmins: without(room.coAdmins ?? [], playerId),
});

export function linkPerson(room, playerId, person) {
  if (person && room.players.some((player) => player.person === person && player.id !== playerId)) {
    fail('Ese celular ya es de otra persona de la sala');
  }
  return changePlayer(room, playerId, { person });
}

export function setCoAdmin(room, playerId, isCoAdmin) {
  if (!findPlayer(room, playerId)) fail('Esa persona ya no está en la sala', 404);
  const others = without(room.coAdmins ?? [], playerId);
  return { ...room, coAdmins: isCoAdmin ? [...others, playerId] : others };
}

export function updatePicks(room, playerId, picks, random = Math.random) {
  const next = changePlayer(room, playerId, picks);
  const { mode, turn } = next;
  const changesWheel = mode === MODES.global || turn?.playerId === playerId || !turn?.options?.length;
  return changesWheel ? refreshWheel(next, random) : next;
}

export function removePlayer(room, playerId) {
  if (!findPlayer(room, playerId)) fail('Esa persona ya no está en la sala', 404);
  const next = {
    ...room,
    players: room.players.filter((player) => player.id !== playerId),
    pending: without(room.pending, playerId),
    deferred: without(room.deferred, playerId),
    skipped: without(room.skipped, playerId),
    wildcards: without(room.wildcards, playerId),
    coAdmins: without(room.coAdmins ?? [], playerId),
    history: room.history.filter((entry) => entry.playerId !== playerId),
    turn: room.turn?.playerId === playerId ? null : room.turn,
  };
  return closeIfEveryoneVoted(next);
}

export function startGame(room, { matchId = null, now = null } = {}) {
  if (room.phase !== 'lobby') fail('La partida ya empezó');
  return openRound({ ...room, matchId, matchAt: now, phase: 'playing' });
}

export function nextRound(room) {
  if (room.phase === 'lobby') fail('La partida no ha empezado');
  if (isTurnOpen(room)) fail('Todavía hay alguien cantando');
  if (withSongs(room, [...room.pending, ...room.deferred]).length) fail('Faltan personas por cantar en esta ronda');
  if (!withSongs(room, room.players.map((player) => player.id)).length) fail(NO_SONGS);
  return openRound({ ...room, phase: 'playing' });
}

function openRound(room) {
  if (room.players.length < LIMITS.minPlayers) {
    fail(`Se necesitan al menos ${LIMITS.minPlayers} personas inscritas`);
  }
  return {
    ...room,
    round: room.round + 1,
    pending: room.players.map((player) => player.id),
    deferred: [],
    skipped: [],
    turn: null,
  };
}

export function finishGame(room) {
  if (room.phase !== 'playing') fail('No hay una partida en curso');
  if (isTurnOpen(room)) fail('Cierra primero la votación de este turno');
  return { ...room, phase: 'finished', turn: null };
}

export function resumeGame(room) {
  if (room.phase !== 'finished') fail('La partida no ha terminado');
  return { ...room, phase: 'playing' };
}

export const restartMatch = (room) => ({ ...room, ...freshMatch() });
export const clearRoom = (room) => ({ ...room, ...freshMatch(), players: [], coAdmins: [] });

const isTurnOpen = (room) => Boolean(room.turn) && room.turn.status !== 'closed';

const isRoundOpen = (room) =>
  room.phase !== 'lobby' && (room.pending.length + room.deferred.length > 0 || isTurnOpen(room));

function requireOpenTurn(room, turnId) {
  if (!room.turn || room.turn.id !== turnId) fail('Ese turno ya pasó');
  if (room.turn.status === 'closed') fail('La votación de este turno ya cerró');
  return room.turn;
}

export function spin(room, { previousTurnId, turnId, now, random }) {
  if (room.phase !== 'playing') fail('La partida no está en curso');
  if (isTurnOpen(room)) fail('Todavía hay alguien cantando');
  if ((room.turn?.id ?? null) !== (previousTurnId ?? null)) fail('La ruleta ya giró');

  if (!room.pending.length && !room.deferred.length) fail('Ya cantaron todos en esta ronda');
  const pending = withSongs(room, room.pending);
  const candidates = pending.length ? pending : withSongs(room, room.deferred);
  if (!candidates.length) fail(NO_SONGS);
  const playerId = pending.length ? drawPlayer(room, pending, random) : candidates[0];

  return {
    ...room,
    pending: without(room.pending, playerId),
    deferred: without(room.deferred, playerId),
    turn: {
      id: turnId,
      round: room.round,
      playerId,
      song: null,
      songAt: null,
      options: songOptions(room, playerId, [], random),
      draw: 0,
      rejected: [],
      status: 'ready',
      candidates,
      voters: [],
      votes: {},
      startedAt: now,
      deadline: null,
    },
  };
}

export function spinSong(room, { turnId, now, random, byPlayerId = null }) {
  const turn = requireOpenTurn(room, turnId);
  if (turn.status !== 'ready') fail('La ruleta ya giró');
  if (byPlayerId && turn.playerId !== byPlayerId) fail('Gira quien tiene el turno', 403);

  const { statusOf } = songLedger(room.history, turn.playerId);
  const inRoom = songKeys(room);
  const stillHere = turn.options.filter((song) => inRoom.has(songKey(song)) && statusOf(song) === 'free');
  const options = stillHere.length ? stillHere : songOptions(room, turn.playerId, [], random);
  if (!options.length) fail('No quedan canciones para este turno. Agreguen una o salten el turno');
  return {
    ...room,
    turn: {
      ...turn,
      options,
      song: pick(options, random),
      songAt: now,
      draw: 1,
      status: 'singing',
      voters: room.players.map((player) => player.id).filter((id) => id !== turn.playerId),
    },
  };
}

function drawPlayer(room, pending, random) {
  const last = room.history.at(-1)?.playerId;
  const opensRound = !roundHasStarted(room);
  const rested = opensRound && room.players.length >= 3 ? without(pending, last) : pending;
  return pick(rested.length ? rested : pending, random);
}

const NO_SONGS = 'Se acabaron las canciones. Agreguen más en “Sala” o termina la partida';

const songKeys = (room) => new Set(room.players.flatMap((player) => player.songs).map(songKey));

function withSongs(room, ids) {
  const sung = room.history.map((entry) => ({ playerId: entry.playerId, key: songKey(entry.song) }));
  const open = [...songKeys(room)].filter(
    (key) => sung.filter((entry) => entry.key === key).length < LIMITS.timesPerSong
  );
  return ids.filter((id) => {
    const mine = new Set(sung.filter((entry) => entry.playerId === id).map((entry) => entry.key));
    return open.some((key) => !mine.has(key));
  });
}

function availableSongs(room, playerId, rejected) {
  const { statusOf } = songLedger(room.history, playerId);
  const rejectedKeys = new Set(rejected);
  const availableFrom = (owners) =>
    [...new Map(owners.flatMap((owner) => owner.songs).map((song) => [songKey(song), song])).values()].filter(
      (song) => statusOf(song) === 'free' && !rejectedKeys.has(songKey(song))
    );
  const own = room.mode === MODES.personal ? availableFrom([findPlayer(room, playerId)]) : [];
  return own.length ? own : availableFrom(room.players);
}

function songOptions(room, playerId, rejected, random) {
  const songs = availableSongs(room, playerId, rejected);
  const { timesSung } = songLedger(room.history, playerId);
  const fewest = Math.min(...songs.map(timesSung));
  const leastSung = songs.filter((song) => timesSung(song) === fewest);
  const last = room.history.at(-1)?.song;
  const notJustSung = leastSung.filter((song) => !last || songKey(song) !== songKey(last));
  return sample(notJustSung.length ? notJustSung : leastSung, LIMITS.wheelSongs, random);
}

function sample(list, size, random) {
  return list
    .map((item) => ({ item, order: random() }))
    .sort((a, b) => a.order - b.order)
    .slice(0, size)
    .map(({ item }) => item);
}

export function changeSong(room, { turnId, now, random, byPlayerId = null }) {
  const turn = requireOpenTurn(room, turnId);
  if (turn.status === 'ready') fail('Todavía no sale la canción');
  if (turn.status !== 'singing') fail('Ya terminó de cantar');
  if (byPlayerId) {
    if (turn.playerId !== byPlayerId) fail('Solo quien canta puede usar su comodín', 403);
    if (room.wildcards.includes(byPlayerId)) fail('Ya usaste tu comodín en esta partida');
  }
  const rejected = [...turn.rejected, songKey(turn.song)];
  const options = songOptions(room, turn.playerId, rejected, random);
  if (!options.length) fail('No queda otra canción para cambiarla');
  return {
    ...room,
    wildcards: byPlayerId ? [...room.wildcards, byPlayerId] : room.wildcards,
    turn: {
      ...turn,
      rejected,
      draw: turn.draw + 1,
      votes: {},
      options,
      song: pick(options, random),
      songAt: now,
    },
  };
}

export function skipTurn(room, { turnId }) {
  const { playerId } = requireOpenTurn(room, turnId);
  const secondSkip = room.skipped.includes(playerId);
  return {
    ...room,
    turn: null,
    skipped: secondSkip ? room.skipped : [...room.skipped, playerId],
    deferred: secondSkip ? room.deferred : [...room.deferred, playerId],
  };
}

export function finishSinging(room, { turnId, now, byPlayerId = null }) {
  const turn = requireOpenTurn(room, turnId);
  if (byPlayerId && turn.playerId !== byPlayerId) fail('Solo quien canta puede marcarlo', 403);
  if (turn.status === 'ready') fail('Todavía no sale la canción');
  if (turn.status === 'rating') return room;
  return closeIfEveryoneVoted(
    { ...room, turn: { ...turn, status: 'rating', deadline: now + LIMITS.ratingMs } }
  );
}

export function vote(room, { turnId, playerId, stars }) {
  const turn = requireOpenTurn(room, turnId);
  if (turn.status === 'ready') fail('Todavía no sale la canción');
  if (turn.playerId === playerId) fail('No puedes calificar tu propio turno', 403);
  if (!turn.voters.includes(playerId)) fail('Entraste con el turno empezado: votas desde el siguiente', 403);
  return closeIfEveryoneVoted(
    { ...room, turn: { ...turn, votes: { ...turn.votes, [playerId]: stars } } }
  );
}

const activeVoters = (room) => room.turn.voters.filter((id) => findPlayer(room, id));

function closeIfEveryoneVoted(room) {
  if (room.turn?.status !== 'rating') return room;
  const missing = activeVoters(room).some((id) => room.turn.votes[id] === undefined);
  return missing ? room : closeTurn(room);
}

export function closeVoting(room, { turnId }) {
  const turn = requireOpenTurn(room, turnId);
  if (turn.status !== 'rating') fail('Primero marca que terminó de cantar');
  return closeTurn(room);
}

function closeTurn(room) {
  const { id, round, playerId, song, votes } = room.turn;
  const stars = Object.values(votes);
  return {
    ...room,
    turn: { ...room.turn, status: 'closed' },
    history: [
      ...room.history,
      { id, round, playerId, song, stars: stars.reduce((sum, n) => sum + n, 0), votes: stars.length },
    ],
  };
}

export const settle = (room, now) =>
  room.turn?.status === 'rating' && now >= room.turn.deadline ? closeTurn(room) : room;

export function ranking(room) {
  const roundsPlayed = Math.max(0, ...room.history.map((entry) => entry.round));
  const turnsNeeded = Math.ceil(roundsPlayed / 2);

  const rows = room.players.map(({ id }) => {
    const turns = room.history.filter((entry) => entry.playerId === id);
    const stars = turns.reduce((sum, entry) => sum + entry.stars, 0);
    const votes = turns.reduce((sum, entry) => sum + entry.votes, 0);
    const score = votes ? stars / votes : null;
    return { playerId: id, turns: turns.length, votes, score, ranked: score !== null && turns.length >= turnsNeeded };
  });

  const sorted = [...rows].sort(
    (a, b) =>
      Number(b.ranked) - Number(a.ranked) || (b.score ?? -1) - (a.score ?? -1) || b.turns - a.turns
  );
  return sorted.map(({ ranked, ...row }) => {
    const firstEqual = sorted.findIndex(
      (other) => other.ranked && other.score === row.score && other.turns === row.turns
    );
    return { ...row, place: ranked ? firstEqual + 1 : null };
  });
}

export const lockedView = (room) => ({ v: room.v, code: room.code, name: room.name, locked: true });

export function publicView(room, { playerId = null, isAdmin = false, isHost = false } = {}) {
  const me = playerId ? findPlayer(room, playerId) : null;
  const { turn } = room;
  const waiting = [...room.pending, ...room.deferred];
  const canSing = room.phase === 'lobby' ? waiting : withSongs(room, waiting);
  const proposers = turn?.song
    ? room.players.filter((player) => player.songs.some((song) => songKey(song) === songKey(turn.song))).map((p) => p.id)
    : [];
  const result = turn?.status === 'closed' ? room.history.find((entry) => entry.id === turn.id) : null;

  return {
    v: room.v,
    code: room.code,
    name: room.name,
    capacity: room.capacity,
    phase: room.phase,
    mode: room.mode,
    round: room.round,
    roundMode: room.mode,
    isRoundOpen: isRoundOpen(room),
    pending: canSing,
    outOfSongs: waiting.filter((id) => !canSing.includes(id)),
    players: room.players.map(({ id, name, avatar, genres, artists }) => ({
      id,
      name,
      avatar,
      genres: genres.map((genre) => genre.name),
      artists: artists.map((artist) => artist.name),
      isCoAdmin: Boolean(room.coAdmins?.includes(id)),
    })),
    ranking: ranking(room),
    turn: turn && {
      id: turn.id,
      round: turn.round,
      playerId: turn.playerId,
      song: turn.song,
      songAt: turn.songAt ?? turn.startedAt,
      options: (turn.options ?? [turn.song]).map(({ id, title }) => ({ id, name: title })),
      draw: turn.draw,
      status: turn.status,
      candidates: turn.candidates,
      startedAt: turn.startedAt,
      deadline: turn.deadline,
      proposers,
      voters: activeVoters(room),
      voted: Object.keys(turn.votes),
      result: result && { votes: result.votes, score: result.votes ? result.stars / result.votes : null },
    },
    history: room.history.map(({ id, round, playerId: singer, song, stars, votes }) => ({
      id,
      round,
      playerId: singer,
      song,
      score: votes ? stars / votes : null,
    })),
    isAdmin,
    isHost,
    ...(isAdmin && { word: room.word }),
    me: me && {
      id: me.id,
      name: me.name,
      avatar: me.avatar,
      genres: me.genres,
      artists: me.artists,
      songs: me.songs,
      isRegistered: Boolean(me.person),
      wildcardUsed: room.wildcards.includes(me.id),
      vote: turn?.votes[me.id] ?? null,
    },
  };
}
