import mongoose from 'mongoose';
import Room from '../models/Room.js';
import Match from '../models/Match.js';
import PixelBatch from '../models/PixelBatch.js';
import User from '../models/User.js';

// ghi Mongo chạy nền, lỗi thì log thôi, game không chờ database

// lệnh ghi của 1 phòng phải đúng thứ tự (tạo trận -> lưu -> kết thúc) nên xếp hàng theo phòng
const queues = new Map();

function enqueue(code, what, job) {
  const prev = queues.get(code) || Promise.resolve();
  const next = prev.then(job).catch((err) => console.error(`[store] ${what} (${code}):`, err.message));
  queues.set(code, next);
  return next;
}

function playersOf(game) {
  const list = [];
  for (const m of game.members.values()) {
    if (m.placed === 0 && m.online === 0) continue; // người ván trước đã rời phòng
    list.push({ slot: m.slot, uid: m.uid, user: m.userId, name: m.name, team: m.team, placed: m.placed });
  }
  return list;
}

function pixelStatOps(game) {
  const ops = [];
  for (const m of game.members.values()) {
    if (!m.userId || m.placed <= m.counted) continue;
    ops.push({
      updateOne: { filter: { _id: m.userId }, update: { $inc: { 'stats.pixels': m.placed - m.counted } } },
    });
    m.counted = m.placed;
  }
  return ops;
}

const store = {
  newId: () => new mongoose.Types.ObjectId(),

  matchStarted(game) {
    const { width, height, cooldownMs, durationSec, teamCount } = game.config;
    const doc = {
      _id: game.matchId,
      room: game.roomId,
      roomCode: game.code,
      roomName: game.name,
      isPublic: game.isPublic,
      owner: game.ownerId,
      mode: game.mode.id,
      round: game.round,
      config: { width, height, cooldownMs, durationSec, teamCount },
      info: game.mode.clientInfo ? game.mode.clientInfo(game) : null,
      startedAt: new Date(game.startedAt),
      endsAt: game.endsAt ? new Date(game.endsAt) : null,
      teams: game.teams.map((t) => ({ name: t.name, color: t.color, score: t.score })),
    };
    return enqueue(game.code, 'tạo trận', async () => {
      await Match.create(doc);
      await Room.updateOne({ code: game.code }, { status: 'playing', round: game.round });
    });
  },

  // cho vào hàng đợi luôn để lúc tắt server drain() chờ được cả lịch sử
  history(game, t, data) {
    const matchId = game.matchId;
    return enqueue(game.code, 'ghi lịch sử', () => PixelBatch.create({ match: matchId, t, data }));
  },

  snapshot(game, now = Date.now()) {
    const matchId = game.matchId;
    const update = {
      snapshotAt: Math.max(0, now - game.startedAt),
      board: game.board.cellsBuffer(),
      owners: game.board.ownerBuffer(),
      players: playersOf(game),
      teams: game.teams.map((t) => ({ name: t.name, color: t.color, score: t.score })),
    };
    const statOps = pixelStatOps(game);
    return enqueue(game.code, 'lưu tranh', async () => {
      await Match.updateOne({ _id: matchId }, update);
      if (statOps.length) await User.bulkWrite(statOps, { ordered: false });
    });
  },

  matchEnded(game) {
    const matchId = game.matchId;
    const { result } = game;
    const players = playersOf(game);

    if (!players.some((p) => p.placed > 0)) {
      return enqueue(game.code, 'xóa trận trống', async () => {
        await Match.deleteOne({ _id: matchId });
        await PixelBatch.deleteMany({ match: matchId });
        await Room.updateOne({ code: game.code }, { status: 'ended' });
      });
    }

    const statOps = pixelStatOps(game);
    if (game.mode.hasTeams) {
      for (const m of game.members.values()) {
        if (!m.userId || m.placed === 0) continue;
        const inc = { 'stats.matches': 1 };
        if (m.team === result.winner) inc['stats.wins'] = 1;
        statOps.push({ updateOne: { filter: { _id: m.userId }, update: { $inc: inc } } });
      }
    }

    const update = {
      status: 'ended',
      endedAt: new Date(result.endedAt),
      reason: result.reason,
      winner: result.winner,
      teams: result.teams,
      players,
      board: game.board.cellsBuffer(),
      owners: game.board.ownerBuffer(),
      thumb: game.board.thumbnail(),
    };
    return enqueue(game.code, 'kết thúc trận', async () => {
      await Match.updateOne({ _id: matchId }, update);
      await Room.updateOne({ code: game.code }, { status: 'ended' });
      if (statOps.length) await User.bulkWrite(statOps, { ordered: false });
    });
  },

  roomStatus(code, status) {
    return enqueue(code, 'đổi trạng thái phòng', () => Room.updateOne({ code }, { status }));
  },
};

export function forgetQueue(code) {
  queues.delete(code);
}

export function drain() {
  return Promise.all(queues.values());
}

export default store;
