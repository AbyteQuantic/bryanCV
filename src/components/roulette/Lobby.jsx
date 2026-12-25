import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Copy, Pencil } from 'lucide-react';
import { ArtistPhoto, SongLine } from './art';
import { RegisterPhone } from './PhoneField';
import { Button } from './ui';
import { copyText, whatsappUrl } from './share';
import s from './roulette.module.scss';

export function ShareButtons({ room, links, notify }) {
  const copy = async () => {
    const link = links().join;
    notify((await copyText(link)) ? 'Link copiado' : `Copia este link: ${link}`);
  };
  return (
    <div className={s.share}>
      <a className={`${s.button} ${s.whatsapp}`} href={whatsappUrl(room, links().join)} target="_blank" rel="noopener noreferrer">
        <i className="fab fa-whatsapp" aria-hidden="true" /> Invitar por WhatsApp
      </a>
      <button type="button" className={s.iconButton} onClick={copy} aria-label="Copiar el link">
        <Copy />
      </button>
    </div>
  );
}

const SONGS_SHOWN = 5;

function MySongs({ songs }) {
  const [isOpen, setIsOpen] = useState(false);
  const isLong = songs.length > SONGS_SHOWN + 1;
  return (
    <>
      <ul>
        {(isLong && !isOpen ? songs.slice(0, SONGS_SHOWN) : songs).map((song) => (
          <li key={song.id}>
            <SongLine song={song} />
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

      {room.me && (
        <section className={s.mine}>
          <header>
            <h2>Tus {room.me.songs.length} canciones</h2>
            <button type="button" onClick={onJoin}>
              <Pencil size={16} /> Cambiar
            </button>
          </header>
          <MySongs songs={room.me.songs} />
        </section>
      )}
      {!room.isAdmin && <p className={s.note}>Quien organiza da la salida. No cierres esta página.</p>}
    </div>
  );
}
