import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { ArtistPhoto, Cover, GenreTile } from './art';
import s from './roulette.module.scss';

const titleOf = (item) => item.title ?? item.name;

function Thumb({ kind, item }) {
  if (kind === 'songs') return <Cover song={item} size={72} />;
  if (kind === 'artists') return <ArtistPhoto name={item.name} size={72} />;
  return <GenreTile genre={item} />;
}

export default function PickedList({ kind, picked, min, onRemove }) {
  const strip = useRef(null);
  const count = useRef(picked.length);

  useEffect(() => {
    if (picked.length > count.current) {
      const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      strip.current.scrollTo({ left: strip.current.scrollWidth, behavior: isCalm ? 'auto' : 'smooth' });
    }
    count.current = picked.length;
  }, [picked.length]);

  return (
    <ol ref={strip} className={s.strip} data-kind={kind}>
      {picked.map((item) => (
        <li key={item.id}>
          <button type="button" onClick={() => onRemove(item)} aria-label={`Quitar ${titleOf(item)}`}>
            <Thumb kind={kind} item={item} />
            <span className={s.removeBadge} aria-hidden="true"><X size={14} /></span>
            {kind !== 'genres' && <span className={s.stripName}>{titleOf(item)}</span>}
          </button>
        </li>
      ))}
      {Array.from({ length: Math.max(0, min - picked.length) }, (_, i) => (
        <li key={`empty-${picked.length + i}`} className={s.emptyPick}><span>{picked.length + i + 1}</span></li>
      ))}
    </ol>
  );
}
