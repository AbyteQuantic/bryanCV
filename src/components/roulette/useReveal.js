import { useEffect, useState } from 'react';

const SPIN_MS = 5200;
const REST_MS = 900;
const SHORTEST_SPIN_MS = 1200;

function planFor(turn, key, offset) {
  if (!turn) return { key, kind: 'done', endsAt: 0, spinMs: 0 };
  const startedAt = (turn.draw ? turn.songAt : turn.startedAt) - offset;
  const now = Date.now();
  const endsAt = Math.min(startedAt, now) + SPIN_MS + REST_MS;
  const spinMs = endsAt - REST_MS - now;
  const kind = turn.draw ? 'song' : 'singer';
  return { key, kind: spinMs < SHORTEST_SPIN_MS ? 'done' : kind, endsAt, spinMs };
}

export function useReveal(room, offset) {
  const loaded = Boolean(room) && !room.locked;
  const turn = room?.turn ?? null;
  const key = turn ? `${turn.id}:${turn.draw}` : 'none';
  const [plan, setPlan] = useState(null);
  const [finishedKey, setFinishedKey] = useState(null);

  if (loaded && plan?.key !== key) setPlan(planFor(turn, key, offset));

  useEffect(() => {
    if (!plan || plan.kind === 'done') return undefined;
    const timer = setTimeout(() => {
      setFinishedKey(plan.key);
      navigator.vibrate?.([60, 40, 120]);
    }, plan.endsAt - Date.now());
    return () => clearTimeout(timer);
  }, [plan]);

  const isRunning = plan && plan.kind !== 'done' && plan.key !== finishedKey;
  return { step: isRunning ? plan.kind : 'done', spinMs: plan?.spinMs ?? 0, spinKey: key };
}
