import mongoose from 'mongoose';

export async function connectDb(uri) {
  mongoose.connection.on('error', (err) => console.error('[mongo]', err.message));
  mongoose.connection.on('disconnected', () => console.warn('[mongo] mất kết nối'));
  await mongoose.connect(uri);
  console.log('[mongo] đã kết nối', mongoose.connection.name);
}
