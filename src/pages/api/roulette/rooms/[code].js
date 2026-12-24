import { applyAction } from '@library/roulette/actions';
import { publicView, settle } from '@library/roulette/game';
import { withErrors } from '@library/roulette/respond';
import {
  hashToken, isRoomCode, matchesToken, mutateRoom, newId, newToken, readRoom, secureRandom,
} from '@library/roulette/store';

const identify = (room, headers) => ({
  isAdmin: matchesToken(headers['x-admin-token'], room.adminHash),
  playerId: room.players.find((player) => matchesToken(headers['x-player-token'], player.tokenHash))?.id ?? null,
});

function answer(room, headers) {
  const now = Date.now();
  const current = settle(room, now);
  const identity = identify(room, headers);
  const isTimedOut = current !== room;
  const rev = [room.v, Number(isTimedOut), identity.playerId ?? '', Number(identity.isAdmin)].join('.');
  return { rev, now, room: publicView(current, identity) };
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
