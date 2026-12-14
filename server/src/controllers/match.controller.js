import mongoose from 'mongoose';
import Match from '../models/Match.js';
import PixelBatch from '../models/PixelBatch.js';
import { forbidden, notFound } from '../utils/HttpError.js';
import { objectId } from '../utils/validate.js';
import { HISTORY_ITEM_SIZE } from '../game/protocol.js';

function thumbJson(thumb) {
  if (!thumb || !thumb.data) return null;
  return { width: thumb.width, height: thumb.height, data: thumb.data.toString('base64') };
}

// phòng riêng thì chỉ người chơi, chủ phòng, admin xem được (biết id thôi chưa đủ)
function canView(match, user) {
  if (match.isPublic) return true;
  if (!user) return false;
  if (user.role === 'admin' || String(match.owner) === user.id) return true;
  return match.players.some((p) => p.uid === user.uid);
}

async function findViewable(req, select = '-owners -board -thumb') {
  const match = await Match.findById(objectId(req.params.id)).select(select);
  if (!match) throw notFound('Không tìm thấy trận này');
  if (!canView(match, req.user)) throw forbidden('Bạn không tham gia trận này nên không xem được');
  return match;
}

export async function listMyMatches(req, res) {
  // lưu ý: $elemMatch trong projection mongoose không tự ép kiểu, phải đưa ObjectId
  const me = new mongoose.Types.ObjectId(req.user.id);
  const matches = await Match.find({ 'players.user': me, status: 'ended' })
    .sort({ endedAt: -1 })
    .limit(30)
    .select({
      roomName: 1,
      mode: 1,
      startedAt: 1,
      endedAt: 1,
      winner: 1,
      teams: 1,
      thumb: 1,
      players: { $elemMatch: { user: me } },
    });

  res.json(
    matches.map((m) => {
      const mine = m.players[0];
      return {
        id: String(m._id),
        roomName: m.roomName,
        mode: m.mode,
        startedAt: m.startedAt,
        endedAt: m.endedAt,
        winner: m.winner,
        teams: m.teams,
        myTeam: mine ? mine.team : -1,
        myPixels: mine ? mine.placed : 0,
        thumb: thumbJson(m.thumb),
      };
    })
  );
}

export async function getMatch(req, res) {
  const m = await findViewable(req);
  const top = [...m.players].sort((a, b) => b.placed - a.placed).slice(0, 20);

  res.json({
    id: String(m._id),
    roomName: m.roomName,
    roomCode: m.roomCode,
    mode: m.mode,
    round: m.round,
    status: m.status,
    config: m.config,
    info: m.info,
    startedAt: m.startedAt,
    endedAt: m.endedAt,
    reason: m.reason,
    winner: m.winner,
    teams: m.teams,
    playerCount: m.players.length,
    top: top.map((p) => ({ slot: p.slot, name: p.name, team: p.team, placed: p.placed })),
    replayFrom: m.replayFrom || 0,
    replayBase: m.replayFrom && m.replayBase ? m.replayBase.toString('base64') : null,
  });
}

// trả nhị phân [t: u32][số ô: u32][các ô 6 byte], đọc bằng cursor ghi thẳng ra response
export async function getReplay(req, res) {
  const match = await findViewable(req, '-owners -board -thumb -replayBase');
  const filter = { match: match._id };
  if (match.replayFrom) filter.t = { $gt: match.replayFrom };

  res.set('Content-Type', 'application/octet-stream');
  const cursor = PixelBatch.find(filter).sort({ t: 1 }).cursor();
  for await (const batch of cursor) {
    const head = Buffer.allocUnsafe(8);
    head.writeUInt32LE(batch.t, 0);
    head.writeUInt32LE(batch.data.length / HISTORY_ITEM_SIZE, 4);
    res.write(head);
    res.write(batch.data);
  }
  res.end();
}
