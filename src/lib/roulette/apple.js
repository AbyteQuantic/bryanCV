const BASE = 'https://itunes.apple.com';
const COUNTRY = 'CO';
const LOCAL_GENRE_PREFIX = 'co-';

const unique = (items, keyOf) => {
  const seen = new Set();
  return items.filter((item) => {
    const key = keyOf(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const normalize = (text) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();

const toSong = (row) => ({
  id: String(row.trackId),
  title: row.trackName,
  artist: row.artistName,
  art: (row.artworkUrl100 || '').replace('100x100', '300x300') || null,
});

const toSongs = (rows) =>
  unique(
    rows.filter((row) => row.wrapperType === 'track' && row.kind === 'song').map(toSong),
    (song) => normalize(`${song.title}|${song.artist}`)
  );

const searchUrl = (params) =>
  `${BASE}/search?${new URLSearchParams({ country: COUNTRY, media: 'music', ...params })}`;

const artistIdFromLink = (link) => link?.match(/\/(\d+)(?:\?|$)/)?.[1];

export function buildQuery(type, value) {
  switch (type) {
    case 'artist':
      return {
        url: searchUrl({ term: value, entity: 'musicArtist', limit: '15' }),
        parse: (data) =>
          unique(
            data.results.map((row) => ({
              id: String(row.artistId),
              name: row.artistName,
              hint: row.primaryGenreName || null,
            })),
            (artist) => normalize(artist.name)
          ).slice(0, 8),
      };

    case 'song':
      return {
        url: searchUrl({ term: value, entity: 'song', limit: '20' }),
        parse: (data) => toSongs(data.results).slice(0, 10),
      };

    case 'artistSongs':
      return {
        url: `${BASE}/lookup?${new URLSearchParams({ id: value, entity: 'song', country: COUNTRY, limit: '20' })}`,
        parse: (data) => toSongs(data.results).slice(0, 12),
      };

    case 'genreArtists':
      if (value.startsWith(LOCAL_GENRE_PREFIX)) {
        const term = value.slice(LOCAL_GENRE_PREFIX.length).replace(/-/g, ' ');
        return {
          url: searchUrl({ term, entity: 'song', attribute: 'genreIndex', limit: '40' }),
          parse: (data) =>
            unique(
              data.results.map((row) => ({
                id: String(row.artistId),
                name: row.artistName,
                hint: row.primaryGenreName || null,
              })),
              (artist) => artist.id
            ).slice(0, 8),
        };
      }
      return {
        url: `${BASE}/${COUNTRY.toLowerCase()}/rss/topsongs/genre=${encodeURIComponent(value)}/limit=30/json`,
        parse: (data) =>
          unique(
            [data.feed?.entry || []].flat().flatMap((entry) => {
              const id = artistIdFromLink(entry['im:artist']?.attributes?.href);
              return id ? [{ id, name: entry['im:artist'].label, hint: null }] : [];
            }),
            (artist) => artist.id
          ).slice(0, 8),
      };

    case 'genreCover':
      if (value.startsWith(LOCAL_GENRE_PREFIX)) {
        const term = value.slice(LOCAL_GENRE_PREFIX.length).replace(/-/g, ' ');
        return {
          url: searchUrl({ term, entity: 'song', attribute: 'genreIndex', limit: '3' }),
          parse: (data) => toSongs(data.results).flatMap((song) => song.art ?? []),
        };
      }
      return {
        url: `${BASE}/${COUNTRY.toLowerCase()}/rss/topsongs/genre=${encodeURIComponent(value)}/limit=3/json`,
        parse: (data) =>
          [data.feed?.entry || []].flat().flatMap((entry) => entry['im:image']?.at(-1)?.label ?? []),
      };

    default:
      return null;
  }
}

export async function runQuery(type, value, { signal } = {}) {
  const query = buildQuery(type, value);
  if (!query) throw new Error(`Unknown music query: ${type}`);

  const response = await fetch(query.url, { signal });
  if (!response.ok) throw new Error(`Apple search answered ${response.status}`);
  return query.parse(await response.json());
}
