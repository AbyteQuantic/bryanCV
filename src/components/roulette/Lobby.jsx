import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Copy, Pencil, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { songLedger } from '@library/roulette/game';
import { ArtistPhoto, SongLine } from './art';
import { RegisterPhone } from './PhoneField';
import { Button } from './ui';
import { copyText, whatsappUrl } from './share';
import s from './roulette.module.scss';

function RoomQr({ room, link }) {
  const card = useRef(null);
  useEffect(() => card.current.scrollIntoView({ block: 'nearest' }), []);
  return (
    <figure ref={card} className={s.qr}>
      <QRCodeSVG value={link} size={280} marginSize={4} level="M" title={`Código QR para entrar a ${room.name}`} />
      <figcaption>
        <strong>{room.code}</strong>
        Escanéalo con la cámara. Después pide la palabra de la reunión.
      </figcaption>
    </figure>
  );
}

export function ShareButtons({ room, links, notify }) {
  const [showsQr, setShowsQr] = useState(false);
  const copy = async () => {
    const link = links().join;
    notify((await copyText(link)) ? 'Link copiado' : `Copia este link: ${link}`);
  };
  return (
    <div className={s.shareBox}>
      <div className={s.share}>
        <a className={`${s.button} ${s.whatsapp}`} href={whatsappUrl(room, links().join)} target="_blank" rel="noopener noreferrer">
          <i className="fab fa-whatsapp" aria-hidden="true" /> Invitar por WhatsApp
        </a>
        <button type="button" className={s.iconButton} onClick={copy} aria-label="Copiar el link">
          <Copy />
        </button>
        <button type="button" className={s.iconButton} aria-expanded={showsQr} aria-label="Mostrar el código QR" onClick={() => setShowsQr(!showsQr)}>
          <QrCode />
        </button>
      </div>
      {showsQr && <RoomQr room={room} link={links().join} />}
    </div>
  );
}

const SONGS_SHOWN = 5;

const SONG_NOTES = { mine: 'Ya la cantaste', spent: 'Ya la cantaron dos personas' };

export function useSongNotes(room) {
  const myId = room.me?.id ?? null;
  return useMemo(() => {
    const { statusOf } = songLedger(room.history, myId);
    return (song) => SONG_NOTES[statusOf(song)] ?? null;
  }, [room.history, myId]);
}

function SongList({ songs, noteFor }) {
  const [isOpen, setIsOpen] = useState(false);
  const isLong = songs.length > SONGS_SHOWN + 1;
  return (
    <>
      <ul>
        {(isLong && !isOpen ? songs.slice(0, SONGS_SHOWN) : songs).map((song) => (
          <li key={song.id} data-sung={Boolean(noteFor(song)) || undefined}>
            <SongLine song={song} note={noteFor(song)} />
          </li>
        ))}
      </ul>
      {isLong && (
        <button type="button" className={s.more} aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
          {isOpen ? 'Ver menos' : `Ver las ${songs.length}`}
        </button>
      )}
    </>
  );
}

export function MySongs({ room, onEdit }) {
  const noteFor = useSongNotes(room);
  const { songs } = room.me;
  const isPlaying = room.phase !== 'lobby';
  const left = songs.filter((song) => !noteFor(song)).length;
  return (
    <section className={s.mine}>
      <header>
        <h2>Tus {songs.length} canciones</h2>
        <button type="button" onClick={onEdit}>
          <Pencil size={16} /> Cambiar
        </button>
      </header>
      {isPlaying && (
        <p className={s.hint}>
          {left ? `Te ${left === 1 ? 'queda 1' : `quedan ${left}`} de las tuyas por cantar.` : 'Ya no te queda ninguna de las tuyas. Agrega más o te saldrá una de los demás.'}
        </p>
      )}
      <SongList songs={songs} noteFor={noteFor} />
    </section>
  );
}

function Seat({ player }) {
  return (
    <>
      <span className={s.avatar} aria-hidden="true">{player.avatar}</span>
      <strong>{player.name}</strong>
      <span className={s.bands} role="img" aria-label={`Bandas: ${player.artists.join(', ')}`}>
        {player.artists.map((name, i) => <ArtistPhoto key={`${i}-${name}`} name={name} size={30} />)}
      </span>
    </>
  );
}

export default function Lobby({ room, act, links, notify, onJoin }) {
  const empty = Math.max(0, room.capacity - room.players.length);
  const full = empty === 0;

  return (
    <div className={s.lobby}>
      <h1>{room.name}</h1>
      <p>
        Código <strong className={s.code}>{room.code}</strong>
      </p>

      <ShareButtons room={room} links={links} notify={notify} />
      {room.isAdmin && (
        <p className={s.wordNote}>
          Palabra para entrar: <strong>{room.word || 'define una en las opciones'}</strong>
        </p>
      )}

      {!room.me && !full && <Button variant="accent" onClick={onJoin}>Inscribirme a cantar</Button>}
      {!room.me && full && <p className={s.note}>La sala está llena. Puedes mirar la partida desde aquí.</p>}

      <h2>
        {room.players.length} de {room.capacity} inscritos
      </h2>
      <ul className={s.seats}>
        <AnimatePresence>
          {room.players.map((player) => (
            <motion.li key={player.id} layout initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} transition={{ type: 'spring', damping: 14, stiffness: 260 }}>
              {player.id === room.me?.id ? (
                <button type="button" onClick={onJoin} aria-label={`${player.name}: cambiar mis selecciones`}>
                  <Seat player={player} />
                  <span className={s.editBadge} aria-hidden="true">
                    <Pencil size={14} />
                  </span>
                </button>
              ) : (
                <Seat player={player} />
              )}
            </motion.li>
          ))}
        </AnimatePresence>
        {Array.from({ length: Math.min(empty, 12) }, (_, i) => (
          <li key={`empty-${i}`} className={s.emptySeat} aria-hidden="true">
            <span className={s.avatar} />
          </li>
        ))}
      </ul>

      {room.me && !room.me.isRegistered && <RegisterPhone act={act} notify={notify} />}

      {room.me && <MySongs room={room} onEdit={onJoin} />}
      {!room.isAdmin && <p className={s.note}>Quien organiza da la salida. No cierres esta página.</p>}
    </div>
  );
}
