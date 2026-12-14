import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import http, { errorMessage } from '../api/http.js';
import { useAuth } from '../context/AuthContext.jsx';
import BoardModel from '../lib/BoardModel.js';
import { base64ToBytes, decodeReplay } from '../lib/protocol.js';
import { modeName } from '../lib/modes.js';
import { PALETTE, textOn } from '../lib/palette.js';
import { clock, dateTime, duration, number } from '../lib/format.js';
import { downloadPng } from '../lib/png.js';
import PixelBoard from '../components/PixelBoard.jsx';
import Icon from '../components/Icon.jsx';

const SPEEDS = [1, 4, 16, 64];

export default function MatchPage() {
  const { id } = useParams();
  const [match, setMatch] = useState(null);
  const [replay, setReplay] = useState(null);
  const [error, setError] = useState('');
  const { loading } = useAuth();

  useEffect(() => {
    // mở thẳng link / F5: chờ lấy lại token đã, không thì trận phòng riêng báo không xem được
    if (loading) return;
    let cancelled = false;
    Promise.all([http.get('/matches/' + id), http.get(`/matches/${id}/replay`, { responseType: 'arraybuffer' })])
      .then(([m, r]) => {
        if (cancelled) return;
        setMatch(m.data);
        setReplay(decodeReplay(r.data));
      })
      .catch((err) => {
        if (cancelled) return;
        // lỗi của request arraybuffer cũng là ArrayBuffer, không đọc được message
        const forbidden = err.response && err.response.status === 403;
        setError(forbidden ? 'Bạn không tham gia trận này nên không xem được.' : errorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [id, loading]);

  if (error) return <p className="form-error">{error}</p>;
  if (!match || !replay) return <p className="page-loading">Đang tải trận...</p>;
  return <Replay match={match} replay={replay} />;
}

function Replay({ match, replay }) {
  const { frames } = replay;
  const total = Math.max(1000, match.endedAt ? new Date(match.endedAt) - new Date(match.startedAt) : 0, frames.at(-1)?.t ?? 0);

  // phòng Tự do mở lâu thì phần đầu đã gộp thành tranh nền, tua bắt đầu từ replayFrom
  const from = match.replayFrom || 0;
  const base = useMemo(() => (match.replayBase ? base64ToBytes(match.replayBase) : null), [match]);

  const [model] = useState(() => new BoardModel(match.config.width, match.config.height));
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(total); // chỉ để vẽ thanh trượt, thời gian thật nằm ở clockRef
  // chọn tốc độ để xem hết trận tầm 30s
  const [speed, setSpeed] = useState(() => SPEEDS.find((s) => (total - from) / s <= 30_000) ?? SPEEDS.at(-1));

  const clockRef = useRef(total);
  const applied = useRef(0);

  // tua lui thì về tranh ban đầu (trắng hoặc tranh nền) rồi vẽ lại, vài trăm khung nên vẫn nhanh
  function seek(t) {
    if (applied.current > 0 && frames[applied.current - 1].t > t) {
      startOver();
    }
    while (applied.current < frames.length && frames[applied.current].t <= t) {
      model.apply(frames[applied.current].pixels);
      applied.current++;
    }
    clockRef.current = t;
    setTime(t);
  }

  function startOver() {
    if (base) model.load(match.config.width, match.config.height, base);
    else model.reset(match.config.width, match.config.height);
    applied.current = 0;
  }

  useEffect(() => {
    startOver();
    seek(total);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let raf = requestAnimationFrame(function tick(now) {
      const next = Math.min(total, clockRef.current + (now - last) * speed);
      last = now;
      seek(next);
      if (next >= total) setPlaying(false);
      else raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, speed]);

  function toggle() {
    if (!playing && clockRef.current >= total) seek(from);
    setPlaying(!playing);
  }

  const frameRects = useMemo(() => {
    const rects = match.info ? match.info.bases || match.info.regions || [] : [];
    return rects.map((r, t) => ({ ...r, color: PALETTE[match.teams[t].color] }));
  }, [match]);

  const target = match.mode === 'copy' && match.info ? match.info.target : 0;
  const winner = match.winner >= 0 ? match.teams[match.winner] : null;

  return (
    <div className="match">
      <div className="page-head">
        <div>
          <h1>{match.roomName}</h1>
          <p className="room-meta">
            {modeName(match.mode)} · {dateTime(match.startedAt)} · {duration(total)} · {number(match.playerCount)} người chơi
            · {number(replay.total)} lượt đặt ô
            {from > 0 && ` · phòng mở lâu nên chỉ tua lại được từ phút ${Math.floor(from / 60000)}`}
          </p>
        </div>
        <button type="button" className="btn" onClick={() => downloadPng(model, 'cham-' + match.roomCode)}>
          <Icon name="download" size={16} />
          Tải ảnh PNG
        </button>
      </div>

      <div className="match-body">
        <div className="match-board card">
          <PixelBoard model={model} frames={frameRects} />
          <div className="replay-bar">
            <button type="button" className="btn btn-primary replay-play" onClick={toggle} aria-label={playing ? 'Dừng' : 'Phát'}>
              <Icon name={playing ? 'pause' : 'play'} />
            </button>
            <input
              type="range"
              min={from}
              max={total}
              value={time}
              aria-label="Thời điểm trong trận"
              onChange={(e) => {
                setPlaying(false);
                seek(Number(e.target.value));
              }}
            />
            <span className="replay-time">
              {clock(time / 1000)} / {clock(total / 1000)}
            </span>
            <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="Tốc độ phát">
              {SPEEDS.map((s) => (
                <option key={s} value={s}>
                  ×{s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <aside className="match-side">
          {match.teams.length > 0 && (
            <section className="card">
              <div
                className="result-banner"
                style={winner ? { background: PALETTE[winner.color], color: textOn(winner.color) } : undefined}
              >
                <h2>{winner ? `Đội ${winner.name} thắng` : 'Hòa nhau'}</h2>
              </div>
              <ul className="result-teams">
                {match.teams
                  .map((team, t) => ({ ...team, t }))
                  .sort((a, b) => b.score - a.score)
                  .map((team) => (
                    <li key={team.t}>
                      <span className="swatch" style={{ background: PALETTE[team.color] }} />
                      Đội {team.name}
                      <b>{target ? `${Math.round((team.score / target) * 100)}%` : `${number(team.score)} ô`}</b>
                    </li>
                  ))}
              </ul>
            </section>
          )}

          <section className="card">
            <h3>Đặt nhiều ô nhất</h3>
            <ol className="top-list">
              {match.top
                .filter((p) => p.placed > 0)
                .slice(0, 10)
                .map((p) => (
                  <li key={p.slot}>
                    <span>
                      {p.team >= 0 && <span className="swatch" style={{ background: PALETTE[match.teams[p.team].color] }} />}
                      {p.name}
                    </span>
                    <b>{number(p.placed)}</b>
                  </li>
                ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}
