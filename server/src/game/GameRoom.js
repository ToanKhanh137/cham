import { randomBytes } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import Board from './Board.js';
import { PALETTE, TEAMS } from './palette.js';
import {
  ERR,
  packPixel,
  pixelIndex,
  pixelColor,
  encodeBatch,
  encodeSnapshot,
  encodeHistory,
  HISTORY_ITEM_SIZE,
} from './protocol.js';

// server đếm cooldown từ lúc nhận gói nên lệch client đúng bằng ping,
// cho sớm 1 chút kẻo bấm đúng lúc hết chờ vẫn bị từ chối
const COOLDOWN_SLACK = 120;
const KEEP_BATCHES = 300; // khoảng 30s khi phòng đông
const SNAPSHOT_EVERY = 15; // giây
const MAX_MEMBERS = 65000; // slot lưu bằng u16

const noStore = {
  newId: () => null,
  matchStarted() {},
  history() {},
  snapshot() {},
  matchEnded() {},
  roomStatus() {},
};

// không đụng socket hay Mongo trực tiếp (qua broadcast với store) nên test được không cần server
export default class GameRoom {
  constructor(info, mode, { broadcast = () => {}, store = noStore } = {}) {
    this.roomId = info._id || null;
    this.code = info.code;
    this.name = info.name;
    this.isPublic = Boolean(info.isPublic);
    this.ownerId = String(info.owner);
    this.mode = mode;
    this.config = info.config;
    this.status = info.status || 'lobby'; // lobby | playing | ended | closed
    this.round = info.round || 0;
    this.broadcast = broadcast;
    this.store = store;

    this.board = new Board(this.config.width, this.config.height);
    this.teams = mode.hasTeams
      ? TEAMS.slice(0, this.config.teamCount).map((t) => ({ ...t, score: 0 }))
      : [];
    this.state = null; // do mode.setup tạo

    this.members = new Map();
    this.slots = [null]; // slot 0 = hệ thống
    this.banned = new Set();
    this.online = 0;
    this.touched = new Set();

    this.matchId = null;
    this.startedAt = 0;
    this.endsAt = 0;
    this.result = null;
    this.trimmedTo = 0;
    this.idleSince = Date.now();
    this.resetLive();
  }

  resetLive() {
    this.seq = 0;
    // epoch đổi mỗi ván và mỗi lần server nạp lại phòng, lệch epoch thì seq của client vô nghĩa
    this.epoch = randomBytes(4).toString('hex');
    this.pending = [];
    this.recent = [];
    this.history = [];
    this.changes = 0;
    this.savedChanges = 0;
    this.sinceSnapshot = 0;
    this.snap = null;
  }

  join({ uid, name, userId }) {
    if (this.banned.has(uid)) return { error: 'banned' };

    let member = this.members.get(uid);
    if (!member) {
      if (this.slots.length >= MAX_MEMBERS) return { error: 'full' };
      member = {
        uid,
        slot: this.slots.length,
        name,
        userId: userId || null,
        team: -1,
        placed: 0,
        counted: 0, // số ô đã cộng vào stats tài khoản
        nextAt: 0,
        online: 0,
      };
      this.slots.push(member);
      this.members.set(uid, member);
    } else {
      member.name = name;
    }

    if (this.mode.hasTeams && member.team < 0 && this.status !== 'ended') {
      member.team = this.smallestTeam();
    }

    member.online++;
    if (member.online === 1) this.online++;
    this.touched.add(member.slot);
    return { member };
  }

  leave(member) {
    if (member.online === 0) return;
    member.online--;
    if (member.online === 0) {
      this.online--;
      this.touched.add(member.slot);
      if (this.online === 0) this.idleSince = Date.now();
    }
  }

  brief(member) {
    return { slot: member.slot, name: member.name, team: member.team };
  }

  onlineMembers() {
    const list = [];
    for (const m of this.members.values()) {
      if (m.online > 0) list.push(m);
    }
    return list;
  }

  smallestTeam() {
    const count = this.teams.map(() => 0);
    for (const m of this.members.values()) {
      if (m.online > 0 && m.team >= 0) count[m.team]++;
    }
    return count.indexOf(Math.min(...count));
  }

  pickTeam(member, team) {
    if (this.status !== 'lobby' || !this.mode.hasTeams) return false;
    if (!Number.isInteger(team) || team < 0 || team >= this.teams.length) return false;
    if (member.team === team) return true;
    member.team = team;
    this.touched.add(member.slot);
    return true;
  }

  shuffleTeams() {
    if (this.status !== 'lobby' || !this.mode.hasTeams) return false;
    const list = this.onlineMembers();
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    list.forEach((m, i) => (m.team = i % this.teams.length));
    this.touched.clear();
    this.broadcast('members', list.map((m) => this.brief(m)));
    return true;
  }

  kick(slot) {
    if (!Number.isInteger(slot)) return null;
    const member = this.slots[slot];
    if (!member || member.userId === this.ownerId) return null;
    this.banned.add(member.uid);
    return member;
  }

  start(now = Date.now()) {
    if (this.status !== 'lobby') return false;

    this.board.clear();
    this.resetLive();
    this.round++;
    this.teams.forEach((t) => (t.score = 0));
    for (const m of this.members.values()) {
      m.placed = 0;
      m.counted = 0;
      m.nextAt = 0;
    }

    this.status = 'playing';
    this.startedAt = now;
    this.endsAt = this.config.durationSec ? now + this.config.durationSec * 1000 : 0;
    this.result = null;
    this.trimmedTo = 0;
    this.matchId = this.store.newId();
    this.mode.setup(this);

    this.store.matchStarted(this);
    // client nhận state mới thì xóa trắng, ô nhà tới sau trong gói 'b' đầu tiên
    this.broadcast('room:state', this.publicState(now));
    return true;
  }

  put(index, color) {
    this.board.set(index, color, 0);
    const packed = packPixel(index, color);
    this.pending.push(packed);
    this.history.push(packed, 0);
    this.changes++;
  }

  // trả về mã trong ERR, 0 là ok
  place(member, packed, now = Date.now()) {
    if (this.status !== 'playing') return ERR.NOT_PLAYING;
    if (!Number.isInteger(packed) || packed < 0 || packed > 0xffffffff) return ERR.INVALID;

    const index = pixelIndex(packed);
    let color = pixelColor(packed);
    if (index >= this.board.size || color >= PALETTE.length) return ERR.INVALID;
    if (now < member.nextAt - COOLDOWN_SLACK) return ERR.COOLDOWN;

    if (this.mode.colorFor) color = this.mode.colorFor(this, member, color);
    const err = this.mode.check(this, member, index, color);
    if (err) return err;

    const old = this.board.cells[index];
    if (old === color) return ERR.SAME;

    this.board.set(index, color, member.slot);
    this.mode.applied(this, member, index, old, color);

    const out = packPixel(index, color);
    this.pending.push(out);
    this.history.push(out, member.slot);
    this.changes++;
    member.placed++;
    member.nextAt = now + this.config.cooldownMs;

    if (this.mode.isOver(this)) this.end('complete', now);
    return ERR.OK;
  }

  clearRegion(x, y, w, h) {
    if (this.status !== 'playing') return 0;
    const x1 = Math.max(0, x);
    const y1 = Math.max(0, y);
    const x2 = Math.min(this.board.width, x + w);
    const y2 = Math.min(this.board.height, y + h);
    let cleared = 0;
    for (let cy = y1; cy < y2; cy++) {
      for (let cx = x1; cx < x2; cx++) {
        const i = this.board.index(cx, cy);
        if (this.board.cells[i] !== 0) {
          this.put(i, 0);
          cleared++;
        }
      }
    }
    return cleared;
  }

  end(reason, now = Date.now()) {
    if (this.status !== 'playing') return;
    this.flush();
    this.flushHistory(now);

    this.status = 'ended';
    this.result = {
      reason, // timeout | complete | stopped
      winner: this.mode.winner(this),
      teams: this.teams.map((t) => ({ name: t.name, color: t.color, score: t.score })),
      top: this.topPlayers(10),
      endedAt: now,
      durationMs: now - this.startedAt,
    };
    this.broadcast('room:state', this.publicState(now));
    this.store.matchEnded(this);
  }

  again() {
    if (this.status !== 'ended' || !this.mode.hasLobby) return false;
    this.status = 'lobby';
    for (const m of this.members.values()) {
      if (m.online > 0 && this.mode.hasTeams && m.team < 0) m.team = this.smallestTeam();
    }
    this.touched.clear();
    this.store.roomStatus(this.code, 'lobby');
    this.broadcast('room:state', this.publicState());
    return true;
  }

  close() {
    if (this.status === 'closed') return;
    if (this.status === 'playing') this.end('stopped');
    this.status = 'closed';
    this.store.roomStatus(this.code, 'closed');
    this.broadcast('room:state', this.publicState());
  }

  // roomManager gọi flush() mỗi 100ms, second() mỗi giây

  flush() {
    if (this.pending.length === 0) return;
    this.seq++;
    const buf = encodeBatch(this.seq, this.pending);
    this.pending = [];
    this.recent.push({ seq: this.seq, buf });
    if (this.recent.length > KEEP_BATCHES) this.recent.shift();
    this.broadcast('b', buf);
  }

  flushHistory(now) {
    if (this.history.length === 0) return;
    const data = encodeHistory(this.history);
    this.history = [];
    this.store.history(this, Math.max(0, now - this.startedAt), data);
  }

  second(now = Date.now()) {
    this.flushHistory(now);

    if (this.status === 'playing') {
      this.broadcast('score', this.scoreboard());
      if (this.endsAt && now >= this.endsAt) {
        this.end('timeout', now);
      } else if (++this.sinceSnapshot >= SNAPSHOT_EVERY) {
        this.saveSnapshot(now);
      }
    } else if (this.status === 'lobby' && this.touched.size > 0) {
      // sảnh chờ chỉ gửi phần thay đổi mỗi giây, gửi ngay từng lần vào/ra thì cả lớp vào cùng lúc là spam
      const upsert = [];
      const remove = [];
      for (const slot of this.touched) {
        const m = this.slots[slot];
        if (m.online > 0) upsert.push(this.brief(m));
        else remove.push(slot);
      }
      this.broadcast('lobby', { upsert, remove, online: this.online });
    }
    this.touched.clear();
  }

  saveSnapshot(now = Date.now()) {
    this.sinceSnapshot = 0;
    if (this.status !== 'playing' || this.changes === this.savedChanges) return;
    this.savedChanges = this.changes;
    this.store.snapshot(this, now);
  }

  scoreboard() {
    const data = { online: this.online, scores: this.teams.map((t) => t.score) };
    if (!this.mode.hasTeams) data.top = this.topPlayers(8);
    return data;
  }

  topPlayers(n) {
    const list = [];
    for (const m of this.members.values()) {
      if (m.placed > 0) list.push(m);
    }
    list.sort((a, b) => b.placed - a.placed);
    return list.slice(0, n).map((m) => ({ slot: m.slot, name: m.name, team: m.team, placed: m.placed }));
  }

  publicState(now = Date.now()) {
    const { width, height, cooldownMs, durationSec, teamCount } = this.config;
    return {
      code: this.code,
      name: this.name,
      mode: this.mode.id,
      status: this.status,
      round: this.round,
      config: { width, height, cooldownMs, durationSec, teamCount },
      teams: this.teams.map((t) => ({ name: t.name, color: t.color, score: t.score })),
      info: this.mode.clientInfo ? this.mode.clientInfo(this) : null,
      matchId: this.matchId ? String(this.matchId) : null,
      startedAt: this.startedAt,
      endsAt: this.endsAt,
      now,
      seq: this.seq,
      epoch: this.epoch,
      online: this.online,
      members: this.status === 'lobby' ? this.onlineMembers().map((m) => this.brief(m)) : undefined,
      result: this.result,
    };
  }

  // null = không bù được, client tải lại cả tranh
  missedSince(epoch, lastSeq) {
    if (epoch !== this.epoch || !Number.isInteger(lastSeq) || lastSeq > this.seq) return null;
    if (lastSeq === this.seq) return [];
    const oldest = this.recent.length ? this.recent[0].seq : this.seq + 1;
    if (lastSeq + 1 < oldest) return null;
    return this.recent.filter((b) => b.seq > lastSeq).map((b) => b.buf);
  }

  // nén sẵn rồi cache, cả lớp quét QR cùng lúc thì dùng chung
  snapshot() {
    if (!this.snap || this.snap.changes !== this.changes || this.snap.seq !== this.seq) {
      const raw = encodeSnapshot(this.seq, this.board.width, this.board.height, this.board.cells);
      this.snap = { changes: this.changes, seq: this.seq, raw, gzip: gzipSync(raw, { level: 1 }) };
    }
    return this.snap;
  }

  whoPlaced(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.board.size) return null;
    const member = this.slots[this.board.owner[index]];
    return member ? { name: member.name, team: member.team } : null;
  }

  // khôi phục sau khi server restart

  restore(match, batches = []) {
    this.matchId = match._id;
    this.round = match.round;
    this.startedAt = match.startedAt.getTime();
    this.endsAt = match.endsAt ? match.endsAt.getTime() : 0;
    this.trimmedTo = match.replayFrom || 0;
    this.board.load(match.board, match.owners);

    // server tắt ngang thì tranh lưu cuối có thể cũ tới 15s, đắp nốt các ô trong lịch sử ghi sau đó
    let maxSlot = 0;
    for (const data of batches) {
      for (let off = 0; off + HISTORY_ITEM_SIZE <= data.length; off += HISTORY_ITEM_SIZE) {
        const packed = data.readUInt32LE(off);
        const slot = data.readUInt16LE(off + 4);
        if (pixelIndex(packed) >= this.board.size) continue;
        this.board.set(pixelIndex(packed), pixelColor(packed), slot);
        maxSlot = Math.max(maxSlot, slot);
      }
    }

    for (const p of match.players) {
      const member = {
        uid: p.uid,
        slot: p.slot,
        name: p.name,
        userId: p.user ? String(p.user) : null,
        team: p.team,
        placed: p.placed,
        counted: p.placed,
        nextAt: 0,
        online: 0,
      };
      while (this.slots.length <= p.slot) this.slots.push(null);
      this.slots[p.slot] = member;
      this.members.set(member.uid, member);
    }
    // người vào sau lần lưu cuối không có trong players, chừa slot của họ ra kẻo người mới bị gán trùng
    while (this.slots.length <= maxSlot) this.slots.push(null);

    if (this.status === 'playing') {
      this.mode.setup(this);
    } else if (this.status === 'ended') {
      this.teams = match.teams.map((t) => ({ name: t.name, color: t.color, score: t.score }));
      this.result = {
        reason: match.reason,
        winner: match.winner,
        teams: this.teams.map((t) => ({ ...t })),
        top: this.topPlayers(10),
        endedAt: match.endedAt ? match.endedAt.getTime() : 0,
        durationMs: match.endedAt ? match.endedAt.getTime() - this.startedAt : 0,
      };
    }
    this.snap = null;
  }
}
