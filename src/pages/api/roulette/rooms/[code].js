import { identify } from '@library/roulette/access';
import { applyAction } from '@library/roulette/actions';
import { findPlayer, GameError, giveSeat, linkPerson, lockedView, publicView, settle } from '@library/roulette/game';
import { forgetPerson, personFor, readProfile, saveMatch, saveProfile } from '@library/roulette/people';
import { shouldSaveMatch } from '@library/roulette/records';
import { ipOf, withErrors } from '@library/roulette/respond';
import {
  countWordMiss, deleteRoom, hashToken, isRoomCode, limitPhoneLookups, mutateRoom, newId, newToken, passFor,
  readRoom, requireWordAttempts, secureRandom,
} from '@library/roulette/store';
import { cleanPhone, plainWord } from '@library/roulette/validation';

const CLIENT_VERSION = '2';
const NEEDS_PHONE = ['join', 'linkPhone'];
const CHANGES_PROFILE = ['join', 'linkPhone', 'updatePicks'];

const isOldClient = (headers) => headers['x-roulette-client'] !== CLIENT_VERSION;

function viewFor(room, identity, headers) {
  const view = publicView(room, identity);
  return isOldClient(headers) && view.turn?.status === 'ready' ? { ...view, turn: null } : view;
}

function answer(room, headers) {
  const now = Date.now();
  const current = settle(room, now);
  const identity = identify(room, headers);
  const flags = [current !== room, identity.isHost, identity.isAdmin, identity.canEnter].map(Number).join('');
  return {
    rev: [room.v, flags, identity.playerId ?? ''].join('.'),
    now,
    room: identity.canEnter ? viewFor(current, identity, headers) : lockedView(current),
  };
}

async function unlock(req, code, { word }) {
  await requireWordAttempts(ipOf(req), code);
  const room = await readRoom(code, { fresh: true });
  if (!room.word || plainWord(word) !== room.word) {
    await countWordMiss(ipOf(req), code);
    throw new GameError('Esa no es la palabra. Pregúntale a quien organiza', 403);
  }
  const pass = passFor(room);
  return { ...answer(room, { ...req.headers, 'x-room-pass': pass }), pass };
}

async function recognize(req, code, { phone }) {
  const number = cleanPhone(phone);
  const room = await readRoom(code, { fresh: true });
  if (!identify(room, req.headers).canEnter) throw new GameError('Primero entra a la sala', 403);
  await limitPhoneLookups(ipOf(req));

  const person = await personFor(number);
  const isSeated = (current) => current.players.find((player) => player.person === person);
  if (!isSeated(room)) {
    return { ...answer(room, req.headers), ...(await readProfile(person, req.headers['x-person-key'])) };
  }

  const playerToken = newToken();
  const next = await mutateRoom(code, (current) => {
    const seat = isSeated(current);
    return seat ? giveSeat(current, seat.id, hashToken(playerToken)) : current;
  });
  return { ...answer(next, { ...req.headers, 'x-player-token': playerToken }), playerToken };
}

async function forget(req, code) {
  const { playerId, person } = identify(await readRoom(code, { fresh: true }), req.headers);
  if (!person) throw new GameError('No tienes un celular registrado', 409);
  const { profile } = await readProfile(person, req.headers['x-person-key']);
  if (!profile) {
    throw new GameError('Solo puedes borrar tu récord desde el navegador donde te registraste', 403);
  }
  const room = await mutateRoom(code, (current) => linkPerson(current, playerId, null));
  await forgetPerson(person);
  return answer(room, req.headers);
}

async function destroy(req, code) {
  const room = await readRoom(code, { fresh: true });
  if (!identify(room, req.headers).isHost) {
    throw new GameError('Solo quien creó la sala puede hacer esto', 403);
  }
  await deleteRoom(code);
  return { deleted: true };
}

const DIRECT = { unlock, recognize, forget, destroy };

const RELOAD = 'Hay una versión nueva. Actualiza la página para seguir';

async function twice(save) {
  try {
    return await save();
  } catch {
    return save();
  }
}

async function play(req, code, action, payload) {
  const isOld = isOldClient(req.headers);
  if (isOld && NEEDS_PHONE.includes(action)) throw new GameError(RELOAD, 409);
  const playerToken = newToken();
  const context = {
    now: Date.now(),
    turnId: newId(),
    random: secureRandom,
    person: NEEDS_PHONE.includes(action) ? await personFor(cleanPhone(payload?.phone)) : null,
    newPlayer: { id: newId(), tokenHash: hashToken(playerToken) },
  };
  let before = null;
  const room = await mutateRoom(code, (current) => {
    before = current;
    const caller = identify(current, req.headers);
    const next = applyAction(current, { action, payload, context, ...caller });
    if (!isOld || action !== 'spin') return next;
    return applyAction(next, { action: 'spinSong', payload: { turnId: next.turn.id }, context, ...caller });
  });

  const headers = action === 'join' ? { ...req.headers, 'x-player-token': playerToken } : req.headers;
  const me = findPlayer(room, identify(room, headers).playerId);
  const [profile, match] = await Promise.allSettled([
    CHANGES_PROFILE.includes(action) && me?.person
      ? twice(() => saveProfile(me, req.headers['x-person-key']))
      : null,
    shouldSaveMatch(before, room, action) ? twice(() => saveMatch(room)) : null,
  ]);
  [profile, match]
    .filter((result) => result.status === 'rejected')
    .forEach((result) => console.error('[roulette] record not saved', code, result.reason));

  return {
    ...answer(room, headers),
    ...(profile.value && { personKey: profile.value }),
    ...(match.status === 'rejected' && { warning: 'No se pudo guardar el récord de esta partida' }),
    ...(action === 'join' && { playerToken }),
  };
}

export default withErrors(async (req, res) => {
  const code = String(req.query.code || '').toUpperCase();
  if (!isRoomCode(code)) return res.status(404).json({ error: 'Ese código de sala no existe' });

  if (req.method === 'GET') {
    const body = answer(await readRoom(code), req.headers);
    return body.rev === req.query.rev ? res.status(204).end() : res.status(200).json(body);
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });

  const { action, payload } = req.body ?? {};
  const direct = typeof action === 'string' && Object.hasOwn(DIRECT, action) ? DIRECT[action] : null;
  const body = direct ? await direct(req, code, payload ?? {}) : await play(req, code, action, payload);
  return res.status(action === 'join' ? 201 : 200).json(body);
});
