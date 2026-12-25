import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { motion } from 'framer-motion';
import { Backdrop } from './art';
import MyRooms from './MyRooms';
import Wheel from './Wheel';
import { Button, Stepper } from './ui';
import { saveTokens } from './useRoom';
import { randomWord } from './words';
import s from './roulette.module.scss';

const DEMO = ['Salsa', 'Rock', 'Balada', 'Vallenato', 'Pop', 'Ranchera', 'Bachata', 'Cumbia'].map((name) => ({ id: name, name }));

export default function CreateRoom({ onError }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState(8);
  const [word, setWord] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => setWord(randomWord()), []);

  const create = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await fetch('/api/roulette/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() || 'Noche de karaoke', capacity, word }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      saveTokens(body.room.code, { admin: body.adminToken });
      await router.push(`/roulette/${body.room.code}`);
    } catch (error) {
      onError(error instanceof TypeError ? 'Sin conexión. Intenta de nuevo' : error.message);
      setBusy(false);
    }
  };

  const enter = (event) => {
    event.preventDefault();
    if (code.length === 6) router.push(`/roulette/${code}`);
  };

  return (
    <>
      <Backdrop />
      <div className={s.homeWheel}>
        <Wheel entries={DEMO} idle />
      </div>
      <motion.div className={s.home} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.5 }}>
        <h1>La ruleta del karaoke</h1>
        <p>La ruleta decide quién canta y qué canta. Los demás ponen las estrellas.</p>
        <form className={s.card} onSubmit={create}>
          <label className={s.field}>
            Nombre de la fiesta
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Noche de karaoke" />
          </label>
          <label className={s.field}>
            Palabra para entrar
            <input value={word} onChange={(e) => setWord(e.target.value)} maxLength={20} autoComplete="off" autoCapitalize="none" spellCheck={false} />
            <small>Dila en la reunión. Sin ella nadie entra, aunque tenga el link.</small>
          </label>
          <div className={s.row}>
            <span>¿Cuántos van a cantar?</span>
            <Stepper value={capacity} min={2} max={30} onChange={setCapacity} label="Cupo" />
          </div>
          <Button type="submit" busy={busy}>{busy ? 'Creando la sala' : 'Crear sala'}</Button>
        </form>
        <MyRooms onError={onError} />
        <form className={s.codeForm} onSubmit={enter}>
          <label htmlFor="room-code">¿Te dieron un código?</label>
          <div>
            <input
              id="room-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              placeholder="ABC234"
              autoComplete="off"
              autoCapitalize="characters"
            />
            <Button type="submit" variant="quiet" disabled={code.length !== 6}>Entrar</Button>
          </div>
        </form>
        <small>Carátulas de Apple Music. Fotos de artistas de Deezer.</small>
      </motion.div>
    </>
  );
}
