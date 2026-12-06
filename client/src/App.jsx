import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import Header from './components/Header.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import CreateRoom from './pages/CreateRoom.jsx';
import Mine from './pages/Mine.jsx';
import MatchPage from './pages/MatchPage.jsx';
import Leaderboard from './pages/Leaderboard.jsx';
import Admin from './pages/Admin.jsx';
import NotFound from './pages/NotFound.jsx';
import RoomPage from './room/RoomPage.jsx';

// phòng chơi không dùng layout này vì cần full màn hình cho tranh
function SiteLayout() {
  return (
    <>
      <Header />
      <main className="page">
        <Outlet />
      </main>
      <footer className="footer">
        Bài tập lớn Công nghệ Web và dịch vụ trực tuyến (IT4409) · Nhóm 29 · Lấy cảm hứng từ r/place
      </footer>
    </>
  );
}

function Private({ role }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <p className="page-loading">Đang tải...</p>;
  if (!user || user.guest) {
    return <Navigate to={'/dang-nhap?next=' + encodeURIComponent(location.pathname)} replace />;
  }
  if (role && user.role !== role) return <Navigate to="/" replace />;
  return <Outlet />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/p/:code" element={<RoomPage />} />
      <Route element={<SiteLayout />}>
        <Route index element={<Home />} />
        <Route path="/dang-nhap" element={<Login />} />
        <Route path="/dang-ky" element={<Register />} />
        <Route path="/bang-xep-hang" element={<Leaderboard />} />
        <Route path="/tran/:id" element={<MatchPage />} />
        <Route element={<Private />}>
          <Route path="/tao-phong" element={<CreateRoom />} />
          <Route path="/cua-toi" element={<Mine />} />
        </Route>
        <Route element={<Private role="admin" />}>
          <Route path="/quan-tri" element={<Admin />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
