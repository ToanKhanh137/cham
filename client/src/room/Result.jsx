import { Link } from 'react-router-dom';
import { PALETTE, textOn } from '../lib/palette.js';
import { duration, number } from '../lib/format.js';
import { MODES } from '../lib/modes.js';

export default function Result({ room, you, onHide, onDownload, onAgain, onCloseRoom }) {
  const { result } = room;
  const hasTeams = room.teams.length > 0;
  const winner = result && hasTeams && result.winner >= 0 ? result.teams[result.winner] : null;
  const target = room.mode === 'copy' ? room.info.target : 0;

  let headline = 'Ván đã kết thúc';
  if (!hasTeams) headline = 'Bức tranh đã khép lại';
  else if (winner) headline = `Đội ${winner.name} thắng`;
  else if (result) headline = 'Hòa nhau';

  let mine = '';
  if (winner && you.team >= 0) mine = you.team === result.winner ? 'Đội bạn thắng rồi!' : 'Đội bạn chưa thắng ván này.';

  const canReplay = result && result.top.length > 0 && room.matchId;

  return (
    <div className="result">
      <div
        className="result-banner"
        style={winner ? { background: PALETTE[winner.color], color: textOn(winner.color) } : undefined}
      >
        <h2>{headline}</h2>
        {mine && <p>{mine}</p>}
        {result && result.reason === 'complete' && <p>Chép xong toàn bộ tranh mẫu sau {duration(result.durationMs)}.</p>}
        {result && result.reason === 'stopped' && hasTeams && <p>Chủ phòng đã dừng ván sớm.</p>}
      </div>

      {result && hasTeams && (
        <ul className="result-teams">
          {result.teams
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
      )}

      {result && result.top.length > 0 && (
        <>
          <h3>Đặt nhiều ô nhất</h3>
          <ol className="top-list">
            {result.top.slice(0, 5).map((p) => (
              <li key={p.slot} className={p.slot === you.slot ? 'me' : ''}>
                <span>
                  {p.team >= 0 && <span className="swatch" style={{ background: PALETTE[room.teams[p.team].color] }} />}
                  {p.name}
                </span>
                <b>{number(p.placed)}</b>
              </li>
            ))}
          </ol>
        </>
      )}

      <div className="result-actions">
        {you.canManage && MODES[room.mode].hasTeams && (
          <button type="button" className="btn btn-primary" onClick={onAgain}>
            Chơi ván mới
          </button>
        )}
        {canReplay && (
          <Link to={'/tran/' + room.matchId} className="btn">
            Xem lại quá trình vẽ
          </Link>
        )}
        <button type="button" className="btn" onClick={onDownload}>
          Tải ảnh PNG
        </button>
        <button type="button" className="btn btn-ghost" onClick={onHide}>
          Xem tranh
        </button>
        {you.canManage && (
          <button type="button" className="btn btn-ghost btn-danger" onClick={onCloseRoom}>
            Đóng phòng
          </button>
        )}
      </div>
      {!you.canManage && hasTeams && <p className="hint">Chủ phòng có thể mở ván mới, bạn cứ ở lại phòng nhé.</p>}
    </div>
  );
}
