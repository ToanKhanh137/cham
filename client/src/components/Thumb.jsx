import { useEffect, useRef } from 'react';
import { PALETTE_RGBA } from '../lib/palette.js';
import { base64ToBytes } from '../lib/protocol.js';

// cells nhận Uint8Array hoặc base64 (API trả về)
export default function Thumb({ width, height, cells, className = '' }) {
  const ref = useRef(null);

  useEffect(() => {
    const bytes = typeof cells === 'string' ? base64ToBytes(cells) : cells;
    const ctx = ref.current.getContext('2d');
    const image = ctx.createImageData(width, height);
    const out = new Uint32Array(image.data.buffer);
    for (let i = 0; i < out.length; i++) out[i] = PALETTE_RGBA[bytes[i] || 0];
    ctx.putImageData(image, 0, 0);
  }, [width, height, cells]);

  return <canvas ref={ref} width={width} height={height} className={'thumb ' + className} />;
}
