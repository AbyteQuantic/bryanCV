import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ExternalLink, Shuffle, Star } from 'lucide-react';
import Confetti from './Confetti';
import Wheel from './Wheel';
import { REEL_MS } from './useReveal';
import { Button, Cover, Stars } from './ui';
import { karaokeUrl } from './share';
import s from './roulette.module.scss';

const REEL_ITEMS = 14;
const REEL_STEP = 148;

const verdict = (score) => {
  if (score >= 4.5) return 'La sacó del estadio';
  if (score >= 3.5) return 'Se defendió con ganas';
  if (score >= 2.5) return 'Con más ensayo, sale';
  return 'Lo importante es participar';
};

function SongReel({ song }) {
  return (
    <div className={s.reel} aria-label="Escogiendo la canción">
      <motion.div
        initial={{ y: 0 }}
        animate={{ y: -REEL_STEP * REEL_ITEMS }}
        transition={{ duration: (REEL_MS - 300) / 1000, ease: [0.15, 0.7, 0.1, 1] }}
      >
        {Array.from({ length: REEL_ITEMS }, (_, i) => (
          <span key={i} className={s.reelItem} data-tone={i % 4} aria-hidden="true" />
        ))}
        <span className={s.reelItem}>
          <Cover song={song} size={132} />
        </span>
      </motion.div>
    </div>
  );
}

function VoteStars({ turn, me, act }) {
  const [choice, setChoice] = useState(me.vote);
  useEffect(() => setChoice(me.vote), [me.vote, turn.id, turn.draw]);

  const send = async (stars) => {
    setChoice(stars);
    navigator.vibrate?.(15);
    if (!(await act('vote', { turnId: turn.id, stars }))) setChoice(me.vote);
  };

  return (
    <section className={s.vote}>
      <h2>¿Cómo cantó?</h2>
      <div role="radiogroup" aria-label="Tu calificación">
        {[1, 2, 3, 4, 5].map((n) => (
          <motion.button
            key={n}
            type="button"
            role="radio"
            aria-checked={choice === n}
            aria-label={`${n} ${n === 1 ? 'estrella' : 'estrellas'}`}
            data-on={n <= (choice ?? 0) || undefined}
            whileTap={{ scale: 1.3, rotate: 12 }}
            onClick={() => send(n)}
          >
            <Star />
          </motion.button>
        ))}
      </div>
      <p>{choice ? 'Voto guardado. Lo puedes cambiar hasta el cierre.' : 'Toca una estrella para votar.'}</p>
    </section>
  );
}

function Countdown({ deadline, offset }) {
  const left = () => Math.max(0, Math.ceil((deadline - Date.now() - offset) / 1000));
  const [seconds, setSeconds] = useState(left);
  useEffect(() => {
    const timer = setInterval(() => setSeconds(left()), 250);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deadline, offset]);
  return <p className={s.countdown}>Últimos votos: <strong>{seconds}</strong> s</p>;
}

function Voters({ turn, players }) {
  return (
    <ul className={s.voters} aria-label={`Votaron ${turn.voted.length} de ${turn.voters.length}`}>
      {turn.voters.map((id) => {
        const player = players.get(id);
        const done = turn.voted.includes(id);
        return (
          <motion.li key={id} data-on={done || undefined} animate={{ scale: done ? [1, 1.3, 1] : 1 }} title={player?.name}>
            {player?.avatar}
          </motion.li>
        );
      })}
    </ul>
  );
}

function Result({ turn, singer }) {
  const { score, votes } = turn.result;
  if (score === null) return <p className={s.note}>Nadie votó. Este turno no cuenta para el puntaje.</p>;
  return (
    <motion.section className={s.result} initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 12 }}>
      {score >= 3.5 && <Confetti />}
      <strong className={s.bigScore}>{score.toFixed(1)}</strong>
      <Stars value={score} size={30} />
      <p>
        {singer.name}: {verdict(score).toLowerCase()}. {votes} {votes === 1 ? 'voto' : 'votos'}.
      </p>
    </motion.section>
  );
}

function SongCard({ room, turn, players, mine }) {
  const others = turn.proposers.filter((id) => id !== turn.playerId).map((id) => players.get(id)?.name).filter(Boolean);
  return (
    <motion.section className={s.songCard} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 14 }}>
      <Cover song={turn.song} size={132} />
      <div>
        <h2>{turn.song.title}</h2>
        <p>{turn.song.artist}</p>
        {room.roundMode === 'global' && others.length > 0 && !turn.proposers.includes(turn.playerId) && (
          <p className={s.proposer}>La propuso {others.join(' y ')}</p>
        )}
        {(mine || room.isAdmin) && turn.status === 'singing' && (
          <a href={karaokeUrl(turn.song)} target="_blank" rel="noopener noreferrer">
            Buscar la pista en YouTube <ExternalLink size={16} />
          </a>
        )}
      </div>
    </motion.section>
  );
}

function SingerControls({ room, turn, act }) {
  const [busy, setBusy] = useState(false);
  if (turn.status !== 'singing') return null;
  const run = async (action) => {
    setBusy(true);
    await act(action, { turnId: turn.id });
    setBusy(false);
  };
  return (
    <div className={s.singerControls}>
      <Button variant="accent" busy={busy} onClick={() => run('doneSinging')}>Ya terminé de cantar</Button>
      {!room.me.wildcardUsed && (
        <Button variant="quiet" busy={busy} onClick={() => run('wildcard')}>
          <Shuffle size={18} /> Usar mi comodín: otra canción
        </Button>
      )}
    </div>
  );
}

export default function Stage({ room, act, step, offset }) {
  const players = useMemo(() => new Map(room.players.map((player) => [player.id, player])), [room.players]);
  const { turn, me } = room;
  const singer = turn && players.get(turn.playerId);
  const waiting = room.pending.map((id) => players.get(id)).filter(Boolean);

  if (!turn || step === 'wheel') {
    const entries = turn ? turn.candidates.map((id) => players.get(id)).filter(Boolean) : waiting;
    return (
      <div className={s.stage}>
        <h1>{turn ? '¿Quién canta?' : `Ronda ${room.round}`}</h1>
        {entries.length > 0 && <Wheel entries={entries} winnerId={turn?.playerId} idle={!turn} />}
        {!turn && (
          <p className={s.note}>
            {entries.length
              ? `${entries.length === 1 ? 'Falta 1 persona' : `Faltan ${entries.length} personas`} por cantar. ${room.isAdmin ? 'Gira cuando estén listos.' : 'Atentos a la ruleta.'}`
              : 'Ya cantaron todos en esta ronda.'}
          </p>
        )}
      </div>
    );
  }

  const mine = me?.id === turn.playerId;
  const canVote = me && !mine && turn.voters.includes(me.id) && turn.status !== 'closed';

  return (
    <div className={s.stage}>
      <motion.header key={turn.id} className={s.singer} data-mine={mine || undefined} initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 13 }}>
        <span className={s.avatar} aria-hidden="true">{singer?.avatar}</span>
        <h1>{mine ? '¡Te toca!' : singer?.name}</h1>
      </motion.header>

      <AnimatePresence mode="wait">
        {step === 'reel' ? (
          <motion.div key={`reel-${turn.draw}`} exit={{ opacity: 0 }}>
            <SongReel song={turn.song} />
          </motion.div>
        ) : (
          <motion.div key={`song-${turn.id}-${turn.draw}`} className={s.stageBody}>
            <SongCard room={room} turn={turn} players={players} mine={mine} />
            {turn.status === 'closed' ? (
              <Result turn={turn} singer={singer} />
            ) : (
              <>
                {mine && <SingerControls room={room} turn={turn} act={act} />}
                {canVote && <VoteStars turn={turn} me={me} act={act} />}
                {me && !mine && !canVote && <p className={s.note}>Llegaste con el turno empezado. Votas desde el siguiente.</p>}
                {turn.status === 'rating' && <Countdown deadline={turn.deadline} offset={offset} />}
                <Voters turn={turn} players={players} />
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
