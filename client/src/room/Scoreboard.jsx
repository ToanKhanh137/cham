import { PALETTE } from '../lib/palette.js';
import { number } from '../lib/format.js';

export default function Scoreboard({ room, you, live }) {
  if (room.teams.length === 0) {
    return (
      <section className="panel-block">
        <h3>Vẽ nhiều nhất</h3>
        {live.top && live.top.length > 0 ? (
          <ol className="top-list">
            {live.top.map((p) => (
              <li key={p.slot} className={p.slot === you.slot ? 'me' : ''}>
                <span>{p.name}</span>
                <b>{number(p.placed)}</b>
              </li>
            ))}
          </ol>
        ) : (
          <p className="hint">Chưa ai đặt ô nào. Bạn mở màn đi!</p>
        )}
      </section>
    );
  }

  const target = room.mode === 'copy' ? room.info.target : 0;
  const scores = room.teams.map((_, t) => live.scores[t] ?? 0);
  const max = target || Math.max(1, ...scores);
  // sort theo điểm nhưng giữ index đội để lấy màu
  const order = scores.map((score, t) => ({ score, t })).sort((a, b) => b.score - a.score);

  return (
    <section className="panel-block">
      <h3>{room.mode === 'copy' ? 'Tiến độ chép tranh' : 'Số ô đang giữ'}</h3>
      <ul className="scores">
        {order.map(({ score, t }) => (
          <li key={t} className={t === you.team ? 'score mine' : 'score'}>
            <div className="score-row">
              <span className="swatch" style={{ background: PALETTE[room.teams[t].color] }} />
              <span className="score-name">
                Đội {room.teams[t].name}
                {t === you.team && <em> · đội bạn</em>}
              </span>
              <b>{target ? `${Math.round((score / target) * 100)}%` : number(score)}</b>
            </div>
            <div className="score-bar">
              <div style={{ width: `${(score / max) * 100}%`, background: PALETTE[room.teams[t].color] }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
