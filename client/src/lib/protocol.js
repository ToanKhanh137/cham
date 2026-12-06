// định dạng gói xem server/src/game/protocol.js

export const ERR = {
  OK: 0,
  NOT_PLAYING: 1,
  COOLDOWN: 2,
  INVALID: 3,
  RULE: 4,
  LOCKED: 5,
  NO_TEAM: 6,
  SAME: 7,
};

export function packPixel(index, color) {
  return ((index << 8) | color) >>> 0;
}

export function decodeBatch(buffer) {
  const view = new DataView(buffer);
  const pixels = new Uint32Array((view.byteLength - 4) / 4);
  for (let i = 0; i < pixels.length; i++) {
    pixels[i] = view.getUint32(4 + i * 4, true);
  }
  return { seq: view.getUint32(0, true), pixels };
}

export function decodeSnapshot(buffer) {
  const view = new DataView(buffer);
  return {
    seq: view.getUint32(0, true),
    width: view.getUint16(4, true),
    height: view.getUint16(6, true),
    cells: new Uint8Array(buffer, 8),
  };
}

// [t: u32][số ô: u32][mỗi ô: packed u32 + slot u16]
export function decodeReplay(buffer) {
  const view = new DataView(buffer);
  const frames = [];
  let total = 0;
  let off = 0;
  while (off + 8 <= view.byteLength) {
    const t = view.getUint32(off, true);
    const n = view.getUint32(off + 4, true);
    off += 8;
    const pixels = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      pixels[i] = view.getUint32(off + i * 6, true);
    }
    off += n * 6;
    total += n;
    frames.push({ t, pixels });
  }
  return { frames, total };
}

export function base64ToBytes(text) {
  const bin = atob(text);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export function bytesToBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}
