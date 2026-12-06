import { useEffect, useState } from 'react';
import { PALETTE } from '../lib/palette.js';
import { number } from '../lib/format.js';
import Modal from '../components/Modal.jsx';

export function PlayersModal({ room, you, send, onClose }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    send('room:members').then((res) => {
      if (cancelled) return;
      if (res.error) setError(res.error);
      else setList(res.members);
    });
    return () => {
      cancelled = true;
    };
  }, [send]);

  async function kick(member) {
    const res = await send('room:kick', member.slot);
    if (res.error) setError(res.error);
    else setList((old) => old.filter((m) => m.slot !== member.slot));
  }

  return (
    <Modal title="Người trong phòng" onClose={onClose}>
      {error && <p className="form-error">{error}</p>}
      {!list && !error && <p className="hint">Đang tải...</p>}
      {list && (
        <ul className="players">
          {list.map((m) => (
            <li key={m.slot}>
              {m.team >= 0 && <span className="swatch" style={{ background: PALETTE[room.teams[m.team].color] }} />}
              <span className="players-name">
                {m.name}
                {m.guest && <em> · khách</em>}
              </span>
              <span className="players-count">{number(m.placed)} ô</span>
              {m.slot !== you.slot && (
                <button type="button" className="btn btn-ghost btn-sm btn-danger" onClick={() => kick(m)}>
                  Mời ra
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {list && list.length >= 300 && <p className="hint">Chỉ hiện 300 người đầu tiên.</p>}
    </Modal>
  );
}

export function ConfirmModal({ title, text, confirmLabel, onConfirm, onClose }) {
  return (
    <Modal title={title} onClose={onClose}>
      <p>{text}</p>
      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Thôi
        </button>
        <button type="button" className="btn btn-primary" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
