// owner: slot người đặt ô (0 = hệ thống/chưa ai)
export default class Board {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.size = width * height;
    this.cells = new Uint8Array(this.size);
    this.owner = new Uint16Array(this.size);
  }

  index(x, y) {
    return y * this.width + x;
  }

  set(index, color, slot = 0) {
    this.cells[index] = color;
    this.owner[index] = slot;
  }

  clear() {
    this.cells.fill(0);
    this.owner.fill(0);
  }

  load(cellsBuf, ownerBuf) {
    if (cellsBuf && cellsBuf.length === this.size) {
      this.cells.set(cellsBuf);
    }
    if (ownerBuf && ownerBuf.length === this.size * 2) {
      const copy = Buffer.from(ownerBuf); // copy cho chắc byteOffset chẵn
      this.owner.set(new Uint16Array(copy.buffer, copy.byteOffset, this.size));
    }
  }

  cellsBuffer() {
    return Buffer.from(this.cells);
  }

  ownerBuffer() {
    return Buffer.from(new Uint8Array(this.owner.buffer, this.owner.byteOffset, this.owner.byteLength));
  }

  thumbnail(maxSide = 64) {
    const step = Math.max(1, Math.ceil(Math.max(this.width, this.height) / maxSide));
    const w = Math.ceil(this.width / step);
    const h = Math.ceil(this.height / step);
    const data = Buffer.alloc(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        data[y * w + x] = this.cells[y * step * this.width + x * step];
      }
    }
    return { width: w, height: h, data };
  }
}
