// nhớ giữ giống hệt server/src/game/palette.js, đổi thứ tự màu là hỏng tranh cũ
export const PALETTE = [
  '#ffffff',
  '#d9dde3',
  '#8d949e',
  '#4a4f57',
  '#17181c',
  '#6b3f2a',
  '#b5733c',
  '#f2c9a0',
  '#c8102e',
  '#f0553a',
  '#f78f1e',
  '#ffd23f',
  '#fff3a3',
  '#b6e04a',
  '#45b649',
  '#1b7a43',
  '#2ec4b6',
  '#6fd3f7',
  '#2a7de1',
  '#1b3fa0',
  '#7b4bd1',
  '#c187f0',
  '#f06bb1',
  '#ffc2d9',
];

export const COLOR_NAMES = [
  'Trắng',
  'Xám sáng',
  'Xám',
  'Xám đậm',
  'Đen',
  'Nâu',
  'Nâu sáng',
  'Màu da',
  'Đỏ',
  'Đỏ cam',
  'Cam',
  'Vàng',
  'Vàng nhạt',
  'Xanh nõn chuối',
  'Xanh lá',
  'Xanh lá đậm',
  'Xanh ngọc',
  'Xanh da trời',
  'Xanh dương',
  'Xanh đậm',
  'Tím',
  'Tím nhạt',
  'Hồng',
  'Hồng nhạt',
];

// bảng màu dạng số 32 bit để ghi thẳng vào ImageData (little-endian nên là 0xAABBGGRR)
export const PALETTE_RGBA = new Uint32Array(
  PALETTE.map((hex) => {
    const n = parseInt(hex.slice(1), 16);
    const r = n >> 16;
    const g = (n >> 8) & 0xff;
    const b = n & 0xff;
    return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
  })
);

export function textOn(colorIndex) {
  const n = parseInt(PALETTE[colorIndex].slice(1), 16);
  const lum = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 0xff) + 0.114 * (n & 0xff);
  return lum > 150 ? '#17181c' : '#ffffff';
}
