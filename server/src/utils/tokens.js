import jwt from 'jsonwebtoken';
import { createHash, randomBytes } from 'node:crypto';
import config from '../config/index.js';

export function signAccessToken(user) {
  return jwt.sign({ name: user.displayName, role: user.role }, config.jwtSecret, {
    subject: String(user._id),
    expiresIn: config.accessTokenTtl,
  });
}

// khách không có refresh token, cho sống 12h để chơi hết buổi
export function signGuestToken(name) {
  return jwt.sign({ name, guest: true }, config.jwtSecret, {
    subject: randomBytes(9).toString('base64url'),
    expiresIn: config.guestTokenTtl,
  });
}

export function verifyToken(token) {
  const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  const guest = payload.guest === true;
  return {
    id: payload.sub,
    name: payload.name,
    guest,
    role: guest ? 'guest' : payload.role,
    uid: (guest ? 'g:' : 'u:') + payload.sub, // dùng làm khóa người chơi trong phòng
  };
}

export function newRefreshToken() {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}
