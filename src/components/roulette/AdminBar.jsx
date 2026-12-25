import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { Crown, Settings2, Shuffle, X } from 'lucide-react';
import { ShareButtons } from './Lobby';
import { Button, ConfirmButton, Sheet, Stepper } from './ui';
import { plainWord } from '@library/roulette/validation';
import { copyText } from './share';
import { randomWord } from './words';
import s from './roulette.module.scss';

function nextMove(room) {
  const { phase, turn, pending, players } = room;
  if (phase === 'lobby') {
    return players.length < 2
      ? { label: 'Faltan inscritos para empezar', disabled: true }
      : { label: `Empezar con ${players.length}`, action: 'start' };
  }
  const tooFew = !pending.length && players.length < 2 && (!turn || turn.status === 'closed');
  if (tooFew) return { label: 'Faltan inscritos para otra ronda', disabled: true };
  if (phase === 'finished') {
    return { label: 'Seguir jugando', action: pending.length ? 'resume' : 'nextRound' };
  }
  if (turn?.status === 'ready') {
    const isMine = room.me?.id === turn.playerId;
    const singer = players.find((player) => player.id === turn.playerId);
    return { label: isMine ? 'Girar la ruleta' : `Girar por ${singer?.name}`, isBackup: !isMine, action: 'spinSong', payload: { turnId: turn.id } };
  }
  if (turn?.status === 'singing') return { label: 'Terminó de cantar', action: 'finishSinging', payload: { turnId: turn.id } };
  if (turn?.status === 'rating') return { label: 'Cerrar votación', action: 'closeVoting', payload: { turnId: turn.id } };
  if (pending.length) return { label: 'Sortear quién canta', action: 'spin', payload: { previousTurnId: turn?.id ?? null } };
  return { label: `Empezar la ronda ${room.round + 1}`, action: 'nextRound' };
}

function ModeSwitch({ room, act }) {
  const hasSong = room.phase === 'playing' && ['singing', 'rating'].includes(room.turn?.status);
  return (
    <fieldset className={s.mode}>
      <legend>¿De dónde sale la canción?</legend>
      {[
        ['personal', 'Por persona', 'De las de quien canta'],
        ['global', 'Global', 'De las de todos'],
      ].map(([id, label, hint]) => (
        <button key={id} type="button" aria-pressed={room.mode === id} onClick={() => act('settings', { mode: id })}>
          <strong>{label}</strong>
          <small>{hint}</small>
        </button>
      ))}
      {hasSong && <p>La canción de este turno no cambia. Vale desde el próximo giro.</p>}
    </fieldset>
  );
}

function WordForm({ room, act, notify }) {
  const [word, setWord] = useState(room.word ?? '');
  const [busy, setBusy] = useState(false);
  useEffect(() => setWord(room.word ?? ''), [room.word]);

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    if (await act('settings', { word })) notify('Palabra cambiada. Los inscritos siguen adentro');
    setBusy(false);
  };

  return (
    <form className={s.wordForm} onSubmit={save}>
      <label htmlFor="room-word">Palabra para entrar</label>
      <div>
        <input id="room-word" value={word} onChange={(e) => setWord(e.target.value)} maxLength={20} autoComplete="off" autoCapitalize="none" spellCheck={false} />
        <button type="button" className={s.iconButton} onClick={() => setWord(randomWord())} aria-label="Proponer otra palabra">
          <Shuffle />
        </button>
      </div>
      {plainWord(word) !== room.word && <Button type="submit" busy={busy}>Guardar palabra</Button>}
    </form>
  );
}

export default function AdminBar({ room, act, links, notify, revealing }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const move = nextMove(room);
  const { turn } = room;
  const singing = turn?.status === 'singing' && !revealing;
  const canSkip = ['ready', 'singing'].includes(turn?.status) && !revealing;
  const between = room.phase === 'playing' && (!turn || turn.status === 'closed');

  const run = async (action, payload) => {
    setBusy(true);
    const done = await act(action, payload);
    setBusy(false);
    return done;
  };
  const runAndClose = async (action, payload) => (await run(action, payload)) && setOpen(false);

  const destroy = async () => {
    if (await run('destroy')) router.push('/roulette');
  };

  const copyAdminLink = async () => {
    const copied = await copyText(links().admin);
    notify(copied ? 'Link de administrador copiado. No lo compartas en el grupo' : 'Este navegador no dejó copiar el link');
  };

  return (
    <>
      <div className={s.dock}>
        {between && room.history.length > 0 && !room.pending.length && (
          <Button variant="quiet" busy={busy} onClick={() => run('finish')}>Ver podio</Button>
        )}
        <Button variant={move.isBackup && !revealing ? 'quiet' : 'primary'} busy={busy} disabled={move.disabled || revealing} onClick={() => run(move.action, move.payload)}>
          {revealing ? 'Girando' : move.label}
        </Button>
        <button type="button" className={s.iconButton} onClick={() => setOpen(true)} aria-label="Opciones del administrador">
          <Settings2 />
        </button>
      </div>

      <Sheet open={open} onClose={() => setOpen(false)} title="Administrar la sala">
        <ModeSwitch room={room} act={act} />
        <WordForm room={room} act={act} notify={notify} />

        {canSkip && (
          <div className={s.sheetRow}>
            {singing && <Button variant="quiet" busy={busy} onClick={() => runAndClose('changeSong', { turnId: turn.id })}>Cambiar canción</Button>}
            <Button variant="quiet" busy={busy} onClick={() => runAndClose('skip', { turnId: turn.id })}>Saltar turno</Button>
          </div>
        )}

        <div className={s.row}>
          <span>Cupo</span>
          <Stepper value={room.capacity} min={Math.max(2, room.players.length)} max={30} onChange={(capacity) => act('settings', { capacity })} label="Cupo" />
        </div>

        <ShareButtons room={room} links={links} notify={notify} />
        {room.isHost && <Button variant="quiet" onClick={copyAdminLink}>Copiar link de administrador</Button>}

        {room.players.length > 0 && (
          <>
            <h3>Inscritos</h3>
            {room.isHost && <p className={s.hint}>Toca la corona para que alguien te ayude a administrar. Podrá girar, saltar turnos y cambiar la palabra, pero no vaciar ni eliminar la sala.</p>}
            <ul className={s.people}>
              {room.players.map((player) => (
                <li key={player.id}>
                  <span aria-hidden="true">{player.avatar}</span>
                  <span className={s.personName}>{player.name}</span>
                  {room.isHost && (
                    <button type="button" className={s.crown} aria-pressed={player.isCoAdmin} aria-label={`Coadministra: ${player.name}`} onClick={() => run('coAdmin', { playerId: player.id, isCoAdmin: !player.isCoAdmin })}>
                      <Crown size={18} />
                    </button>
                  )}
                  <ConfirmButton question="¿Sacar?" aria-label={`Sacar a ${player.name}`} disabled={revealing} onConfirm={() => run('remove', { playerId: player.id })}>
                    <X size={18} />
                  </ConfirmButton>
                </li>
              ))}
            </ul>
          </>
        )}

        <h3>Partida</h3>
        <div className={s.sheetStack}>
          {between && room.history.length > 0 && (
            <ConfirmButton question="¿Terminar y ver el podio?" onConfirm={() => runAndClose('finish')}>Terminar partida</ConfirmButton>
          )}
          {room.phase !== 'lobby' && (
            <ConfirmButton question="¿Borrar turnos y puntajes?" onConfirm={() => runAndClose('restart')}>Otra partida, misma gente</ConfirmButton>
          )}
          {room.isHost && <ConfirmButton question="¿Borrar también a los inscritos?" onConfirm={() => runAndClose('clear')}>Vaciar la sala</ConfirmButton>}
          {room.isHost && <ConfirmButton question="¿Eliminar la sala para siempre?" onConfirm={destroy}>Eliminar sala y crear otra</ConfirmButton>}
        </div>
      </Sheet>
    </>
  );
}
