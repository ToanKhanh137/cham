import { useEffect, useRef, useState } from 'react';
import { PALETTE } from '../lib/palette.js';
import { bytesToBase64 } from '../lib/protocol.js';
import ColorPicker from './ColorPicker.jsx';

const SIZES = [8, 10, 12, 16, 20, 24];
const CELL = 20;

// trắng = ô trống, dùng làm tẩy luôn
export default function TemplateEditor({ onSave, onCancel }) {
  const [name, setName] = useState('');
  const [size, setSize] = useState(12);
  const [color, setColor] = useState(4);
  const [cells, setCells] = useState(() => new Uint8Array(12 * 12));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef(null);
  const drawing = useRef(false);

  useEffect(() => {
    const ctx = canvasRef.current.getContext('2d');
    for (let i = 0; i < cells.length; i++) {
      const x = (i % size) * CELL;
      const y = Math.floor(i / size) * CELL;
      ctx.fillStyle = PALETTE[cells[i]];
      ctx.fillRect(x, y, CELL, CELL);
      ctx.strokeStyle = 'rgba(23, 24, 28, 0.12)';
      ctx.strokeRect(x + 0.5, y + 0.5, CELL - 1, CELL - 1);
    }
  }, [cells, size]);

  function changeSize(next) {
    setSize(next);
    setCells(new Uint8Array(next * next));
  }

  function paint(e) {
    const rect = canvasRef.current.getBoundingClientRect();
    // canvas có thể bị CSS co lại trên điện thoại nên phải quy đổi
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * size);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * size);
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = y * size + x;
    setCells((old) => {
      if (old[i] === color) return old;
      const next = old.slice();
      next[i] = color;
      return next;
    });
  }

  async function submit(e) {
    e.preventDefault();
    if (name.trim().length < 2) return setError('Đặt tên cho tranh mẫu (ít nhất 2 ký tự)');
    if (cells.filter((c) => c !== 0).length < 4) return setError('Tô ít nhất 4 ô đã');
    setBusy(true);
    try {
      await onSave({ name: name.trim(), width: size, height: size, cells: bytesToBase64(cells) });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form className="editor" onSubmit={submit}>
      <div className="field-row">
        <label className="field">
          <span>Tên tranh mẫu</span>
          <input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} autoFocus />
        </label>
        <label className="field">
          <span>Kích thước</span>
          <select value={size} onChange={(e) => changeSize(Number(e.target.value))}>
            {SIZES.map((n) => (
              <option key={n} value={n}>
                {n}×{n}
              </option>
            ))}
          </select>
        </label>
      </div>

      <canvas
        ref={canvasRef}
        className="editor-canvas"
        width={size * CELL}
        height={size * CELL}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = true;
          paint(e);
        }}
        onPointerMove={(e) => drawing.current && paint(e)}
        onPointerUp={() => (drawing.current = false)}
        onPointerCancel={() => (drawing.current = false)}
      />
      <ColorPicker value={color} onChange={setColor} />
      <p className="hint">Ô trắng là ô để trống, không tính điểm. Đổi kích thước sẽ xóa tranh đang vẽ.</p>

      {error && <p className="form-error">{error}</p>}
      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Thôi
        </button>
        <button className="btn btn-primary" disabled={busy}>
          Lưu tranh mẫu
        </button>
      </div>
    </form>
  );
}
