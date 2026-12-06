// chạy server kèm MongoDB tự dựng, cho máy không cài Mongo/Docker.
// Dữ liệu ở server/.mongo-data, xóa đi là về trắng. Lần đầu chạy tải mongod về hơi lâu.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MongoMemoryServer } from 'mongodb-memory-server';

const dbPath = fileURLToPath(new URL('../.mongo-data', import.meta.url));
mkdirSync(dbPath, { recursive: true });

const mongod = await MongoMemoryServer.create({
  instance: { dbPath, storageEngine: 'wiredTiger', port: 27018 },
});
process.env.MONGO_URI = mongod.getUri('cham');
process.env.ADMIN_PASSWORD ??= 'chamadmin123';

await import('../src/server.js');

const { seed } = await import('../src/utils/seed.js');
await seed();
console.log('[dev] tài khoản admin để thử: admin / ' + process.env.ADMIN_PASSWORD);
