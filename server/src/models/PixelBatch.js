import mongoose from 'mongoose';

// mỗi bản ghi = các ô đặt trong 1 giây (ghi từng ô thì vài trăm insert/giây)
// phòng Tự do mở lâu thì phần cũ được gộp lại, xem store.trimHistory
const pixelBatchSchema = new mongoose.Schema({
  match: { type: mongoose.Schema.Types.ObjectId, ref: 'Match', required: true },
  t: { type: Number, required: true }, // ms tính từ lúc bắt đầu ván
  data: { type: Buffer, required: true }, // xem game/protocol.js
});

pixelBatchSchema.index({ match: 1, t: 1 });

export default mongoose.model('PixelBatch', pixelBatchSchema);
