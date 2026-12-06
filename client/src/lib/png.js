import { PALETTE_RGBA } from './palette.js';

export function downloadPng(model, fileName) {
  const { width, height, cells } = model;
  const scale = Math.max(1, Math.min(16, Math.floor(2000 / Math.max(width, height))));

  const small = document.createElement('canvas');
  small.width = width;
  small.height = height;
  const sctx = small.getContext('2d');
  const image = sctx.createImageData(width, height);
  const out = new Uint32Array(image.data.buffer);
  for (let i = 0; i < cells.length; i++) out[i] = PALETTE_RGBA[cells[i]];
  sctx.putImageData(image, 0, 0);

  const big = document.createElement('canvas');
  big.width = width * scale;
  big.height = height * scale;
  const bctx = big.getContext('2d');
  bctx.imageSmoothingEnabled = false;
  bctx.drawImage(small, 0, 0, big.width, big.height);

  big.toBlob((blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName + '.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}
