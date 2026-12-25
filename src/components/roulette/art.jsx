import { useEffect, useState } from 'react';
import s from './roulette.module.scss';

const TONES = ['#c92d00', '#1e3264', '#8d67ab', '#148a08', '#bc5900', '#e8115b', '#0b62c9', '#477d95', '#af2896', '#5f6368', '#a56752', '#006450'];

const MAX_NAME = 80;
const toneOf = (text) => TONES[[...text].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)) % 9973, 7) % TONES.length];

function Picture({ src, className, fallback, size }) {
  const [hasFailed, setHasFailed] = useState(false);
  useEffect(() => setHasFailed(false), [src]);
  if (!src || hasFailed) return fallback;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={className} src={src} alt="" width={size} height={size} loading="lazy" decoding="async" onError={() => setHasFailed(true)} />
  );
}

export function Cover({ song, size = 48, className = '' }) {
  return (
    <Picture
      src={song.art}
      size={size}
      className={`${s.cover} ${className}`}
      fallback={<span className={`${s.cover} ${s.vinyl} ${className}`} style={{ width: size, height: size }} aria-hidden="true" />}
    />
  );
}

export function ArtistPhoto({ name, size = 96, className = '' }) {
  return (
    <Picture
      src={name ? `/api/roulette/photo?${new URLSearchParams({ artist: name.slice(0, MAX_NAME).trim() })}` : null}
      size={size}
      className={`${s.photo} ${className}`}
      fallback={
        <span className={`${s.photo} ${className}`} style={{ background: toneOf(name || '?'), width: size, height: size }} aria-hidden="true">
          {(name || '?').charAt(0).toUpperCase()}
        </span>
      }
    />
  );
}

export function GenreTile({ genre, children }) {
  return (
    <span className={s.tile} style={{ background: toneOf(genre.name) }}>
      <strong>{genre.name}</strong>
      <Picture src={`/api/roulette/photo?${new URLSearchParams({ genre: genre.id })}`} size={72} className={s.tileArt} fallback={null} />
      {children}
    </span>
  );
}

export function SongLine({ song, size = 48, note = null, children }) {
  return (
    <>
      <Cover song={song} size={size} />
      <span className={s.resultText}>
        <strong>{song.title}</strong>
        {children ?? ((note || song.artist) && <small>{[note, song.artist].filter(Boolean).join('. ')}</small>)}
      </span>
    </>
  );
}

export function Backdrop({ art }) {
  return (
    <div className={s.glow} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {art && <img key={art} src={art.replace('300x300', '60x60')} alt="" />}
    </div>
  );
}
