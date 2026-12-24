import { useMemo } from 'react';
import { motion } from 'framer-motion';
import Confetti from './Confetti';
import { Stars } from './ui';
import s from './roulette.module.scss';

const HEIGHTS = { 1: 190, 2: 140, 3: 104 };

const usePlayers = (room) => useMemo(() => new Map(room.players.map((p) => [p.id, p])), [room.players]);

export function RankingList({ room }) {
  const players = usePlayers(room);
  return (
    <ol className={s.ranking}>
      {room.ranking.map((row) => {
        const player = players.get(row.playerId);
        return (
          <motion.li key={row.playerId} layout transition={{ type: 'spring', damping: 24, stiffness: 220 }} data-place={row.place ?? undefined} data-me={room.me?.id === row.playerId || undefined}>
            <span className={s.place} aria-label={row.place ? undefined : 'Sin puesto'}>{row.place}</span>
            <span className={s.avatar} aria-hidden="true">{player.avatar}</span>
            <span className={s.rankText}>
              <strong>{player.name}</strong>
              <small>
                {row.score === null ? 'Sin puntaje todavía' : `${row.turns} ${row.turns === 1 ? 'turno' : 'turnos'}${row.place ? '' : ', le falta cantar más para tener puesto'}`}
              </small>
            </span>
            {row.score !== null && (
              <span className={s.rankScore}>
                {row.score.toFixed(2)}
                <Stars value={row.score} size={12} />
              </span>
            )}
          </motion.li>
        );
      })}
    </ol>
  );
}

export function Podium({ room }) {
  const players = usePlayers(room);
  const top = room.ranking.filter((row) => row.place && row.place <= 3).slice(0, 3);
  const order = [top[1], top[0], top[2]].filter(Boolean);
  const best = room.history
    .filter((entry) => entry.score !== null && players.has(entry.playerId))
    .reduce((max, entry) => (!max || entry.score > max.score ? entry : max), null);

  return (
    <div className={s.finale}>
      {top.length > 0 && <Confetti pieces={180} />}
      <h1>{top.length ? 'El podio' : 'Nadie alcanzó puntaje'}</h1>
      {top.length > 0 && <div className={s.podium}>
        {order.map((row) => {
          const player = players.get(row.playerId);
          return (
            <div key={row.playerId} data-place={row.place}>
              <motion.span className={s.podiumWho} initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 + (3 - row.place) * 0.6, type: 'spring', damping: 10 }}>
                <span className={s.avatar} aria-hidden="true">{player.avatar}</span>
                <strong>{player.name}</strong>
              </motion.span>
              <motion.span className={s.block} initial={{ height: 0 }} animate={{ height: HEIGHTS[row.place] }} transition={{ delay: (3 - row.place) * 0.6, duration: 0.6, ease: [0.2, 0.9, 0.3, 1] }}>
                <b>{row.place}</b>
                <small>{row.score.toFixed(2)}</small>
              </motion.span>
            </div>
          );
        })}
      </div>}
      {best && (
        <p className={s.bestTurn}>
          Mejor turno: <strong>{players.get(best.playerId).name}</strong> con “{best.song.title}”, {best.score.toFixed(1)} estrellas.
        </p>
      )}
      <RankingList room={room} />
    </div>
  );
}
