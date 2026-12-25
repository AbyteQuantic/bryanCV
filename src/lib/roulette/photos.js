import { runQuery } from './apple.js';
import { ART_HOST } from './validation.js';

const DEEZER = 'https://api.deezer.com/search/artist';
const PHOTO_HOST = /^https:\/\/[a-z0-9.-]+\.dzcdn\.net\/images\/artist\/[0-9a-f]{32}\//;

const plain = (text) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const namesIn = (credit) => [credit, credit.split(/\s*(?:&|,|\bfeat\.?|\by\b|\bx\b)\s*/i)[0]].filter(Boolean);

export function pickPhoto(results, credit) {
  const wanted = namesIn(credit).map(plain);
  const withPhoto = results.filter((artist) => PHOTO_HOST.test(artist.picture_medium ?? ''));
  const match = withPhoto.find((artist) => wanted.includes(plain(artist.name)));
  return match?.picture_medium ?? null;
}

export function artistsIn(body) {
  if (body.error || !Array.isArray(body.data)) {
    throw new Error(`Deezer search failed: ${body.error?.type ?? 'unexpected answer'}`);
  }
  return body.data;
}

export async function findArtistPhoto(credit, { signal } = {}) {
  for (const name of new Set(namesIn(credit))) {
    const response = await fetch(`${DEEZER}?${new URLSearchParams({ q: name, limit: '5' })}`, { signal });
    if (!response.ok) throw new Error(`Deezer answered ${response.status}`);
    const photo = pickPhoto(artistsIn(await response.json()), credit);
    if (photo) return photo;
  }
  return null;
}

export async function findGenreCover(genreId, { signal } = {}) {
  const covers = await runQuery('genreCover', genreId, { signal });
  return covers.find((cover) => ART_HOST.test(cover)) ?? null;
}
