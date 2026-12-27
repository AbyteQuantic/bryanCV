import { runQuery } from '@library/roulette/apple';
import { drawRandom, fitText } from '@library/roulette/random';
import genres from '@data/roulette-genres.json';

const plain = (text) => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const catalog = genres.map((genre) => ({ ...genre, key: plain(genre.name) }));

async function askMusic(type, value, signal) {
  try {
    const response = await fetch(`/api/roulette/music?${new URLSearchParams({ type, q: value })}`, { signal });
    if (response.ok) return (await response.json()).results;
  } catch (error) {
    if (signal?.aborted) throw error;
  }
  return runQuery(type, value, { signal });
}

export const searchMusic = async (type, value, signal) => (await askMusic(type, value, signal)).map(fitText);

const toGenre = ({ id, name, parent }) => ({ id, name, hint: parent });

export async function searchGenres(term) {
  const key = plain(term.trim());
  return catalog
    .filter((genre) => genre.key.includes(key))
    .sort(
      (a, b) =>
        Number(b.key.startsWith(key)) - Number(a.key.startsWith(key)) || a.key.length - b.key.length
    )
    .slice(0, 10)
    .map(toGenre);
}

export const popularGenres = [
  'Vallenato', 'Reggaetón', 'Salsa', 'Música popular', 'Rock en español', 'Balada', 'Bachata', 'Merengue',
  'Ranchera', 'Cumbia', 'Pop', 'Rock', 'Champeta', 'Despecho',
].map((name) => toGenre(genres.find((genre) => genre.name === name)));

async function mix(type, ids, signal, max) {
  const settled = await Promise.allSettled(ids.map((id) => searchMusic(type, id, signal)));
  const lists = settled.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
  if (ids.length && !lists.length) throw new Error('No suggestions could be loaded');
  const longest = Math.max(0, ...lists.map((list) => list.length));
  const mixed = Array.from({ length: longest }, (_, i) => lists.flatMap((list) => list[i] ?? [])).flat();
  return [...new Map(mixed.map((item) => [item.id, item])).values()].slice(0, max);
}

export const suggestArtists = (picked, signal) =>
  mix('genreArtists', picked.map((g) => g.id).filter((id) => /^(\d+|co-[a-z-]+)$/.test(id)), signal, 15);

export const suggestSongs = (picked, signal) =>
  mix('artistSongs', picked.map((a) => a.id).filter((id) => /^\d+$/.test(id)), signal, 36);

const MAX_TERM = 60;
const plainName = (text) => plain(text).trim();

async function songsByName(artists, signal) {
  const byName = artists.filter((artist) => !/^\d+$/.test(artist.id));
  const settled = await Promise.allSettled(byName.map(({ name }) => searchMusic('song', name.slice(0, MAX_TERM), signal)));
  return settled.flatMap((result, i) =>
    result.status === 'fulfilled' ? result.value.filter((song) => plainName(song.artist).includes(plainName(byName[i].name))) : []
  );
}

const songsFromGenres = async (picked, signal) => suggestSongs(drawRandom(await suggestArtists(picked, signal), 4), signal);

export const randomSources = {
  genres: () => [async () => popularGenres],
  artists: ({ genres: picked }) => [
    (signal) => suggestArtists(picked, signal),
    (signal) => suggestArtists(drawRandom(popularGenres, 3), signal),
  ],
  songs: ({ artists, genres: picked }) => [
    (signal) => suggestSongs(artists, signal),
    (signal) => songsByName(artists, signal),
    (signal) => songsFromGenres(picked, signal),
    (signal) => songsFromGenres(drawRandom(popularGenres, 3), signal),
  ],
};
