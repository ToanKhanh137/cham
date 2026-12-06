import User from '../models/User.js';
import Session from '../models/Session.js';
import Room from '../models/Room.js';
import Match from '../models/Match.js';
import manager from '../game/roomManager.js';
import { badRequest, notFound } from '../utils/HttpError.js';
import { objectId } from '../utils/validate.js';

export async function overview(req, res) {
  const [users, openRooms, matches] = await Promise.all([
    User.estimatedDocumentCount(),
    Room.countDocuments({ status: { $in: ['lobby', 'playing'] } }),
    Match.countDocuments({ status: 'ended' }),
  ]);
  res.json({
    users,
    openRooms,
    matches,
    liveRooms: manager.stats().rooms,
    sockets: manager.io.engine.clientsCount,
    memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
    uptimeSec: Math.round(process.uptime()),
  });
}

export async function listUsers(req, res) {
  const q = String(req.query.q || '').trim().toLowerCase();
  const filter = {};
  if (q) {
    // escape kẻo chuỗi tìm kiếm thành regex
    const safe = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [{ username: new RegExp(safe) }, { displayName: new RegExp(safe, 'i') }];
  }
  const users = await User.find(filter).sort({ createdAt: -1 }).limit(50);
  res.json(
    users.map((u) => ({
      id: String(u._id),
      username: u.username,
      displayName: u.displayName,
      role: u.role,
      banned: u.banned,
      stats: u.stats,
      createdAt: u.createdAt,
    }))
  );
}

export async function setBanned(req, res) {
  const id = objectId(req.params.id);
  if (typeof req.body.banned !== 'boolean') throw badRequest('Thiếu trạng thái khóa');
  if (id === req.user.id) throw badRequest('Không tự khóa tài khoản của mình được');

  const user = await User.findById(id);
  if (!user) throw notFound('Không tìm thấy tài khoản');
  if (user.role === 'admin') throw badRequest('Không khóa được tài khoản admin');

  user.banned = req.body.banned;
  await user.save();
  // xóa phiên để không refresh được nữa
  if (user.banned) await Session.deleteMany({ user: user._id });
  res.json({ id, banned: user.banned });
}

export async function listRooms(req, res) {
  const rooms = await Room.find().sort({ createdAt: -1 }).limit(60);
  res.json(
    rooms.map((room) => {
      const live = manager.peek(room.code);
      return {
        code: room.code,
        name: room.name,
        mode: room.mode,
        ownerName: room.ownerName,
        isPublic: room.isPublic,
        status: live ? live.status : room.status,
        online: live ? live.online : 0,
        createdAt: room.createdAt,
      };
    })
  );
}
