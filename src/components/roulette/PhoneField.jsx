import { useState } from 'react';
import { Button } from './ui';
import { readPhone, savePhone } from './useRoom';
import s from './roulette.module.scss';

export function PhoneField({ value, onChange }) {
  return (
    <label className={s.field}>
      Tu número de celular
      <input type="tel" inputMode="tel" autoComplete="tel" value={value} onChange={(event) => onChange(event.target.value)} maxLength={20} placeholder="300 123 4567" />
      <small>Solo sirve para reconocerte y llevar tu récord. No lo mostramos ni guardamos el número, solo una huella.</small>
    </label>
  );
}

export function RegisterPhone({ act, notify }) {
  const [phone, setPhone] = useState(() => readPhone());
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    const done = await act('linkPhone', { phone });
    setBusy(false);
    if (!done) return;
    savePhone(phone);
    notify('Listo. Tus turnos cuentan para el récord');
  };

  return (
    <form className={s.card} onSubmit={submit}>
      <h2>Guarda tu récord</h2>
      <PhoneField value={phone} onChange={setPhone} />
      <Button type="submit" busy={busy} disabled={phone.trim().length < 8}>Registrar mi celular</Button>
    </form>
  );
}
