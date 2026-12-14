import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { RoomManager } from '../src/game/roomManager.js';
import store, { drain } from '../src/game/store.js';
import Room from '../src/models/Room.js';
import Match from '../src/models/Match.js';
import PixelBatch from '../src/models/PixelBatch.js';
import { ERR, packPixel } from '../src/game/protocol.js';

// các test cần MongoDB thật (mongodb-memory-server tự dựng): khôi phục phòng, gộp lịch sử
let mongod;

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri('cham_test'));
});

after(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

// mỗi manager coi như một lần chạy server, không cần socket thật
function newManager() {
  const manager = new RoomManager();
  manager.io = { to: () => ({ emit() {} }) };
  return manager;
}

let count = 0;
function createRoom(mode, config) {
  count++;
  return Room.create({
    code: 'TEST' + String(count).padStart(2, '0'),
    name: 'Phòng thử ' + count,
    mode,
    owner: new mongoose.Types.ObjectId(),
    ownerName: 'Chủ phòng',
    config,
  });
}

const join = (game, name) => game.join({ uid: 'g:' + name, name, userId: null }).member;
const at = (x, y) => y * 20 + x;

test('tắt ngang giữa ván Chiếm đất: bật lại thì tranh, điểm, giờ kết thúc vẫn như cũ', async () => {
  const doc = await createRoom('territory', { width: 20, height: 20, cooldownMs: 1000, durationSec: 300, teamCount: 2 });
  const game = newManager().open(doc);
  const red = join(game, 'Đỏ');
  const blue = join(game, 'Xanh');
  const t0 = Date.now();
  game.start(t0);

  game.place(red, packPixel(at(2, 0), 0), t0 + 1000);
  game.place(blue, packPixel(at(17, 19), 0), t0 + 1000);
  game.flushHistory(t0 + 1000);
  game.saveSnapshot(t0 + 1500);
  // đặt sau lần lưu tranh cuối, mới kịp vào lịch sử thì server sập
  game.place(red, packPixel(at(3, 0), 0), t0 + 3000);
  game.flushHistory(t0 + 3000);
  await drain();

  const back = await newManager().get(doc.code);
  assert.notEqual(back, game);
  assert.equal(back.status, 'playing');
  assert.deepEqual([...back.board.cells], [...game.board.cells]);
  assert.deepEqual(
    back.teams.map((t) => t.score),
    game.teams.map((t) => t.score)
  );
  assert.deepEqual(
    back.teams.map((t) => t.score),
    [6, 5]
  );
  assert.equal(back.endsAt, game.endsAt);
  assert.deepEqual(back.whoPlaced(at(3, 0)), { name: 'Đỏ', team: 0 });
  assert.notEqual(back.epoch, game.epoch, 'đổi epoch để client tải lại cả tranh');

  const again = join(back, 'Đỏ');
  assert.equal(again.team, 0, 'vào lại vẫn ở đội cũ');
  assert.equal(back.place(again, packPixel(at(4, 0), 0), Date.now()), ERR.OK);
});

test('phòng Tự do: tranh và người đặt từng ô giống hệt lúc tắt', async () => {
  const doc = await createRoom('free', { width: 20, height: 20, cooldownMs: 1000, durationSec: 0, teamCount: 0 });
  const game = newManager().open(doc);
  const players = ['An', 'Bình', 'Chi'].map((name) => join(game, name));
  const t0 = game.startedAt;

  players.forEach((p, i) => game.place(p, packPixel(at(i, i), 8 + i), t0 + 1000));
  game.flushHistory(t0 + 1000);
  game.saveSnapshot(t0 + 1000);
  game.place(players[0], packPixel(at(1, 1), 4), t0 + 2500); // đè lên ô của Bình
  const late = join(game, 'Dũng'); // vào sau lần lưu cuối
  game.place(late, packPixel(at(5, 5), 20), t0 + 2500);
  game.flushHistory(t0 + 3000);
  await drain();

  const back = await newManager().get(doc.code);
  assert.deepEqual([...back.board.cells], [...game.board.cells]);
  assert.deepEqual([...back.board.owner], [...game.board.owner]);
  assert.equal(back.whoPlaced(at(1, 1)).name, 'An');

  const newcomer = join(back, 'Em');
  assert.ok(newcomer.slot > late.slot, 'người mới không được trùng slot với Dũng');
});

test('ván đã kết thúc thì bật lại vẫn thấy kết quả', async () => {
  const doc = await createRoom('territory', { width: 20, height: 20, cooldownMs: 1000, durationSec: 60, teamCount: 2 });
  const game = newManager().open(doc);
  const red = join(game, 'Đỏ');
  join(game, 'Xanh');
  const t0 = Date.now();
  game.start(t0);
  game.place(red, packPixel(at(2, 0), 0), t0 + 1000);
  game.end('timeout', t0 + 60_000);
  await drain();

  const back = await newManager().get(doc.code);
  assert.equal(back.status, 'ended');
  assert.equal(back.result.winner, 0);
  assert.deepEqual(
    back.result.teams.map((t) => t.score),
    [5, 4]
  );
});

test('tắt ngang lúc đang ghi kết quả thì không chơi tiếp ván đã xong', async () => {
  const doc = await createRoom('territory', { width: 20, height: 20, cooldownMs: 1000, durationSec: 60, teamCount: 2 });
  const game = newManager().open(doc);
  const red = join(game, 'Đỏ');
  join(game, 'Xanh');
  const t0 = Date.now();
  game.start(t0);
  game.place(red, packPixel(at(2, 0), 0), t0 + 1000);
  game.end('stopped', t0 + 5000);
  await drain();
  // giả như trận đã ghi xong mà phòng chưa kịp đổi sang ended
  await Room.updateOne({ code: doc.code }, { status: 'playing' });

  const back = await newManager().get(doc.code);
  assert.equal(back.status, 'ended');
  assert.equal((await Room.findOne({ code: doc.code })).status, 'ended');
});

// áp lịch sử lên một tấm tranh, giống trang xem lại làm
function replayOnto(cells, batches) {
  for (const b of batches) {
    for (let off = 0; off + 6 <= b.data.length; off += 6) {
      const packed = b.data.readUInt32LE(off);
      cells[packed >>> 8] = packed & 0xff;
    }
  }
  return cells;
}

test('phòng Tự do mở lâu: lịch sử cũ gộp thành tranh nền, tua từ tranh nền vẫn ra đúng tranh cuối', async () => {
  const doc = await createRoom('free', { width: 20, height: 20, cooldownMs: 1000, durationSec: 0, teamCount: 0 });
  const game = newManager().open(doc);
  const [a, b, c] = ['An', 'Bình', 'Chi'].map((name) => join(game, name));
  const t0 = game.startedAt;

  game.place(a, packPixel(at(0, 0), 8), t0 + 1000);
  game.place(b, packPixel(at(1, 0), 9), t0 + 1000);
  game.flushHistory(t0 + 1000);
  game.place(a, packPixel(at(0, 0), 10), t0 + 2000); // đè ô cũ
  game.place(c, packPixel(at(2, 0), 11), t0 + 2000);
  game.flushHistory(t0 + 2000);
  game.place(b, packPixel(at(1, 0), 4), t0 + 3000);
  game.flushHistory(t0 + 3000);

  store.trimHistory(game, 2000);
  store.trimHistory(game, 1500); // mốc cũ hơn mốc đã gộp thì bỏ qua
  await drain();

  const match = await Match.findById(game.matchId);
  assert.equal(match.replayFrom, 2000);
  assert.deepEqual([...match.replayBase.subarray(0, 3)], [10, 9, 11]);
  const left = await PixelBatch.find({ match: game.matchId }).sort({ t: 1 });
  assert.deepEqual(
    left.map((x) => x.t),
    [3000]
  );
  assert.deepEqual([...replayOnto(Buffer.from(match.replayBase), left)], [...game.board.cells]);

  // gộp tiếp thì chồng lên tranh nền cũ
  store.trimHistory(game, 3000);
  await drain();
  const again = await Match.findById(game.matchId);
  assert.deepEqual([...again.replayBase], [...game.board.cells]);
  assert.equal(await PixelBatch.countDocuments({ match: game.matchId }), 0);
});
