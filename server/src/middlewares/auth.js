import User from '../models/User.js';
import { verifyToken } from '../utils/tokens.js';
import { unauthorized, forbidden } from '../utils/HttpError.js';

// chỉ đọc token, chưa chặn. Route nào cần thì dùng mấy hàm bên dưới
export function readToken(req, res, next) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    try {
      req.user = verifyToken(header.slice(7));
    } catch {
      return next(unauthorized('Phiên đăng nhập đã hết hạn'));
    }
  }
  next();
}

export function requireAuth(req, res, next) {
  next(req.user ? undefined : unauthorized());
}

export function requireUser(req, res, next) {
  if (!req.user) return next(unauthorized());
  if (req.user.guest) return next(forbidden('Cần đăng nhập bằng tài khoản để dùng chức năng này'));
  next();
}

// admin thì hỏi lại DB, token cũ còn hạn 15 phút sau khi bị hạ quyền/khóa
export async function requireAdmin(req, res, next) {
  if (!req.user || req.user.guest) return next(unauthorized());
  const user = await User.findById(req.user.id).select('role banned');
  if (!user || user.banned || user.role !== 'admin') return next(forbidden());
  next();
}
