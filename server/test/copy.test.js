import test from 'node:test';
import assert from 'node:assert/strict';
import { ERR } from '../src/game/protocol.js';
import { boardSize, GAP } from '../src/game/modes/copy.js';
import { parseSample, SAMPLES } from '../src/utils/seed.js';
import { makeRoom, addPlayer, placeAt } from './helpers.js';

// mẫu 3x2, 4 ô cần tô:
//   5 5 .
//   . 9 9
const template = { name: 'thử', width: 3, height: 2, cells: Uint8Array.from([5, 5, 0, 0, 9, 9]) };

function start() {
  const size = boardSize(template, 2);
  const { room, sent } = makeRoom('copy', {
    ...size,
    cooldownMs: 1000,
    durationSec: 300,
    teamCount: 2,
    template,
  });
  const a = addPlayer(room, 'A', 0);
  const b = addPlayer(room, 'B', 1);
  room.start(0);
  return { room, sent, a, b };
}

const scores = (room) => room.teams.map((t) => t.score);

test('bàn gồm các vùng xếp ngang, cách nhau một khoảng trống', () => {
  assert.deepEqual(boardSize(template, 2), { width: 3 + GAP + 3, height: 2 });
  assert.deepEqual(boardSize(template, 4), { width: 4 * 3 + 3 * GAP, height: 2 });

  const { room } = start();
  const info = room.publicState().info;
  assert.deepEqual(info.regions, [
    { x: 0, y: 0, w: 3, h: 2 },
    { x: 3 + GAP, y: 0, w: 3, h: 2 },
  ]);
  assert.equal(info.target, 4);
});

test('chỉ được tô trong vùng của đội mình', () => {
  const { room, a, b } = start();
  assert.equal(placeAt(room, a, 0, 0, 5), ERR.OK);
  assert.equal(placeAt(room, a, 5, 0, 5), ERR.RULE, 'vùng của đội kia');
  assert.equal(placeAt(room, a, 3, 0, 5), ERR.RULE, 'khoảng trống giữa hai vùng');
  assert.equal(placeAt(room, b, 5, 0, 5), ERR.OK);
  assert.equal(placeAt(room, b, 0, 0, 5), ERR.RULE);
});

test('tô đúng được điểm, tô sai màu thì không', () => {
  const { room, a } = start();
  placeAt(room, a, 0, 0, 5);
  assert.deepEqual(scores(room), [1, 0]);
  placeAt(room, a, 1, 0, 9); // sai màu
  assert.deepEqual(scores(room), [1, 0]);
  placeAt(room, a, 1, 0, 5); // sửa lại cho đúng
  assert.deepEqual(scores(room), [2, 0]);
  placeAt(room, a, 0, 0, 9); // phá ô đang đúng
  assert.deepEqual(scores(room), [1, 0]);
});

test('tô lem ra chỗ mẫu để trống bị trừ điểm, xóa đi thì được lại', () => {
  const { room, a } = start();
  placeAt(room, a, 0, 0, 5);
  placeAt(room, a, 1, 0, 5);
  placeAt(room, a, 2, 0, 5); // ô này mẫu để trống
  assert.deepEqual(scores(room), [1, 0]);
  placeAt(room, a, 2, 0, 0); // tô trắng lại
  assert.deepEqual(scores(room), [2, 0]);
});

test('điểm không xuống dưới 0', () => {
  const { room, a } = start();
  placeAt(room, a, 2, 0, 5);
  placeAt(room, a, 0, 1, 5);
  assert.deepEqual(scores(room), [0, 0]);
});

test('khớp hết mà còn ô lem thì chưa thắng', () => {
  const { room, a } = start();
  placeAt(room, a, 2, 0, 7); // lem
  placeAt(room, a, 0, 0, 5);
  placeAt(room, a, 1, 0, 5);
  placeAt(room, a, 1, 1, 9);
  placeAt(room, a, 2, 1, 9);
  assert.equal(room.status, 'playing');

  placeAt(room, a, 2, 0, 0);
  assert.equal(room.status, 'ended');
});

test('đội khớp 100% trước thắng ngay, ván kết thúc luôn', () => {
  const { room, sent, a, b } = start();
  placeAt(room, b, 5, 0, 5);
  placeAt(room, a, 0, 0, 5);
  placeAt(room, a, 1, 0, 5);
  placeAt(room, a, 1, 1, 9);
  assert.equal(room.status, 'playing');
  assert.equal(placeAt(room, a, 2, 1, 9), ERR.OK);

  assert.equal(room.status, 'ended');
  assert.equal(room.result.reason, 'complete');
  assert.equal(room.result.winner, 0);
  assert.deepEqual(scores(room), [4, 1]);
  assert.equal(placeAt(room, b, 6, 0, 5), ERR.NOT_PLAYING);

  // ô cuối phải được phát trước tin kết thúc
  const events = sent.map((m) => m.event);
  assert.ok(events.lastIndexOf('b') < events.lastIndexOf('room:state'));
});

test('hết giờ thì đội điểm cao hơn thắng, bằng điểm thì hòa', () => {
  const first = start();
  placeAt(first.room, first.b, 5, 0, 5);
  first.room.end('timeout');
  assert.equal(first.room.result.winner, 1);

  const second = start();
  placeAt(second.room, second.a, 0, 0, 5);
  placeAt(second.room, second.b, 5, 0, 5);
  second.room.end('timeout');
  assert.equal(second.room.result.winner, -1);
});

test('đếm lại điểm từ bàn khớp với điểm cộng dồn', () => {
  const { room, a, b } = start();
  placeAt(room, a, 0, 0, 5);
  placeAt(room, a, 2, 0, 3);
  placeAt(room, a, 1, 1, 9);
  placeAt(room, b, 5, 0, 5);
  const running = scores(room);

  room.mode.recount(room);
  assert.deepEqual(scores(room), running);
});

test('các tranh mẫu có sẵn đều hợp lệ', () => {
  for (const sample of SAMPLES) {
    const tpl = parseSample(sample);
    assert.equal(tpl.cells.length, tpl.width * tpl.height, sample.name);
    assert.ok(tpl.cells.filter((c) => c !== 0).length >= 4, sample.name);
  }
});
