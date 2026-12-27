import { runQuery } from '@library/roulette/apple';
import { MAX_SEARCH } from '@library/roulette/validation';

const NAME_RULE = new RegExp(`^.{2,${MAX_SEARCH}}$`, 'u');
const VALUE_RULES = {
  artist: NAME_RULE,
  song: NAME_RULE,
  artistSongs: /^\d{1,15}$/,
  genreArtists: /^(?:\d{1,15}|co-[a-z-]{2,30})$/,
};
const TIMEOUT_MS = 6000;

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Método no permitido' });

  const type = String(req.query.type || '');
  const value = String(req.query.q || '').trim();
  if (!Object.hasOwn(VALUE_RULES, type) || !VALUE_RULES[type].test(value)) {
    return res.status(400).json({ error: 'Búsqueda no válida' });
  }

  try {
    const results = await runQuery(type, value, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).json({ results });
  } catch (error) {
    console.error('[roulette] music search failed', type, error);
    return res.status(502).json({ error: 'El buscador de música no respondió' });
  }
}
