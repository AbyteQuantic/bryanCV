import { applyAction } from '@library/roulette/actions';
import { GameError, lockedView, publicView, settle } from '@library/roulette/game';
import { ipOf, withErrors } from '@library/roulette/respond';
import {
  countWordMiss, deleteRoom, hashToken, isRoomCode, matchesToken, mutateRoom, newId, newToken, passFor, readRoom,
  requireWordAttempts, secureRandom,
} from '@library/roulette/store';
import { plainWord } from '@library/roulette/validation';

function identify(room, headers) {
  const isAdmin = matchesToken(headers['x-admin-token'], room.adminHash);
  const playerId =
    room.players.find((player) => matchesToken(headers['x-player-token'], player.tokenHash))?.id ?? null;
  const hasPass = matchesToken(headers['x-room-pass'], hashToken(passFor(room)));
  return { isAdmin, playerId, canEnter: isAdmin || Boolean(playerId) || hasPass };
}

const CLIENT_VERSION = '2';

function viewFor(room, identity, headers) {
  const view = publicView(room, identity);
  const isOldClient = headers['x-roulette-client'] !== CLIENT_VERSION;
  return isOldClient && view.turn?.status === 'ready' ? { ...view, turn: null } : view;
}

function answer(room, headers) {
  const now = Date.now();
  const current = settle(room, now);
  const identity = identify(room, headers);
  const flags = [current !== room, identity.isAdmin, identity.canEnter].map(Number).join('');
  return {
    rev: [room.v, flags, identity.playerId ?? ''].join('.'),
    now,
    room: identity.canEnter ? viewFor(current, identity, headers) : lockedView(current),
  };
}

async function unlock(req, code, word) {
  await requireWordAttempts(ipOf(req), code);
  const room = await readRoom(code, { fresh: true });
  if (!room.word || plainWord(word) !== room.word) {
    await countWordMiss(ipOf(req), code);
    throw new GameError('Esa no es la palabra. Pregúntale a quien organiza', 403);
  }
  const pass = passFor(room);
  return { ...answer(room, { ...req.headers, 'x-room-pass': pass }), pass };
}

async function destroy(req, code) {
  const room = await readRoom(code, { fresh: true });
  if (!identify(room, req.headers).isAdmin) {
    throw new GameError('Solo el administrador puede hacer esto', 403);
  }
  await deleteRoom(code);
  return { deleted: true };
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
  if (action === 'unlock') return res.status(200).json(await unlock(req, code, payload?.word));

  if (action === 'destroy') return res.status(200).json(await destroy(req, code));

  const playerToken = newToken();
  const context = {
    now: Date.now(),
    turnId: newId(),
    random: secureRandom,
    newPlayer: { id: newId(), tokenHash: hashToken(playerToken) },
  };
  const room = await mutateRoom(code, (current) =>
    applyAction(current, { action, payload, context, ...identify(current, req.headers) })
  );

  if (action !== 'join') return res.status(200).json(answer(room, req.headers));
  return res.status(201).json({
    ...answer(room, { ...req.headers, 'x-player-token': playerToken }),
    playerToken,
  });
});
