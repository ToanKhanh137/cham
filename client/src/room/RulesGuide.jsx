import { useState } from 'react';
import Modal from '../components/Modal.jsx';

export default function RulesGuide({ mode }) {
  const storageKey = `cham:rules-seen:${mode.id}`;
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(storageKey) !== '1';
    } catch {
      return true;
    }
  });

  function dismiss() {
    setOpen(false);
    try {
      localStorage.setItem(storageKey, '1');
    } catch {
      // Trình duyệt có thể chặn bộ nhớ cục bộ.
    }
  }

  if (!open) return null;

  return (
    <Modal title={`Cách chơi ${mode.name}`} onClose={dismiss}>
      <div className="rules-guide">
        <p>{mode.description}</p>
        <button type="button" className="btn btn-primary" onClick={dismiss} autoFocus>
          Đã hiểu
        </button>
      </div>
    </Modal>
  );
}
