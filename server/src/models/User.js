import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, lowercase: true, trim: true },
    displayName: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    banned: { type: Boolean, default: false },
    stats: {
      matches: { type: Number, default: 0 },
      wins: { type: Number, default: 0 },
      pixels: { type: Number, default: 0 },
    },
  },
  { timestamps: true }
);

userSchema.index({ 'stats.wins': -1 });
userSchema.index({ 'stats.pixels': -1 });

export default mongoose.model('User', userSchema);
