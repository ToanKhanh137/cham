import free from './free.js';
import territory from './territory.js';
import copy from './copy.js';

// thêm chế độ mới: viết 1 file cùng dạng 3 file này rồi khai báo ở đây
const MODES = { free, territory, copy };

export function getMode(id) {
  return Object.hasOwn(MODES, id) ? MODES[id] : null;
}

export default MODES;
