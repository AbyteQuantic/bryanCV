import { useEffect, useRef, useState } from 'react';

export const WHEEL_MS = 5200;
export const REEL_MS = 2600;
const WHEEL_REST_MS = 900;
const STILL_FRESH_MS = 4000;
const TOO_LATE_MS = 15_000;

const LENGTH_MS = { wheel: WHEEL_MS + WHEEL_REST_MS + REEL_MS, reel: REEL_MS, none: 0 };

function chooseAnimation(previous, { turnId, draw, age }) {
  if (!turnId) return 'none';
  if (!previous) return age < STILL_FRESH_MS ? 'wheel' : 'none';
  if (previous.turnId !== turnId) return age < TOO_LATE_MS ? 'wheel' : 'none';
  return previous.draw === draw ? 'none' : 'reel';
}

export function useReveal(room, offset) {
  const [step, setStep] = useState('done');
  const plan = useRef(null);
  const loaded = Boolean(room) && !room.locked;
  const turnId = room?.turn?.id ?? null;
  const draw = room?.turn?.draw ?? 0;
  const startedAt = room?.turn?.startedAt ?? 0;

  useEffect(() => {
    if (!loaded) return undefined;
    const isSame = plan.current?.turnId === turnId && plan.current?.draw === draw;
    if (!isSame) {
      const age = Date.now() + offset - startedAt;
      const kind = chooseAnimation(plan.current, { turnId, draw, age });
      plan.current = { turnId, draw, kind, endsAt: Date.now() + LENGTH_MS[kind] };
    }

    const left = plan.current.endsAt - Date.now();
    if (left <= 0) {
      setStep('done');
      return undefined;
    }
    setStep(left > REEL_MS ? 'wheel' : 'reel');
    const toReel = left > REEL_MS ? setTimeout(() => setStep('reel'), left - REEL_MS) : null;
    const toDone = setTimeout(() => {
      setStep('done');
      navigator.vibrate?.([60, 40, 120]);
    }, left);
    return () => {
      clearTimeout(toReel);
      clearTimeout(toDone);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, turnId, draw, startedAt]);

  const isNewTurn = Boolean(plan.current && turnId && plan.current.turnId !== turnId);
  return isNewTurn ? 'wheel' : step;
}
