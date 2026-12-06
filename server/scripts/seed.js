// Tạo tài khoản admin và tranh mẫu ban đầu:  ADMIN_PASSWORD=... npm run seed
import mongoose from 'mongoose';
import config from '../src/config/index.js';
import { connectDb } from '../src/config/db.js';
import { seed } from '../src/utils/seed.js';

await connectDb(config.mongoUri);
await seed();
await mongoose.disconnect();
