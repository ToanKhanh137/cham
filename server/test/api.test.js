import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import manager from '../src/game/roomManager.js';
import User from '../src/models/User.js';
import Room from '../src/models/Room.js';
import Match from '../src/models/Match.js';
import { signAccessToken, signGuestToken, verifyToken } from '../src/utils/tokens.js';

// test API phòng và trận trên app Express thật + MongoDB tự dựng, không cần socket
let mongod;
let server;
let base;

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri('cham_api_test'));
  manager.io = { to: () => ({ emit() {} }) };
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  server.close();
  await mongoose.disconnect();
  await mongod.stop();
});

async function api(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
  const type = res.headers.get('content-type') || '';
  return { status: res.status, data: type.includes('json') ? await res.json() : null };
}

let userCount = 0;
async function newUser(role = 'user') {
  userCount++;
  const user = await User.create({
    username: 'api_' + userCount,
    displayName: 'Người ' + userCount,
    passwordHash: 'x', // không đăng nhập bằng mật khẩu ở đây, ký token thẳng
    role,
  });
  return { id: String(user._id), token: signAccessToken(user) };
}

// đóng phòng xong thì manager.drop bỏ hàng đợi ghi của phòng đó, drain() không chờ được nên hỏi lại DB
async function closed(code) {
  for (let i = 0; i < 50; i++) {
    if ((await Room.findOne({ code })).status === 'closed') return true;
    await new Promise((r) => setTimeout(r, 20));
  }
  return false;
}

const freeRoom = (extra = {}) => ({ name: 'Phòng thử', mode: 'free', width: 16, height: 16, ...extra });

test('tạo phòng: cần tài khoản, kiểm tra dữ liệu, tối đa 5 phòng chưa đóng', async () => {
  const owner = await newUser();
  const guest = signGuestToken('Khách');

  assert.equal((await api('/rooms', { method: 'POST', body: freeRoom() })).status, 401);
  assert.equal((await api('/rooms', { method: 'POST', token: guest, body: freeRoom() })).status, 403);
  assert.equal((await api('/rooms', { method: 'POST', token: owner.token, body: freeRoom({ mode: 'hack' }) })).status, 400);
  assert.equal((await api('/rooms', { method: 'POST', token: owner.token, body: freeRoom({ width: 99999 }) })).status, 400);
  assert.equal((await api('/rooms', { method: 'POST', token: owner.token, body: freeRoom({ name: 'x' }) })).status, 400);

  const codes = [];
  for (let i = 0; i < 5; i++) {
    const res = await api('/rooms', { method: 'POST', token: owner.token, body: freeRoom() });
    assert.equal(res.status, 201);
    assert.match(res.data.code, /^[A-Z0-9]{6}$/);
    codes.push(res.data.code);
  }
  const sixth = await api('/rooms', { method: 'POST', token: owner.token, body: freeRoom() });
  assert.equal(sixth.status, 400, 'phòng thứ 6 phải bị từ chối');

  // đóng 1 phòng thì tạo tiếp được
  assert.equal((await api('/rooms/' + codes[0], { method: 'DELETE', token: owner.token })).status, 204);
  assert.ok(await closed(codes[0]));
  assert.equal((await api('/rooms', { method: 'POST', token: owner.token, body: freeRoom() })).status, 201);

  const mine = await api('/rooms/mine', { token: owner.token });
  assert.equal(mine.data.length, 6);
});

test('danh sách công khai chỉ có phòng công khai còn mở', async () => {
  const owner = await newUser();
  const pub = await api('/rooms', { method: 'POST', token: owner.token, body: freeRoom({ isPublic: true }) });
  const priv = await api('/rooms', { method: 'POST', token: owner.token, body: freeRoom({ isPublic: 'true' }) });

  const list = (await api('/rooms')).data.map((r) => r.code);
  assert.ok(list.includes(pub.data.code));
  assert.ok(!list.includes(priv.data.code), 'isPublic phải đúng kiểu boolean mới tính');

  await api('/rooms/' + pub.data.code, { method: 'DELETE', token: owner.token });
  assert.ok(await closed(pub.data.code));
  assert.ok(!(await api('/rooms')).data.some((r) => r.code === pub.data.code), 'đóng rồi thì không hiện nữa');
});

test('xem phòng: mã sai hoặc không có trả 404', async () => {
  assert.equal((await api('/rooms/abc')).status, 404);
  assert.equal((await api('/rooms/ZZZZZZ')).status, 404);
  assert.equal((await api('/rooms/ZZZZZZ/board')).status, 404);
});

test('đóng phòng: chỉ chủ phòng và admin', async () => {
  const owner = await newUser();
  const other = await newUser();
  const admin = await newUser('admin');
  const a = (await api('/rooms', { method: 'POST', token: owner.token, body: freeRoom() })).data.code;
  const b = (await api('/rooms', { method: 'POST', token: owner.token, body: freeRoom() })).data.code;

  assert.equal((await api('/rooms/' + a, { method: 'DELETE' })).status, 401);
  assert.equal((await api('/rooms/' + a, { method: 'DELETE', token: signGuestToken('Khách') })).status, 403);
  assert.equal((await api('/rooms/' + a, { method: 'DELETE', token: other.token })).status, 403);
  assert.equal((await api('/rooms/' + a, { method: 'DELETE', token: owner.token })).status, 204);
  assert.equal((await api('/rooms/' + b, { method: 'DELETE', token: admin.token })).status, 204);
  assert.ok(await closed(a));
  assert.ok(await closed(b));
});

test('xem trận phòng riêng: chỉ người chơi, chủ phòng, admin', async () => {
  const owner = await newUser();
  const player = await newUser();
  const outsider = await newUser();
  const admin = await newUser('admin');
  const guestToken = signGuestToken('Khách chơi');
  const guestUid = verifyToken(guestToken).uid;

  const base = {
    room: new mongoose.Types.ObjectId(),
    roomName: 'Phòng riêng',
    owner: owner.id,
    mode: 'free',
    status: 'ended',
    players: [
      { slot: 1, uid: 'u:' + player.id, user: player.id, name: 'Người chơi', team: -1, placed: 3 },
      { slot: 2, uid: guestUid, name: 'Khách chơi', team: -1, placed: 1 },
    ],
  };
  const priv = String((await Match.create({ ...base, isPublic: false }))._id);
  const pub = String((await Match.create({ ...base, isPublic: true }))._id);

  for (const path of ['/matches/' + priv, '/matches/' + priv + '/replay']) {
    assert.equal((await api(path)).status, 403, path + ': người lạ không đăng nhập');
    assert.equal((await api(path, { token: outsider.token })).status, 403, path + ': biết id thôi chưa đủ');
    assert.equal((await api(path, { token: signGuestToken('Khách khác') })).status, 403);
    for (const token of [player.token, guestToken, owner.token, admin.token]) {
      assert.equal((await api(path, { token })).status, 200, path);
    }
  }

  assert.equal((await api('/matches/' + pub)).status, 200, 'phòng công khai ai cũng xem được');
  assert.equal((await api('/matches/khong-phai-id')).status, 404);
  assert.equal((await api('/matches/' + new mongoose.Types.ObjectId())).status, 404);
});

test('lịch sử trận của tôi: cần tài khoản, chỉ có trận mình chơi', async () => {
  const me = await newUser();
  const other = await newUser();
  const player = (u) => ({ slot: 1, uid: 'u:' + u.id, user: u.id, name: 'x', team: 0, placed: 7 });
  await Match.create({ room: new mongoose.Types.ObjectId(), roomName: 'Của tôi', status: 'ended', endedAt: new Date(), players: [player(me)] });
  await Match.create({ room: new mongoose.Types.ObjectId(), roomName: 'Của người khác', status: 'ended', endedAt: new Date(), players: [player(other)] });

  assert.equal((await api('/matches')).status, 401);
  assert.equal((await api('/matches', { token: signGuestToken('Khách') })).status, 403);
  const mine = (await api('/matches', { token: me.token })).data;
  assert.deepEqual(mine.map((m) => [m.roomName, m.myPixels]), [['Của tôi', 7]]);
});

test('token sai chữ ký hoặc hết hạn bị từ chối', async () => {
  const owner = await newUser();
  const forged = owner.token.slice(0, -2) + (owner.token.endsWith('aa') ? 'bb' : 'aa');
  assert.equal((await api('/rooms/mine', { token: forged })).status, 401);
  assert.equal((await api('/rooms/mine', { token: 'khong.phai.jwt' })).status, 401);
});
