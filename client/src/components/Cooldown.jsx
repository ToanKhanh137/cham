import { useEffect, useState } from 'react';

export default function Cooldown({ readyAt, total }) {
  const [left, setLeft] = useState(0);

  useEffect(() => {
    let raf = requestAnimationFrame(function tick() {
      const ms = Math.max(0, readyAt - Date.now());
      setLeft(ms);
      if (ms > 0) raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [readyAt]);

  const ready = left <= 0;
  return (
    <div className={ready ? 'cooldown ready' : 'cooldown'}>
      <div className="cooldown-fill" style={{ width: ready ? '100%' : `${100 - Math.min(100, (left / total) * 100)}%` }} />
      <span className="cooldown-text">{ready ? 'Đặt ô được rồi' : `Chờ ${(left / 1000).toFixed(1).replace('.', ',')} giây`}</span>
    </div>
  );
}
