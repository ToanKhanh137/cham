import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { errorMessage } from '../api/http.js';
import { nextPath } from '../lib/nav.js';

// giống điều kiện bên server (auth.controller.js)
function validate(form) {
  const errors = {};
  if (!/^[a-z0-9_]{3,20}$/.test(form.username.trim().toLowerCase())) {
    errors.username = '3–20 ký tự, chỉ gồm chữ không dấu, số và dấu _';
  }
  const name = form.displayName.trim();
  if (name.length < 2 || name.length > 20) errors.displayName = 'Từ 2 đến 20 ký tự';
  if (form.password.length < 8) errors.password = 'Ít nhất 8 ký tự';
  else if (form.password.length > 72) errors.password = 'Tối đa 72 ký tự';
  if (form.confirm !== form.password) errors.confirm = 'Hai lần nhập mật khẩu chưa giống nhau';
  return errors;
}

export default function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ username: '', displayName: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user && !user.guest) return <Navigate to={nextPath(params)} replace />;

  const change = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setErrors({ ...errors, [e.target.name]: undefined });
    setError('');
  };

  async function submit(e) {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      await register({ username: form.username, displayName: form.displayName, password: form.password });
      navigate(nextPath(params), { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  const field = (name, label, props = {}) => (
    <label className="field">
      <span>{label}</span>
      <input name={name} value={form[name]} onChange={change} aria-invalid={Boolean(errors[name])} {...props} />
      {errors[name] && <small className="field-error">{errors[name]}</small>}
    </label>
  );

  return (
    <form className="card auth" onSubmit={submit} noValidate>
      <h1>Tạo tài khoản</h1>
      <p className="hint">Có tài khoản thì mở được phòng, lưu lịch sử trận và lên bảng xếp hạng.</p>
      {field('username', 'Tên đăng nhập', { autoComplete: 'username', autoFocus: true })}
      {field('displayName', 'Tên hiển thị trong phòng', { autoComplete: 'nickname', maxLength: 20 })}
      {field('password', 'Mật khẩu', { type: 'password', autoComplete: 'new-password' })}
      {field('confirm', 'Nhập lại mật khẩu', { type: 'password', autoComplete: 'new-password' })}
      {error && <p className="form-error">{error}</p>}
      <button className="btn btn-primary btn-block" disabled={busy}>
        {busy ? 'Đang tạo...' : 'Đăng ký'}
      </button>
      <p className="auth-alt">
        Đã có tài khoản? <Link to={'/dang-nhap?' + params.toString()}>Đăng nhập</Link>
      </p>
    </form>
  );
}
