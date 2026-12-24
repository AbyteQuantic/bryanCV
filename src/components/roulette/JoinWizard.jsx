import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import { LIMITS } from '@library/roulette/game';
import { AVATARS } from '@library/roulette/validation';
import PickStep from './PickStep';
import { Button } from './ui';
import { popularGenres, searchGenres, searchMusic, suggestArtists, suggestSongs } from './music';
import s from './roulette.module.scss';

const EMPTY = { name: '', avatar: AVATARS[0], genres: [], artists: [], songs: [] };
const STEPS = ['name', 'genres', 'artists', 'songs'];

const findArtists = (term, signal) => searchMusic('artist', term, signal);
const findSongs = (term, signal) => searchMusic('song', term, signal);
const suggestGenres = async () => popularGenres;
const customArtist = (id, name) => ({ id, name });
const customSong = (id, title) => ({ id, title, artist: '', art: null });

const firstUnfinished = (draft) => {
  if (!draft.name.trim()) return 0;
  const index = STEPS.findIndex((id, i) => i > 0 && draft[id].length < LIMITS.picks);
  return index === -1 ? STEPS.length - 1 : index;
};

const draftKey = (code) => `roulette:${code}:draft`;
const readDraft = (code) => {
  try {
    return JSON.parse(localStorage.getItem(draftKey(code)));
  } catch {
    return null;
  }
};
const saveDraft = (code, draft) => {
  try {
    localStorage.setItem(draftKey(code), JSON.stringify(draft));
  } catch {
    return;
  }
};

export default function JoinWizard({ room, act, onDone, onCancel }) {
  const editing = room.me;
  const [draft, setDraft] = useState(() => (editing ? { ...EMPTY, ...editing } : EMPTY));
  const [step, setStep] = useState(editing ? 1 : 0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const saved = !editing && readDraft(room.code);
    if (!saved) return;
    const restored = { ...EMPTY, ...saved };
    setDraft(restored);
    setStep(firstUnfinished(restored));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const change = (patch) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    saveDraft(room.code, next);
  };

  const { genres, artists } = draft;
  const artistIdeas = useCallback((signal) => suggestArtists(genres, signal), [genres]);
  const songIdeas = useCallback((signal) => suggestSongs(artists, signal), [artists]);

  const current = STEPS[step];
  const ready = current === 'name' ? draft.name.trim().length > 0 : draft[current].length >= LIMITS.picks;
  const firstStep = editing ? 1 : 0;
  const isLast = step === STEPS.length - 1;

  const next = async (event) => {
    event.preventDefault();
    if (!ready) return;
    if (!isLast) {
      setStep(step + 1);
      window.scrollTo({ top: 0 });
      return;
    }
    setBusy(true);
    const done = await act(editing ? 'updatePicks' : 'join', draft);
    setBusy(false);
    if (done) onDone();
  };

  const titles = {
    name: ['¿Quién canta?', `Te estás inscribiendo en ${room.name}.`],
    genres: ['Tus 3 géneros', 'Con ellos te sugerimos bandas.'],
    artists: ['Tus 3 bandas o cantantes', 'Con ellos te sugerimos canciones.'],
    songs: ['Tus canciones', `Escoge de ${LIMITS.picks} a ${LIMITS.maxSongs}. Estas entran a la ruleta.`],
  };

  const left = LIMITS.picks - (draft[current]?.length ?? 0);
  const nextLabel = () => {
    if (busy) return 'Guardando';
    if (current !== 'name' && left > 0) return left === 1 ? 'Falta 1' : `Faltan ${left}`;
    if (!isLast) return 'Seguir';
    return editing ? 'Guardar cambios' : 'Entrar a la fiesta';
  };

  return (
    <form className={s.wizard} onSubmit={next}>
      <header className={s.wizardTop}>
        <button
          type="button"
          className={s.iconButton}
          aria-label="Volver"
          onClick={() => (step === firstStep ? onCancel() : setStep(step - 1))}
        >
          <ArrowLeft />
        </button>
        <div className={s.progress} role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={step + 1} aria-label="Avance de la inscripción">
          {STEPS.map((id, i) => (
            <span key={id} data-on={i <= step || undefined} />
          ))}
        </div>
      </header>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={current} initial={{ x: 36, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -36, opacity: 0 }} transition={{ duration: 0.2 }}>
          <h1>{titles[current][0]}</h1>
          <p>{titles[current][1]}</p>

          {current === 'name' && (
            <>
              <label className={s.field}>
                Tu nombre o apodo
                <input value={draft.name} onChange={(e) => change({ name: e.target.value })} maxLength={18} autoComplete="given-name" />
              </label>
              <div className={s.avatars} role="radiogroup" aria-label="Tu figura">
                {AVATARS.map((avatar) => (
                  <button key={avatar} type="button" role="radio" aria-checked={draft.avatar === avatar} aria-label={`Figura ${avatar}`} onClick={() => change({ avatar })}>
                    {avatar}
                  </button>
                ))}
              </div>
            </>
          )}
          {current === 'genres' && (
            <PickStep min={LIMITS.picks} picked={draft.genres} onChange={(list) => change({ genres: list })} search={searchGenres} suggest={suggestGenres} placeholder="Busca un género" suggestTitle="Los que más suenan" />
          )}
          {current === 'artists' && (
            <PickStep min={LIMITS.picks} picked={draft.artists} onChange={(list) => change({ artists: list })} search={findArtists} suggest={artistIdeas} placeholder="Busca una banda o cantante" suggestTitle="Por tus géneros" makeCustom={customArtist} />
          )}
          {current === 'songs' && (
            <PickStep min={LIMITS.picks} max={LIMITS.maxSongs} picked={draft.songs} onChange={(list) => change({ songs: list })} search={findSongs} suggest={songIdeas} placeholder="Busca una canción" suggestTitle="De tus bandas" makeCustom={customSong} />
          )}
        </motion.div>
      </AnimatePresence>

      <div className={s.dock}>
        <Button type="submit" busy={busy} disabled={!ready}>{nextLabel()}</Button>
      </div>
    </form>
  );
}
