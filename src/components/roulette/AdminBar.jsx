import { useState } from 'react';
import { Settings2, X } from 'lucide-react';
import { ShareButtons } from './Lobby';
import { Button, ConfirmButton, Sheet, Stepper } from './ui';
import { copyText } from './share';
import s from './roulette.module.scss';

function nextMove(room) {
  const { phase, turn, pending, players } = room;
  if (phase === 'lobby') {
    return players.length < 2
      ? { label: 'Faltan inscritos para empezar', disabled: true }
      : { label: `Empezar con ${players.length}`, action: 'start' };
  }
  if (phase === 'finished') {
    return { label: 'Seguir jugando', action: pending.length ? 'resume' : 'nextRound' };
  }
  if (turn?.status === 'singing') return { label: 'Terminó de cantar', action: 'finishSinging', payload: { turnId: turn.id } };
  if (turn?.status === 'rating') return { label: 'Cerrar votación', action: 'closeVoting', payload: { turnId: turn.id } };
  if (pending.length) return { label: 'Girar la ruleta', action: 'spin', payload: { previousTurnId: turn?.id ?? null } };
  return { label: `Empezar la ronda ${room.round + 1}`, action: 'nextRound' };
}

function ModeSwitch({ room, act }) {
  const waiting = room.phase === 'playing' && room.roundMode !== room.mode;
  return (
    <fieldset className={s.mode}>
      <legend>¿De dónde sale la canción?</legend>
      {[
        ['personal', 'Por persona', 'De las 3 de quien canta'],
        ['global', 'Global', 'De las de todos'],
      ].map(([id, label, hint]) => (
        <button key={id} type="button" aria-pressed={room.mode === id} onClick={() => act('settings', { mode: id })}>
          <strong>{label}</strong>
          <small>{hint}</small>
        </button>
      ))}
      {waiting && <p>El cambio aplica desde la próxima ronda.</p>}
    </fieldset>
  );
}

export default function AdminBar({ room, act, links, notify, revealing }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const move = nextMove(room);
  const { turn } = room;
  const singing = turn?.status === 'singing' && !revealing;
  const between = room.phase === 'playing' && (!turn || turn.status === 'closed');

  const run = async (action, payload) => {
    setBusy(true);
    const done = await act(action, payload);
    setBusy(false);
    return done;
  };
  const runAndClose = async (action, payload) => (await run(action, payload)) && setOpen(false);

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
        <Button busy={busy} disabled={move.disabled || revealing} onClick={() => run(move.action, move.payload)}>
          {revealing ? 'Girando' : move.label}
        </Button>
        <button type="button" className={s.iconButton} onClick={() => setOpen(true)} aria-label="Opciones del administrador">
          <Settings2 />
        </button>
      </div>

      <Sheet open={open} onClose={() => setOpen(false)} title="Administrar la sala">
        <ModeSwitch room={room} act={act} />

        {singing && (
          <div className={s.sheetRow}>
            <Button variant="quiet" busy={busy} onClick={() => runAndClose('changeSong', { turnId: turn.id })}>Cambiar canción</Button>
            <Button variant="quiet" busy={busy} onClick={() => runAndClose('skip', { turnId: turn.id })}>Saltar turno</Button>
          </div>
        )}

        <div className={s.row}>
          <span>Cupo</span>
          <Stepper value={room.capacity} min={Math.max(2, room.players.length)} max={30} onChange={(capacity) => act('settings', { capacity })} label="Cupo" />
        </div>

        <ShareButtons room={room} links={links} notify={notify} />
        <Button variant="quiet" onClick={copyAdminLink}>Copiar link de administrador</Button>

        {room.players.length > 0 && (
          <>
            <h3>Inscritos</h3>
            <ul className={s.people}>
              {room.players.map((player) => (
                <li key={player.id}>
                  <span aria-hidden="true">{player.avatar}</span> {player.name}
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
          <ConfirmButton question="¿Borrar también a los inscritos?" onConfirm={() => runAndClose('clear')}>Vaciar la sala</ConfirmButton>
        </div>
      </Sheet>
    </>
  );
}
