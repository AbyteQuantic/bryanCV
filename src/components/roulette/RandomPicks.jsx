import { useEffect, useRef, useState } from 'react';
import { Dices } from 'lucide-react';
import { LIMITS } from '@library/roulette/game';
import { drawRandom, gatherPool, luckyIn, planLimits, startingPlan } from '@library/roulette/random';
import { randomSources } from './music';
import { Button, Sheet, Stepper } from './ui';
import s from './roulette.module.scss';

const FAILED = {
  genres: 'No llegaron los géneros. Intenta otra vez.',
  artists: 'No llegaron las bandas. Intenta otra vez o búscalas por nombre.',
  songs: 'No llegaron las canciones. Intenta otra vez o búscalas por nombre.',
};

const shortMessage = (found, count, hasFailed) => {
  if (hasFailed) return `El buscador falló y solo llegaron ${found} de ${count}. Intenta otra vez.`;
  return found ? `Solo encontramos ${found} de ${count}. Puedes buscar más por nombre.` : 'No encontramos más. Búscalas por nombre.';
};

function useRandomFill({ kind, draft, isUsable = () => true, onFill }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const running = useRef(null);
  useEffect(() => () => running.current?.abort(), []);

  const fill = async (count, options) => {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    setBusy(true);
    setMessage('');
    try {
      const kept = options.replace ? draft[kind].filter((item) => !draft.lucky[kind].includes(item.id)) : draft[kind];
      const usable = (pool) => drawRandom(pool.filter(isUsable), count, { kept }).length;
      const { items, hasFailed } = await gatherPool(randomSources[kind](draft), (found) => usable(found) >= count, controller.signal);
      const found = usable(items);
      if (found) onFill(items.filter(isUsable), { count, ...options });
      if (found < count) setMessage(shortMessage(found, count, hasFailed));
      return found > 0;
    } catch {
      if (!controller.signal.aborted) setMessage(FAILED[kind]);
      return false;
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  };

  const cancel = () => {
    running.current?.abort();
    setBusy(false);
  };

  return { busy, message, fill, cancel };
}

function SongPlan({ mine, lucky, saved, busy, message, onConfirm }) {
  const [plan, setPlan] = useState(() => startingPlan(mine, saved));
  const limits = planLimits(plan, mine);
  const total = plan.lucky + plan.own;
  return (
    <>
      <div className={s.plan}>
        <div className={s.planRow}>
          <span>
            <strong>Al azar</strong>
            <small>De tus bandas o populares</small>
          </span>
          <Stepper value={plan.lucky} {...limits.lucky} onChange={(value) => setPlan({ ...plan, lucky: value })} label="Canciones al azar" unit="una canción al azar" />
        </div>
        <div className={s.planRow}>
          <span>
            <strong>Escojo yo</strong>
            <small>{mine ? `Ya escogiste ${mine}` : 'Las buscas después'}</small>
          </span>
          <Stepper value={plan.own} {...limits.own} onChange={(value) => setPlan({ ...plan, own: value })} label="Canciones que escojo yo" unit="una canción que escojo yo" />
        </div>
      </div>
      <p className={s.planTotal} role="status">
        <strong>{total} canciones en total.</strong>{' '}
        {total === LIMITS.maxSongs ? 'Es el máximo: para subir una cantidad, baja la otra.' : `Puedes tener de ${LIMITS.picks} a ${LIMITS.maxSongs}.`}
        {lucky > 0 && ' Cambian solo las del azar; las tuyas se quedan.'}
      </p>
      {message && <p className={s.randomError} role="alert">{message}</p>}
      <Button aria-busy={busy} onClick={() => !busy && onConfirm(plan)}>{busy ? 'Buscando canciones' : `Poner ${plan.lucky} al azar`}</Button>
    </>
  );
}

const pickLabel = (picked, missing) => `${picked ? 'Completar' : 'Escoger'} ${missing} al azar`;
const changeLabel = (kind, lucky) => {
  if (lucky === 1) return kind === 'genres' ? 'Cambiar el del azar' : 'Cambiar la del azar';
  return `Cambiar ${kind === 'genres' ? 'los' : 'las'} ${lucky} del azar`;
};

export default function RandomPicks({ kind, draft, max, isUsable, onFill }) {
  const [isOpen, setIsOpen] = useState(false);
  const { busy, message, fill, cancel } = useRandomFill({ kind, draft, isUsable, onFill });
  const picked = draft[kind].length;
  const lucky = luckyIn(draft, kind).length;
  const mine = picked - lucky;
  const isSongs = kind === 'songs';
  if (mine >= max) return null;

  const missing = max - picked;
  const start = () => (isSongs ? setIsOpen(true) : fill(missing || lucky, { replace: !missing }));
  const confirm = async (plan) => {
    if (await fill(plan.lucky, { replace: true, plan })) setIsOpen(false);
  };
  const close = () => {
    cancel();
    setIsOpen(false);
  };
  const pending = isSongs ? 'Agregar canciones al azar' : pickLabel(picked, missing);
  const label = (isSongs ? lucky : !missing) ? changeLabel(kind, lucky) : pending;

  return (
    <div className={s.randomPicks}>
      <Button variant="quiet" aria-busy={busy} onClick={() => !busy && start()}>
        <Dices aria-hidden="true" /> {busy ? 'Buscando' : label}
      </Button>
      {!isOpen && message && <p className={s.randomError} role="alert">{message}</p>}
      {isSongs && (
        <Sheet open={isOpen} onClose={close} title="¿Cuántas al azar?">
          <SongPlan mine={mine} lucky={lucky} saved={draft.plan} busy={busy} message={message} onConfirm={confirm} />
        </Sheet>
      )}
    </div>
  );
}
