import { GameError, LIMITS, MODES } from './game.js';

export const AVATARS = ['🎤', '🦜', '🔥', '🐯', '🌵', '👑', '🦄', '🍍', '🎸', '🐙', '⚡', '🪩', '🦩', '🍹', '😎', '🎺'];

export const MAX_SEARCH = 60;
export const TEXT_LIMITS = { name: 80, title: 140, artist: 140 };

export const ART_HOST = /^https:\/\/[a-z0-9-]+\.mzstatic\.com\/[\w./%~-]+$/;

const bad = (message) => {
  throw new GameError(message, 400);
};

export function cleanText(value, { label, min = 1, max }) {
  const text = typeof value === 'string' ? value.replace(/[\p{Cc}\p{Cs}\s]+/gu, ' ').trim() : '';
  if (text.length < min || text.length > max) bad(`${label}: entre ${min} y ${max} caracteres`);
  return text;
}

export function cleanCapacity(value) {
  if (!Number.isInteger(value) || value < LIMITS.minPlayers || value > LIMITS.maxPlayers) {
    bad(`El cupo va de ${LIMITS.minPlayers} a ${LIMITS.maxPlayers} personas`);
  }
  return value;
}

export function cleanPhone(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  const digits = text.replace(/\D/g, '').replace(/^00/, '');
  if (/^3\d{9}$/.test(digits)) return `57${digits}`;
  if (/^573\d{9}$/.test(digits)) return digits;
  const isInternational = /^(\+|00)/.test(text) && digits.length >= 8 && digits.length <= 15;
  return isInternational ? digits : bad('Escribe tu celular de 10 dígitos. Si es de otro país, empieza con +');
}

export const plainWord = (value) =>
  typeof value === 'string'
    ? value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '').toLowerCase()
    : '';

export function cleanWord(value) {
  const word = plainWord(value);
  if (!/^[a-z0-9]{3,20}$/.test(word)) bad('La palabra lleva de 3 a 20 letras o números');
  return word;
}

export function cleanSettings({ capacity, mode, word } = {}) {
  if (mode !== undefined && (typeof mode !== 'string' || !Object.hasOwn(MODES, mode))) bad('Modo no válido');
  return { capacity: capacity === undefined ? undefined : cleanCapacity(capacity), mode, word: word === undefined ? undefined : cleanWord(word) };
}

export function cleanStars(value) {
  if (!Number.isInteger(value) || value < 1 || value > 5) bad('La calificación va de 1 a 5 estrellas');
  return value;
}

function cleanList(list, label, cleanItem, max = LIMITS.picks) {
  const min = LIMITS.picks;
  if (!Array.isArray(list) || list.length < min || list.length > max) {
    bad(max === min ? `Escoge ${min} ${label}` : `Escoge de ${min} a ${max} ${label}`);
  }
  const items = list.map(cleanItem);
  if (new Set(items.map((item) => item.id)).size !== items.length) bad(`Hay ${label} repetidas o repetidos`);
  return items;
}

const cleanId = (value) => cleanText(value, { label: 'Identificador', max: 90 });
const cleanNamed = (label) => (item) => ({
  id: cleanId(item?.id),
  name: cleanText(item?.name, { label, max: TEXT_LIMITS.name }),
});

const cleanSong = (item) => ({
  id: cleanId(item?.id),
  title: cleanText(item?.title, { label: 'Canción', max: TEXT_LIMITS.title }),
  artist: item?.artist ? cleanText(item.artist, { label: 'Artista', max: TEXT_LIMITS.artist }) : '',
  art: typeof item?.art === 'string' && item.art.length < 400 && ART_HOST.test(item.art) ? item.art : null,
});

export const cleanPicks = (payload = {}) => ({
  genres: cleanList(payload.genres, 'géneros', cleanNamed('Género')),
  artists: cleanList(payload.artists, 'bandas o artistas', cleanNamed('Banda')),
  songs: cleanList(payload.songs, 'canciones', cleanSong, LIMITS.maxSongs),
});

export const cleanProfile = (payload = {}) => ({
  name: cleanText(payload.name, { label: 'Nombre', max: 18 }),
  avatar: AVATARS.includes(payload.avatar) ? payload.avatar : AVATARS[0],
});
