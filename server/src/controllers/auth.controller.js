import bcrypt from 'bcrypt';
import config from '../config/index.js';
import User from '../models/User.js';
import Session from '../models/Session.js';
import { badRequest, unauthorized, forbidden } from '../utils/HttpError.js';
import { text } from '../utils/validate.js';
import { signAccessToken, signGuestToken, newRefreshToken, hashToken, newGuestId, GUEST_ID } from '../utils/tokens.js';

const REFRESH_COOKIE = 'cham_rt';
const GUEST_COOKIE = 'cham_gid';
const REFRESH_MS = config.refreshTokenDays * 24 * 60 * 60 * 1000;
const USERNAME = /^[a-z0-9_]{3,20}$/;

const cookieOptions = {
  httpOnly: true, // JS không đọc được, XSS không lấy được
  sameSite: 'strict', // chặn CSRF
  secure: config.cookieSecure,
  path: '/api/auth',
  maxAge: REFRESH_MS,
};

function publicUser(user) {
  return {
    id: String(user._id),
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    stats: user.stats,
  };
}

async function startSession(res, user) {
  const refreshToken = newRefreshToken();
  await Session.create({
    user: user._id,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + REFRESH_MS),
  });
  res.cookie(REFRESH_COOKIE, refreshToken, cookieOptions);
  return { accessToken: signAccessToken(user), user: publicUser(user) };
}

function clearCookie(res) {
  res.clearCookie(REFRESH_COOKIE, { ...cookieOptions, maxAge: undefined });
}

export async function register(req, res) {
  const username = String(req.body.username || '').trim().toLowerCase();
  if (!USERNAME.test(username)) {
    throw badRequest('Tên đăng nhập gồm 3–20 ký tự, chỉ dùng chữ thường không dấu, số và dấu _');
  }
  const displayName = text(req.body.displayName, 'Tên hiển thị', { min: 2, max: 20 });
  const password = req.body.password;
  // bcrypt chỉ lấy 72 byte đầu
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
    throw badRequest('Mật khẩu phải dài từ 8 đến 72 ký tự');
  }

  if (await User.exists({ username })) throw badRequest('Tên đăng nhập này đã có người dùng');

  const passwordHash = await bcrypt.hash(password, 10);
  let user;
  try {
    user = await User.create({ username, displayName, passwordHash });
  } catch (err) {
    // 2 người đăng ký trùng tên cùng lúc thì unique index chặn
    if (err.code === 11000) throw badRequest('Tên đăng nhập này đã có người dùng');
    throw err;
  }
  res.status(201).json(await startSession(res, user));
}

export async function login(req, res) {
  const username = String(req.body.username || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  const user = await User.findOne({ username }).select('+passwordHash');
  const ok = user && (await bcrypt.compare(password, user.passwordHash));
  // không nói sai tên hay sai mật khẩu, tránh bị dò tài khoản
  if (!ok) throw unauthorized('Sai tên đăng nhập hoặc mật khẩu');
  if (user.banned) throw forbidden('Tài khoản này đã bị khóa');

  res.json(await startSession(res, user));
}

// token cũ còn dùng được thêm 20s chứ không xóa ngay: mở 2 tab hoặc F5 liên tục thì
// 2 request mang cùng 1 token, xóa ngay là request sau bị đá ra
const REUSE_WINDOW = 20 * 1000;

export async function refresh(req, res) {
  const token = req.cookies[REFRESH_COOKIE];
  if (!token) throw unauthorized();

  const session = await Session.findOne({ tokenHash: hashToken(token) });
  const user = session && session.expiresAt > new Date() ? await User.findById(session.user) : null;
  if (!user || user.banned) {
    clearCookie(res);
    throw unauthorized('Phiên đăng nhập đã hết hạn');
  }

  if (!session.rotated) {
    session.rotated = true;
    session.expiresAt = new Date(Date.now() + REUSE_WINDOW);
    await session.save();
  }
  res.json(await startSession(res, user));
}

export async function logout(req, res) {
  const token = req.cookies[REFRESH_COOKIE];
  if (token) await Session.deleteOne({ tokenHash: hashToken(token) });
  clearCookie(res);
  res.status(204).end();
}

export async function guest(req, res) {
  const name = text(req.body.name, 'Biệt danh', { min: 2, max: 20 });
  // giữ id khách trong cookie httpOnly: bị mời ra rồi xin biệt danh mới vẫn là người cũ,
  // muốn lách phải xóa cookie / mở ẩn danh. Id ngẫu nhiên 72 bit nên không đoán được id người khác
  let id = req.cookies[GUEST_COOKIE];
  if (typeof id !== 'string' || !GUEST_ID.test(id)) id = newGuestId();
  res.cookie(GUEST_COOKIE, id, { ...cookieOptions, maxAge: 365 * 24 * 60 * 60 * 1000 });
  res.json({ accessToken: signGuestToken(name, id), name });
}

export async function me(req, res) {
  if (req.user.guest) {
    return res.json({ guest: true, id: req.user.id, displayName: req.user.name });
  }
  const user = await User.findById(req.user.id);
  if (!user || user.banned) throw unauthorized();
  res.json(publicUser(user));
}
