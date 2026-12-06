import { ERR } from '../protocol.js';
import { PALETTE } from '../palette.js';

// 2 đội thì nằm chéo nhau
const CORNERS = [
  [0, 0],
  [1, 1],
  [1, 0],
  [0, 1],
];

function baseSize(width, height) {
  return Math.min(6, Math.max(2, Math.round(Math.min(width, height) / 10)));
}

function baseRect(game, team) {
  const { width, height } = game.board;
  const size = baseSize(width, height);
  const [cx, cy] = CORNERS[team];
  return { x: cx ? width - size : 0, y: cy ? height - size : 0, w: size, h: size };
}

export default {
  id: 'territory',
  label: 'Chiếm đất',
  hasTeams: true,
  hasLobby: true,

  defaults: { width: 64, height: 40, cooldownMs: 1000, durationSec: 300, teamCount: 2 },
  limits: {
    side: [20, 400],
    cooldownMs: [300, 10000],
    durationSec: [60, 1800],
    teamCount: [2, 4],
  },

  setup(game) {
    const { board, teams } = game;
    const locked = new Uint8Array(board.size);
    const teamOfColor = new Int8Array(PALETTE.length).fill(-1);

    teams.forEach((team, t) => {
      teamOfColor[team.color] = t;
      const r = baseRect(game, t);
      for (let y = r.y; y < r.y + r.h; y++) {
        for (let x = r.x; x < r.x + r.w; x++) {
          const i = board.index(x, y);
          // ô nhà không cho đè, không thì đội bị dồn hết ô là hết đường đi, coi như bị loại
          locked[i] = 1;
          game.put(i, team.color);
        }
      }
    });

    game.state = { locked, teamOfColor };
    this.recount(game);
  },

  // màu luôn là màu đội, client gửi màu gì cũng kệ
  colorFor(game, member) {
    return member.team >= 0 ? game.teams[member.team].color : 0;
  },

  check(game, member, index, color) {
    if (member.team < 0) return ERR.NO_TEAM;
    if (game.state.locked[index]) return ERR.LOCKED;

    const { cells, width, height } = game.board;
    const x = index % width;
    const y = (index - x) / width;
    const near =
      (x > 0 && cells[index - 1] === color) ||
      (x < width - 1 && cells[index + 1] === color) ||
      (y > 0 && cells[index - width] === color) ||
      (y < height - 1 && cells[index + width] === color);

    return near ? ERR.OK : ERR.RULE;
  },

  applied(game, member, index, oldColor) {
    game.teams[member.team].score++;
    const loser = game.state.teamOfColor[oldColor];
    if (loser >= 0) game.teams[loser].score--;
  },

  // dùng lúc bắt đầu và khi khôi phục phòng
  recount(game) {
    const { teamOfColor } = game.state;
    game.teams.forEach((team) => (team.score = 0));
    const { cells } = game.board;
    for (let i = 0; i < cells.length; i++) {
      const t = teamOfColor[cells[i]];
      if (t >= 0) game.teams[t].score++;
    }
  },

  isOver() {
    return false;
  },

  winner(game) {
    return topTeam(game.teams);
  },

  clientInfo(game) {
    return { bases: game.teams.map((_, t) => baseRect(game, t)) };
  },
};

// hòa thì -1
export function topTeam(teams) {
  let best = -1;
  let tie = false;
  teams.forEach((team, t) => {
    if (best < 0 || team.score > teams[best].score) {
      best = t;
      tie = false;
    } else if (team.score === teams[best].score) {
      tie = true;
    }
  });
  return tie ? -1 : best;
}
