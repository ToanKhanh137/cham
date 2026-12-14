import bcrypt from 'bcrypt';
import User from '../models/User.js';
import Template from '../models/Template.js';

// vẽ bằng ký tự cho dễ sửa, dấu chấm là ô trống
const COLORS = {
  '.': 0,
  W: 1, // không dùng trắng vì trắng là ô trống
  K: 4,
  N: 5,
  T: 6,
  H: 7,
  R: 8,
  O: 10,
  Y: 11,
  G: 14,
  D: 15,
  S: 17,
  p: 23,
};

const SAMPLES = [
  {
    name: 'Trái tim',
    rows: [
      '.RR...RR.',
      'RpRR.RRRR',
      'RRRRRRRRR',
      'RRRRRRRRR',
      '.RRRRRRR.',
      '..RRRRR..',
      '...RRR...',
      '....R....',
    ],
  },
  {
    name: 'Mặt cười',
    rows: [
      '..KKKKKK..',
      '.KYYYYYYK.',
      'KYYYYYYYYK',
      'KYYKYYKYYK',
      'KYYKYYKYYK',
      'KYYYYYYYYK',
      'KYKYYYYKYK',
      'KYYKKKKYYK',
      '.KYYYYYYK.',
      '..KKKKKK..',
    ],
  },
  {
    name: 'Cây nấm',
    rows: [
      '...RRRR...',
      '..RRWWRR..',
      '.RWRRRRWR.',
      'RRRRWWRRRR',
      'RWRRWWRRWR',
      'RRRRRRRRRR',
      '..HHHHHH..',
      '..HKHHKH..',
      '..HHHHHH..',
      '...HHHH...',
    ],
  },
  {
    name: 'Cái cây',
    rows: [
      '....G....',
      '...GGG...',
      '..GGDGG..',
      '.GGGGGDG.',
      '..GGDGG..',
      '.GDGGGGG.',
      'GGGGGDGGG',
      'GGDGGGGGG',
      '....N....',
      '....N....',
      '...NNN...',
    ],
  },
  {
    name: 'Vịt con',
    rows: [
      '....YYYY....',
      '...YYYYYY...',
      '...YYKYYYOO.',
      '...YYYYYYOOO',
      'Y...YYYY....',
      'YY.YYYYYYY..',
      'YYYYYYYYYYY.',
      '.YYYYYYYYYY.',
      '..YYYYYYYY..',
      '....OO.OO...',
    ],
  },
  {
    name: 'Ngôi nhà',
    rows: [
      '.....RR.....',
      '....RRRR....',
      '...RRRRRR...',
      '..RRRRRRRR..',
      '.RRRRRRRRRR.',
      'RRRRRRRRRRRR',
      '.TTTTTTTTTT.',
      '.TSSTTTNNTT.',
      '.TSSTTTNNTT.',
      '.TTTTTTNNTT.',
      '.TTTTTTNNTT.',
    ],
  },
];

export function parseSample({ name, rows }) {
  const width = rows[0].length;
  const cells = Buffer.alloc(width * rows.length);
  rows.forEach((row, y) => {
    if (row.length !== width) throw new Error(`Tranh mẫu "${name}": dòng ${y + 1} dài không đều`);
    [...row].forEach((ch, x) => {
      if (!(ch in COLORS)) throw new Error(`Tranh mẫu "${name}": không có màu cho ký tự "${ch}"`);
      cells[y * width + x] = COLORS[ch];
    });
  });
  return { name, width, height: rows.length, cells };
}

// chạy lại nhiều lần không sao
export async function seed() {
  const username = (process.env.ADMIN_USERNAME || 'admin').toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!(await User.exists({ role: 'admin' }))) {
    if (!password) {
      console.warn('[seed] chưa đặt ADMIN_PASSWORD nên bỏ qua việc tạo tài khoản admin');
    } else {
      await User.create({
        username,
        displayName: 'Quản trị',
        passwordHash: await bcrypt.hash(password, 10),
        role: 'admin',
      });
      console.log(`[seed] đã tạo tài khoản admin "${username}"`);
    }
  }

  // không dùng estimatedDocumentCount: số này lấy từ metadata, tắt ngang server thì có thể ra 0 và thêm trùng
  if (!(await Template.exists({}))) {
    await Template.insertMany(SAMPLES.map(parseSample));
    console.log(`[seed] đã thêm ${SAMPLES.length} tranh mẫu`);
  }
}

export { SAMPLES };
