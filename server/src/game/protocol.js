// 1 ô = 1 số 32 bit: 24 bit cao là vị trí (y * width + x), 8 bit thấp là màu
// gói 'b':     [seq u32][ô u32][ô u32]...
// GET /board:  [seq u32][width u16][height u16][width*height byte màu]
// lịch sử:     [ô u32][slot u16], mỗi ô 6 byte
// tất cả little endian

export const ERR = {
  OK: 0,
  NOT_PLAYING: 1, // chưa bắt đầu / đã kết thúc
  COOLDOWN: 2,
  INVALID: 3,
  RULE: 4, // sai luật của chế độ
  LOCKED: 5, // ô nhà
  NO_TEAM: 6,
  SAME: 7, // đã đúng màu rồi
};

export function packPixel(index, color) {
  return ((index << 8) | color) >>> 0;
}

export function pixelIndex(packed) {
  return packed >>> 8;
}

export function pixelColor(packed) {
  return packed & 0xff;
}

export function encodeBatch(seq, pixels) {
  const buf = Buffer.allocUnsafe(4 + pixels.length * 4);
  buf.writeUInt32LE(seq, 0);
  for (let i = 0; i < pixels.length; i++) {
    buf.writeUInt32LE(pixels[i], 4 + i * 4);
  }
  return buf;
}

export function decodeBatch(buf) {
  const seq = buf.readUInt32LE(0);
  const pixels = [];
  for (let off = 4; off + 4 <= buf.length; off += 4) {
    pixels.push(buf.readUInt32LE(off));
  }
  return { seq, pixels };
}

export function encodeSnapshot(seq, width, height, cells) {
  const head = Buffer.allocUnsafe(8);
  head.writeUInt32LE(seq, 0);
  head.writeUInt16LE(width, 4);
  head.writeUInt16LE(height, 6);
  return Buffer.concat([head, Buffer.from(cells.buffer, cells.byteOffset, cells.byteLength)]);
}

export const HISTORY_ITEM_SIZE = 6;

export function encodeHistory(items) {
  // [packed, slot, packed, slot, ...]
  const n = items.length / 2;
  const buf = Buffer.allocUnsafe(n * HISTORY_ITEM_SIZE);
  for (let i = 0; i < n; i++) {
    buf.writeUInt32LE(items[i * 2], i * HISTORY_ITEM_SIZE);
    buf.writeUInt16LE(items[i * 2 + 1], i * HISTORY_ITEM_SIZE + 4);
  }
  return buf;
}
