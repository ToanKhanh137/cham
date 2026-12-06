import { randomInt } from 'node:crypto';
import Room from '../models/Room.js';
import Template from '../models/Template.js';
import manager from '../game/roomManager.js';
import { getMode } from '../game/modes/index.js';
import { boardSize } from '../game/modes/copy.js';
import { badRequest, forbidden, notFound } from '../utils/HttpError.js';
import { text, int, roomCode } from '../utils/validate.js';

const MAX_OPEN_ROOMS = 5;
// bỏ 0/O, 1/I/L cho đỡ đọc nhầm trên màn chiếu
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

async function newCode() {
  for (let attempt = 0; attempt < 5; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) code += CODE_CHARS[randomInt(CODE_CHARS.length)];
    if (!(await Room.exists({ code }))) return code;
  }
  throw new Error('Không sinh được mã phòng');
}

function summary(room) {
  const live = manager.peek(room.code);
  return {
    code: room.code,
    name: room.name,
    mode: room.mode,
    status: live ? live.status : room.status,
    ownerName: room.ownerName,
    isPublic: room.isPublic,
    width: room.config.width,
    height: room.config.height,
    online: live ? live.online : 0,
    createdAt: room.createdAt,
  };
}

export async function createRoom(req, res) {
  const mode = getMode(req.body.mode);
  if (!mode) throw badRequest('Chế độ chơi không hợp lệ');
  const { limits, defaults } = mode;

  const name = text(req.body.name, 'Tên phòng', { min: 2, max: 40 });
  const config = {
    cooldownMs: int(req.body.cooldownMs ?? defaults.cooldownMs, 'Thời gian chờ', limits.cooldownMs),
    durationSec: int(req.body.durationSec ?? defaults.durationSec, 'Thời lượng', limits.durationSec),
    teamCount: mode.hasTeams ? int(req.body.teamCount ?? defaults.teamCount, 'Số đội', limits.teamCount) : 0,
  };

  if (mode.needsTemplate) {
    const id = req.body.templateId;
    const template = typeof id === 'string' && /^[0-9a-f]{24}$/.test(id) ? await Template.findById(id) : null;
    if (!template) throw badRequest('Hãy chọn một tranh mẫu');
    config.template = {
      name: template.name,
      width: template.width,
      height: template.height,
      cells: template.cells,
    };
    Object.assign(config, boardSize(template, config.teamCount));
  } else {
    config.width = int(req.body.width ?? defaults.width, 'Chiều rộng tranh', limits.side);
    config.height = int(req.body.height ?? defaults.height, 'Chiều cao tranh', limits.side);
  }

  const open = await Room.countDocuments({ owner: req.user.id, status: { $in: ['lobby', 'playing'] } });
  if (open >= MAX_OPEN_ROOMS) {
    throw badRequest(`Bạn đang có ${open} phòng chưa đóng, hãy đóng bớt trước khi tạo phòng mới`);
  }

  const room = await Room.create({
    code: await newCode(),
    name,
    mode: mode.id,
    owner: req.user.id,
    ownerName: req.user.name,
    isPublic: req.body.isPublic === true,
    config,
  });
  manager.open(room);
  res.status(201).json({ code: room.code });
}

export async function listPublicRooms(req, res) {
  const rooms = await Room.find({ isPublic: true, status: { $in: ['lobby', 'playing'] } })
    .sort({ updatedAt: -1 })
    .limit(30);
  const list = rooms.map(summary).sort((a, b) => b.online - a.online);
  res.json(list);
}

export async function listMyRooms(req, res) {
  const rooms = await Room.find({ owner: req.user.id }).sort({ createdAt: -1 }).limit(50);
  res.json(rooms.map(summary));
}

export async function getRoom(req, res) {
  const room = await Room.findOne({ code: roomCode(req.params.code) });
  if (!room) throw notFound('Không tìm thấy phòng');
  res.json(summary(room));
}

export async function getBoard(req, res) {
  const game = await manager.get(roomCode(req.params.code));
  if (!game) throw notFound('Không tìm thấy phòng');

  const snap = game.snapshot();
  res.set('Content-Type', 'application/octet-stream');
  res.set('Cache-Control', 'no-store');
  if (req.acceptsEncodings('gzip')) {
    res.set('Content-Encoding', 'gzip');
    res.send(snap.gzip);
  } else {
    res.send(snap.raw);
  }
}

export async function closeRoom(req, res) {
  const code = roomCode(req.params.code);
  const room = await Room.findOne({ code });
  if (!room) throw notFound('Không tìm thấy phòng');
  if (String(room.owner) !== req.user.id && req.user.role !== 'admin') throw forbidden();

  const game = await manager.get(code);
  if (game) {
    game.close();
    manager.drop(code);
  } else {
    await Room.updateOne({ code }, { status: 'closed' });
  }
  res.status(204).end();
}
