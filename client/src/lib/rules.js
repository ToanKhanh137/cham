import { ERR } from './protocol.js';

// check trước ở client cho đỡ phải chờ server, server vẫn check lại hết
export function precheck(room, you, model, index, color) {
  const x = index % model.width;
  const y = (index - x) / model.width;
  const inside = (r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

  if (room.mode === 'territory') {
    if (you.team < 0) return ERR.NO_TEAM;
    if (room.info.bases.some(inside)) return ERR.LOCKED;
    const { cells, width, height } = model;
    const near =
      (x > 0 && cells[index - 1] === color) ||
      (x < width - 1 && cells[index + 1] === color) ||
      (y > 0 && cells[index - width] === color) ||
      (y < height - 1 && cells[index + width] === color);
    return near ? ERR.OK : ERR.RULE;
  }

  if (room.mode === 'copy') {
    if (you.team < 0) return ERR.NO_TEAM;
    return inside(room.info.regions[you.team]) ? ERR.OK : ERR.RULE;
  }

  return ERR.OK;
}

export function errorText(code, mode) {
  switch (code) {
    case ERR.NOT_PLAYING:
      return 'Ván chưa bắt đầu hoặc đã kết thúc';
    case ERR.COOLDOWN:
      return 'Chưa hết thời gian chờ';
    case ERR.RULE:
      return mode === 'copy' ? 'Chỉ tô được trong vùng của đội bạn' : 'Chỉ đặt được ô kề với ô của đội bạn';
    case ERR.LOCKED:
      return 'Ô nhà không đè được';
    case ERR.NO_TEAM:
      return 'Bạn chưa có đội';
    case ERR.INVALID:
      return 'Ô này không hợp lệ';
    default:
      return null;
  }
}
