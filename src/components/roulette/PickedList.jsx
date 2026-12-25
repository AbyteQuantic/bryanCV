import { useState } from 'react';
import { ChevronUp, X } from 'lucide-react';
import s from './roulette.module.scss';

const PER_ROW = 3;
const OPEN_UP_TO = 6;

const titleOf = (item) => item.title ?? item.name;

function Picked({ item, onRemove }) {
  return (
    <li className={s.slotFull}>
      <button type="button" onClick={() => onRemove(item)} aria-label={`Quitar ${titleOf(item)}`}>
        <span>{titleOf(item)}</span>
        <X size={16} />
      </button>
    </li>
  );
}

export default function PickedList({ picked, min, max, onRemove }) {
  const [isOpen, setIsOpen] = useState(false);

  const isLong = picked.length > OPEN_UP_TO;
  if (!isLong && isOpen) setIsOpen(false);

  if (!isLong) {
    const slots = Math.min(max, OPEN_UP_TO, Math.max(min, Math.ceil((picked.length + 1) / PER_ROW) * PER_ROW));
    return (
      <ol className={s.slots}>
        {picked.map((item) => <Picked key={item.id} item={item} onRemove={onRemove} />)}
        {Array.from({ length: Math.max(0, slots - picked.length) }, (_, i) => (
          <li key={`empty-${picked.length + i}`} className={s.slot}>{picked.length + i + 1}</li>
        ))}
      </ol>
    );
  }

  const shown = isOpen ? picked : picked.slice(1 - PER_ROW);
  return (
    <ol className={s.slots}>
      {shown.map((item) => <Picked key={item.id} item={item} onRemove={onRemove} />)}
      <li className={s.slotMore}>
        <button type="button" aria-expanded={isOpen} aria-label={isOpen ? 'Ver menos escogidas' : `Ver las ${picked.length} escogidas`} onClick={() => setIsOpen(!isOpen)}>
          {isOpen ? <><ChevronUp size={18} /> Ver menos</> : `Ver las ${picked.length}`}
        </button>
      </li>
    </ol>
  );
}
