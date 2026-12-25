import * as game from './game.js';
import { cleanPicks, cleanProfile, cleanSettings, cleanStars } from './validation.js';

const { GameError } = game;

const ACTIONS = {
  join: {
    who: 'guest',
    run: (room, payload, { newPlayer, person }) =>
      game.joinRoom(room, { ...newPlayer, person, ...cleanProfile(payload), ...cleanPicks(payload) }),
  },
  updatePicks: {
    who: 'player',
    run: (room, payload, { playerId, random }) => game.updatePicks(room, playerId, cleanPicks(payload), random),
  },
  linkPhone: {
    who: 'player',
    run: (room, _, { playerId, person }) => game.linkPerson(room, playerId, person),
  },
  leave: { who: 'player', run: (room, _, { playerId }) => game.removePlayer(room, playerId) },
  vote: {
    who: 'player',
    run: (room, { turnId, stars }, { playerId }) =>
      game.vote(room, { turnId, playerId, stars: cleanStars(stars) }),
  },
  wildcard: {
    who: 'player',
    run: (room, { turnId }, { playerId, now, random }) =>
      game.changeSong(room, { turnId, now, random, byPlayerId: playerId }),
  },
  spinMySong: {
    who: 'player',
    run: (room, { turnId }, { playerId, now, random }) =>
      game.spinSong(room, { turnId, now, random, byPlayerId: playerId }),
  },
  doneSinging: {
    who: 'player',
    run: (room, { turnId }, { playerId, now }) =>
      game.finishSinging(room, { turnId, now, byPlayerId: playerId }),
  },

  settings: { who: 'admin', run: (room, payload, { random }) => game.updateSettings(room, cleanSettings(payload), random) },
  coAdmin: {
    who: 'host',
    run: (room, { playerId, isCoAdmin }) => game.setCoAdmin(room, playerId, isCoAdmin === true),
  },
  start: {
    who: 'admin',
    run: (room, _, { turnId, now }) => game.startGame(room, { matchId: turnId, now }),
  },
  spin: {
    who: 'admin',
    run: (room, { previousTurnId }, { turnId, now, random }) =>
      game.spin(room, { previousTurnId, turnId, now, random }),
  },
  spinSong: {
    who: 'admin',
    run: (room, { turnId }, { now, random }) => game.spinSong(room, { turnId, now, random }),
  },
  changeSong: {
    who: 'admin',
    run: (room, { turnId }, { now, random }) => game.changeSong(room, { turnId, now, random }),
  },
  skip: { who: 'admin', run: (room, { turnId }) => game.skipTurn(room, { turnId }) },
  finishSinging: {
    who: 'admin',
    run: (room, { turnId }, { now }) => game.finishSinging(room, { turnId, now }),
  },
  closeVoting: { who: 'admin', run: (room, { turnId }) => game.closeVoting(room, { turnId }) },
  nextRound: { who: 'admin', run: (room) => game.nextRound(room) },
  finish: { who: 'admin', run: (room) => game.finishGame(room) },
  resume: { who: 'admin', run: (room) => game.resumeGame(room) },
  remove: { who: 'admin', run: (room, { playerId }) => game.removePlayer(room, playerId) },
  restart: { who: 'admin', run: (room) => game.restartMatch(room) },
  clear: { who: 'host', run: (room) => game.clearRoom(room) },
};

export function applyAction(room, { action, payload, playerId, isHost, isAdmin, canEnter, context }) {
  const definition = typeof action === 'string' && Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : null;
  if (!definition) throw new GameError('Acción desconocida', 400);
  if (definition.who === 'host' && !isHost) throw new GameError('Solo quien creó la sala puede hacer esto', 403);
  if (definition.who === 'admin' && !isAdmin) throw new GameError('Solo el administrador puede hacer esto', 403);
  if (definition.who === 'player' && !playerId) throw new GameError('Ya no estás inscrito en esta sala', 403);
  if (definition.who === 'guest' && !canEnter) throw new GameError('La palabra de la reunión cambió. Pídela otra vez', 403);
  if (action === 'join' && playerId) throw new GameError('Ya estás inscrito en esta sala');

  return definition.run(game.settle(room, context.now), payload ?? {}, { ...context, playerId });
}
