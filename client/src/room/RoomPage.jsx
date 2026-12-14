import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import http, { errorMessage } from '../api/http.js';
import { useAuth } from '../context/AuthContext.jsx';
import { MODES, modeName } from '../lib/modes.js';
import Logo from '../components/Logo.jsx';
import useRoom from './useRoom.js';
import Lobby from './Lobby.jsx';
import Game from './Game.jsx';
import RulesGuide from './RulesGuide.jsx';
import './room.css';

export default function RoomPage() {
  const code = useParams().code.toUpperCase();
  return <RoomEntry key={code} code={code} />;
}

function RoomEntry({ code }) {
  const { user, loading } = useAuth();
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    http
      .get('/rooms/' + code)
      .then((res) => {
        if (!cancelled) setInfo(res.data);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [code]);

  if (error) return <Notice title="Không vào được phòng" text={error} />;
  if (!info || loading) return <Notice text="Đang tìm phòng..." />;
  if (info.status === 'closed') {
    return <Notice title="Phòng đã đóng" text={`Phòng "${info.name}" đã được chủ phòng đóng lại.`} />;
  }
  if (!user) return <GuestGate info={info} />;

  // key = user.id: đổi từ khách sang tài khoản thì dựng lại cả phiên
  return <Session key={user.id} code={code} />;
}

function Session({ code }) {
  const session = useRoom(code);
  const { room, you, fatal } = session;

  if (fatal) return <Notice title="Không ở trong phòng nữa" text={fatal} />;
  if (!room || !you) return <Notice text="Đang vào phòng..." />;
  if (room.status === 'closed') {
    return <Notice title="Phòng đã đóng" text="Chủ phòng vừa đóng phòng này. Cảm ơn bạn đã chơi!" />;
  }
  const mode = MODES[room.mode];
  return (
    <>
      {room.status === 'lobby' ? <Lobby session={session} /> : <Game session={session} />}
      {mode && room.status !== 'ended' && <RulesGuide key={mode.id} mode={mode} />}
    </>
  );
}

function GuestGate({ info }) {
  const { playAsGuest } = useAuth();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (name.trim().length < 2) return setError('Biệt danh cần ít nhất 2 ký tự');
    setBusy(true);
    try {
      await playAsGuest(name.trim());
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <div className="notice-page">
      <form className="card gate" onSubmit={submit}>
        <Link to="/" className="brand">
          <Logo />
          <span>Chấm</span>
        </Link>
        <p className="gate-room">
          Bạn được mời vào phòng <strong>{info.name}</strong>
          <span className="chip">{modeName(info.mode)}</span>
        </p>
        <label className="field">
          <span>Biệt danh của bạn</span>
          <input
            autoFocus
            value={name}
            maxLength={20}
            placeholder="Ví dụ: Toàn"
            onChange={(e) => {
              setName(e.target.value);
              setError('');
            }}
          />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Đang vào...' : 'Vào chơi'}
        </button>
        <p className="gate-alt">
          Có tài khoản rồi? <Link to={`/dang-nhap?next=/p/${info.code}`}>Đăng nhập</Link> để lưu thành tích.
        </p>
      </form>
    </div>
  );
}

function Notice({ title, text }) {
  return (
    <div className="notice-page">
      <div className="card notice">
        {title && <h1>{title}</h1>}
        <p>{text}</p>
        {title && (
          <Link to="/" className="btn">
            Về trang chủ
          </Link>
        )}
      </div>
    </div>
  );
}
