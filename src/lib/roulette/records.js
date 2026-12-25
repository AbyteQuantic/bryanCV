import { ranking } from './game.js';

const TOP_TURNS = 20;
const TOP_PEOPLE = 50;

const bestOf = (turns) =>
  turns
    .filter((turn) => turn.votes > 0)
    .map((turn) => ({
      title: turn.song.title,
      artist: turn.song.artist,
      art: turn.song.art,
      score: turn.stars / turn.votes,
      votes: turn.votes,
    }))
    .sort((a, b) => b.score - a.score || b.votes - a.votes)[0] ?? null;

export const matchIdOf = (room) => room.matchId ?? `${room.code}-${room.createdAt}`;

export function matchSummary(room) {
  const finished = room.phase === 'finished';
  const places = new Map(ranking(room).map((row) => [row.playerId, row.place]));
  const players = room.players.flatMap((player) => {
    const turns = room.history.filter((entry) => entry.playerId === player.id);
    if (!player.person || !turns.length) return [];
    return [
      {
        person: player.person,
        name: player.name,
        avatar: player.avatar,
        turns: turns.length,
        stars: turns.reduce((sum, turn) => sum + turn.stars, 0),
        votes: turns.reduce((sum, turn) => sum + turn.votes, 0),
        won: finished && places.get(player.id) === 1,
        best: bestOf(turns),
      },
    ];
  });
  return { v: room.v, room: room.name, at: room.matchAt ?? room.createdAt, players };
}

function addMatch(totals, match) {
  return match.players.reduce((all, row) => {
    const before = all.get(row.person) ?? { wins: 0, games: 0, turns: 0, stars: 0, votes: 0 };
    return new Map(all).set(row.person, {
      name: row.name,
      avatar: row.avatar,
      wins: before.wins + Number(row.won),
      games: before.games + 1,
      turns: before.turns + row.turns,
      stars: before.stars + row.stars,
      votes: before.votes + row.votes,
    });
  }, totals);
}

export function matchesAround(matches, people) {
  let known = new Set(people);
  for (;;) {
    const near = matches.filter((match) => match.players.some((row) => known.has(row.person)));
    const next = new Set([...known, ...near.flatMap((match) => match.players.map((row) => row.person))]);
    if (next.size === known.size) return near;
    known = next;
  }
}

export function overallRecords(matches, me = null) {
  const byDate = [...matches].sort((a, b) => a.at - b.at);
  const people = [...byDate.reduce(addMatch, new Map())]
    .map(([person, { stars, ...row }]) => ({
      ...row,
      score: row.votes ? stars / row.votes : null,
      isMe: person === me,
    }))
    .sort((a, b) => b.wins - a.wins || (b.score ?? 0) - (a.score ?? 0) || b.votes - a.votes)
    .slice(0, TOP_PEOPLE);

  const turns = byDate
    .flatMap((match) =>
      match.players
        .filter((row) => row.best)
        .map((row) => ({ ...row.best, name: row.name, avatar: row.avatar, room: match.room, isMe: row.person === me }))
    )
    .sort((a, b) => b.score - a.score || b.votes - a.votes)
    .slice(0, TOP_TURNS);

  return { people, turns, matches: matches.length };
}

const LEAVES = ['remove', 'leave'];

export function shouldSaveMatch(before, room, action) {
  if (LEAVES.includes(action)) return before.phase === 'playing' && before.history.length > 0;
  if (!room.history.length) return false;
  const people = (current) => current.players.map((player) => player.person ?? '').join();
  return (
    before.history.length !== room.history.length || before.phase !== room.phase || people(before) !== people(room)
  );
}

export const withoutPerson = (match, person) => ({
  ...match,
  players: match.players.filter((row) => row.person !== person),
});
