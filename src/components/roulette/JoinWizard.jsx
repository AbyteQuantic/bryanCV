import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import { LIMITS } from '@library/roulette/game';
import { fillAtRandom, luckyIn, pickByHand } from '@library/roulette/random';
import { AVATARS } from '@library/roulette/validation';
import { Backdrop } from './art';
import { useSongNotes } from './Lobby';
import PickStep from './PickStep';
import { PhoneField } from './PhoneField';
import RandomPicks from './RandomPicks';
import { Button } from './ui';
import { readPhone, savePhone } from './useRoom';
import { popularGenres, searchGenres, searchMusic, suggestArtists, suggestSongs } from './music';
import s from './roulette.module.scss';

const NO_LUCK = { lucky: { genres: [], artists: [], songs: [] }, plan: null };
const EMPTY = { phone: '', name: '', avatar: AVATARS[0], genres: [], artists: [], songs: [], ...NO_LUCK };
const STEPS = ['phone', 'name', 'genres', 'artists', 'songs'];
const FIRST_PICK = STEPS.indexOf('genres');
const SONGS = STEPS.indexOf('songs');

const findArtists = (term, signal) => searchMusic('artist', term, signal);
const findSongs = (term, signal) => searchMusic('song', term, signal);
const suggestGenres = async () => popularGenres;
const customArtist = (id, name) => ({ id, name });
const customSong = (id, title) => ({ id, title, artist: '', art: null });

const firstUnfinished = (draft) => {
  if (!draft.phone.trim()) return 0;
  if (!draft.name.trim()) return 1;
  const index = STEPS.findIndex((id, i) => i >= FIRST_PICK && draft[id].length < LIMITS.picks);
  return index === -1 ? STEPS.length - 1 : index;
};

const forServer = ({ phone, name, avatar, genres, artists, songs }) => ({ phone, name, avatar, genres, artists, songs });

const songSummary = (draft) => {
  const lucky = luckyIn(draft, 'songs').length;
  if (!lucky) return '';
  const own = draft.songs.length - lucky;
  const left = Math.min(LIMITS.maxSongs - draft.songs.length, (draft.plan?.own ?? 0) - own);
  const counts = own ? `${lucky} al azar y ${own} ${own === 1 ? 'tuya' : 'tuyas'}` : `${lucky} al azar`;
  if (left <= 0) return counts;
  return `${counts}. Puedes escoger ${left} más`;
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

export default function JoinWizard({ room, act, notify, notice, onDone, onCancel }) {
  const editing = room.me;
  const [firstStep] = useState(() => {
    if (!editing) return 0;
    return room.phase === 'lobby' ? FIRST_PICK : SONGS;
  });
  const noteFor = useSongNotes(room);
  const [draft, setDraft] = useState(() => (editing ? { ...EMPTY, ...editing } : EMPTY));
  const latest = useRef(draft);
  const [step, setStep] = useState(firstStep);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const saved = !editing && readDraft(room.code);
    if (editing) return;
    const restored = { ...EMPTY, ...saved, phone: saved?.phone || readPhone() };
    latest.current = restored;
    setDraft(restored);
    const isComplete = STEPS.slice(FIRST_PICK).every((id) => restored[id].length >= LIMITS.picks);
    setStep(saved?.phone && !isComplete ? firstUnfinished(restored) : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const change = (patch) => {
    const next = { ...latest.current, ...(typeof patch === 'function' ? patch(latest.current) : patch) };
    latest.current = next;
    setDraft(next);
    saveDraft(room.code, next);
  };

  const pickFor = (kind, list) => change((now) => pickByHand(now, kind, list));
  const randomFor = (kind, max = LIMITS.picks) => (
    <RandomPicks
      kind={kind}
      draft={draft}
      max={max}
      isUsable={kind === 'songs' ? (song) => !noteFor(song) : undefined}
      onFill={(pool, { plan, ...options }) => change((now) => ({ ...fillAtRandom(now, kind, pool, { ...options, max }), ...(plan && { plan }) }))}
    />
  );

  const { genres, artists } = draft;
  const artistIdeas = useCallback((signal) => suggestArtists(genres, signal), [genres]);
  const songIdeas = useCallback((signal) => suggestSongs(artists, signal), [artists]);

  const current = STEPS[step];
  const isText = current === 'phone' || current === 'name';
  const ready = isText ? draft[current].trim().length >= (current === 'phone' ? 8 : 1) : draft[current].length >= LIMITS.picks;
  const isLast = step === STEPS.length - 1;

  const recognize = async () => {
    setBusy(true);
    const answer = await act('recognize', { phone: draft.phone });
    setBusy(false);
    if (!answer) return;
    savePhone(draft.phone);
    if (answer.playerToken) {
      notify(`Hola otra vez, ${answer.room.me.name}. Este es tu lugar`);
      onDone();
      return;
    }
    if (!answer.profile) {
      if (answer.isKnown) notify('Ese celular ya tiene récord. Escoge tu nombre y tus canciones otra vez');
      change({});
      setStep(draft.name.trim() ? firstUnfinished(draft) : 1);
      return;
    }
    const known = { ...draft, ...NO_LUCK, ...answer.profile };
    change(known);
    setStep(firstUnfinished(known));
    notify(`Hola otra vez, ${answer.profile.name}. Revisa tus canciones`);
  };

  const next = async (event) => {
    event.preventDefault();
    if (!ready) return;
    if (current === 'phone') {
      await recognize();
      return;
    }
    if (!isLast) {
      setStep(step + 1);
      window.scrollTo({ top: 0 });
      return;
    }
    setBusy(true);
    const done = await act(editing ? 'updatePicks' : 'join', forServer(draft));
    setBusy(false);
    if (done) onDone();
  };

  const titles = {
    phone: ['Tu celular', 'Si ya jugaste, traemos tu nombre y tus canciones.'],
    name: ['¿Quién canta?', `Te estás inscribiendo en ${room.name}.`],
    genres: ['Tus 3 géneros', 'Con ellos te sugerimos bandas.'],
    artists: ['Tus 3 bandas o cantantes', 'Con ellos te sugerimos canciones.'],
    songs: [
      'Tus canciones',
      `Escoge de ${LIMITS.picks} a ${LIMITS.maxSongs}. ${firstStep === SONGS ? 'Las que ya cantaste no te vuelven a salir.' : 'Estas entran a la ruleta.'}`,
    ],
  };

  const left = LIMITS.picks - (draft[current]?.length ?? 0);
  const nextLabel = () => {
    if (busy) return 'Guardando';
    if (!isText && left > 0) return left === 1 ? 'Falta 1' : `Faltan ${left}`;
    if (!isLast) return 'Seguir';
    return `${editing ? 'Guardar cambios' : 'Entrar a la fiesta'} (${draft.songs.length})`;
  };

  return (
    <form className={s.wizard} onSubmit={next}>
      <Backdrop art={current === 'songs' ? draft.songs.at(-1)?.art : null} />
      <header className={s.wizardTop}>
        <button
          type="button"
          className={s.iconButton}
          aria-label="Volver"
          onClick={() => (step === firstStep ? onCancel() : setStep(step - 1))}
        >
          <ArrowLeft />
        </button>
        {firstStep !== SONGS && (
          <div className={s.progress} role="progressbar" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1} aria-label="Avance de la inscripción">
            {STEPS.map((id, i) => (
              <span key={id} data-on={i <= step || undefined} />
            ))}
          </div>
        )}
      </header>
      {notice && <p className={s.notice} role="status">{notice}</p>}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={current} initial={{ x: 36, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -36, opacity: 0 }} transition={{ duration: 0.2 }}>
          <h1>{titles[current][0]}</h1>
          <p>{titles[current][1]}</p>

          {current === 'phone' && <PhoneField value={draft.phone} onChange={(phone) => change({ phone })} />}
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
            <PickStep kind="genres" min={LIMITS.picks} picked={draft.genres} onChange={(list) => pickFor('genres', list)} search={searchGenres} suggest={suggestGenres} placeholder="Busca un género" suggestTitle="Los que más suenan">
              {randomFor('genres')}
            </PickStep>
          )}
          {current === 'artists' && (
            <PickStep kind="artists" min={LIMITS.picks} picked={draft.artists} onChange={(list) => pickFor('artists', list)} search={findArtists} suggest={artistIdeas} placeholder="Busca una banda o cantante" suggestTitle="Por tus géneros" makeCustom={customArtist}>
              {randomFor('artists')}
            </PickStep>
          )}
          {current === 'songs' && (
            <PickStep kind="songs" min={LIMITS.picks} max={LIMITS.maxSongs} picked={draft.songs} onChange={(list) => pickFor('songs', list)} search={findSongs} suggest={songIdeas} placeholder="Busca una canción" suggestTitle="De tus bandas" makeCustom={customSong} noteFor={noteFor} summary={songSummary(draft)}>
              {randomFor('songs', LIMITS.maxSongs)}
            </PickStep>
          )}
        </motion.div>
      </AnimatePresence>

      <div className={s.dock}>
        <Button type="submit" busy={busy} disabled={!ready}>{nextLabel()}</Button>
      </div>
    </form>
  );
}
