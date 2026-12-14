// giới hạn thật nằm ở server (server/src/game/modes), ở đây chỉ để form hiện cho đúng
export const MODES = {
  free: {
    id: 'free',
    name: 'Tự do',
    tagline: 'Vẽ chung, không thắng thua',
    description: 'Ai vào cũng vẽ được ở mọi chỗ. Mỗi lần đặt một ô rồi chờ vài giây.',
    hasTeams: false,
    sizes: [
      { label: 'Nhỏ · 64×64', width: 64, height: 64 },
      { label: 'Vừa · 128×128', width: 128, height: 128 },
      { label: 'Lớn · 256×256', width: 256, height: 256 },
      { label: 'Rất lớn · 500×500', width: 500, height: 500 },
    ],
    cooldowns: [1, 3, 5, 10, 30],
    defaults: { size: 1, cooldown: 5 },
  },
  territory: {
    id: 'territory',
    name: 'Chiếm đất',
    tagline: 'Đội nhiều ô nhất thắng',
    description:
      'Mỗi đội xuất phát từ một góc và chỉ đặt được ô kề ô của đội mình. Được đè lên ô đội khác. Hết giờ đếm ô.',
    hasTeams: true,
    sizes: [
      { label: 'Nhỏ · 40×24 (dưới 10 người)', width: 40, height: 24 },
      { label: 'Vừa · 64×40 (10–40 người)', width: 64, height: 40 },
      { label: 'Lớn · 120×72 (cả lớp)', width: 120, height: 72 },
      { label: 'Rất lớn · 240×150', width: 240, height: 150 },
    ],
    cooldowns: [0.5, 1, 2, 3],
    durations: [2, 3, 5, 10, 15],
    defaults: { size: 1, cooldown: 1, duration: 5, teams: 2 },
  },
  copy: {
    id: 'copy',
    name: 'Chép tranh',
    tagline: 'Chép giống mẫu nhanh nhất',
    description:
      'Các đội cùng chép một tranh mẫu vào vùng của đội mình. Đội khớp hết trước thắng ngay, tô lem ra ngoài bị trừ điểm.',
    hasTeams: true,
    needsTemplate: true,
    cooldowns: [0.5, 1, 1.5, 2, 3],
    durations: [2, 3, 5, 10],
    defaults: { cooldown: 1.5, duration: 5, teams: 2 },
  },
  treasure: {
    id: 'treasure',
    name: 'Săn kho báu',
    tagline: 'Tìm kho báu từ các gợi ý',
    description: 'Bấm vào một ô để đào. Gợi ý nóng hoặc lạnh cho biết bạn đang ở gần hay xa kho báu. Tìm được kho báu để ghi điểm.',
    hasTeams: false,
    sizes: [
      { label: 'Nhỏ · 40×24', width: 40, height: 24 },
      { label: 'Vừa · 64×40', width: 64, height: 40 },
    ],
    cooldowns: [1, 2, 3],
    durations: [2, 3, 5],
    defaults: { size: 0, cooldown: 1, duration: 3 },
  },
};

export const MODE_LIST = [MODES.free, MODES.territory, MODES.copy];

export function modeName(id) {
  return MODES[id] ? MODES[id].name : id;
}
