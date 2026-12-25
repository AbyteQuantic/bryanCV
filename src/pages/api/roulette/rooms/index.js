import { createRoom, publicView } from '@library/roulette/game';
import { ipOf, withErrors } from '@library/roulette/respond';
import { hashToken, insertRoom, limitRoomCreation, newToken } from '@library/roulette/store';
import { cleanCapacity, cleanText, cleanWord } from '@library/roulette/validation';

export default withErrors(async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });

  const name = cleanText(req.body?.name, { label: 'Nombre de la sala', max: 40 });
  const capacity = cleanCapacity(req.body?.capacity);
  const word = cleanWord(req.body?.word);
  await limitRoomCreation(ipOf(req));

  const adminToken = newToken();
  const room = await insertRoom((code) =>
    createRoom({ code, name, capacity, word, adminHash: hashToken(adminToken), now: Date.now() })
  );
  return res.status(201).json({ adminToken, room: publicView(room, { isAdmin: true, isHost: true }) });
});
