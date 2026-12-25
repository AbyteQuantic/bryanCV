import { findArtistPhoto, findGenreCover } from '@library/roulette/photos';

const TIMEOUT_MS = 6000;
const MONTH = 30 * 24 * 60 * 60;
const DAY = 24 * 60 * 60;
const HOUR = 60 * 60;
const MAX_NAME = 80;

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  const artist = String(req.query.artist || '').trim();
  const genre = String(req.query.genre || '');
  const isArtist = artist.length > 0 && artist.length <= MAX_NAME;
  if (Object.keys(req.query).length !== 1) return res.status(400).end();
  if (!isArtist && !/^(?:\d{1,15}|co-[a-z-]{2,30})$/.test(genre)) return res.status(400).end();

  try {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    const url = isArtist ? await findArtistPhoto(artist, { signal }) : await findGenreCover(genre, { signal });
    res.setHeader('Cache-Control', url ? `public, max-age=${DAY}, s-maxage=${MONTH}` : `public, max-age=${HOUR}, s-maxage=${DAY}`);
    return url ? res.redirect(302, url) : res.status(404).end();
  } catch (error) {
    console.error('[roulette] photo lookup failed', error);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).end();
  }
}
