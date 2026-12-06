import { ERR } from '../protocol.js';

export default {
  id: 'free',
  label: 'Tự do',
  hasTeams: false,
  hasLobby: false,

  defaults: { width: 100, height: 100, cooldownMs: 5000, durationSec: 0 },
  limits: {
    side: [16, 1000],
    cooldownMs: [1000, 60000],
    durationSec: [0, 0], // 0 = không giới hạn
  },

  setup() {},

  check() {
    return ERR.OK;
  },

  applied() {},

  recount() {},

  isOver() {
    return false;
  },

  winner() {
    return -1;
  },
};
