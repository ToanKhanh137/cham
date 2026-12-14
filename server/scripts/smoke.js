// chạy thử nhanh các luồng chính trên server đang chạy: npm run smoke
// nên chạy sau khi sửa gì lớn hoặc sau khi deploy
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';
import { packPixel, decodeBatch, ERR } from '../src/game/protocol.js';
import { TEAMS } from '../src/game/palette.js';

const BASE = process.argv[2] || 'http://localhost:4000';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(path, { method = 'GET', body, token, cookie } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(BASE + '/api' + path, { method, headers, body: body && JSON.stringify(body) });
  const type = res.headers.get('content-type') || '';
  const data = type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer());
  const setCookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  return { status: res.status, data, cookie: setCookie };
}

function connect(token) {
  const socket = io(BASE, { transports: ['websocket'], auth: { token } });
  socket.batches = [];
  socket.states = [];
  socket.on('b', (buf) => socket.batches.push(decodeBatch(Buffer.from(buf))));
  socket.on('room:state', (s) => socket.states.push(s));
  return new Promise((resolve, reject) => {
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', reject);
  });
}

const ask = (socket, event, arg) => socket.emitWithAck(event, arg);

function step(name) {
  console.log('  ✓ ' + name);
}

// --- tài khoản ---
const suffix = Date.now().toString(36);
const reg = await api('/auth/register', {
  method: 'POST',
  body: { username: 'thu_' + suffix, displayName: 'Chủ phòng thử', password: 'matkhau-thu-123' },
});
assert.equal(reg.status, 201, JSON.stringify(reg.data));
assert.ok(reg.cookie.startsWith('cham_rt='));
let owner = reg.data.accessToken;
step('đăng ký');

const dup = await api('/auth/register', {
  method: 'POST',
  body: { username: 'thu_' + suffix, displayName: 'Trùng tên', password: 'matkhau-thu-123' },
});
assert.equal(dup.status, 400);

const bad = await api('/auth/login', { method: 'POST', body: { username: 'thu_' + suffix, password: 'sai' } });
assert.equal(bad.status, 401);
const login = await api('/auth/login', {
  method: 'POST',
  body: { username: 'thu_' + suffix, password: 'matkhau-thu-123' },
});
assert.equal(login.status, 200);
step('đăng nhập, sai mật khẩu bị từ chối');

const refreshed = await api('/auth/refresh', { method: 'POST', cookie: login.cookie });
assert.equal(refreshed.status, 200);
assert.notEqual(refreshed.cookie, login.cookie, 'mỗi lần refresh phải ra refresh token mới');
owner = refreshed.data.accessToken;
// 2 tab cùng refresh 1 token: tab sau vẫn phải được
const second = await api('/auth/refresh', { method: 'POST', cookie: login.cookie });
assert.equal(second.status, 200);
assert.equal((await api('/auth/logout', { method: 'POST', cookie: second.cookie })).status, 204);
const afterLogout = await api('/auth/refresh', { method: 'POST', cookie: second.cookie });
assert.equal(afterLogout.status, 401, 'đăng xuất rồi thì refresh token đó phải hết dùng được');
assert.equal((await api('/auth/refresh', { method: 'POST', cookie: 'cham_rt=khong-co-that' })).status, 401);
step('refresh token được đổi mới mỗi lần dùng, đăng xuất là hết hiệu lực');

const guestRes = await api('/auth/guest', { method: 'POST', body: { name: 'Khách thử' } });
const guest = guestRes.data.accessToken;
assert.equal((await api('/rooms', { method: 'POST', token: guest, body: {} })).status, 403);
assert.equal((await api('/rooms/mine')).status, 401);
assert.equal((await api('/admin/users', { token: owner })).status, 403);
step('khách không tạo được phòng, người thường không vào được trang quản trị');

// --- chiếm đất ---
const created = await api('/rooms', {
  method: 'POST',
  token: owner,
  body: { name: 'Thử chiếm đất', mode: 'territory', width: 20, height: 20, cooldownMs: 300, durationSec: 60, teamCount: 2 },
});
assert.equal(created.status, 201, JSON.stringify(created.data));
const code = created.data.code;

const s1 = await connect(owner);
const s2 = await connect(guest);
const j1 = await ask(s1, 'room:join', { code });
const j2 = await ask(s2, 'room:join', { code });
assert.equal(j1.state.status, 'lobby');
assert.equal(j1.you.canManage, true);
assert.equal(j2.you.canManage, false);
assert.deepEqual([j1.you.team, j2.you.team], [0, 1]);
assert.ok((await ask(s2, 'room:start')).error, 'khách không bắt đầu ván được');
step('tạo phòng, hai người vào sảnh chờ và được chia hai đội');

assert.deepEqual(await ask(s1, 'room:start'), { ok: true });
await sleep(300);
assert.equal(s2.states.at(-1).status, 'playing');
assert.equal(s2.batches[0].seq, 1);
assert.equal(s2.batches[0].pixels.length, 8, '2 đội x 4 ô nhà');

const at = (x, y) => y * 20 + x;
assert.equal(await ask(s1, 'p', packPixel(at(10, 10), 0)), ERR.RULE);
assert.equal(await ask(s1, 'p', packPixel(at(2, 0), 0)), ERR.OK);
assert.equal(await ask(s1, 'p', packPixel(at(3, 0), 0)), ERR.COOLDOWN);
await sleep(350);
assert.equal(await ask(s1, 'p', packPixel(at(3, 0), 0)), ERR.OK);
await sleep(250);
const seen = s2.batches.flatMap((b) => b.pixels);
assert.ok(seen.includes(packPixel(at(2, 0), TEAMS[0].color)), 'người kia phải thấy ô vừa đặt');
step('bắt đầu ván, đặt ô đúng luật thì cả phòng thấy, sai luật và chưa hết chờ bị từ chối');

const board = await api(`/rooms/${code}/board`);
assert.equal(board.data.readUInt16LE(4), 20);
assert.equal(board.data[8 + at(2, 0)], TEAMS[0].color);
assert.equal(board.data.length, 8 + 400);
assert.deepEqual(await ask(s2, 'pixel:who', at(2, 0)), { name: 'Chủ phòng thử', team: 0 });
step('tải cả tranh qua HTTP, xem được ai đặt ô');

// rớt mạng rồi vào lại phải được gửi bù
const lastSeq = s2.batches.at(-1).seq;
const epoch = s2.states.at(-1).epoch;
s2.disconnect();
await sleep(350);
assert.equal(await ask(s1, 'p', packPixel(at(4, 0), 0)), ERR.OK);
await sleep(250);
const s3 = await connect(guest);
const back = await ask(s3, 'room:join', { code, lastSeq, epoch });
assert.equal(back.resync, false);
await sleep(100);
assert.ok(s3.batches.flatMap((b) => b.pixels).includes(packPixel(at(4, 0), TEAMS[0].color)));
assert.equal(back.you.team, 1, 'vẫn ở đội cũ');
step('rớt mạng rồi vào lại được gửi bù những ô đã lỡ');

assert.deepEqual(await ask(s1, 'room:end'), { ok: true });
await sleep(500);
const ended = s3.states.at(-1);
assert.equal(ended.status, 'ended');
assert.equal(ended.result.winner, 0);
const matchId = ended.matchId;

const match = await api('/matches/' + matchId, { token: guest });
assert.equal(match.status, 200, JSON.stringify(match.data));
assert.equal(match.data.winner, 0);
assert.equal(match.data.top[0].placed, 3);
assert.equal((await api('/matches/' + matchId)).status, 403, 'phòng riêng: người ngoài không xem được trận');
const replay = await api(`/matches/${matchId}/replay`, { token: owner });
let items = 0;
for (let off = 0; off < replay.data.length; ) {
  const n = replay.data.readUInt32LE(off + 4);
  items += n;
  off += 8 + n * 6;
}
assert.equal(items, 8 + 3, '8 ô nhà + 3 ô đã đặt');
const mine = await api('/matches', { token: owner });
assert.equal(mine.data[0].id, matchId);
assert.equal(mine.data[0].myPixels, 3);
step('kết thúc ván: có kết quả, lịch sử trận và dữ liệu tua lại');

assert.deepEqual(await ask(s1, 'room:again'), { ok: true });
await sleep(100);
assert.equal(s3.states.at(-1).status, 'lobby');
assert.equal((await api('/rooms/' + code, { method: 'DELETE', token: guest })).status, 403);
assert.equal((await api('/rooms/' + code, { method: 'DELETE', token: owner })).status, 204);
await sleep(100);
assert.equal(s3.states.at(-1).status, 'closed');
step('chơi ván mới rồi đóng phòng');

// --- tự do ---
const free = await api('/rooms', {
  method: 'POST',
  token: owner,
  body: { name: 'Thử tự do', mode: 'free', width: 32, height: 32, cooldownMs: 1000, isPublic: true },
});
assert.equal(free.status, 201, JSON.stringify(free.data));
const f = await ask(s1, 'room:join', { code: free.data.code });
assert.equal(f.state.status, 'playing', 'phòng Tự do mở ngay, không có sảnh chờ');
assert.equal(await ask(s1, 'p', packPixel(5, 9)), ERR.OK);
assert.deepEqual(await ask(s1, 'room:clear', { x: 0, y: 0, w: 10, h: 10 }), { ok: true, cleared: 1 });
const publicRooms = await api('/rooms');
assert.ok(publicRooms.data.some((r) => r.code === free.data.code && r.online === 1));
await api('/rooms/' + free.data.code, { method: 'DELETE', token: owner });
step('phòng Tự do: vẽ, dọn vùng, hiện trong danh sách phòng công khai');

// --- chép tranh ---
const templates = (await api('/templates')).data;
assert.ok(templates.length > 0, 'chưa có tranh mẫu, chạy npm run seed trước');
const copy = await api('/rooms', {
  method: 'POST',
  token: owner,
  body: { name: 'Thử chép tranh', mode: 'copy', templateId: templates[0].id, cooldownMs: 300, durationSec: 60, teamCount: 2 },
});
assert.equal(copy.status, 201, JSON.stringify(copy.data));
const c = await ask(s1, 'room:join', { code: copy.data.code });
assert.equal(c.state.info.template.name, templates[0].name);
assert.equal(c.state.config.width, templates[0].width * 2 + 2);
await api('/rooms/' + copy.data.code, { method: 'DELETE', token: owner });
step('phòng Chép tranh: bàn dựng theo tranh mẫu');

const top = await api('/leaderboard');
assert.equal(top.status, 200);
assert.ok(top.data.wins.some((u) => u.name === 'Chủ phòng thử'));
step('bảng xếp hạng có người vừa thắng');

// --- phân quyền: chủ phòng mời ra, admin khóa tài khoản ---
const kickRoom = await api('/rooms', {
  method: 'POST',
  token: owner,
  body: { name: 'Thử mời ra', mode: 'free', width: 16, height: 16, cooldownMs: 1000, isPublic: false },
});
await ask(s1, 'room:join', { code: kickRoom.data.code });
const g = await ask(s3, 'room:join', { code: kickRoom.data.code });
assert.ok((await ask(s3, 'room:kick', 0)).error, 'khách không mời người khác ra được');
const kicked = new Promise((resolve) => s3.once('kicked', resolve));
assert.deepEqual(await ask(s1, 'room:kick', g.you.slot), { ok: true });
await kicked;
assert.ok((await ask(s3, 'room:join', { code: kickRoom.data.code })).error, 'bị mời ra thì không vào lại được');
// xin biệt danh mới trên cùng trình duyệt (cùng cookie) vẫn bị chặn
const renamed = await api('/auth/guest', { method: 'POST', body: { name: 'Tên khác' }, cookie: guestRes.cookie });
const s4 = await connect(renamed.data.accessToken);
assert.ok((await ask(s4, 'room:join', { code: kickRoom.data.code })).error, 'đổi biệt danh cũng không vào lại được');
s4.disconnect();
await api('/rooms/' + kickRoom.data.code, { method: 'DELETE', token: owner });
step('chủ phòng mời khách ra, khách không vào lại được kể cả đổi biệt danh');

const adminLogin = await api('/auth/login', {
  method: 'POST',
  body: { username: process.env.ADMIN_USERNAME || 'admin', password: process.env.ADMIN_PASSWORD || 'chamadmin123' },
});
if (adminLogin.status !== 200) {
  console.log('  - bỏ qua phần admin: không đăng nhập được admin (đặt ADMIN_PASSWORD giống lúc seed)');
} else {
  const admin = adminLogin.data.accessToken;
  assert.equal((await api('/admin/overview', { token: admin })).status, 200);
  const found = (await api('/admin/users?q=thu_' + suffix, { token: admin })).data;
  assert.equal(found.length, 1);
  const userId = found[0].id;
  const fresh = await api('/auth/login', {
    method: 'POST',
    body: { username: 'thu_' + suffix, password: 'matkhau-thu-123' },
  });
  const ban = (banned) => api('/admin/users/' + userId, { method: 'PATCH', token: admin, body: { banned } });
  assert.equal((await ban(true)).status, 200);
  const blocked = await api('/auth/login', {
    method: 'POST',
    body: { username: 'thu_' + suffix, password: 'matkhau-thu-123' },
  });
  assert.equal(blocked.status, 403, 'bị khóa thì không đăng nhập được');
  assert.equal((await api('/auth/refresh', { method: 'POST', cookie: fresh.cookie })).status, 401, 'bị khóa thì mất phiên');
  assert.equal((await ban(false)).status, 200);
  step('admin xem tổng quan, tìm và khóa / mở khóa tài khoản');
}

s1.disconnect();
s3.disconnect();
console.log('Xong, mọi thứ chạy đúng.');
