import { hashToken, matchesToken, passFor } from './store.js';

export function identify(room, headers) {
  const isHost = matchesToken(headers['x-admin-token'], room.adminHash);
  const player = room.players.find((item) => matchesToken(headers['x-player-token'], item.tokenHash));
  const playerId = player?.id ?? null;
  const isAdmin = isHost || Boolean(room.coAdmins?.includes(playerId));
  const hasPass = matchesToken(headers['x-room-pass'], hashToken(passFor(room)));
  return { isHost, isAdmin, playerId, person: player?.person ?? null, canEnter: isAdmin || Boolean(playerId) || hasPass };
}
