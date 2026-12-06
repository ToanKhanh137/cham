import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="card notice">
      <h1>Không có trang này</h1>
      <p>Đường dẫn bạn mở không tồn tại, hoặc đã bị gõ thiếu.</p>
      <Link to="/" className="btn">
        Về trang chủ
      </Link>
    </div>
  );
}
