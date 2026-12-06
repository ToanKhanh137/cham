export default class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const badRequest = (message) => new HttpError(400, message);
export const unauthorized = (message = 'Bạn cần đăng nhập') => new HttpError(401, message);
export const forbidden = (message = 'Bạn không có quyền làm việc này') => new HttpError(403, message);
export const notFound = (message = 'Không tìm thấy') => new HttpError(404, message);
