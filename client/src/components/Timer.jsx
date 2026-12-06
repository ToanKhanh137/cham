import { useEffect, useState } from 'react';
import { clock } from '../lib/format.js';
import Icon from './Icon.jsx';

export default function Timer({ endsAt }) {
  const [left, setLeft] = useState(null);

  useEffect(() => {
    const update = () => setLeft(Math.max(0, (endsAt - Date.now()) / 1000));
    const first = setTimeout(update, 0);
    const timer = setInterval(update, 250);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [endsAt]);

  if (left === null) return null;
  return (
    <span className={left <= 10 ? 'timer timer-urgent' : 'timer'}>
      <Icon name="clock" size={16} />
      {clock(left)}
    </span>
  );
}
