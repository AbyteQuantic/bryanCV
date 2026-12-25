import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import AdminBar from './AdminBar';
import { Backdrop } from './art';
import JoinWizard from './JoinWizard';
import Lobby, { MySongs, useSongNotes } from './Lobby';
import { RegisterPhone } from './PhoneField';
import Podium from './Podium';
import Stage, { SpinDock } from './Stage';
import Standings from './Standings';
import WordGate from './WordGate';
import { Button, ConfirmButton } from './ui';
import { copyText } from './share';
import { useReveal } from './useReveal';
import s from './roulette.module.scss';

const TABS = [
  ['stage', 'Turno'],
  ['ranking', 'Posiciones'],
  ['room', 'Sala'],
];

function Tabs({ tab, onChange }) {
  return (
    <nav className={s.tabs} aria-label="Secciones">
      {TABS.map(([id, label]) => (
        <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => onChange(id)}>
          {label}
        </button>
      ))}
    </nav>
  );
}

function RoomTab({ room, act, links, notify, onJoin }) {
  const copyPlace = async () =>
    notify((await copyText(links().place)) ? 'Link copiado. Ábrelo en el otro navegador' : 'Este navegador no dejó copiar el link');
  const pending = new Set(room.pending);
  return (
    <div className={s.lobby}>
      <h1>{room.name}</h1>
      <p>
        Código <strong className={s.code}>{room.code}</strong>, ronda {room.round}, canciones {room.mode === 'global' ? 'de todos' : 'de cada quien'}
      </p>
      {!room.me && room.players.length < room.capacity && <Button variant="accent" onClick={onJoin}>Inscribirme a cantar</Button>}
      <ul className={s.people}>
        {room.players.map((player) => (
          <li key={player.id}>
            <span aria-hidden="true">{player.avatar}</span>
            <span className={s.personName}>{player.name}</span>
            <small>{[player.isCoAdmin && 'Coadministra', pending.has(player.id) && 'Le falta cantar', room.outOfSongs.includes(player.id) && 'Sin canciones'].filter(Boolean).join(', ')}</small>
          </li>
        ))}
      </ul>
      {room.me && !room.me.isRegistered && <RegisterPhone act={act} notify={notify} />}
      {room.me && <MySongs room={room} onEdit={onJoin} />}
      {room.me && (
        <div className={s.sheetStack}>
          <Button variant="quiet" onClick={copyPlace}>Pasar mi lugar a otro celular</Button>
          <ConfirmButton question="¿Salir y perder tu puntaje?" onConfirm={() => act('leave')}>Salir de la sala</ConfirmButton>
        </div>
      )}
    </div>
  );
}

function OutOfSongs({ room, onEdit }) {
  const noteFor = useSongNotes(room);
  if (!room.me || !room.me.songs.every(noteFor)) return null;
  return (
    <p className={s.note}>
      Ya no te queda ninguna de tus canciones. <button type="button" onClick={onEdit}>Agregar más</button>
    </p>
  );
}

function lateNotice({ phase, round, isRoundOpen }) {
  if (phase === 'lobby') return null;
  if (phase === 'finished') return 'Esta partida ya terminó. Si siguen jugando, tú también cantas.';
  return isRoundOpen
    ? `Van en la ronda ${round}. Apenas te inscribas, quedas al final de esta ronda y votas desde la próxima canción.`
    : `La ronda ${round} ya terminó. Cantas y votas desde la ronda ${round + 1}.`;
}

function noticeFor(room, mySpin) {
  const { turn, me } = room;
  if (!me) return lateNotice(room);
  if (mySpin) return 'Te toca cantar. Guarda tus canciones y gira la ruleta.';
  const missesMyVote = turn?.status === 'rating' && turn.voters.includes(me.id) && !turn.voted.includes(me.id);
  return missesMyVote ? 'Falta tu voto. Guarda tus canciones y califica.' : null;
}

function backdropFor(room, tab, step) {
  if (room.phase === 'lobby') return room.me?.songs[0].art;
  if (room.phase === 'playing' && tab === 'stage' && step === 'done') return room.turn?.song?.art;
  return null;
}

export default function Room({ status, room, act, links, loadRecords, notify, offset }) {
  const [joining, setJoining] = useState(null);
  const [watching, setWatching] = useState(false);
  const [tab, setTab] = useState('stage');
  const reveal = useReveal(room, offset);
  const turnId = room?.turn?.id;
  const draw = room?.turn?.draw;

  useEffect(() => {
    if (turnId) setTab('stage');
  }, [turnId, draw]);

  const phase = room?.phase;
  const isLoaded = Boolean(room);
  const isLocked = Boolean(room?.locked);
  const myId = room?.me?.id ?? null;
  const lastId = useRef(null);

  useEffect(() => {
    if (!isLoaded) return;
    if (lastId.current && !myId) {
      setJoining(null);
      notify('Ya no estás en la lista. Tus canciones siguen aquí si quieres volver');
    }
    lastId.current = myId;
  }, [isLoaded, myId, notify]);

  useEffect(() => {
    if (!joining) window.scrollTo({ top: 0 });
  }, [phase, tab, turnId, joining]);

  if (status === 'missing') {
    return (
      <div className={s.center}>
        <h1>Esta sala ya no existe</h1>
        <p>Quien organiza la eliminó o pasaron 7 días sin uso. Revisa el código o crea otra.</p>
        <Link className={`${s.button} ${s.primary}`} href="/roulette">Ir al inicio</Link>
      </div>
    );
  }
  if (!room) {
    return (
      <div className={s.center}>
        <span className={s.loader} aria-hidden="true" />
        <p>{status === 'offline' ? 'Sin conexión. Reintentando…' : 'Abriendo la sala…'}</p>
      </div>
    );
  }

  if (isLocked) return <WordGate room={room} act={act} />;

  const revealing = Boolean(room.turn) && reveal.step !== 'done';
  const mySpin = Boolean(room.me) && room.turn?.status === 'ready' && room.turn.playerId === room.me.id && !revealing;
  const full = room.players.length >= room.capacity;
  const invited = !room.me && !room.isAdmin && !watching && !full;
  if (joining || invited) {
    return (
      <JoinWizard
        key={joining === 'edit' ? 'edit' : 'join'}
        room={room}
        notice={noticeFor(room, mySpin)}
        act={act}
        notify={notify}
        onDone={() => setJoining(null)}
        onCancel={() => {
          setJoining(null);
          setWatching(true);
        }}
      />
    );
  }

  const join = () => setJoining(room.me ? 'edit' : 'join');

  return (
    <>
      <Backdrop art={backdropFor(room, tab, reveal.step)} />
      {status === 'offline' && <p className={s.offline}>Sin conexión. Reintentando…</p>}
      <div className={s.screen} data-docked={room.isAdmin || mySpin || undefined}>
        {room.phase === 'playing' && <Tabs tab={tab} onChange={setTab} />}
        {room.phase === 'lobby' && <Lobby room={room} act={act} links={links} notify={notify} onJoin={join} />}
        {room.phase === 'finished' && <Podium room={room} act={act} loadRecords={loadRecords} />}
        {room.phase === 'playing' && !room.me && !room.isAdmin && full && (
          <p className={s.note}>La sala está llena, así que solo puedes mirar. Para cantar, pide que amplíen el cupo.</p>
        )}
        {room.phase === 'playing' && tab === 'stage' && <Stage room={room} act={act} reveal={reveal} offset={offset} />}
        {room.phase === 'playing' && tab === 'stage' && !revealing && (!room.turn || room.turn.status === 'closed') && (
          <OutOfSongs room={room} onEdit={join} />
        )}
        {room.phase === 'playing' && tab === 'ranking' && (
          <div className={s.finale}>
            <h1>Así van</h1>
            <Standings room={room} act={act} loadRecords={loadRecords} />
          </div>
        )}
        {room.phase === 'playing' && tab === 'room' && <RoomTab room={room} act={act} links={links} notify={notify} onJoin={join} />}
      </div>
      {mySpin && !room.isAdmin && <SpinDock room={room} act={act} />}
      {room.isAdmin && <AdminBar room={room} act={act} links={links} notify={notify} revealing={revealing} />}
    </>
  );
}
