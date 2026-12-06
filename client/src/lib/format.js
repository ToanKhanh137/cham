// 125 -> "2:05"
export function clock(totalSeconds) {
  const s = Math.max(0, Math.ceil(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function duration(ms) {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} giây`;
  const m = Math.floor(s / 60);
  if (m < 60) return s % 60 ? `${m} phút ${s % 60} giây` : `${m} phút`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} giờ ${m % 60} phút` : `${h} giờ`;
}

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

export function dateTime(value) {
  return value ? dateFormat.format(new Date(value)) : '';
}

export const number = (n) => (n || 0).toLocaleString('vi-VN');

export const STATUS_TEXT = {
  lobby: 'Đang chờ',
  playing: 'Đang chơi',
  ended: 'Đã xong',
  closed: 'Đã đóng',
};
