import http from 'node:http';
import mongoose from 'mongoose';
import { Server } from 'socket.io';
import config from './config/index.js';
import { connectDb } from './config/db.js';
import { createApp } from './app.js';
import manager from './game/roomManager.js';
import { registerSockets } from './sockets/index.js';

await connectDb(config.mongoUri);

const server = http.createServer(createApp());
const io = new Server(server, {
  // client chỉ gửi gói nhỏ, mặc định socket.io cho tới 1MB nên siết lại
  maxHttpBufferSize: 4096,
});

manager.attach(io);
registerSockets(io);

server.listen(config.port, () => {
  console.log(`[server] đang chạy ở cổng ${config.port}`);
});

// tắt server (deploy, Ctrl+C) thì lưu tranh các phòng đang chơi rồi mới thoát
let stopping = false;
async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  console.log(`[server] nhận ${signal}, đang lưu các phòng...`);
  try {
    await manager.shutdown();
    io.close();
    await mongoose.disconnect();
  } catch (err) {
    console.error('[server] lỗi khi tắt:', err.message);
  }
  process.exit(0);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
