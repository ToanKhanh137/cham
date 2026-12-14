import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '../context/ToastContext.jsx';
import { MODES } from '../lib/modes.js';
import { PALETTE, textOn } from '../lib/palette.js';
import { duration } from '../lib/format.js';
import Invite from '../components/Invite.jsx';
import Thumb from '../components/Thumb.jsx';
import Logo from '../components/Logo.jsx';

const SHOW_PER_TEAM = 40;

export default function Lobby({ session }) {
  const { room, you, members, live, send, connected } = session;
  const toast = useToast();
  const [starting, setStarting] = useState(false);
  const mode = MODES[room.mode];
  const { config } = room;

  async function run(event, arg) {
    const res = await send(event, arg);
    if (res.error) toast(res.error, 'error');
    return res;
  }

  async function start() {
    setStarting(true);
    await run('room:start');
    setStarting(false);
  }

  return (
    <div className="lobby">
      <header className="lobby-top">
        <Link to="/" className="brand">
          <Logo />
          <span>Chấm</span>
        </Link>
        {!connected && <span className="chip chip-warn">Đang nối lại...</span>}
      </header>

      <div className="lobby-body">
        <section className="lobby-main">
          <span className="chip">{mode.name}</span>
          <h1>{room.name}</h1>
          <p className="lobby-desc">{mode.description}</p>
          <p className="lobby-config">
            Tranh {config.width}×{config.height} · chờ {config.cooldownMs / 1000} giây mỗi ô · ván{' '}
            {duration(config.durationSec * 1000)}
          </p>

          {room.info && room.info.template && (
            <div className="lobby-template">
              <Thumb
                width={room.info.template.width}
                height={room.info.template.height}
                cells={room.info.template.cells}
              />
              <div>
                <strong>Tranh mẫu: {room.info.template.name}</strong>
                <p>Vào ván mỗi đội sẽ có một vùng riêng để chép lại tranh này.</p>
              </div>
            </div>
          )}

          <div className="teams">
            {room.teams.map((team, t) => {
              const list = members.filter((m) => m.team === t);
              const mine = you.team === t;
              return (
                <div key={t} className={mine ? 'team team-mine' : 'team'}>
                  <div className="team-head" style={{ background: PALETTE[team.color], color: textOn(team.color) }}>
                    <strong>Đội {team.name}</strong>
                    <span>{list.length} người</span>
                  </div>
                  <ul className="team-list">
                    {list.slice(0, SHOW_PER_TEAM).map((m) => (
                      <li key={m.slot} className={m.slot === you.slot ? 'me' : ''}>
                        {m.name}
                        {m.slot === you.slot && ' (bạn)'}
                      </li>
                    ))}
                    {list.length > SHOW_PER_TEAM && <li className="more">và {list.length - SHOW_PER_TEAM} người nữa</li>}
                    {list.length === 0 && <li className="more">Chưa có ai</li>}
                  </ul>
                  {!mine && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => run('team:pick', t)}>
                      Sang đội này
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {you.canManage ? (
            <div className="lobby-actions">
              <button type="button" className="btn btn-primary btn-lg" onClick={start} disabled={starting}>
                Bắt đầu ván
              </button>
              {mode.hasTeams && (
                <button type="button" className="btn" onClick={() => run('room:shuffle')}>
                  Chia đội ngẫu nhiên
                </button>
              )}
              <span className="lobby-count">{live.online} người đang ở trong phòng</span>
            </div>
          ) : (
            <p className="lobby-wait">
              <span className="dots" /> Đang chờ chủ phòng bắt đầu · {live.online} người trong phòng
            </p>
          )}
        </section>

        <aside className="lobby-side card">
          <h2>Mời thêm người</h2>
          <Invite code={room.code} big />
          <p className="hint">Quét mã QR hoặc mở link, nhập biệt danh là vào được, không cần tài khoản.</p>
        </aside>
      </div>
    </div>
  );
}
