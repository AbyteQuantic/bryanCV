import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { getRedis } from '@library/redis';
import { GameError } from './game.js';

export const KEY_PREFIX = process.env.ROULETTE_KEY_PREFIX || 'roulette';
const KEY = (code) => `${KEY_PREFIX}:room:${code}`;
const TTL_SECONDS = 7 * 24 * 60 * 60;
const CACHE_MS = 400;
const MISSING_MS = 5000;
const CACHE_ENTRIES = 200;
const MAX_ATTEMPTS = 20;
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
const ROOMS_PER_HOUR = 20;
const MISSES_PER_TEN_MINUTES = 40;
const PHONES_PER_TEN_MINUTES = 80;

const COMPARE_AND_SET = `
local current = redis.call('GET', KEYS[1])
if not current then return -1 end
if cjson.decode(current).v ~= tonumber(ARGV[1]) then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
return 1`;

export const isRoomCode = (code) => new RegExp(`^[${CODE_LETTERS}]{${CODE_LENGTH}}$`).test(code);
export const newToken = () => randomBytes(18).toString('base64url');
export const newId = () => randomBytes(6).toString('base64url');
export const hashToken = (token) => createHash('sha256').update(token).digest('hex');
export const secureRandom = () => randomInt(0, 2 ** 32) / 2 ** 32;

export const matchesToken = (token, hash) =>
  typeof token === 'string' && token.length > 0 &&
  timingSafeEqual(Buffer.from(hashToken(token), 'hex'), Buffer.from(hash, 'hex'));

export function redisOrFail() {
  const redis = getRedis();
  if (!redis) throw new GameError('El guardado de salas no está configurado', 503);
  return redis;
}

const cache = new Map();
const store = (code, room) => {
  cache.set(code, { at: Date.now(), room });
  if (cache.size > CACHE_ENTRIES) cache.delete(cache.keys().next().value);
};
const remember = (room) => {
  store(room.code, room);
  return room;
};
const failMissing = () => {
  throw new GameError('Esta sala no existe o ya se borró', 404);
};

export async function readRoom(code, { fresh = false } = {}) {
  const cached = cache.get(code);
  const age = cached ? Date.now() - cached.at : Infinity;
  if (cached && !cached.room && age < MISSING_MS) failMissing();
  if (!fresh && cached?.room && age < CACHE_MS) return cached.room;

  const room = await redisOrFail().get(KEY(code));
  if (!room) {
    store(code, null);
    failMissing();
  }
  return remember(room);
}

export async function insertRoom(build) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
    const room = build(code);
    const saved = await redisOrFail().set(KEY(code), room, { nx: true, ex: TTL_SECONDS });
    if (saved) return remember(room);
  }
  throw new GameError('No se pudo crear la sala. Intenta de nuevo', 503);
}

export async function mutateRoom(code, change) {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const room = await readRoom(code, { fresh: true });
    const next = { ...change(room), v: room.v + 1 };
    const result = await redisOrFail().eval(
      COMPARE_AND_SET,
      [KEY(code)],
      [room.v, JSON.stringify(next), TTL_SECONDS]
    );
    if (result === 1) return remember(next);
    if (result === -1) throw new GameError('Esta sala ya se borró', 404);
    await new Promise((resolve) => setTimeout(resolve, 20 + Math.random() * 60 * (attempt + 1)));
  }
  throw new GameError('Hay muchas personas tocando a la vez. Intenta de nuevo', 503);
}

export async function deleteRoom(code) {
  await redisOrFail().del(KEY(code));
  store(code, null);
}

const limitKey = (name) => `${KEY_PREFIX}:limit:${hashToken(name).slice(0, 24)}`;

async function countHit(name, seconds) {
  const key = limitKey(name);
  const [count] = await redisOrFail().pipeline().incr(key).expire(key, seconds, 'NX').exec();
  return count;
}

export async function limitRoomCreation(ip) {
  if ((await countHit(ip, 3600)) > ROOMS_PER_HOUR) {
    throw new GameError('Creaste muchas salas seguidas. Espera una hora', 429);
  }
}

export async function limitPhoneLookups(ip) {
  if ((await countHit(`phone:${ip}`, 600)) > PHONES_PER_TEN_MINUTES) {
    throw new GameError('Demasiados intentos. Espera 10 minutos', 429);
  }
}

export async function requireWordAttempts(ip, code) {
  const misses = Number(await redisOrFail().get(limitKey(`${ip}:${code}`)));
  if (misses >= MISSES_PER_TEN_MINUTES) {
    throw new GameError('Demasiados intentos. Espera 10 minutos', 429);
  }
}

export const countWordMiss = (ip, code) => countHit(`${ip}:${code}`, 600);

export const passFor = (room) => hashToken(`${room.adminHash}:${room.word}`);
