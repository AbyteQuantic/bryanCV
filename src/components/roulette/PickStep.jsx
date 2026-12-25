import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Plus, Search } from 'lucide-react';
import PickedList from './PickedList';
import { Cover } from './ui';
import s from './roulette.module.scss';

const DEBOUNCE_MS = 350;

const titleOf = (item) => item.title ?? item.name;
const hintOf = (item) => (item.title ? item.artist : item.hint);
const customId = (text) => `custom:${text.toLowerCase().replace(/\s+/g, '-').slice(0, 60)}`;

export default function PickStep({ min, max = min, picked, onChange, search, suggest, placeholder, suggestTitle, makeCustom }) {
  const [term, setTerm] = useState('');
  const [found, setFound] = useState({ state: 'idle', items: [] });
  const [ideas, setIdeas] = useState([]);
  const [ideasState, setIdeasState] = useState('loading');
  const [retry, setRetry] = useState(0);
  const input = useRef(null);
  const query = term.trim();

  useEffect(() => {
    const controller = new AbortController();
    suggest(controller.signal)
      .then((items) => {
        if (controller.signal.aborted) return;
        setIdeas(items);
        setIdeasState('ready');
      })
      .catch(() => !controller.signal.aborted && setIdeasState('failed'));
    return () => controller.abort();
  }, [suggest]);

  useEffect(() => {
    if (query.length < 2) {
      setFound({ state: 'idle', items: [] });
      return undefined;
    }
    const controller = new AbortController();
    setFound((prev) => ({ ...prev, state: 'loading' }));
    const timer = setTimeout(async () => {
      try {
        const items = await search(query, controller.signal);
        if (!controller.signal.aborted) setFound({ state: 'ready', items });
      } catch {
        if (!controller.signal.aborted) setFound({ state: 'failed', items: [] });
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, search, retry]);

  const isPicked = (item) => picked.some((other) => other.id === item.id);
  const toggle = (item) => {
    if (isPicked(item)) {
      onChange(picked.filter((other) => other.id !== item.id));
    } else if (picked.length < max) {
      onChange([...picked, item]);
      setTerm('');
    }
  };

  const searching = query.length >= 2;
  const items = searching ? found.items : ideas;
  const custom = makeCustom && searching && ['ready', 'failed'].includes(found.state) ? makeCustom(customId(query), query) : null;

  return (
    <div className={s.pickStep}>
      <PickedList picked={picked} min={min} max={max} onRemove={toggle} />
      {max > min && (
        <p className={s.count} role="status">
          <strong>{picked.length} de {max}</strong>
          {picked.length >= max ? '. Quita una si quieres cambiarla.' : picked.length < min ? `. Mínimo ${min}.` : ''}
        </p>
      )}

      <label className={s.search}>
        <Search aria-hidden="true" />
        <input
          ref={input}
          type="search"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          autoComplete="off"
          enterKeyHint="search"
        />
      </label>

      {!searching && items.length > 0 && <h3 className={s.ideasTitle}>{suggestTitle}</h3>}
      {!searching && ideasState === 'loading' && !items.length && <p className={s.note}>Buscando sugerencias…</p>}
      {!searching && ideasState === 'failed' && <p className={s.note}>No llegaron las sugerencias. Busca por nombre.</p>}
      {!searching && ideasState === 'ready' && !items.length && <p className={s.note}>No hay sugerencias. Busca por nombre.</p>}
      {searching && found.state === 'loading' && !items.length && <p className={s.note}>Buscando…</p>}
      {searching && found.state === 'ready' && !items.length && <p className={s.note}>No aparece “{query}” en el catálogo.</p>}
      {searching && found.state === 'failed' && (
        <p className={s.note}>
          El buscador no respondió. <button type="button" onClick={() => setRetry(retry + 1)}>Reintentar</button>
        </p>
      )}

      <ul className={s.results}>
        <AnimatePresence initial={false} mode="popLayout">
          {[...items, ...(custom ? [custom] : [])].map((item) => (
            <motion.li key={item.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <button
                type="button"
                aria-pressed={isPicked(item)}
                disabled={!isPicked(item) && picked.length >= max}
                onClick={() => toggle(item)}
              >
                {item.title && <Cover song={item} size={48} />}
                <span className={s.resultText}>
                  <strong>{item === custom ? `Usar “${query}”` : titleOf(item)}</strong>
                  {hintOf(item) && <small>{hintOf(item)}</small>}
                </span>
                {isPicked(item) ? <Check /> : <Plus />}
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
}
