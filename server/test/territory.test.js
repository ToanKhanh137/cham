import test from 'node:test';
import assert from 'node:assert/strict';
import { ERR } from '../src/game/protocol.js';
import { TEAMS } from '../src/game/palette.js';
import { makeRoom, addPlayer, placeAt, now } from './helpers.js';

// Bàn 20x20, 2 đội: nhà đội 0 là ô (0..1, 0..1), nhà đội 1 là ô (18..19, 18..19)
function start(teamCount = 2) {
  const { room, sent } = makeRoom('territory', {
    width: 20,
    height: 20,
    cooldownMs: 1000,
    durationSec: 300,
    teamCount,
  });
  const red = addPlayer(room, 'Đỏ', 0);
  const blue = addPlayer(room, 'Xanh', 1);
  room.start(0);
  return { room, sent, red, blue };
}

test('bắt đầu ván: mỗi đội có sẵn ô nhà ở một góc', () => {
  const { room } = start();
  assert.equal(room.board.cells[room.board.index(0, 0)], TEAMS[0].color);
  assert.equal(room.board.cells[room.board.index(1, 1)], TEAMS[0].color);
  assert.equal(room.board.cells[room.board.index(19, 19)], TEAMS[1].color);
  assert.equal(room.board.cells[room.board.index(2, 2)], 0);
  assert.deepEqual(
    room.teams.map((t) => t.score),
    [4, 4]
  );
});

test('4 đội thì 4 góc', () => {
  const { room } = start(4);
  const corner = (x, y) => room.board.cells[room.board.index(x, y)];
  assert.deepEqual(
    [corner(0, 0), corner(19, 19), corner(19, 0), corner(0, 19)],
    TEAMS.map((t) => t.color)
  );
});

test('chỉ đặt được ô kề cạnh với ô của đội mình', () => {
  const { room, red } = start();
  assert.equal(placeAt(room, red, 10, 10), ERR.RULE);
  assert.equal(placeAt(room, red, 2, 2), ERR.RULE, 'kề chéo không tính');
  assert.equal(placeAt(room, red, 2, 0), ERR.OK);
  assert.equal(placeAt(room, red, 3, 0), ERR.OK, 'ô vừa chiếm cũng dùng để đi tiếp được');
  assert.equal(room.teams[0].score, 6);
});

test('màu luôn là màu đội, client gửi màu gì cũng vậy', () => {
  const { room, red } = start();
  assert.equal(placeAt(room, red, 2, 0, TEAMS[1].color), ERR.OK);
  assert.equal(room.board.cells[room.board.index(2, 0)], TEAMS[0].color);
});

test('mép tranh: ô ở đầu dòng dưới không tính là kề ô cuối dòng trên', () => {
  // tranh lưu mảng 1 chiều nên (19, y) và (0, y+1) nằm cạnh nhau trong mảng
  const { room, red } = start();
  for (let x = 2; x < 20; x++) placeAt(room, red, x, 0);
  for (let y = 1; y <= 5; y++) placeAt(room, red, 19, y);
  assert.equal(room.board.cells[room.board.index(19, 5)], TEAMS[0].color);
  assert.equal(placeAt(room, red, 0, 6), ERR.RULE);

  // Chiều ngược lại: có ô ở mép trái (0, 4), thử ô ở mép phải dòng trên (19, 3)
  const other = start();
  for (let y = 2; y <= 4; y++) placeAt(other.room, other.red, 0, y);
  assert.equal(placeAt(other.room, other.red, 19, 3), ERR.RULE);
});

test('đè lên ô đối phương: mình thêm một, họ mất một', () => {
  const { room, red, blue } = start();
  // Xanh đi dọc cột 18 từ nhà lên, Đỏ đi ngang hàng 0 rồi dọc cột 19 xuống
  placeAt(room, blue, 18, 17);
  for (let x = 2; x < 20; x++) placeAt(room, red, x, 0);
  for (let y = 1; y <= 17; y++) placeAt(room, red, 19, y);
  const before = room.teams.map((t) => t.score);

  assert.equal(placeAt(room, red, 18, 17), ERR.OK);
  assert.deepEqual(
    room.teams.map((t) => t.score),
    [before[0] + 1, before[1] - 1]
  );
  assert.equal(room.board.cells[room.board.index(18, 17)], TEAMS[0].color);
});

test('ô nhà không bị đè', () => {
  const { room, red } = start();
  for (let x = 2; x < 20; x++) placeAt(room, red, x, 0);
  for (let y = 1; y <= 17; y++) placeAt(room, red, 19, y);

  assert.equal(placeAt(room, red, 19, 18), ERR.LOCKED);
  assert.equal(room.board.cells[room.board.index(19, 18)], TEAMS[1].color);
});

test('ô đã là của đội mình thì không tính lượt', () => {
  const { room, red } = start();
  placeAt(room, red, 2, 0);
  assert.equal(placeAt(room, red, 2, 0), ERR.SAME);
});

test('người chưa có đội không đặt được', () => {
  const { room } = start();
  const guest = addPlayer(room, 'Khách', -1);
  assert.equal(placeAt(room, guest, 2, 0), ERR.NO_TEAM);
});

test('hết giờ: đội nhiều ô hơn thắng', () => {
  const { room, red } = start();
  placeAt(room, red, 2, 0);
  placeAt(room, red, 3, 0);
  room.end('timeout', now());

  assert.equal(room.result.winner, 0);
  assert.deepEqual(
    room.result.teams.map((t) => t.score),
    [6, 4]
  );
  assert.equal(room.result.top[0].name, 'Đỏ');
});

test('đếm lại điểm từ bàn khớp với điểm cộng dồn trong lúc chơi', () => {
  const { room, red, blue } = start();
  placeAt(room, red, 2, 0);
  placeAt(room, red, 2, 1);
  placeAt(room, blue, 17, 19);
  const running = room.teams.map((t) => t.score);

  room.mode.recount(room);
  assert.deepEqual(
    room.teams.map((t) => t.score),
    running
  );
});
