import rateLimit from 'express-rate-limit';
import config from '../config/index.js';

const WINDOW = 15 * 60 * 1000;

function limiter(limit, message) {
  return rateLimit({
    windowMs: WINDOW,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message },
  });
}

export const loginLimiter = limiter(
  config.loginRateLimit,
  'Bạn thử quá nhiều lần, đợi khoảng 15 phút rồi thử lại'
);

// khách để rộng: cả lớp dùng chung Wi-Fi trường là chung 1 IP
export const guestLimiter = limiter(config.guestRateLimit, 'Có quá nhiều người vào từ mạng này, thử lại sau ít phút');
