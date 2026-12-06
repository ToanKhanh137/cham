import test from 'node:test';
import assert from 'node:assert/strict';
import {
  packPixel,
  pixelIndex,
  pixelColor,
  encodeBatch,
  decodeBatch,
  encodeSnapshot,
  encodeHistory,
} from '../src/game/protocol.js';

test('đóng gói rồi mở lại một ô ra đúng vị trí và màu', () => {
  for (const [index, color] of [
    [0, 0],
    [1, 23],
    [999_999, 5], // ô cuối của tranh 1000x1000
    [0xffffff, 255], // giá trị lớn nhất nhét vừa 32 bit
  ]) {
    const packed = packPixel(index, color);
    assert.equal(pixelIndex(packed), index);
    assert.equal(pixelColor(packed), color);
    assert.ok(packed >= 0, 'số đóng gói không được âm');
  }
});

test('gói phát cho phòng: 4 byte seq + 4 byte mỗi ô', () => {
  const pixels = [packPixel(10, 3), packPixel(250_000, 17)];
  const buf = encodeBatch(42, pixels);
  assert.equal(buf.length, 4 + 2 * 4);
  assert.deepEqual(decodeBatch(buf), { seq: 42, pixels });
});

test('bản chụp tranh có phần đầu 8 byte rồi tới các ô', () => {
  const cells = Uint8Array.from([0, 1, 2, 3, 4, 5]);
  const buf = encodeSnapshot(7, 3, 2, cells);
  assert.equal(buf.readUInt32LE(0), 7);
  assert.equal(buf.readUInt16LE(4), 3);
  assert.equal(buf.readUInt16LE(6), 2);
  assert.deepEqual([...buf.subarray(8)], [0, 1, 2, 3, 4, 5]);
});

test('lịch sử: mỗi ô 6 byte gồm ô đã đóng gói và slot người đặt', () => {
  const buf = encodeHistory([packPixel(5, 9), 12, packPixel(6, 1), 300]);
  assert.equal(buf.length, 12);
  assert.equal(buf.readUInt32LE(0), packPixel(5, 9));
  assert.equal(buf.readUInt16LE(4), 12);
  assert.equal(buf.readUInt16LE(10), 300);
});
