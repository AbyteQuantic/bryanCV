import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Trash2 } from 'lucide-react';
import { ConfirmButton } from './ui';
import { forgetRoom, listHostedRooms, readTokens } from './useRoom';
import s from './roulette.module.scss';

const PHASES = { lobby: 'Esperando gente', playing: 'En juego', finished: 'Terminada' };

const callRoom = (code, options) =>
  fetch(`/api/roulette/rooms/${code}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', 'x-admin-token': readTokens(code).admin },
  });

async function loadRoom(code) {
  const response = await callRoom(code);
  if (response.status === 404) {
    forgetRoom(code);
    return [];
  }
  const { room } = await response.json();
  return room?.isAdmin ? [room] : [];
}

export default function MyRooms({ onError }) {
  const [rooms, setRooms] = useState([]);

  useEffect(() => {
    let active = true;
    Promise.allSettled(listHostedRooms().map(loadRoom)).then((results) => {
      if (active) setRooms(results.flatMap((result) => (result.status === 'fulfilled' ? result.value : [])));
    });
    return () => {
      active = false;
    };
  }, []);

  const remove = async (code) => {
    try {
      const response = await callRoom(code, { method: 'POST', body: JSON.stringify({ action: 'destroy' }) });
      if (!response.ok && response.status !== 404) throw new Error((await response.json()).error);
      forgetRoom(code);
      setRooms((current) => current.filter((room) => room.code !== code));
    } catch (error) {
      onError(error instanceof TypeError ? 'Sin conexión. Intenta de nuevo' : error.message);
    }
  };

  if (!rooms.length) return null;
  return (
    <section className={s.myRooms}>
      <h2>Tus salas</h2>
      <ul>
        {rooms.map((room) => (
          <li key={room.code}>
            <Link href={`/roulette/${room.code}`}>
              <strong>{room.name}</strong>
              <small>
                {PHASES[room.phase]}, {room.players.length} de {room.capacity}
              </small>
            </Link>
            <ConfirmButton question="¿Eliminar?" aria-label={`Eliminar ${room.name}`} onConfirm={() => remove(room.code)}>
              <Trash2 size={20} />
            </ConfirmButton>
          </li>
        ))}
      </ul>
    </section>
  );
}
