import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import http, { errorMessage } from '../api/http.js';
import { useToast } from '../context/ToastContext.jsx';
import { modeName } from '../lib/modes.js';
import { PALETTE } from '../lib/palette.js';
import { STATUS_TEXT, dateTime, number } from '../lib/format.js';
import Thumb from '../components/Thumb.jsx';

export default function Mine() {
  const toast = useToast();
  const [rooms, setRooms] = useState(null);
  const [matches, setMatches] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([http.get('/rooms/mine'), http.get('/matches')])
      .then(([r, m]) => {
        setRooms(r.data);
        setMatches(m.data);
      })
      .catch((err) => setError(errorMessage(err)));
  }, []);

  async function closeRoom(room) {
    if (!window.confirm(`Đóng phòng "${room.name}"? Mã phòng sẽ không dùng được nữa.`)) return;
    try {
      await http.delete('/rooms/' + room.code);
      setRooms((list) => list.map((r) => (r.code === room.code ? { ...r, status: 'closed', online: 0 } : r)));
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  if (error) return <p className="form-error">{error}</p>;
  if (!rooms || !matches) return <p className="page-loading">Đang tải...</p>;

  const open = rooms.filter((r) => r.status !== 'closed');

  return (
    <>
      <div className="page-head">
        <h1>Phòng của tôi</h1>
        <Link to="/tao-phong" className="btn btn-primary">
          Tạo phòng
        </Link>
      </div>
      {open.length === 0 ? (
        <p className="hint">Bạn chưa mở phòng nào.</p>
      ) : (
        <ul className="room-list">
          {open.map((room) => (
            <li key={room.code} className="card room-item">
              <div>
                <Link to={'/p/' + room.code}>
                  <strong>{room.name}</strong>
                </Link>
                <span className="room-meta">
                  {modeName(room.mode)} · mã {room.code} · tạo lúc {dateTime(room.createdAt)}
                </span>
              </div>
              <div className="room-right">
                <span className={'chip status-' + room.status}>{STATUS_TEXT[room.status]}</span>
                <span className="room-online">{number(room.online)} người</span>
                <button type="button" className="btn btn-ghost btn-sm btn-danger" onClick={() => closeRoom(room)}>
                  Đóng
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <h2 className="section-title">Trận đã chơi</h2>
      {matches.length === 0 ? (
        <p className="hint">Chưa có trận nào. Vào một phòng và đặt vài ô là có.</p>
      ) : (
        <ul className="match-grid">
          {matches.map((m) => (
            <li key={m.id}>
              <Link to={'/tran/' + m.id} className="card match-card">
                {m.thumb && <Thumb width={m.thumb.width} height={m.thumb.height} cells={m.thumb.data} />}
                <div className="match-info">
                  <strong>{m.roomName}</strong>
                  <span className="room-meta">
                    {modeName(m.mode)} · {dateTime(m.endedAt)}
                  </span>
                  <MatchOutcome match={m} />
                  <span className="room-meta">Bạn đặt {number(m.myPixels)} ô</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function MatchOutcome({ match }) {
  if (match.teams.length === 0) return <span className="chip">Vẽ tự do</span>;
  if (match.winner < 0) return <span className="chip">Hòa</span>;
  const won = match.winner === match.myTeam;
  return (
    <span className={won ? 'chip chip-win' : 'chip chip-lose'}>
      <span className="swatch" style={{ background: PALETTE[match.teams[match.winner].color] }} />
      {won ? 'Thắng' : 'Thua'}
    </span>
  );
}
