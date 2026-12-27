import { LIMITS, songKey } from './game.js';
import { TEXT_LIMITS } from './validation.js';

const DEFAULT_LUCKY = 5;
const SOURCE_MS = 12_000;

const mainTitle = (title) => title.replace(/\s+[([].*$/, '').replace(/\s+-\s.*$/, '');
const mainArtist = (artist = '') => artist.split(/\s*(?:&|,|\bfeat\.?\s|\sx\s)\s*/i)[0];
const titleKey = (item) => songKey({ title: item.title === undefined ? item.name : mainTitle(item.title) });
const keyOf = (item) => `${titleKey(item)}${songKey({ artist: mainArtist(item.artist) })}`;
const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const shuffle = (list, random) =>
  list
    .map((item) => ({ item, order: random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ item }) => item);

export function drawRandom(pool, count, { kept = [], avoid = [], random = Math.random } = {}) {
  const takenIds = new Set(kept.map((item) => item.id));
  const takenKeys = new Set(kept.map(keyOf));
  const bareTitles = new Set(kept.filter((item) => !item.artist).map(titleKey));
  const avoided = new Set(avoid.map(keyOf));
  const byId = new Map(pool.map((item) => [item.id, item]));
  const unique = [...new Map([...byId.values()].map((item) => [keyOf(item), item])).values()];
  const isTaken = (item) => takenIds.has(item.id) || takenKeys.has(keyOf(item)) || bareTitles.has(titleKey(item));
  const available = shuffle(unique.filter((item) => !isTaken(item)), random);
  const isAvoided = (item) => avoided.has(keyOf(item));
  return [...available.filter((item) => !isAvoided(item)), ...available.filter(isAvoided)].slice(0, count);
}

export const luckyIn = (draft, kind) => draft[kind].filter((item) => draft.lucky[kind].includes(item.id));

export function pickByHand(draft, kind, list) {
  const ids = new Set(list.map((item) => item.id));
  return { [kind]: list, lucky: { ...draft.lucky, [kind]: draft.lucky[kind].filter((id) => ids.has(id)) } };
}

export function fillAtRandom(draft, kind, pool, { count, max, replace = false, random = Math.random }) {
  const lucky = luckyIn(draft, kind);
  const kept = replace ? draft[kind].filter((item) => !lucky.includes(item)) : draft[kind];
  const source = replace ? [...pool, ...lucky] : pool;
  const drawn = drawRandom(source, Math.min(count, max - kept.length), { kept, avoid: lucky, random });
  const luckyIds = [...(replace ? [] : lucky), ...drawn].map((item) => item.id);
  return { [kind]: [...kept, ...drawn], lucky: { ...draft.lucky, [kind]: luckyIds } };
}

export const planLimits = ({ lucky, own }, mine) => ({
  lucky: { min: Math.max(1, LIMITS.picks - own), max: LIMITS.maxSongs - own },
  own: { min: Math.max(mine, LIMITS.picks - lucky), max: LIMITS.maxSongs - lucky },
});

export function startingPlan(mine, saved = null) {
  const own = clamp(saved?.own ?? LIMITS.picks, mine, LIMITS.maxSongs - 1);
  const { min, max } = planLimits({ lucky: 0, own }, mine).lucky;
  return { own, lucky: clamp(saved?.lucky ?? DEFAULT_LUCKY, min, max) };
}

function withLimit(promise, ms) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('The search took too long')), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

export function joinSettled(settled) {
  const failed = settled.filter((result) => result.status === 'rejected');
  if (failed.length && failed.length === settled.length) throw failed[0].reason;
  return settled.map((result) => (result.status === 'fulfilled' ? result.value : []));
}

export async function gatherPool(sources, isEnough, signal, sourceMs = SOURCE_MS) {
  let items = [];
  let failure = null;
  for (const source of sources) {
    signal?.throwIfAborted();
    try {
      items = [...items, ...(await withLimit(source(signal), sourceMs))];
    } catch (error) {
      failure = error;
    }
    signal?.throwIfAborted();
    if (isEnough(items)) break;
  }
  if (!items.length && failure) throw failure;
  return { items, hasFailed: Boolean(failure) };
}

const cut = (text, max) => (text.length > max ? text.slice(0, max).replace(/[\uD800-\uDBFF]$/, '').trim() : text);

export const fitText = (item) => ({
  ...item,
  ...Object.fromEntries(
    Object.entries(TEXT_LIMITS)
      .filter(([field]) => typeof item[field] === 'string')
      .map(([field, max]) => [field, cut(item[field], max)])
  ),
});
