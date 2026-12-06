import test from 'node:test';
import assert from 'node:assert/strict';
import { ERR, packPixel, decodeBatch } from '../src/game/protocol.js';
import { makeRoom, addPlayer } from './helpers.js';

const config = { width: 20, height: 20, cooldownMs: 5000, durationSec: 0, teamCount: 0 };

function freeRoom() {
  const made = makeRoom('free', config);
  made.room.start(0);
  return made;
}

test('chưa bắt đầu thì không đặt được ô', () => {
  const { room } = makeRoom('free', config);
  const an = addPlayer(room, 'An');
  assert.equal(room.place(an, packPixel(0, 5), 1000), ERR.NOT_PLAYING);
});

test('đặt ô xong phải chờ hết thời gian chờ mới đặt tiếp được', () => {
  const { room } = freeRoom();
  const an = addPlayer(room, 'An');

  assert.equal(room.place(an, packPixel(0, 5), 10_000), ERR.OK);
  assert.equal(room.place(an, packPixel(1, 5), 12_000), ERR.COOLDOWN);
  assert.equal(room.place(an, packPixel(1, 5), 15_000), ERR.OK);
  assert.equal(room.board.cells[1], 5);
  assert.equal(an.placed, 2);
});

test('thời gian chờ tính riêng từng người', () => {
  const { room } = freeRoom();
  const an = addPlayer(room, 'An');
  const binh = addPlayer(room, 'Bình');

  assert.equal(room.place(an, packPixel(0, 5), 10_000), ERR.OK);
  assert.equal(room.place(binh, packPixel(1, 6), 10_001), ERR.OK);
});

test('mở hai tab cùng một người thì vẫn chung một thời gian chờ', () => {
  const { room } = freeRoom();
  const tab1 = addPlayer(room, 'An');
  const tab2 = addPlayer(room, 'An');

  assert.equal(tab1, tab2);
  assert.equal(room.online, 1);
  assert.equal(room.place(tab1, packPixel(0, 5), 10_000), ERR.OK);
  assert.equal(room.place(tab2, packPixel(1, 5), 10_500), ERR.COOLDOWN);
});

test('tọa độ hoặc màu sai bị từ chối và không tốn lượt', () => {
  const { room } = freeRoom();
  const an = addPlayer(room, 'An');

  assert.equal(room.place(an, packPixel(400, 5), 10_000), ERR.INVALID); // ngoài tranh 20x20
  assert.equal(room.place(an, packPixel(0, 200), 10_000), ERR.INVALID); // không có màu 200
  assert.equal(room.place(an, -1, 10_000), ERR.INVALID);
  assert.equal(room.place(an, 1.5, 10_000), ERR.INVALID);
  assert.equal(room.place(an, 'abc', 10_000), ERR.INVALID);
  assert.equal(room.place(an, packPixel(0, 5), 10_000), ERR.OK);
});

test('tô lại đúng màu đang có thì không tính lượt', () => {
  const { room } = freeRoom();
  const an = addPlayer(room, 'An');
  const binh = addPlayer(room, 'Bình');

  room.place(an, packPixel(7, 5), 10_000);
  assert.equal(room.place(binh, packPixel(7, 5), 10_000), ERR.SAME);
  assert.equal(room.place(binh, packPixel(8, 5), 10_000), ERR.OK);
});

test('các ô đặt trong cùng một nhịp được gộp vào một gói, seq tăng dần', () => {
  const { room, sent } = freeRoom();
  const an = addPlayer(room, 'An');
  const binh = addPlayer(room, 'Bình');
  sent.length = 0;

  room.place(an, packPixel(3, 5), 10_000);
  room.place(binh, packPixel(4, 6), 10_000);
  room.flush();
  room.flush(); // không có gì mới thì không phát gói rỗng
  room.place(an, packPixel(5, 7), 20_000);
  room.flush();

  const batches = sent.filter((m) => m.event === 'b').map((m) => decodeBatch(m.payload));
  assert.equal(batches.length, 2);
  assert.deepEqual(batches[0], { seq: 1, pixels: [packPixel(3, 5), packPixel(4, 6)] });
  assert.deepEqual(batches[1], { seq: 2, pixels: [packPixel(5, 7)] });
});

test('nối lại: được gửi bù đúng những gói đã lỡ', () => {
  const { room } = freeRoom();
  const an = addPlayer(room, 'An');
  for (let i = 0; i < 5; i++) {
    room.place(an, packPixel(i, 5), 10_000 * (i + 1));
    room.flush();
  }

  assert.deepEqual(room.missedSince(room.epoch, 5), []);
  const missed = room.missedSince(room.epoch, 3);
  assert.deepEqual(
    missed.map((buf) => decodeBatch(buf).seq),
    [4, 5]
  );
});

test('nối lại: không bù được thì báo phải tải lại cả tranh', () => {
  const { room } = freeRoom();
  const an = addPlayer(room, 'An');
  for (let i = 0; i < 350; i++) {
    room.place(an, packPixel(i, 5), 10_000 * (i + 1));
    room.flush();
  }

  assert.equal(room.missedSince(room.epoch, 10), null, 'gói quá cũ, server không còn giữ');
  assert.equal(room.missedSince('epoch-cu', 349), null, 'khác ván');
  assert.equal(room.missedSince(room.epoch, 999), null, 'seq lớn hơn của server');
  assert.equal(room.missedSince(room.epoch, undefined), null, 'vào lần đầu');
  assert.equal(room.missedSince(room.epoch, 340).length, 10);
});

test('bản chụp tranh chứa cả những ô chưa kịp phát', () => {
  const { room } = freeRoom();
  const an = addPlayer(room, 'An');
  room.place(an, packPixel(9, 5), 10_000);

  const raw = room.snapshot().raw;
  assert.equal(raw.readUInt32LE(0), 0, 'chưa flush nên seq vẫn là 0');
  assert.equal(raw[8 + 9], 5);

  room.flush();
  assert.equal(room.snapshot().raw.readUInt32LE(0), 1, 'flush xong phải ra bản chụp mới với seq mới');
});

test('xem ai đã đặt một ô', () => {
  const { room } = freeRoom();
  const an = addPlayer(room, 'An');
  room.place(an, packPixel(9, 5), 10_000);

  assert.deepEqual(room.whoPlaced(9), { name: 'An', team: -1 });
  assert.equal(room.whoPlaced(10), null);
  assert.equal(room.whoPlaced(-1), null);
  assert.equal(room.whoPlaced(1e9), null);
});

test('người bị mời ra không vào lại được, chủ phòng thì không ai mời ra được', () => {
  const { room } = freeRoom();
  const an = addPlayer(room, 'An');
  const owner = room.join({ uid: 'u:owner', name: 'Chủ phòng', userId: 'owner' }).member;

  assert.equal(room.kick(an.slot), an);
  assert.deepEqual(room.join({ uid: an.uid, name: 'An', userId: null }), { error: 'banned' });
  assert.equal(room.kick(owner.slot), null);
  assert.equal(room.kick(999), null);
});

test('dọn một vùng: các ô về trống và được phát cho cả phòng', () => {
  const { room, sent } = freeRoom();
  const an = addPlayer(room, 'An');
  room.place(an, packPixel(room.board.index(2, 2), 5), 10_000);
  room.place(an, packPixel(room.board.index(3, 2), 5), 20_000);
  room.place(an, packPixel(room.board.index(15, 15), 5), 30_000);
  room.flush();
  sent.length = 0;

  assert.equal(room.clearRegion(0, 0, 10, 10), 2);
  room.flush();

  assert.equal(room.board.cells[room.board.index(2, 2)], 0);
  assert.equal(room.board.cells[room.board.index(15, 15)], 5, 'ô ngoài vùng không bị đụng tới');
  assert.equal(decodeBatch(sent.find((m) => m.event === 'b').payload).pixels.length, 2);
  assert.equal(room.whoPlaced(room.board.index(2, 2)), null);
});

test('sảnh chờ chỉ gửi phần thay đổi, người vào rồi ra ngay thì không gửi gì về họ', () => {
  const { room, sent } = makeRoom('territory', { ...config, teamCount: 2, durationSec: 60 });
  const an = addPlayer(room, 'An');
  const binh = addPlayer(room, 'Bình');
  room.leave(binh);
  room.second(1000);

  const lobby = sent.find((m) => m.event === 'lobby').payload;
  assert.deepEqual(lobby.upsert, [{ slot: an.slot, name: 'An', team: 0 }]);
  assert.deepEqual(lobby.remove, [binh.slot]);
  assert.equal(lobby.online, 1);

  sent.length = 0;
  room.second(2000);
  assert.equal(sent.length, 0, 'không có gì đổi thì không gửi');
});

test('người vào sau được xếp vào đội đang ít người hơn', () => {
  const { room } = makeRoom('territory', { ...config, teamCount: 3, durationSec: 60 });
  const teams = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((name) => addPlayer(room, name).team);
  assert.deepEqual(teams, [0, 1, 2, 0, 1, 2, 0]);
});

test('ván có giờ tự kết thúc khi hết giờ và gửi kết quả', () => {
  const { room, sent } = makeRoom('territory', { ...config, teamCount: 2, durationSec: 60 });
  addPlayer(room, 'An');
  room.start(0);
  room.second(59_000);
  assert.equal(room.status, 'playing');

  room.second(60_000);
  assert.equal(room.status, 'ended');
  assert.equal(room.result.reason, 'timeout');
  const last = sent.filter((m) => m.event === 'room:state').at(-1).payload;
  assert.equal(last.status, 'ended');
  assert.equal(last.result.winner, -1, 'hai đội bằng điểm thì hòa');
});

test('chơi ván mới: tranh và điểm được làm lại từ đầu', () => {
  const { room } = makeRoom('territory', { ...config, teamCount: 2, durationSec: 60 });
  const an = addPlayer(room, 'An', 0);
  room.start(0);
  const firstEpoch = room.epoch;
  room.place(an, packPixel(room.board.index(2, 0), 0), 1000);
  room.end('stopped', 5000);

  assert.equal(room.again(), true);
  assert.equal(room.status, 'lobby');
  room.start(10_000);

  assert.equal(room.round, 2);
  assert.notEqual(room.epoch, firstEpoch);
  assert.equal(an.placed, 0);
  assert.equal(room.board.cells[room.board.index(2, 0)], 0);
  assert.equal(room.teams[0].score, 4, 'chỉ còn 4 ô nhà (2x2)');
});
