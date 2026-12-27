import { LIMITS, songKey } from './game.js';
import { TEXT_LIMITS } from './validation.js';

const DEFAULT_LUCKY = 5;

const keyOf = (item) => songKey({ title: item.title ?? item.name, artist: item.artist });
const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const shuffle = (list, random) =>
  list
    .map((item) => ({ item, order: random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ item }) => item);

export function drawRandom(pool, count, { kept = [], avoid = [], random = Math.random } = {}) {
  const takenIds = new Set(kept.map((item) => item.id));
  const takenKeys = new Set(kept.map(keyOf));
  const avoided = new Set(avoid.map(keyOf));
  const byId = new Map(pool.map((item) => [item.id, item]));
  const unique = [...new Map([...byId.values()].map((item) => [keyOf(item), item])).values()];
  const available = shuffle(unique.filter((item) => !takenIds.has(item.id) && !takenKeys.has(keyOf(item))), random);
  const isAvoided = (item) => avoided.has(keyOf(item));
  return [...available.filter((item) => !isAvoided(item)), ...available.filter(isAvoided)].slice(0, count);
}

export const luckyIn = (draft, kind) => draft[kind].filter((item) => draft.lucky[kind].includes(item.id));

export function fillAtRandom(draft, kind, pool, { count, max, replace = false, random = Math.random }) {
  const lucky = luckyIn(draft, kind);
  const kept = replace ? draft[kind].filter((item) => !lucky.includes(item)) : draft[kind];
  const drawn = drawRandom(pool, Math.min(count, max - kept.length), { kept, avoid: lucky, random });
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

export async function gatherPool(sources, isEnough, signal) {
  let pool = [];
  let failure = null;
  for (const source of sources) {
    signal?.throwIfAborted();
    try {
      pool = [...pool, ...(await source(signal))];
    } catch (error) {
      failure = error;
    }
    signal?.throwIfAborted();
    if (isEnough(pool)) return pool;
  }
  if (!pool.length && failure) throw failure;
  return pool;
}

const cut = (text, max) => (text.length > max ? text.slice(0, max).trim() : text);

export const fitText = (item) => ({
  ...item,
  ...Object.fromEntries(
    Object.entries(TEXT_LIMITS)
      .filter(([field]) => typeof item[field] === 'string')
      .map(([field, max]) => [field, cut(item[field], max)])
  ),
});
