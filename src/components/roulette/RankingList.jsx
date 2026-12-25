import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { Stars } from './ui';
import s from './roulette.module.scss';

export const usePlayers = (room) => useMemo(() => new Map(room.players.map((p) => [p.id, p])), [room.players]);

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
