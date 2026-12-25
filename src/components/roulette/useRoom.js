import { useCallback, useEffect, useRef, useState } from 'react';

const SPIN_MS = 1000;
const FAST_MS = 2000;
const SLOW_MS = 4000;
const IDLE_MS = 10_000;
const IDLE_AFTER_MS = 30 * 60_000;

const storageKey = (code) => `roulette:${code}`;

const PHONE_KEY = 'roulette:phone';

export function readPhone() {
  try {
    return localStorage.getItem(PHONE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function savePhone(phone) {
  try {
    localStorage.setItem(PHONE_KEY, phone);
  } catch {
    return;
  }
}

const KEYS_KEY = 'roulette:people';
const phoneId = (phone) => phone.replace(/\D/g, '').slice(-10);

function readPersonKeys() {
  try {
    return JSON.parse(localStorage.getItem(KEYS_KEY)) || {};
  } catch {
    return {};
  }
}

function savePersonKey(phone, key) {
  try {
    localStorage.setItem(KEYS_KEY, JSON.stringify({ ...readPersonKeys(), [phoneId(phone)]: key }));
  } catch {
    return;
  }
}

export function listHostedRooms() {
  try {
    return Object.keys(localStorage)
      .map((key) => key.match(/^roulette:([A-Z0-9]{6})$/)?.[1])
      .filter((code) => code && readTokens(code).admin);
  } catch {
    return [];
  }
}

export function forgetRoom(code) {
  try {
    localStorage.removeItem(storageKey(code));
    localStorage.removeItem(`${storageKey(code)}:draft`);
  } catch {
    return;
  }
}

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

function paceFor({ phase, turn }) {
  if (phase !== 'playing') return SLOW_MS;
  return ['singing', 'rating'].includes(turn?.status) ? FAST_MS : SPIN_MS;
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

  const send = useCallback(
    (url, options = {}) =>
      fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          'x-roulette-client': '2',
          ...(tokens.current.admin && { 'x-admin-token': tokens.current.admin }),
          ...(tokens.current.player && { 'x-player-token': tokens.current.player }),
          ...(tokens.current.person && { 'x-person-key': tokens.current.person }),
          ...(tokens.current.pass && { 'x-room-pass': tokens.current.pass }),
        },
      }),
    []
  );
  const request = useCallback(
    (query = '', options) => send(`/api/roulette/rooms/${code}${query}`, options),
    [code, send]
  );
  const loadRecords = useCallback(async () => {
    const response = await send(`/api/roulette/records?code=${code}`);
    if (!response.ok) throw new Error(`Records answered ${response.status}`);
    return response.json();
  }, [code, send]);

  useEffect(() => {
    tokens.current = { ...readTokens(code), ...takeTokensFromLink(code) };
    latest.current = { v: 0, rev: '' };
    let timer;
    let stopped = false;
    let pace = SLOW_MS;
    let changedAt = Date.now();
    const waitMs = () => {
      if (pace !== SLOW_MS) return pace;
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
          pace = paceFor(body.room);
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
      if (payload?.phone) {
        tokens.current = { ...tokens.current, person: readPersonKeys()[phoneId(payload.phone)] };
      }
      try {
        const response = await request('', { method: 'POST', body: JSON.stringify({ action, payload }) });
        const body = await response.json();
        if (!response.ok) {
          setToast(body.error);
          return false;
        }
        if (body.deleted) {
          forgetRoom(code);
          return true;
        }
        if (body.warning) setToast(body.warning);
        if (body.personKey && payload?.phone) savePersonKey(payload.phone, body.personKey);
        const received = {
          ...((body.personKey || payload?.phone) && { person: body.personKey ?? tokens.current.person }),
          ...(body.playerToken && { player: body.playerToken }),
          ...(body.pass && { pass: body.pass }),
        };
        if (Object.keys(received).length) {
          tokens.current = { ...tokens.current, ...received };
          saveTokens(code, received);
        }
        accept(body);
        return body;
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

  return { ...snapshot, act, links, loadRecords, toast, notify: setToast };
}
