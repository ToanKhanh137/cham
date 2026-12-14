import mongoose from 'mongoose';

const playerSchema = new mongoose.Schema(
  {
    slot: Number,
    uid: String, // 'u:<id tài khoản>' hoặc 'g:<id khách>'
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    name: String,
    team: Number,
    placed: Number,
  },
  { _id: false }
);

// phòng Tự do chỉ có 1 ván, kéo tới lúc đóng phòng
const matchSchema = new mongoose.Schema(
  {
    room: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    roomCode: String,
    roomName: String,
    isPublic: Boolean,
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    mode: String,
    round: Number,
    config: { width: Number, height: Number, cooldownMs: Number, durationSec: Number, teamCount: Number },
    info: mongoose.Schema.Types.Mixed, // để vẽ lại khi tua

    status: { type: String, enum: ['playing', 'ended'], default: 'playing' },
    startedAt: Date,
    endsAt: Date,
    endedAt: Date,
    reason: String,
    winner: { type: Number, default: -1 },
    teams: [{ _id: false, name: String, color: Number, score: Number }],
    players: [playerSchema],

    board: Buffer,
    owners: Buffer,
    snapshotAt: Number, // ms từ lúc bắt đầu ván tới lần lưu tranh gần nhất
    replayFrom: { type: Number, default: 0 }, // lịch sử trước mốc này đã gộp vào replayBase
    replayBase: Buffer,
    thumb: { width: Number, height: Number, data: Buffer },
  },
  { timestamps: true }
);

matchSchema.index({ 'players.user': 1, endedAt: -1 });

export default mongoose.model('Match', matchSchema);
