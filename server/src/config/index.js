import 'dotenv/config';

const isProd = process.env.NODE_ENV === 'production';

const config = {
  isProd,
  port: Number(process.env.PORT) || 4000,
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/cham',
  jwtSecret: process.env.JWT_SECRET || 'chi-dung-khi-dev',
  // chỉ tắt khi buộc phải chạy http trên server, localhost vẫn nhận cookie Secure
  cookieSecure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : isProd,

  accessTokenTtl: '15m',
  guestTokenTtl: '12h',
  refreshTokenDays: 14,

  // chạy tải thử nhớ nâng GUEST_RATE_LIMIT (1000 bot chung 1 IP)
  loginRateLimit: Number(process.env.LOGIN_RATE_LIMIT) || 30,
  guestRateLimit: Number(process.env.GUEST_RATE_LIMIT) || 600,

  // phòng Tự do chỉ giữ chừng này giờ lịch sử để tua, cũ hơn thì gộp thành tranh nền
  historyKeepHours: Number(process.env.HISTORY_KEEP_HOURS) || 6,
};

if (isProd && !process.env.JWT_SECRET) {
  throw new Error('Thiếu JWT_SECRET trong môi trường production');
}

export default config;
