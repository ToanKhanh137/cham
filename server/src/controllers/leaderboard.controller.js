import User from '../models/User.js';

function top(field) {
  return User.find({ banned: false, [field]: { $gt: 0 } })
    .sort({ [field]: -1, createdAt: 1 })
    .limit(20)
    .select('displayName stats');
}

export async function getLeaderboard(req, res) {
  const [wins, pixels] = await Promise.all([top('stats.wins'), top('stats.pixels')]);
  const row = (u) => ({
    id: String(u._id),
    name: u.displayName,
    wins: u.stats.wins,
    matches: u.stats.matches,
    pixels: u.stats.pixels,
  });
  res.json({ wins: wins.map(row), pixels: pixels.map(row) });
}
