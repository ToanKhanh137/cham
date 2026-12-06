import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import http, { errorMessage } from '../api/http.js';
import { useToast } from '../context/ToastContext.jsx';
import { modeName } from '../lib/modes.js';
import { STATUS_TEXT, dateTime, duration, number } from '../lib/format.js';
import Thumb from '../components/Thumb.jsx';
import Modal from '../components/Modal.jsx';
import TemplateEditor from '../components/TemplateEditor.jsx';

const TABS = [
  ['overview', 'Tổng quan'],
  ['users', 'Người dùng'],
  ['rooms', 'Phòng'],
  ['templates', 'Tranh mẫu'],
];

export default function Admin() {
  const [tab, setTab] = useState('overview');

  return (
    <>
      <h1>Quản trị</h1>
      <div className="tabs" role="tablist">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? 'tab active' : 'tab'}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'overview' && <Overview />}
      {tab === 'users' && <Users />}
      {tab === 'rooms' && <Rooms />}
      {tab === 'templates' && <Templates />}
    </>
  );
}

function useLoad(url) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const reload = useCallback(() => {
    return http
      .get(url)
      .then((res) => {
        setData(res.data);
        setError('');
      })
      .catch((err) => setError(errorMessage(err)));
  }, [url]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, error, reload, setData };
}

function Overview() {
  const { data, error, reload } = useLoad('/admin/overview');

  useEffect(() => {
    const timer = setInterval(reload, 5000);
    return () => clearInterval(timer);
  }, [reload]);

  if (error) return <p className="form-error">{error}</p>;
  if (!data) return <p className="page-loading">Đang tải...</p>;

  const stats = [
    ['Kết nối đang mở', number(data.sockets)],
    ['Phòng đang trong bộ nhớ', number(data.liveRooms)],
    ['Phòng chưa đóng', number(data.openRooms)],
    ['Tài khoản', number(data.users)],
    ['Trận đã xong', number(data.matches)],
    ['Bộ nhớ máy chủ', data.memoryMb + ' MB'],
    ['Máy chủ đã chạy', duration(data.uptimeSec * 1000)],
  ];
  return (
    <div className="stats">
      {stats.map(([label, value]) => (
        <div key={label} className="card stat">
          <b>{value}</b>
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
}

function Users() {
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const { data, error, setData } = useLoad('/admin/users?q=' + encodeURIComponent(search));

  async function setBanned(user, banned) {
    try {
      await http.patch('/admin/users/' + user.id, { banned });
      setData((list) => list.map((u) => (u.id === user.id ? { ...u, banned } : u)));
      toast(banned ? `Đã khóa ${user.username}` : `Đã mở khóa ${user.username}`, 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  return (
    <>
      <form
        className="search"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(query.trim());
        }}
      >
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm theo tên đăng nhập hoặc tên hiển thị" />
        <button className="btn">Tìm</button>
      </form>
      {error && <p className="form-error">{error}</p>}
      {data && (
        <div className="card table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Tài khoản</th>
                <th>Tên hiển thị</th>
                <th className="num">Trận</th>
                <th className="num">Thắng</th>
                <th className="num">Số ô</th>
                <th>Tạo lúc</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.map((u) => (
                <tr key={u.id} className={u.banned ? 'muted' : ''}>
                  <td>
                    {u.username}
                    {u.role === 'admin' && <span className="chip">admin</span>}
                    {u.banned && <span className="chip chip-lose">đã khóa</span>}
                  </td>
                  <td>{u.displayName}</td>
                  <td className="num">{number(u.stats.matches)}</td>
                  <td className="num">{number(u.stats.wins)}</td>
                  <td className="num">{number(u.stats.pixels)}</td>
                  <td>{dateTime(u.createdAt)}</td>
                  <td className="num">
                    {u.role !== 'admin' && (
                      <button
                        type="button"
                        className={u.banned ? 'btn btn-ghost btn-sm' : 'btn btn-ghost btn-sm btn-danger'}
                        onClick={() => setBanned(u, !u.banned)}
                      >
                        {u.banned ? 'Mở khóa' : 'Khóa'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {data.length === 0 && (
                <tr>
                  <td colSpan={7} className="hint">
                    Không tìm thấy ai.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Rooms() {
  const toast = useToast();
  const { data, error, reload } = useLoad('/admin/rooms');

  async function close(room) {
    if (!window.confirm(`Đóng phòng "${room.name}" của ${room.ownerName}?`)) return;
    try {
      await http.delete('/rooms/' + room.code);
      reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  if (error) return <p className="form-error">{error}</p>;
  if (!data) return <p className="page-loading">Đang tải...</p>;
  return (
    <div className="card table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Phòng</th>
            <th>Chế độ</th>
            <th>Chủ phòng</th>
            <th>Trạng thái</th>
            <th className="num">Đang ở trong</th>
            <th>Tạo lúc</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {data.map((room) => (
            <tr key={room.code} className={room.status === 'closed' ? 'muted' : ''}>
              <td>
                {room.status === 'closed' ? room.name : <Link to={'/p/' + room.code}>{room.name}</Link>}{' '}
                <code>{room.code}</code>
              </td>
              <td>{modeName(room.mode)}</td>
              <td>{room.ownerName}</td>
              <td>
                <span className={'chip status-' + room.status}>{STATUS_TEXT[room.status]}</span>
              </td>
              <td className="num">{number(room.online)}</td>
              <td>{dateTime(room.createdAt)}</td>
              <td className="num">
                {room.status !== 'closed' && (
                  <button type="button" className="btn btn-ghost btn-sm btn-danger" onClick={() => close(room)}>
                    Đóng
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Templates() {
  const toast = useToast();
  const { data, error, reload } = useLoad('/templates');
  const [adding, setAdding] = useState(false);

  async function save(template) {
    try {
      await http.post('/templates', template);
    } catch (err) {
      // TemplateEditor tự hiện lỗi trong form
      throw new Error(errorMessage(err), { cause: err });
    }
    setAdding(false);
    toast('Đã thêm tranh mẫu', 'success');
    reload();
  }

  async function remove(template) {
    if (!window.confirm(`Xóa tranh mẫu "${template.name}"? Các phòng đang dùng tranh này không bị ảnh hưởng.`)) return;
    try {
      await http.delete('/templates/' + template.id);
      reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  if (error) return <p className="form-error">{error}</p>;
  if (!data) return <p className="page-loading">Đang tải...</p>;
  return (
    <>
      <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
        Vẽ tranh mẫu mới
      </button>
      <div className="template-grid admin-templates">
        {data.map((t) => (
          <div key={t.id} className="template-option">
            <Thumb width={t.width} height={t.height} cells={t.cells} />
            <span>{t.name}</span>
            <small>
              {t.width}×{t.height}
            </small>
            <button type="button" className="btn btn-ghost btn-sm btn-danger" onClick={() => remove(t)}>
              Xóa
            </button>
          </div>
        ))}
      </div>
      {adding && (
        <Modal title="Vẽ tranh mẫu mới" onClose={() => setAdding(false)}>
          <TemplateEditor onSave={save} onCancel={() => setAdding(false)} />
        </Modal>
      )}
    </>
  );
}
