import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Logo from './Logo.jsx';

export default function Header() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const member = user && !user.guest;

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  return (
    <header className="header">
      <div className="header-inner">
        <Link to="/" className="brand" onClick={() => setOpen(false)}>
          <Logo />
          <span>Chấm</span>
        </Link>

        <button
          type="button"
          className="menu-toggle"
          aria-label="Mở menu"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <span />
          <span />
          <span />
        </button>

        <nav className={open ? 'nav open' : 'nav'} onClick={() => setOpen(false)}>
          <NavLink to="/bang-xep-hang">Bảng xếp hạng</NavLink>
          {member && <NavLink to="/cua-toi">Của tôi</NavLink>}
          {member && user.role === 'admin' && <NavLink to="/quan-tri">Quản trị</NavLink>}
          <span className="nav-gap" />
          {member ? (
            <>
              <span className="nav-user" title={'@' + user.username}>
                {user.displayName}
              </span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleLogout}>
                Đăng xuất
              </button>
            </>
          ) : (
            <>
              {user && <span className="nav-user">{user.displayName} (khách)</span>}
              <NavLink to="/dang-nhap">Đăng nhập</NavLink>
              <Link to="/dang-ky" className="btn btn-sm">
                Đăng ký
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
