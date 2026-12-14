import GameRoom from './GameRoom.js';
import { getMode } from './modes/index.js';
import store, { drain, forgetQueue } from './store.js';
import Room from '../models/Room.js';
import Match from '../models/Match.js';
import PixelBatch from '../models/PixelBatch.js';
import config from '../config/index.js';

const FLUSH_MS = 100; // 10 gói/giây mỗi phòng
const IDLE_MS = 10 * 60 * 1000;
const KEEP_MS = config.historyKeepHours * 60 * 60 * 1000;
const TRIM_EVERY = 30 * 60 * 1000;

export class RoomManager {
  constructor() {
    this.rooms = new Map();
    this.loading = new Map();
    this.io = null;
    this.timers = [];
  }

  attach(io) {
    this.io = io;
    // 1 timer chung cho mọi phòng
    this.timers = [
      setInterval(() => this.rooms.forEach((game) => game.flush()), FLUSH_MS),
      setInterval(() => {
        const now = Date.now();
        this.rooms.forEach((game) => game.second(now));
      }, 1000),
      setInterval(() => this.sweep(), 60 * 1000),
    ];
  }

  build(doc) {
    const tpl = doc.config.template;
    const info = {
      _id: doc._id,
      code: doc.code,
      name: doc.name,
      owner: doc.owner,
      isPublic: doc.isPublic,
      status: doc.status,
      round: doc.round,
      config: {
        width: doc.config.width,
        height: doc.config.height,
        cooldownMs: doc.config.cooldownMs,
        durationSec: doc.config.durationSec,
        teamCount: doc.config.teamCount,
        template:
          tpl && tpl.cells
            ? { name: tpl.name, width: tpl.width, height: tpl.height, cells: new Uint8Array(tpl.cells) }
            : null,
      },
    };
    const game = new GameRoom(info, getMode(doc.mode), {
      broadcast: (event, ...args) => this.io.to(doc.code).emit(event, ...args),
      store,
    });
    this.rooms.set(doc.code, game);
    return game;
  }

  open(doc) {
    const game = this.build(doc);
    if (!game.mode.hasLobby) game.start();
    return game;
  }

  peek(code) {
    return this.rooms.get(code) || null;
  }

  async get(code) {
    const live = this.rooms.get(code);
    if (live) return live;
    // nhiều người vào cùng lúc thì chỉ nạp 1 lần
    if (!this.loading.has(code)) {
      this.loading.set(
        code,
        this.load(code).finally(() => this.loading.delete(code))
      );
    }
    return this.loading.get(code);
  }

  async load(code) {
    const doc = await Room.findOne({ code });
    if (!doc || doc.status === 'closed' || !getMode(doc.mode)) return null;

    let match = null;
    if (doc.status === 'playing' || doc.status === 'ended') {
      match = await Match.findOne({ room: doc._id }).sort({ startedAt: -1 });
    }
    if (doc.status === 'playing' && !match) doc.status = 'lobby';
    // tắt ngang đúng lúc đang ghi kết quả: trận đã xong mà phòng chưa kịp đổi trạng thái
    if (doc.status === 'playing' && match.status === 'ended') {
      doc.status = 'ended';
      await Room.updateOne({ code }, { status: 'ended' });
    }

    let batches = [];
    if (doc.status === 'playing') {
      const after = await PixelBatch.find({ match: match._id, t: { $gt: match.snapshotAt ?? -1 } }).sort({ t: 1 });
      batches = after.map((b) => b.data);
    }

    const game = this.build(doc);
    if (match) game.restore(match, batches);
    if (!game.mode.hasLobby && game.status === 'lobby') game.start();
    return game;
  }

  drop(code) {
    this.rooms.delete(code);
    forgetQueue(code);
  }

  // dọn phòng trống quá 10 phút cho đỡ tốn RAM
  sweep() {
    const now = Date.now();
    for (const [code, game] of this.rooms) {
      // ván không giới hạn giờ (phòng Tự do) thì nửa tiếng gộp lịch sử cũ 1 lần
      if (game.status === 'playing' && !game.endsAt) {
        const cut = now - game.startedAt - KEEP_MS;
        if (cut - game.trimmedTo >= TRIM_EVERY) {
          game.trimmedTo = cut;
          store.trimHistory(game, cut);
        }
      }
      if (game.online > 0 || now - game.idleSince < IDLE_MS) continue;
      if (game.status === 'playing') {
        if (game.endsAt) continue;
        game.flushHistory(now);
        game.saveSnapshot(now);
      }
      drain().then(() => {
        // lúc chờ ghi có thể có người vào lại
        if (game.online === 0) this.drop(code);
      });
    }
  }

  stats() {
    let playing = 0;
    this.rooms.forEach((game) => {
      if (game.status === 'playing') playing++;
    });
    return { rooms: this.rooms.size, playing };
  }

  async shutdown() {
    this.timers.forEach(clearInterval);
    const now = Date.now();
    for (const game of this.rooms.values()) {
      if (game.status !== 'playing') continue;
      game.flushHistory(now);
      game.saveSnapshot(now);
    }
    await drain();
  }
}

export default new RoomManager();
