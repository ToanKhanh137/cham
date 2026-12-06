import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { errorMessage } from '../api/http.js';
import { nextPath } from '../lib/nav.js';

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user && !user.guest) return <Navigate to={nextPath(params)} replace />;

  const change = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setError('');
  };

  async function submit(e) {
    e.preventDefault();
    if (!form.username.trim() || !form.password) return setError('Nhập đủ tên đăng nhập và mật khẩu nhé');
    setBusy(true);
    try {
      await login(form.username, form.password);
      navigate(nextPath(params), { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form className="card auth" onSubmit={submit} noValidate>
      <h1>Đăng nhập</h1>
      <label className="field">
        <span>Tên đăng nhập</span>
        <input name="username" value={form.username} onChange={change} autoComplete="username" autoFocus />
      </label>
      <label className="field">
        <span>Mật khẩu</span>
        <input
          name="password"
          type="password"
          value={form.password}
          onChange={change}
          autoComplete="current-password"
        />
      </label>
      {error && <p className="form-error">{error}</p>}
      <button className="btn btn-primary btn-block" disabled={busy}>
        {busy ? 'Đang đăng nhập...' : 'Đăng nhập'}
      </button>
      <p className="auth-alt">
        Chưa có tài khoản? <Link to={'/dang-ky?' + params.toString()}>Đăng ký</Link>
      </p>
    </form>
  );
}
