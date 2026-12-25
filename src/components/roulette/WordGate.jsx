import { useState } from 'react';
import { motion } from 'framer-motion';
import { KeyRound } from 'lucide-react';
import { Backdrop } from './art';
import { Button } from './ui';
import s from './roulette.module.scss';

export default function WordGate({ room, act }) {
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [misses, setMisses] = useState(0);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    const opened = await act('unlock', { word });
    setBusy(false);
    if (!opened) {
      setMisses(misses + 1);
      setWord('');
    }
  };

  return (
    <motion.form key={misses} className={s.gate} onSubmit={submit} animate={misses ? { x: [0, -12, 12, -8, 8, 0] } : { x: 0 }} transition={{ duration: 0.4 }}>
      <Backdrop />
      <span className={s.gateIcon} aria-hidden="true">
        <KeyRound size={44} />
      </span>
      <h1>{room.name}</h1>
      <p>Para entrar, escribe la palabra que dieron en la reunión.</p>
      <input
        value={word}
        onChange={(event) => setWord(event.target.value)}
        aria-label="Palabra de la reunión"
        placeholder="Palabra"
        maxLength={24}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
      />
      <Button type="submit" busy={busy} disabled={word.trim().length < 3}>
        {busy ? 'Revisando' : 'Entrar'}
      </Button>
    </motion.form>
  );
}
