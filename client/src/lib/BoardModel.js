// để tranh ngoài React state, 10 lần/giây mà setState là cả trang render lại. Component nào cần vẽ thì subscribe
export default class BoardModel {
  constructor(width = 1, height = 1) {
    this.listeners = new Set();
    this.reset(width, height);
  }

  reset(width, height) {
    this.width = width;
    this.height = height;
    this.cells = new Uint8Array(width * height);
    this.changed();
  }

  load(width, height, cells) {
    this.width = width;
    this.height = height;
    this.cells = new Uint8Array(cells);
    this.changed();
  }

  set(index, color) {
    this.cells[index] = color;
    this.changed([(index << 8) | (color & 0xff)]);
  }

  // pixels: (vị trí << 8 | màu)
  apply(pixels) {
    const { cells } = this;
    for (let i = 0; i < pixels.length; i++) {
      const index = pixels[i] >>> 8;
      if (index < cells.length) cells[index] = pixels[i] & 0xff;
    }
    if (pixels.length > 0) this.changed(pixels);
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  changed(pixels) {
    this.listeners.forEach((listener) => listener(pixels));
  }
}
