import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import http, { errorMessage } from '../api/http.js';
import { modeName } from '../lib/modes.js';
import useAvailableModes from '../lib/useAvailableModes.js';
import { PALETTE } from '../lib/palette.js';
import { STATUS_TEXT, number } from '../lib/format.js';

export default function Home() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [rooms, setRooms] = useState(null);
  const [roomsError, setRoomsError] = useState('');
  const modes = useAvailableModes();

  // 10s tải lại 1 lần cho số người không bị cũ
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      http
        .get('/rooms')
        .then((res) => {
          if (!cancelled) {
            setRooms(res.data);
            setRoomsError('');
          }
        })
        .catch((error) => {
          if (!cancelled) setRoomsError(errorMessage(error));
        });
    load();
    const timer = setInterval(load, 10_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  function join(e) {
    e.preventDefault();
    if (code.length === 6) navigate('/p/' + code);
  }

  return (
    <>
      <section className="hero">
        <div className="hero-text">
          <h1>
            Cả phòng cùng vẽ,
            <br />
            mỗi người <span className="hero-mark">một ô</span>.
          </h1>
          <p>
            Chấm là một bức tranh chung: bạn đặt một ô màu rồi chờ vài giây, mọi người thấy ngay. Mở phòng cho lớp
            hay câu lạc bộ, rồi chia đội chơi Chiếm đất hoặc Chép tranh.
          </p>

          <form className="join" onSubmit={join}>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              placeholder="Nhập mã phòng"
              aria-label="Mã phòng"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck="false"
            />
            <button className="btn btn-primary" disabled={code.length !== 6}>
              Vào phòng
            </button>
          </form>
          <p className="hero-alt">
            hoặc <Link to="/tao-phong">tạo phòng của bạn</Link>
          </p>
        </div>
        <HeroCanvas />
      </section>

      <section className="section">
        <h2>Các chế độ chơi</h2>
        <div className="modes">
          {modes.map((mode) => (
            <article key={mode.id} className={'card mode mode-' + mode.id}>
              <h3>{mode.name}</h3>
              <p className="mode-tag">{mode.tagline}</p>
              <p>{mode.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section">
        <h2>Phòng đang mở</h2>
        {roomsError && <p className="form-error" role="status">{roomsError}</p>}
        {!rooms && !roomsError && <p className="hint" role="status">Đang tải phòng...</p>}
        {rooms && rooms.length === 0 && !roomsError && (
          <p className="hint">
            Chưa có phòng công khai nào. <Link to="/tao-phong">Mở phòng đầu tiên</Link> đi!
          </p>
        )}
        {rooms && rooms.length > 0 && (
          <ul className="room-list">
            {rooms.map((room) => (
              <li key={room.code}>
                <Link to={'/p/' + room.code} className="card room-item">
                  <div>
                    <strong>{room.name}</strong>
                    <span className="room-meta">
                      {modeName(room.mode)} · {room.width}×{room.height} · của {room.ownerName}
                    </span>
                  </div>
                  <div className="room-right">
                    <span className={'chip status-' + room.status}>{STATUS_TEXT[room.status]}</span>
                    <span className="room-online">{number(room.online)} người</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

// dấu chấm = ô trống, mỗi chữ là 1 màu
const ART = [
  '................',
  '............YY..',
  '...........YYYY.',
  '...........YYYY.',
  '............YY..',
  '................',
  '.....RR.........',
  '....RRRR........',
  '...RRRRRR...G...',
  '..RRRRRRRR.GGG..',
  '...TTTTTT.GGGGG.',
  '...TSSTNT..GGG..',
  '...TSSTNT...N...',
  '...TTTTNT...N...',
  'DDDDDDDDDDDDDDDD',
  'DDDDDDDDDDDDDDDD',
];
const ART_COLORS = { Y: 11, R: 8, T: 7, S: 17, N: 5, G: 14, D: 15 };

function HeroCanvas() {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    const n = ART.length;
    const cell = canvas.width / n;

    const dots = [];
    ART.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        if (ch !== '.') dots.push({ x, y, color: PALETTE[ART_COLORS[ch]] });
      })
    );

    let order = [];
    let shown = 0;
    let timer;

    function restart() {
      order = [...dots].sort(() => Math.random() - 0.5);
      shown = 0;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = 'rgba(23, 24, 28, 0.07)';
      for (let i = 1; i < n; i++) {
        ctx.beginPath();
        ctx.moveTo(i * cell, 0);
        ctx.lineTo(i * cell, canvas.height);
        ctx.moveTo(0, i * cell);
        ctx.lineTo(canvas.width, i * cell);
        ctx.stroke();
      }
    }

    function step() {
      if (shown >= order.length) {
        timer = setTimeout(() => {
          restart();
          step();
        }, 4000);
        return;
      }
      const d = order[shown++];
      ctx.fillStyle = d.color;
      ctx.fillRect(d.x * cell, d.y * cell, cell, cell);
      timer = setTimeout(step, 60);
    }

    restart();
    // người bật giảm chuyển động thì hiện luôn cả tranh
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      order.forEach((d) => {
        ctx.fillStyle = d.color;
        ctx.fillRect(d.x * cell, d.y * cell, cell, cell);
      });
    } else {
      step();
    }
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="hero-art">
      <canvas ref={ref} width={320} height={320} aria-label="Minh họa một bức tranh đang được vẽ từng ô" />
    </div>
  );
}
