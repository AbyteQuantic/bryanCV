import { createHmac, randomBytes } from 'node:crypto';
import { hashToken, KEY_PREFIX, matchesToken, newToken, redisOrFail } from './store.js';
import { matchIdOf, matchSummary, withoutPerson } from './records.js';

const SECRET_KEY = `${KEY_PREFIX}:secret`;
const MATCHES_KEY = `${KEY_PREFIX}:matches`;
const PERSON_KEY = (person) => `${KEY_PREFIX}:person:${person}`;
const CACHE_MS = 10_000;

const REPLACE_IF_SAME = `
local current = redis.call('HGET', KEYS[1], ARGV[1])
if not current or cjson.decode(current).v ~= tonumber(ARGV[2]) then return 0 end
redis.call('HSET', KEYS[1], ARGV[1], ARGV[3])
return 1`;

const SAVE_IF_NEWER = `
local current = redis.call('HGET', KEYS[1], ARGV[1])
if current and cjson.decode(current).v >= tonumber(ARGV[2]) then return 0 end
redis.call('HSET', KEYS[1], ARGV[1], ARGV[3])
return 1`;

let secret = null;
let matchesCache = null;

async function readSecret() {
  if (secret) return secret;
  const redis = redisOrFail();
  await redis.set(SECRET_KEY, `s-${randomBytes(32).toString('hex')}`, { nx: true });
  secret = `${process.env.ROULETTE_PHONE_SECRET ?? ''}${await redis.get(SECRET_KEY)}`;
  return secret;
}

export async function personFor(phone) {
  return createHmac('sha256', await readSecret()).update(phone).digest('hex').slice(0, 32);
}

export async function readProfile(person, key) {
  const saved = await redisOrFail().get(PERSON_KEY(person));
  if (!saved) return { isKnown: false, profile: null };
  const { keyHash, ...profile } = saved;
  return { isKnown: true, profile: matchesToken(key, keyHash) ? profile : null };
}

export async function saveProfile({ person, name, avatar, genres, artists, songs }, key) {
  const profile = { name, avatar, genres, artists, songs };
  const newKey = newToken();
  const redis = redisOrFail();
  const isNew = await redis.set(PERSON_KEY(person), { ...profile, keyHash: hashToken(newKey) }, { nx: true });
  if (isNew) return newKey;
  const saved = await redis.get(PERSON_KEY(person));
  if (saved && matchesToken(key, saved.keyHash)) {
    await redis.set(PERSON_KEY(person), { ...profile, keyHash: saved.keyHash });
  }
  return null;
}

export async function saveMatch(room) {
  const summary = matchSummary(room);
  await redisOrFail().eval(SAVE_IF_NEWER, [MATCHES_KEY], [matchIdOf(room), room.v, JSON.stringify(summary)]);
  matchesCache = null;
}

export async function readMatches() {
  if (matchesCache && Date.now() - matchesCache.at < CACHE_MS) return matchesCache.matches;
  const matches = Object.values((await redisOrFail().hgetall(MATCHES_KEY)) ?? {});
  matchesCache = { at: Date.now(), matches };
  return matches;
}

export async function forgetPerson(person) {
  const redis = redisOrFail();
  const all = (await redis.hgetall(MATCHES_KEY)) ?? {};
  await Promise.all(
    Object.entries(all)
      .filter(([, match]) => match.players.some((row) => row.person === person))
      .map(([id, match]) =>
        redis.eval(REPLACE_IF_SAME, [MATCHES_KEY], [id, match.v, JSON.stringify(withoutPerson(match, person))])
      )
  );
  await redis.del(PERSON_KEY(person));
  matchesCache = null;
}
