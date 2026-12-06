import HttpError from '../utils/HttpError.js';

export function notFoundHandler(req, res) {
  res.status(404).json({ message: 'Không tìm thấy đường dẫn này' });
}

// phải đủ 4 tham số Express mới hiểu là error handler
export function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ message: err.message });
  }
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
    return res.status(400).json({ message: 'Dữ liệu gửi lên không hợp lệ' });
  }
  console.error(`[api] ${req.method} ${req.originalUrl}`, err);
  res.status(500).json({ message: 'Máy chủ gặp lỗi, thử lại sau nhé' });
}
