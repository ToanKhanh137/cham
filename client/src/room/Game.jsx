import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import http, { errorMessage } from '../api/http.js';
import { useToast } from '../context/ToastContext.jsx';
import { MODES } from '../lib/modes.js';
import { PALETTE, textOn } from '../lib/palette.js';
import { base64ToBytes } from '../lib/protocol.js';
import { downloadPng } from '../lib/png.js';
import { number } from '../lib/format.js';
import PixelBoard from '../components/PixelBoard.jsx';
import ColorPicker from '../components/ColorPicker.jsx';
import Cooldown from '../components/Cooldown.jsx';
import Timer from '../components/Timer.jsx';
import Thumb from '../components/Thumb.jsx';
import Invite from '../components/Invite.jsx';
import Modal from '../components/Modal.jsx';
import Icon from '../components/Icon.jsx';
import Scoreboard from './Scoreboard.jsx';
import Result from './Result.jsx';
import { PlayersModal, ConfirmModal } from './OwnerTools.jsx';

const TREASURE_HINTS = {
  cold: { label: 'Lạnh', color: '#1464ad' },
  warm: { label: 'Ấm', color: '#9c5400' },
  hot: { label: 'Nóng', color: '#c62920' },
  found: { label: 'Tìm thấy kho báu!', color: '#12713e' },
};

export default function Game({ session }) {
  const { model, room, you, live, readyAt, endsAt, connected, treasureHint, place, send } = session;
  const toast = useToast();
  const navigate = useNavigate();
  const boardRef = useRef(null);

  const [color, setColor] = useState(8);
  const [tool, setTool] = useState('paint'); // paint | inspect | clear
  const [showGhost, setShowGhost] = useState(true);
  const [panelStatus, setPanelStatus] = useState(null);
  const [dialog, setDialog] = useState(null); // invite | players | end | close | {clear: rect}
  const [inspected, setInspected] = useState(null);
  const [resultHidden, setResultHidden] = useState(false);

  const playing = room.status === 'playing';
  const panelOpen = panelStatus === room.status;
  const mode = MODES[room.mode];
  const myTeam = you.team >= 0 && room.teams[you.team] ? room.teams[you.team] : null;
  const hintStyle = playing && room.mode === 'treasure' && Object.hasOwn(TREASURE_HINTS, treasureHint?.level)
    ? TREASURE_HINTS[treasureHint.level]
    : null;
  const { width, height } = room.config;
  const hintCell = hintStyle && treasureHint.index < width * height
    ? { x: treasureHint.index % width, y: Math.floor(treasureHint.index / width) }
    : null;

  const template = useMemo(() => {
    const tpl = room.info && room.info.template;
    return tpl ? { ...tpl, cells: base64ToBytes(tpl.cells) } : null;
  }, [room.info]);

  const frames = useMemo(() => {
    const rects = room.info ? room.info.bases || room.info.regions || [] : [];
    return rects.map((r, t) => ({ ...r, color: PALETTE[room.teams[t].color], dashed: t !== you.team }));
  }, [room.info, room.teams, you.team]);

  const ghost = useMemo(() => {
    if (!template || !showGhost || !playing || you.team < 0) return null;
    const region = room.info.regions[you.team];
    return { x: region.x, y: region.y, width: template.width, height: template.height, cells: template.cells };
  }, [template, showGhost, playing, you.team, room.info]);

  async function pick(x, y) {
    if (tool === 'inspect') {
      const who = await send('pixel:who', y * model.width + x);
      setInspected({ x, y, who: who && who.name ? who : null });
      return;
    }
    if (playing) place(x, y, color);
  }

  async function run(event, arg) {
    const res = await send(event, arg);
    if (res.error) toast(res.error, 'error');
    return res;
  }

  async function clearRegion(rect) {
    setDialog(null);
    setTool('paint');
    const res = await run('room:clear', rect);
    if (res.ok) toast(`Đã dọn ${number(res.cleared)} ô`, 'success');
  }

  async function closeRoom() {
    try {
      await http.delete('/rooms/' + room.code);
      navigate('/cua-toi');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  const save = () => downloadPng(model, `cham-${room.code}`);

  let previewColor = null;
  if (playing && tool === 'paint') previewColor = myTeam && room.mode === 'territory' ? myTeam.color : color;

  return (
    <div className="game">
      <header className="game-top">
        <Link to="/" className="game-back" aria-label="Về trang chủ">
          <Icon name="back" />
        </Link>
        <div className="game-title">
          <strong>{room.name}</strong>
          <span className="chip">{mode.name}</span>
        </div>

        {/* trên điện thoại cụm này rớt xuống 1 hàng riêng (xem room.css) */}
        <div className="game-status">
          {room.teams.map((team, t) => (
            <span
              key={t}
              className={t === you.team ? 'team-chip mine' : 'team-chip'}
              style={{ background: PALETTE[team.color], color: textOn(team.color) }}
              title={'Đội ' + team.name}
            >
              {room.mode === 'copy'
                ? Math.round(((live.scores[t] ?? 0) / room.info.target) * 100) + '%'
                : number(live.scores[t] ?? 0)}
            </span>
          ))}
          {playing && endsAt > 0 && <Timer endsAt={endsAt} />}
        </div>

        <span className="game-online" title="Số người đang ở trong phòng">
          <Icon name="users" size={16} />
          {number(live.online)}
        </span>
        {!connected && <span className="chip chip-warn">Đang nối lại...</span>}
        <button type="button" className="btn btn-sm" onClick={() => setDialog('invite')}>
          <Icon name="share" size={16} />
          <span className="hide-sm">Mời</span>
        </button>
        <button
          type="button"
          className="btn btn-sm game-panel-toggle"
          aria-label={panelOpen ? 'Đóng bảng điểm' : 'Mở bảng điểm'}
          aria-expanded={panelOpen}
          aria-controls="game-panel"
          onClick={() => setPanelStatus(panelOpen ? null : room.status)}
        >
          <Icon name="panel" size={16} />
        </button>
      </header>

      <div className="game-body">
        <main className="game-board">
          <PixelBoard
            ref={boardRef}
            model={model}
            onPick={pick}
            onSelect={tool === 'clear' ? (rect) => setDialog({ clear: rect }) : undefined}
            previewColor={previewColor}
            frames={hintCell ? [...frames, { ...hintCell, w: 1, h: 1, color: hintStyle.color }] : frames}
            ghost={ghost}
          />

          <div className="board-tools">
            <button type="button" onClick={() => boardRef.current.zoomIn()} aria-label="Phóng to">
              <Icon name="plus" />
            </button>
            <button type="button" onClick={() => boardRef.current.zoomOut()} aria-label="Thu nhỏ">
              <Icon name="minus" />
            </button>
            <button type="button" onClick={() => boardRef.current.fit()} aria-label="Xem cả tranh">
              <Icon name="fit" />
            </button>
            <button
              type="button"
              className={tool === 'inspect' ? 'active' : ''}
              onClick={() => {
                setTool(tool === 'inspect' ? 'paint' : 'inspect');
                setInspected(null);
              }}
              aria-label="Xem ai đã đặt ô"
              title="Xem ai đã đặt ô"
            >
              <Icon name="search" />
            </button>
          </div>

          {tool === 'inspect' && (
            <div className="board-note">
              {inspected
                ? `Ô (${inspected.x}, ${inspected.y}): ` +
                  (inspected.who
                    ? `${inspected.who.name} đặt` +
                      (inspected.who.team >= 0 ? `, đội ${room.teams[inspected.who.team].name}` : '')
                    : 'chưa ai đặt')
                : 'Bấm vào một ô để xem ai đã đặt'}
            </div>
          )}
          {tool === 'clear' && <div className="board-note">Kéo chuột để khoanh vùng cần dọn</div>}
          {tool === 'paint' && hintCell && (
            <div className="board-note treasure-hint" style={{ borderColor: hintStyle.color }} role="status">
              {hintStyle.label} · Ô ({hintCell.x}, {hintCell.y})
            </div>
          )}

          {room.status === 'ended' && !resultHidden && (
            <div className="result-layer">
              <Result
                room={room}
                you={you}
                onHide={() => setResultHidden(true)}
                onDownload={save}
                onAgain={() => run('room:again')}
                onCloseRoom={() => setDialog('close')}
              />
            </div>
          )}
          {room.status === 'ended' && resultHidden && (
            <button type="button" className="btn btn-primary result-show" onClick={() => setResultHidden(false)}>
              Xem kết quả
            </button>
          )}
        </main>

        <aside id="game-panel" className={panelOpen ? 'game-panel open' : 'game-panel'}>
          <Scoreboard room={room} you={you} live={live} />

          <section className="panel-block">
            <p className="panel-me">
              Bạn đã đặt <b>{number(you.placed)}</b> ô
            </p>
          </section>

          {template && (
            <section className="panel-block">
              <h3>Tranh mẫu: {template.name}</h3>
              <Thumb width={template.width} height={template.height} cells={template.cells} className="template-thumb" />
              <label className="check">
                <input type="checkbox" checked={showGhost} onChange={(e) => setShowGhost(e.target.checked)} />
                Hiện gợi ý mờ trên vùng của đội
              </label>
            </section>
          )}

          <section className="panel-block panel-buttons">
            <button type="button" className="btn btn-sm" onClick={save}>
              <Icon name="download" size={16} />
              Tải ảnh PNG
            </button>
            {you.canManage && (
              <>
                <h3>Chủ phòng</h3>
                <button type="button" className="btn btn-sm" onClick={() => setDialog('players')}>
                  <Icon name="users" size={16} />
                  Người trong phòng
                </button>
                {playing && room.mode === 'free' && (
                  <button
                    type="button"
                    className={tool === 'clear' ? 'btn btn-sm active' : 'btn btn-sm'}
                    onClick={() => setTool(tool === 'clear' ? 'paint' : 'clear')}
                  >
                    <Icon name="eraser" size={16} />
                    {tool === 'clear' ? 'Thôi không dọn' : 'Dọn một vùng'}
                  </button>
                )}
                {playing && (
                  <button type="button" className="btn btn-sm btn-danger" onClick={() => setDialog('end')}>
                    <Icon name="flag" size={16} />
                    {room.mode === 'free' ? 'Chốt tranh' : 'Kết thúc ván'}
                  </button>
                )}
              </>
            )}
          </section>
        </aside>
      </div>

      {playing && (
        <footer className="game-bottom">
          {room.mode === 'territory' ? (
            <p className="game-hint">
              {myTeam ? (
                <>
                  <span className="swatch" style={{ background: PALETTE[myTeam.color] }} />
                  Bạn ở đội {myTeam.name}. Bấm vào ô nằm kề ô của đội để chiếm.
                </>
              ) : (
                'Bạn đang xem, chưa có đội.'
              )}
            </p>
          ) : (
            <ColorPicker value={color} onChange={setColor} />
          )}
          <Cooldown readyAt={readyAt} total={room.config.cooldownMs} />
        </footer>
      )}

      {dialog === 'invite' && (
        <Modal title="Mời vào phòng" onClose={() => setDialog(null)}>
          <Invite code={room.code} big />
        </Modal>
      )}
      {dialog === 'players' && <PlayersModal room={room} you={you} send={send} onClose={() => setDialog(null)} />}
      {dialog === 'end' && (
        <ConfirmModal
          title={room.mode === 'free' ? 'Chốt bức tranh?' : 'Kết thúc ván ngay?'}
          text={
            room.mode === 'free'
              ? 'Sau khi chốt sẽ không ai vẽ thêm được nữa. Bức tranh và quá trình vẽ được lưu lại để xem.'
              : 'Ván sẽ dừng và tính điểm theo số ô hiện tại.'
          }
          confirmLabel={room.mode === 'free' ? 'Chốt tranh' : 'Kết thúc'}
          onClose={() => setDialog(null)}
          onConfirm={() => {
            setDialog(null);
            run('room:end');
          }}
        />
      )}
      {dialog === 'close' && (
        <ConfirmModal
          title="Đóng phòng?"
          text="Mọi người sẽ bị đưa ra khỏi phòng và mã phòng không dùng được nữa. Các trận đã chơi vẫn còn trong lịch sử."
          confirmLabel="Đóng phòng"
          onClose={() => setDialog(null)}
          onConfirm={closeRoom}
        />
      )}
      {dialog && dialog.clear && (
        <ConfirmModal
          title="Dọn vùng này?"
          text={`Xóa trắng ${dialog.clear.w}×${dialog.clear.h} ô đã khoanh. Việc này không hoàn lại được.`}
          confirmLabel="Dọn"
          onClose={() => setDialog(null)}
          onConfirm={() => clearRegion(dialog.clear)}
        />
      )}
    </div>
  );
}
