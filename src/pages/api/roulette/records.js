import { identify } from '@library/roulette/access';
import { GameError } from '@library/roulette/game';
import { readMatches } from '@library/roulette/people';
import { matchesAround, overallRecords } from '@library/roulette/records';
import { withErrors } from '@library/roulette/respond';
import { isRoomCode, readRoom } from '@library/roulette/store';

export default withErrors(async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Método no permitido' });
  const code = String(req.query.code || '').toUpperCase();
  if (!isRoomCode(code)) throw new GameError('Ese código de sala no existe', 404);

  const room = await readRoom(code);
  const { canEnter, person } = identify(room, req.headers);
  if (!canEnter) throw new GameError('Primero entra a la sala', 403);
  const people = room.players.map((player) => player.person).filter(Boolean);
  return res.status(200).json(overallRecords(matchesAround(await readMatches(), people), person));
});
