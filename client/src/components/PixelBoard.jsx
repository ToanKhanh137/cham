import { useEffect, useImperativeHandle, useRef } from 'react';
import { PALETTE, PALETTE_RGBA } from '../lib/palette.js';

const MAX_SCALE = 64; // px cho 1 ô khi zoom hết cỡ
const GRID_FROM = 10; // zoom tới mức này mới vẽ lưới
const DRAG_START = 6; // kéo quá 6px thì tính là kéo tranh, không phải bấm
const TILE_SIZE = 16;

// lưu ý: vị trí nhìn, ô đang trỏ, tranh... đều để trong ref rồi vẽ bằng requestAnimationFrame.
// Đừng chuyển sang state, tranh đổi 10 lần/giây là cả component render lại liên tục.
export default function PixelBoard({
  model,
  onPick,
  onSelect, // có hàm này thì kéo chuột = khoanh vùng (chủ phòng dọn tranh)
  previewColor = null,
  frames = [], // [{x, y, w, h, color, dashed}]
  ghost = null, // {x, y, width, height, cells}
  ref,
}) {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const s = useRef({
    view: { x: 0, y: 0, scale: 1 },
    fitted: false,
    size: { w: 0, h: 0 },
    hover: null,
    selection: null,
    image: null, // canvas ẩn, 1 ô = 1 pixel
    imageContext: null,
    imageData: null,
    imagePixels: null,
    dirtyTiles: new Set(),
    stale: true,
    raf: 0,
    props: {},
  }).current;

  useEffect(() => {
    s.props = { onPick, onSelect, previewColor, frames, ghost };
    schedule();
  });

  function schedule() {
    if (!s.raf) s.raf = requestAnimationFrame(draw);
  }

  function fit() {
    const { w, h } = s.size;
    if (!w || !h) return;
    const scale = Math.min(w / model.width, h / model.height) * 0.92;
    s.view = {
      scale,
      x: (w - model.width * scale) / 2,
      y: (h - model.height * scale) / 2,
    };
    s.fitted = true;
    schedule();
  }

  function minScale() {
    return Math.min(s.size.w / model.width, s.size.h / model.height) * 0.5;
  }

  function zoomAt(px, py, factor) {
    const { view } = s;
    const scale = Math.min(MAX_SCALE, Math.max(minScale(), view.scale * factor));
    // giữ nguyên ô dưới con trỏ khi zoom
    view.x = px - ((px - view.x) * scale) / view.scale;
    view.y = py - ((py - view.y) * scale) / view.scale;
    view.scale = scale;
    clampView();
    schedule();
  }

  function clampView() {
    const { view, size } = s;
    const keep = 48;
    view.x = Math.min(size.w - keep, Math.max(keep - model.width * view.scale, view.x));
    view.y = Math.min(size.h - keep, Math.max(keep - model.height * view.scale, view.y));
  }

  function cellAt(px, py) {
    const x = Math.floor((px - s.view.x) / s.view.scale);
    const y = Math.floor((py - s.view.y) / s.view.scale);
    if (x < 0 || y < 0 || x >= model.width || y >= model.height) return null;
    return { x, y };
  }

  function rebuildImage() {
    const { width, height, cells } = model;
    if (!s.image || s.image.width !== width || s.image.height !== height) {
      s.image = document.createElement('canvas');
      s.image.width = width;
      s.image.height = height;
      s.imageContext = s.image.getContext('2d');
      s.imageData = s.imageContext.createImageData(width, height);
      s.imagePixels = new Uint32Array(s.imageData.data.buffer);
    }
    for (let i = 0; i < cells.length; i++) s.imagePixels[i] = PALETTE_RGBA[cells[i]];
    s.imageContext.putImageData(s.imageData, 0, 0);
    s.dirtyTiles.clear();
    s.stale = false;
  }

  function markChangedPixels(pixels) {
    const { width, cells } = model;
    const columns = Math.ceil(width / TILE_SIZE);
    for (const pixel of pixels) {
      const index = pixel >>> 8;
      if (index >= cells.length) continue;
      const color = PALETTE_RGBA[cells[index]];
      if (s.imagePixels[index] === color) continue;
      s.imagePixels[index] = color;
      const row = Math.floor(index / (width * TILE_SIZE));
      const column = Math.floor((index % width) / TILE_SIZE);
      s.dirtyTiles.add(row * columns + column);
    }
  }

  function flushImage() {
    if (s.stale) return rebuildImage();
    const { width, height } = model;
    const columns = Math.ceil(width / TILE_SIZE);
    const rows = Math.ceil(height / TILE_SIZE);
    if (s.dirtyTiles.size * 2 > columns * rows) {
      s.imageContext.putImageData(s.imageData, 0, 0);
    } else {
      for (const tile of s.dirtyTiles) {
        const x = (tile % columns) * TILE_SIZE;
        const y = Math.floor(tile / columns) * TILE_SIZE;
        const tileWidth = Math.min(TILE_SIZE, width - x);
        const tileHeight = Math.min(TILE_SIZE, height - y);
        s.imageContext.putImageData(s.imageData, 0, 0, x, y, tileWidth, tileHeight);
      }
    }
    s.dirtyTiles.clear();
  }

  function draw() {
    s.raf = 0;
    const canvas = canvasRef.current;
    if (!canvas || !s.size.w) return;
    if (s.stale || s.dirtyTiles.size) flushImage();

    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const { view, props } = s;
    const bw = model.width * view.scale;
    const bh = model.height * view.scale;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, s.size.w, s.size.h);

    ctx.fillStyle = 'rgba(23, 24, 28, 0.18)';
    ctx.fillRect(view.x + 6, view.y + 6, bw, bh);

    ctx.imageSmoothingEnabled = false; // tắt làm mịn, không thì zoom lên bị nhòe
    ctx.drawImage(s.image, view.x, view.y, bw, bh);

    if (props.ghost) drawGhost(ctx, props.ghost);
    if (view.scale >= GRID_FROM) drawGrid(ctx);

    ctx.lineWidth = 2;
    ctx.strokeStyle = '#17181c';
    ctx.strokeRect(view.x - 1, view.y - 1, bw + 2, bh + 2);

    for (const f of props.frames) {
      ctx.save();
      ctx.lineWidth = f.dashed ? 2 : 3;
      ctx.strokeStyle = f.color;
      if (f.dashed) ctx.setLineDash([6, 4]);
      ctx.strokeRect(view.x + f.x * view.scale, view.y + f.y * view.scale, f.w * view.scale, f.h * view.scale);
      ctx.restore();
    }

    if (s.selection) {
      const r = normalize(s.selection);
      const x = view.x + r.x * view.scale;
      const y = view.y + r.y * view.scale;
      ctx.fillStyle = 'rgba(240, 85, 58, 0.25)';
      ctx.fillRect(x, y, r.w * view.scale, r.h * view.scale);
      ctx.strokeStyle = '#f0553a';
      ctx.strokeRect(x, y, r.w * view.scale, r.h * view.scale);
    } else if (s.hover && view.scale >= 4) {
      const x = view.x + s.hover.x * view.scale;
      const y = view.y + s.hover.y * view.scale;
      if (props.previewColor !== null) {
        ctx.globalAlpha = 0.6;
        ctx.fillStyle = PALETTE[props.previewColor];
        ctx.fillRect(x, y, view.scale, view.scale);
        ctx.globalAlpha = 1;
      }
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#17181c';
      ctx.strokeRect(x, y, view.scale, view.scale);
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#ffffff';
      ctx.strokeRect(x + 2, y + 2, view.scale - 4, view.scale - 4);
    }
  }

  function drawGrid(ctx) {
    const { view, size } = s;
    const x1 = Math.max(0, Math.floor(-view.x / view.scale));
    const x2 = Math.min(model.width, Math.ceil((size.w - view.x) / view.scale));
    const y1 = Math.max(0, Math.floor(-view.y / view.scale));
    const y2 = Math.min(model.height, Math.ceil((size.h - view.y) / view.scale));

    ctx.beginPath();
    for (let x = x1; x <= x2; x++) {
      const px = Math.round(view.x + x * view.scale) + 0.5;
      ctx.moveTo(px, view.y + y1 * view.scale);
      ctx.lineTo(px, view.y + y2 * view.scale);
    }
    for (let y = y1; y <= y2; y++) {
      const py = Math.round(view.y + y * view.scale) + 0.5;
      ctx.moveTo(view.x + x1 * view.scale, py);
      ctx.lineTo(view.x + x2 * view.scale, py);
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(23, 24, 28, 0.12)';
    ctx.stroke();
  }

  // chỉ vẽ gợi ý ở ô chưa tô đúng
  function drawGhost(ctx, g) {
    const { view } = s;
    const pad = view.scale * 0.22;
    for (let y = 0; y < g.height; y++) {
      for (let x = 0; x < g.width; x++) {
        const want = g.cells[y * g.width + x];
        const got = model.cells[(g.y + y) * model.width + g.x + x];
        if (want === 0 || want === got) continue;
        ctx.fillStyle = PALETTE[want];
        ctx.fillRect(
          view.x + (g.x + x) * view.scale + pad,
          view.y + (g.y + y) * view.scale + pad,
          view.scale - pad * 2,
          view.scale - pad * 2
        );
      }
    }
  }

  useImperativeHandle(ref, () => ({ fit, zoomIn: () => zoomCenter(1.5), zoomOut: () => zoomCenter(1 / 1.5) }));

  function zoomCenter(factor) {
    zoomAt(s.size.w / 2, s.size.h / 2, factor);
  }

  useEffect(() => {
    let lastW = model.width;
    let lastH = model.height;
    s.stale = true;
    s.fitted = false;
    fit();
    return model.subscribe((pixels) => {
      if (model.width !== lastW || model.height !== lastH) {
        lastW = model.width;
        lastH = model.height;
        s.stale = true;
        fit();
      } else if (!pixels) {
        s.stale = true;
      } else if (!s.stale) {
        markChangedPixels(pixels);
      }
      schedule();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const observer = new ResizeObserver(() => {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const first = !s.size.w;
      s.size = { w, h };
      if (first || !s.fitted) fit();
      else clampView();
      schedule();
    });
    observer.observe(wrap);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(s.raf);
      s.raf = 0;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // gắn bằng addEventListener vì onWheel của React là passive, không preventDefault được (trang sẽ cuộn theo)
  useEffect(() => {
    const canvas = canvasRef.current;
    const pointers = new Map();
    let gesture = null; // {type: 'tap' | 'pan' | 'select' | 'pinch', ...}

    const point = (e) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    function startPinch() {
      const [a, b] = [...pointers.values()];
      gesture = {
        type: 'pinch',
        dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      };
    }

    function down(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      const p = point(e);
      pointers.set(e.pointerId, p);
      if (pointers.size === 2) {
        s.selection = null;
        startPinch();
        schedule();
      } else if (pointers.size === 1) {
        gesture = { type: 'tap', start: p, last: p };
      }
    }

    function move(e) {
      const p = point(e);
      if (!pointers.has(e.pointerId)) {
        if (e.pointerType === 'mouse') setHover(cellAt(p.x, p.y));
        return;
      }
      pointers.set(e.pointerId, p);
      if (!gesture) return;

      if (gesture.type === 'pinch' && pointers.size >= 2) {
        const [a, b] = [...pointers.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        s.view.x += mid.x - gesture.mid.x;
        s.view.y += mid.y - gesture.mid.y;
        zoomAt(mid.x, mid.y, dist / gesture.dist);
        gesture.dist = dist;
        gesture.mid = mid;
        return;
      }

      if (gesture.type === 'tap' && Math.hypot(p.x - gesture.start.x, p.y - gesture.start.y) > DRAG_START) {
        const cell = cellAt(gesture.start.x, gesture.start.y);
        if (s.props.onSelect && cell) {
          gesture.type = 'select';
          s.selection = { x1: cell.x, y1: cell.y, x2: cell.x, y2: cell.y };
        } else {
          gesture.type = 'pan';
        }
        setHover(null);
      }
      if (gesture.type === 'pan') {
        s.view.x += p.x - gesture.last.x;
        s.view.y += p.y - gesture.last.y;
        clampView();
        schedule();
      } else if (gesture.type === 'select') {
        const cx = Math.min(model.width - 1, Math.max(0, Math.floor((p.x - s.view.x) / s.view.scale)));
        const cy = Math.min(model.height - 1, Math.max(0, Math.floor((p.y - s.view.y) / s.view.scale)));
        s.selection.x2 = cx;
        s.selection.y2 = cy;
        schedule();
      }
      gesture.last = p;
    }

    function up(e) {
      if (!pointers.has(e.pointerId)) return;
      const p = point(e);
      pointers.delete(e.pointerId);

      if (gesture && gesture.type === 'tap' && e.type === 'pointerup') {
        const cell = cellAt(p.x, p.y);
        if (cell && s.props.onPick) s.props.onPick(cell.x, cell.y);
      } else if (gesture && gesture.type === 'select') {
        const rect = normalize(s.selection);
        s.selection = null;
        schedule();
        if (e.type === 'pointerup') s.props.onSelect?.(rect);
      }
      // nhấc 1 ngón sau khi chụm 2 ngón thì ngón còn lại không tính là bấm
      if (pointers.size >= 2) startPinch();
      else gesture = pointers.size === 1 ? { type: 'pan', last: [...pointers.values()][0] } : null;
    }

    function wheel(e) {
      e.preventDefault();
      const p = point(e);
      // touchpad với chuột lăn gửi deltaY khác nhau nhiều, kẹp lại cho đều
      const factor = Math.exp(-Math.max(-100, Math.min(100, e.deltaY)) * 0.0022);
      zoomAt(p.x, p.y, factor);
      setHover(cellAt(p.x, p.y));
    }

    function setHover(cell) {
      const same = (cell && s.hover && cell.x === s.hover.x && cell.y === s.hover.y) || (!cell && !s.hover);
      if (same) return;
      s.hover = cell;
      schedule();
    }

    const leave = () => setHover(null);

    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('lostpointercapture', up);
    canvas.addEventListener('pointerleave', leave);
    canvas.addEventListener('wheel', wheel, { passive: false });
    return () => {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('lostpointercapture', up);
      canvas.removeEventListener('pointerleave', leave);
      canvas.removeEventListener('wheel', wheel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model]);

  return (
    <div className="board" ref={wrapRef}>
      <canvas ref={canvasRef} className={onSelect ? 'board-canvas selecting' : 'board-canvas'} />
    </div>
  );
}

function normalize(sel) {
  const x = Math.min(sel.x1, sel.x2);
  const y = Math.min(sel.y1, sel.y2);
  return { x, y, w: Math.abs(sel.x2 - sel.x1) + 1, h: Math.abs(sel.y2 - sel.y1) + 1 };
}
