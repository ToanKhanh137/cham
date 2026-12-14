import { useEffect, useState } from 'react';
import http from '../api/http.js';
import { MODES, MODE_LIST } from './modes.js';

export default function useAvailableModes() {
  const [modes, setModes] = useState(MODE_LIST);

  useEffect(() => {
    const controller = new AbortController();
    http.get('/modes', { signal: controller.signal }).then(({ data }) => {
      if (Array.isArray(data) && data.includes(MODES.treasure.id)) setModes([...MODE_LIST, MODES.treasure]);
    }).catch(() => {
      // Giữ ba chế độ cơ bản khi kết nối với phiên bản server cũ.
    });
    return () => controller.abort();
  }, []);

  return modes;
}
