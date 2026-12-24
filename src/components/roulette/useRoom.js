import { useCallback, useEffect, useRef, useState } from 'react';

const FAST_MS = 2000;
const SLOW_MS = 4000;
const IDLE_MS = 15_000;
const IDLE_AFTER_MS = 180_000;

const storageKey = (code) => `roulette:${code}`;

export function readTokens(code) {
  try {
    return JSON.parse(localStorage.getItem(storageKey(code))) || {};
  } catch {
    return {};
  }
}

export function saveTokens(code, tokens) {
  try {
    localStorage.setItem(storageKey(code), JSON.stringify({ ...readTokens(code), ...tokens }));
  } catch {
    return;
  }
}

function takeTokensFromLink(code) {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const found = Object.fromEntries(
    [['admin', params.get('admin')], ['player', params.get('lugar')]].filter(([, token]) => token)
  );
  if (!Object.keys(found).length) return {};
  saveTokens(code, found);
  window.history.replaceState(window.history.state, '', window.location.pathname);
  return found;
}

export function useRoom(code) {
  const [snapshot, setSnapshot] = useState({ status: 'loading', room: null, offset: 0 });
  const [toast, setToast] = useState(null);
  const tokens = useRef({});
  const latest = useRef({ v: 0, rev: '' });

  const accept = useCallback(({ rev, now, room }) => {
    if (room.v < latest.current.v) return;
    latest.current = { v: room.v, rev };
    setSnapshot({ status: 'ready', room, offset: now - Date.now() });
  }, []);

  const request = useCallback(
    (query = '', options = {}) =>
      fetch(`/api/roulette/rooms/${code}${query}`, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...(tokens.current.admin && { 'x-admin-token': tokens.current.admin }),
          ...(tokens.current.player && { 'x-player-token': tokens.current.player }),
        },
      }),
    [code]
  );

  useEffect(() => {
    tokens.current = { ...readTokens(code), ...takeTokensFromLink(code) };
    latest.current = { v: 0, rev: '' };
    let timer;
    let stopped = false;
    let playing = false;
    let changedAt = Date.now();
    const waitMs = () => {
      if (playing) return FAST_MS;
      return Date.now() - changedAt > IDLE_AFTER_MS ? IDLE_MS : SLOW_MS;
    };

    const poll = async () => {
      clearTimeout(timer);
      if (document.hidden) return;
      try {
        const response = await request(`?rev=${latest.current.rev}`);
        if (stopped) return;
        if (response.status === 404) {
          setSnapshot((prev) => ({ ...prev, status: 'missing' }));
          return;
        }
        if (response.status === 200) {
          const body = await response.json();
          playing = body.room.phase === 'playing';
          changedAt = Date.now();
          accept(body);
        } else if (response.status !== 204) {
          throw new Error(`Room answered ${response.status}`);
        } else {
          setSnapshot((prev) => (prev.status === 'offline' ? { ...prev, status: 'ready' } : prev));
        }
      } catch {
        if (!stopped) setSnapshot((prev) => ({ ...prev, status: 'offline' }));
      }
      if (!stopped) timer = setTimeout(poll, waitMs());
    };

    const wake = () => {
      if (document.hidden) return;
      changedAt = Date.now();
      poll();
    };
    document.addEventListener('visibilitychange', wake);
    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [code, request, accept]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const act = useCallback(
    async (action, payload) => {
      try {
        const response = await request('', { method: 'POST', body: JSON.stringify({ action, payload }) });
        const body = await response.json();
        if (!response.ok) {
          setToast(body.error);
          return false;
        }
        if (body.playerToken) {
          tokens.current = { ...tokens.current, player: body.playerToken };
          saveTokens(code, { player: body.playerToken });
        }
        accept(body);
        return true;
      } catch {
        setToast('Sin conexión. Revisa tu internet e intenta de nuevo');
        return false;
      }
    },
    [code, request, accept]
  );

  const links = useCallback(() => {
    const base = `${window.location.origin}/roulette/${code}`;
    return {
      join: base,
      admin: `${base}#admin=${tokens.current.admin}`,
      place: `${base}#lugar=${tokens.current.player}`,
    };
  }, [code]);

  return { ...snapshot, act, links, toast, notify: setToast };
}
