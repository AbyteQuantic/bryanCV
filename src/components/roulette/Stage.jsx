import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ExternalLink, Shuffle, Star } from 'lucide-react';
import Confetti from './Confetti';
import Wheel from './Wheel';
import { ArtistPhoto, Cover } from './art';
import { Button, Stars } from './ui';
import { karaokeUrl } from './share';
import s from './roulette.module.scss';

const verdict = (score) => {
  if (score >= 4.5) return 'La sacó del estadio';
  if (score >= 3.5) return 'Se defendió con ganas';
  if (score >= 2.5) return 'Con más ensayo, sale';
  return 'Lo importante es participar';
};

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
    <motion.section className={s.songCard} data-closed={turn.status === 'closed' || undefined} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 14 }}>
      <Cover song={turn.song} size={300} />
      <div className={s.track}>
        <div>
          <h2>{turn.song.title}</h2>
          {turn.song.artist && (
            <p>
              <ArtistPhoto name={turn.song.artist} size={28} /> <span>{turn.song.artist}</span>
            </p>
          )}
          {others.length > 0 && !turn.proposers.includes(turn.playerId) && (
            <small>La propuso {others.join(' y ')}</small>
          )}
        </div>
        {(mine || room.isAdmin) && turn.status === 'singing' && (
          <a href={karaokeUrl(turn.song)} target="_blank" rel="noopener noreferrer" aria-label="Buscar la pista en YouTube">
            Pista <ExternalLink size={16} />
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

export function SpinDock({ room, act }) {
  const [busy, setBusy] = useState(false);
  const spin = async () => {
    setBusy(true);
    await act('spinMySong', { turnId: room.turn.id });
    setBusy(false);
  };
  return (
    <div className={s.dock}>
      <Button variant="accent" busy={busy} onClick={spin}>Girar la ruleta</Button>
    </div>
  );
}

function SingerWheel({ room, players, reveal }) {
  const { turn } = room;
  const waiting = room.pending.map((id) => players.get(id)).filter(Boolean);
  const outOfSongs = room.outOfSongs.map((id) => players.get(id)?.name).filter(Boolean);
  const entries = turn ? turn.candidates.map((id) => players.get(id)).filter(Boolean) : waiting;
  return (
    <div className={s.stage}>
      <h1>{turn ? '¿Quién canta?' : `Ronda ${room.round}`}</h1>
      {entries.length > 0 && (
        <Wheel entries={entries} winnerId={turn?.playerId} spinKey={reveal.spinKey} spinMs={reveal.spinMs} idle={!turn} />
      )}
      {!turn && (
        <p className={s.note}>
          {entries.length
            ? `${entries.length === 1 ? 'Falta 1 persona' : `Faltan ${entries.length} personas`} por cantar. ${room.isAdmin ? 'Sortea cuando estén listos.' : 'Atentos al sorteo.'}`
            : !outOfSongs.length && 'Ya cantaron todos en esta ronda.'}
          {outOfSongs.length > 0 && ` Sin canciones: ${outOfSongs.join(', ')}. Para seguir cantando, agreguen más en “Sala”.`}
        </p>
      )}
    </div>
  );
}

function LateNote({ room }) {
  const isWaiting = room.pending.includes(room.me.id);
  return (
    <p className={s.note}>
      Llegaste con esta canción empezada. Votas desde la próxima y {isWaiting ? 'cantas en esta ronda' : `cantas desde la ronda ${room.round + 1}`}.
    </p>
  );
}

function SongWheel({ room, reveal, mine, singer }) {
  const { turn } = room;
  if (!turn.options.length) {
    return (
      <p className={s.note}>
        No quedan canciones para {mine ? 'ti' : singer?.name}. Agreguen una en “Sala” o salten el turno.
      </p>
    );
  }
  const spinning = reveal.step === 'song';
  const waitingText = mine ? 'Gira la ruleta para saber qué cantas.' : `${singer?.name} va a girar la ruleta.`;
  return (
    <>
      <Wheel entries={turn.options} winnerId={spinning ? turn.song.id : null} spinKey={reveal.spinKey} spinMs={reveal.spinMs} />
      <p className={s.note} aria-live="polite">{spinning ? '¿Qué canción será?' : waitingText}</p>
    </>
  );
}

export default function Stage({ room, act, reveal, offset }) {
  const players = useMemo(() => new Map(room.players.map((player) => [player.id, player])), [room.players]);
  const { turn, me } = room;

  if (!turn || reveal.step === 'singer') return <SingerWheel room={room} players={players} reveal={reveal} />;

  const singer = players.get(turn.playerId);
  const mine = me?.id === turn.playerId;
  const canVote = me && !mine && turn.voters.includes(me.id) && turn.status !== 'closed';
  const choosing = turn.status === 'ready' || reveal.step === 'song';

  return (
    <div className={s.stage} data-choosing={choosing || undefined}>
      <motion.header key={turn.id} className={s.singer} data-mine={mine || undefined} initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 13 }}>
        <span className={s.avatar} aria-hidden="true">{singer?.avatar}</span>
        <h1>{mine ? '¡Te toca!' : singer?.name}</h1>
      </motion.header>

      {choosing ? (
        <SongWheel room={room} reveal={reveal} mine={mine} singer={singer} />
      ) : (
        <div key={`song-${turn.id}-${turn.draw}`} className={s.stageBody}>
          <SongCard room={room} turn={turn} players={players} mine={mine} />
          {turn.status === 'closed' ? (
            <Result turn={turn} singer={singer} />
          ) : (
            <>
              {mine && <SingerControls room={room} turn={turn} act={act} />}
              {canVote && <VoteStars turn={turn} me={me} act={act} />}
              {me && !mine && !canVote && <LateNote room={room} />}
              {turn.status === 'rating' && <Countdown deadline={turn.deadline} offset={offset} />}
              <Voters turn={turn} players={players} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
