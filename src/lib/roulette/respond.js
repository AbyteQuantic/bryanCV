import { GameError } from './game.js';

export const ipOf = (req) => String(req.headers['x-real-ip'] || req.socket.remoteAddress || 'unknown');

export const withErrors = (handler) => async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    return await handler(req, res);
  } catch (error) {
    if (error instanceof GameError) return res.status(error.status).json({ error: error.message });
    console.error('[roulette]', req.method, req.url, error);
    return res.status(500).json({ error: 'Algo falló de nuestro lado. Intenta de nuevo' });
  }
};
