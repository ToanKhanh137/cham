import { ERR } from '../protocol.js';
import { topTeam } from './territory.js';

// điểm = ô đúng - ô lem. Phải trừ ô lem, không thì tô kín cả vùng 1 màu cũng được kha khá điểm

export const GAP = 2; // số cột trống giữa 2 vùng

export function regionX(team, templateWidth) {
  return team * (templateWidth + GAP);
}

export function boardSize(template, teamCount) {
  return {
    width: teamCount * template.width + (teamCount - 1) * GAP,
    height: template.height,
  };
}

function templateIndex(game, team, index) {
  const tpl = game.config.template;
  const { width } = game.board;
  const x = index % width;
  const y = (index - x) / width;
  const lx = x - regionX(team, tpl.width);
  if (lx < 0 || lx >= tpl.width) return -1;
  return y * tpl.width + lx;
}

export default {
  id: 'copy',
  label: 'Chép tranh',
  hasTeams: true,
  hasLobby: true,
  needsTemplate: true,

  defaults: { cooldownMs: 1500, durationSec: 300, teamCount: 2 },
  limits: {
    cooldownMs: [300, 10000],
    durationSec: [60, 1800],
    teamCount: [2, 4],
  },

  setup(game) {
    game.state = {
      target: countTarget(game.config.template),
      correct: game.teams.map(() => 0),
      stray: game.teams.map(() => 0),
    };
    this.recount(game);
  },

  check(game, member, index) {
    if (member.team < 0) return ERR.NO_TEAM;
    return templateIndex(game, member.team, index) < 0 ? ERR.RULE : ERR.OK;
  },

  applied(game, member, index, oldColor, newColor) {
    const t = member.team;
    const want = game.config.template.cells[templateIndex(game, t, index)];
    const { correct, stray } = game.state;

    if (want !== 0) {
      if (oldColor === want) correct[t]--;
      if (newColor === want) correct[t]++;
    } else {
      if (oldColor !== 0) stray[t]--;
      if (newColor !== 0) stray[t]++;
    }
    game.teams[t].score = Math.max(0, correct[t] - stray[t]);
  },

  recount(game) {
    const tpl = game.config.template;
    const { board, teams, state } = game;
    teams.forEach((team, t) => {
      let correct = 0;
      let stray = 0;
      const rx = regionX(t, tpl.width);
      for (let y = 0; y < tpl.height; y++) {
        for (let x = 0; x < tpl.width; x++) {
          const want = tpl.cells[y * tpl.width + x];
          const got = board.cells[board.index(rx + x, y)];
          if (want !== 0 && got === want) correct++;
          if (want === 0 && got !== 0) stray++;
        }
      }
      state.correct[t] = correct;
      state.stray[t] = stray;
      team.score = Math.max(0, correct - stray);
    });
  },

  isOver(game) {
    const { target, correct, stray } = game.state;
    return correct.some((c, t) => c === target && stray[t] === 0);
  },

  winner(game) {
    const { target, correct, stray } = game.state;
    const done = correct.findIndex((c, t) => c === target && stray[t] === 0);
    return done >= 0 ? done : topTeam(game.teams);
  },

  clientInfo(game) {
    const tpl = game.config.template;
    return {
      template: {
        name: tpl.name,
        width: tpl.width,
        height: tpl.height,
        cells: Buffer.from(tpl.cells).toString('base64'),
      },
      regions: game.teams.map((_, t) => ({
        x: regionX(t, tpl.width),
        y: 0,
        w: tpl.width,
        h: tpl.height,
      })),
      target: countTarget(tpl),
    };
  },
};

export function countTarget(template) {
  let n = 0;
  for (const c of template.cells) if (c !== 0) n++;
  return n;
}
