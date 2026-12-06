import mongoose from 'mongoose';

const roomSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    mode: { type: String, required: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    ownerName: String,
    isPublic: { type: Boolean, default: false },
    status: { type: String, enum: ['lobby', 'playing', 'ended', 'closed'], default: 'lobby' },
    round: { type: Number, default: 0 },
    config: {
      width: Number,
      height: Number,
      cooldownMs: Number,
      durationSec: Number,
      teamCount: Number,
      // chép hẳn tranh mẫu vào, admin xóa mẫu gốc cũng không sao
      template: {
        name: String,
        width: Number,
        height: Number,
        cells: Buffer,
      },
    },
  },
  { timestamps: true }
);

roomSchema.index({ isPublic: 1, status: 1, updatedAt: -1 });

export default mongoose.model('Room', roomSchema);
