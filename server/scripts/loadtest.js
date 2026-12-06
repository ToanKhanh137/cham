// tải thử: npm run loadtest -- --clients 1000 --seconds 60
// server nhớ chạy với GUEST_RATE_LIMIT=5000, không thì bot bị chặn lúc xin token
// độ trễ đo từ lúc bot gửi ô tới lúc nó thấy lại ô đó trong gói phát cho cả phòng
import { io } from 'socket.io-client';
import { packPixel } from '../src/game/protocol.js';
import { PALETTE } from '../src/game/palette.js';

function option(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const URL_BASE = String(option('url', 'http://localhost:4000')).replace(/\/$/, '');
const CLIENTS = Number(option('clients', 200));
const SECONDS = Number(option('seconds', 60));
const COOLDOWN = Number(option('cooldown', 5)); // giây
const SIZE = Number(option('size', 250));
const PER_SECOND = Number(option('ramp', 50)); // số bot vào phòng mỗi giây

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(URL_BASE + '/api' + path, { method, headers, body: body && JSON.stringify(body) });
  if (res.status === 429) {
    throw new Error('Bị giới hạn tần suất (429). Chạy server với GUEST_RATE_LIMIT=5000 rồi thử lại.');
  }
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${await res.text()}`);
  return res;
}

const stats = {
  connected: 0,
  failed: 0,
  dropped: 0,
  placed: 0,
  rejected: 0,
  batches: 0,
  bytes: 0,
  latencies: [], // ms, gửi ô -> thấy ô của mình
  joinTimes: [],
};

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length * p) / 100))];
}

function summarize(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    p50: Math.round(percentile(sorted, 50)),
    p95: Math.round(percentile(sorted, 95)),
    p99: Math.round(percentile(sorted, 99)),
    max: Math.round(sorted.at(-1) ?? 0),
  };
}

async function runBot(i, code, stopAt) {
  const started = performance.now();
  let token;
  try {
    const res = await api('/auth/guest', { method: 'POST', body: { name: 'Bot ' + (i + 1) } });
    token = (await res.json()).accessToken;
  } catch (err) {
    stats.failed++;
    if (stats.failed === 1) console.error('  ' + err.message);
    return;
  }

  const socket = io(URL_BASE, { transports: ['websocket'], auth: { token }, reconnection: false });
  let waiting = 0;
  let sentAt = 0;

  socket.on('b', (buf) => {
    stats.batches++;
    stats.bytes += buf.length;
    if (!waiting) return;
    for (let off = 4; off < buf.length; off += 4) {
      if (buf.readUInt32LE(off) === waiting) {
        stats.latencies.push(performance.now() - sentAt);
        waiting = 0;
        break;
      }
    }
  });

  socket.on('connect_error', () => stats.failed++);
  socket.on('disconnect', (reason) => {
    stats.connected--;
    if (reason !== 'io client disconnect') stats.dropped++;
  });

  socket.on('connect', async () => {
    stats.connected++;
    const joined = await socket.emitWithAck('room:join', { code });
    if (joined.error) {
      stats.failed++;
      return socket.disconnect();
    }
    await api(`/rooms/${code}/board`).then((res) => res.arrayBuffer());
    stats.joinTimes.push(performance.now() - started);

    // lệch pha để 1000 bot không bấm cùng lúc
    await sleep(Math.random() * COOLDOWN * 1000);
    while (socket.connected && Date.now() < stopAt) {
      const packed = packPixel(Math.floor(Math.random() * SIZE * SIZE), 1 + Math.floor(Math.random() * (PALETTE.length - 1)));
      waiting = packed;
      sentAt = performance.now();
      const err = await socket.emitWithAck('p', packed);
      if (err === 0) stats.placed++;
      else {
        stats.rejected++;
        waiting = 0;
      }
      await sleep(COOLDOWN * 1000 + 50 + Math.random() * 400);
    }
    socket.disconnect();
  });
}

console.log(`Tải thử ${URL_BASE}: ${CLIENTS} bot, ${SECONDS} giây, tranh ${SIZE}x${SIZE}, chờ ${COOLDOWN} giây mỗi ô\n`);

const username = 'tai_thu_' + Date.now().toString(36);
const owner = await api('/auth/register', {
  method: 'POST',
  body: { username, displayName: 'Tải thử', password: 'tai-thu-' + Math.random().toString(36).slice(2) },
}).then((res) => res.json());

const { code } = await api('/rooms', {
  method: 'POST',
  token: owner.accessToken,
  body: { name: `Tải thử ${CLIENTS} bot`, mode: 'free', width: SIZE, height: SIZE, cooldownMs: COOLDOWN * 1000 },
}).then((res) => res.json());
console.log(`Phòng ${code} đã mở, bắt đầu cho bot vào (${PER_SECOND} bot mỗi giây)...`);

const startedAt = Date.now();
const stopAt = startedAt + (CLIENTS / PER_SECOND + SECONDS) * 1000;

const health = [];
const reporter = setInterval(async () => {
  let server = null;
  try {
    server = await api('/health').then((res) => res.json());
    health.push(server);
  } catch {
    // server quá tải không trả lời kịp thì thôi
  }
  const lat = summarize(stats.latencies.slice(-2000));
  console.log(
    `  ${String(stats.connected).padStart(5)} đang nối | ${String(stats.placed).padStart(7)} ô đã đặt | ` +
      `trễ p50 ${lat.p50} ms, p95 ${lat.p95} ms` +
      (server ? ` | server: ${server.memoryMb} MB, event loop p99 ${server.loopDelayMs.p99} ms` : '')
  );
}, 5000);

const bots = [];
for (let i = 0; i < CLIENTS; i++) {
  bots.push(runBot(i, code, stopAt));
  if ((i + 1) % PER_SECOND === 0) await sleep(1000);
}
await Promise.all(bots);

while (Date.now() < stopAt) await sleep(500);
const seconds = (Date.now() - startedAt) / 1000;
await sleep(1500);
clearInterval(reporter);

await api('/rooms/' + code, { method: 'DELETE', token: owner.accessToken });

const lat = summarize(stats.latencies);
const join = summarize(stats.joinTimes);
const loopP99 = health.length ? Math.max(...health.map((h) => h.loopDelayMs.p99)) : 0;
const memory = health.length ? Math.max(...health.map((h) => h.memoryMb)) : 0;

console.log('\nKết quả');
console.table({
  'Bot vào được phòng': `${stats.joinTimes.length} / ${CLIENTS}`,
  'Không nối được': stats.failed,
  'Rớt giữa chừng': stats.dropped,
  'Ô đã đặt': stats.placed,
  'Bị từ chối': stats.rejected,
  'Ô mỗi giây (trung bình)': (stats.placed / seconds).toFixed(1),
  'Gói nhận được mỗi giây (cả đàn bot)': Math.round(stats.batches / seconds),
  'Dữ liệu tranh nhận về (Mbit/s, cả đàn bot)': ((stats.bytes * 8) / seconds / 1e6).toFixed(2),
  'Trễ đặt ô -> thấy ô (ms)': `p50 ${lat.p50} · p95 ${lat.p95} · p99 ${lat.p99} · max ${lat.max}`,
  'Thời gian vào phòng (ms)': `p50 ${join.p50} · p95 ${join.p95} · max ${join.max}`,
  'Server: event loop p99 cao nhất (ms)': loopP99,
  'Server: bộ nhớ cao nhất (MB)': memory,
});
process.exit(stats.failed + stats.dropped > 0 ? 1 : 0);
