import { useCallback, useEffect, useState } from 'react';
import { Cover } from './art';
import { RankingList } from './RankingList';
import { ConfirmButton, Stars } from './ui';
import s from './roulette.module.scss';

const VIEWS = [
  ['room', 'Esta sala'],
  ['turns', 'Turnos'],
  ['overall', 'General'],
];

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

function Row({ place, avatar, song, title, detail, score, isMe }) {
  return (
    <li data-place={place} data-me={isMe || undefined}>
      <span className={s.place}>{place}</span>
      {song ? <Cover song={song} size={48} /> : <span className={s.avatar} aria-hidden="true">{avatar}</span>}
      <span className={s.rankText}>
        <strong>{title}</strong>
        <small>
          {song && <span aria-hidden="true">{avatar} </span>}
          {detail}
        </small>
      </span>
      {score !== null && (
        <span className={s.rankScore}>
          {score.toFixed(2)}
          <Stars value={score} size={12} />
        </span>
      )}
    </li>
  );
}

function RoomTurns({ room }) {
  const players = new Map(room.players.map((player) => [player.id, player]));
  const turns = room.history
    .filter((entry) => entry.score !== null && players.has(entry.playerId))
    .sort((a, b) => b.score - a.score);
  if (!turns.length) return <p className={s.note}>Todavía no hay turnos calificados en esta sala.</p>;
  return (
    <ol className={s.ranking}>
      {turns.map((entry, i) => {
        const player = players.get(entry.playerId);
        return (
          <Row key={entry.id} place={i + 1} avatar={player.avatar} song={entry.song} title={entry.song.title} detail={`${player.name}, ronda ${entry.round}`} score={entry.score} isMe={room.me?.id === entry.playerId} />
        );
      })}
    </ol>
  );
}

function Overall({ records, room, act, onForgotten }) {
  const { people, turns, matches } = records;
  if (!people.length) return <p className={s.note}>El récord general empieza con el primer turno calificado.</p>;
  return (
    <>
      <p className={s.note}>{plural(matches, 'partida jugada', 'partidas jugadas')} en todas las salas</p>
      <ol className={s.ranking}>
        {people.map((row, i) => (
          <Row
            key={`${row.name}-${i}`}
            place={i + 1}
            avatar={row.avatar}
            title={row.name}
            detail={`${plural(row.wins, 'victoria', 'victorias')} en ${plural(row.games, 'partida', 'partidas')}, ${plural(row.turns, 'turno', 'turnos')}, ${plural(row.votes, 'voto', 'votos')}`}
            score={row.score}
            isMe={row.isMe}
          />
        ))}
      </ol>
      {turns.length > 0 && (
        <>
          <h2>Mejores turnos de siempre</h2>
          <ol className={s.ranking}>
            {turns.map((turn, i) => (
              <Row key={`${turn.title}-${i}`} place={i + 1} avatar={turn.avatar} song={turn} title={turn.title} detail={`${turn.name}, ${turn.room}, ${plural(turn.votes, 'voto', 'votos')}`} score={turn.score} isMe={turn.isMe} />
            ))}
          </ol>
        </>
      )}
      {room.me?.isRegistered && (
        <ConfirmButton question="¿Borrar tu récord para siempre?" onConfirm={async () => (await act('forget')) && onForgotten()}>
          Borrar mi celular y mi récord
        </ConfirmButton>
      )}
    </>
  );
}

export default function Standings({ room, act, loadRecords }) {
  const [view, setView] = useState('room');
  const [records, setRecords] = useState(null);
  const [hasFailed, setHasFailed] = useState(false);
  const turnsClosed = room.history.length;

  const load = useCallback(async () => {
    setHasFailed(false);
    try {
      setRecords(await loadRecords());
    } catch {
      setHasFailed(true);
    }
  }, [loadRecords]);

  useEffect(() => {
    if (view === 'overall') load();
  }, [view, turnsClosed, load]);

  return (
    <>
      <div className={s.views} role="group" aria-label="Récords">
        {VIEWS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>
        ))}
      </div>
      {view === 'room' && <RankingList room={room} />}
      {view === 'turns' && <RoomTurns room={room} />}
      {view === 'overall' && records && <Overall records={records} room={room} act={act} onForgotten={load} />}
      {view === 'overall' && !records && !hasFailed && <p className={s.note}>Cargando récords…</p>}
      {view === 'overall' && hasFailed && (
        <p className={s.note}>
          No cargaron los récords. <button type="button" onClick={load}>Reintentar</button>
        </p>
      )}
    </>
  );
}
