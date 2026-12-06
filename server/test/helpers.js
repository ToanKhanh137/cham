import GameRoom from '../src/game/GameRoom.js';
import { getMode } from '../src/game/modes/index.js';
import { packPixel } from '../src/game/protocol.js';

export function makeRoom(modeId, config, extra = {}) {
  const sent = [];
  const room = new GameRoom(
    { code: 'TEST01', name: 'Phòng thử', owner: 'owner', status: 'lobby', config, ...extra },
    getMode(modeId),
    { broadcast: (event, payload) => sent.push({ event, payload }) }
  );
  return { room, sent };
}

export function addPlayer(room, name, team) {
  const { member } = room.join({ uid: 'g:' + name, name, userId: null });
  if (team !== undefined) member.team = team;
  return member;
}

// mỗi lần cách nhau đủ xa cho khỏi dính cooldown
let clock = 1_000_000;
export function placeAt(room, member, x, y, color = 0) {
  clock += 60_000;
  return room.place(member, packPixel(room.board.index(x, y), color), clock);
}

export function now() {
  return clock;
}
