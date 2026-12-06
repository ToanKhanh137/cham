import manager from '../game/roomManager.js';
import { verifyToken } from '../utils/tokens.js';
import { ROOM_CODE } from '../utils/validate.js';

const MAX_MESSAGES_PER_SEC = 40;

const JOIN_ERRORS = {
  banned: 'Bạn đã bị mời ra khỏi phòng này',
  full: 'Phòng đã đầy',
};

export function registerSockets(io) {
  io.use((socket, next) => {
    try {
      socket.data.user = verifyToken(socket.handshake.auth.token);
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    let room = null;
    let member = null;

    // người thật không gửi nổi 40 tin/giây
    let windowStart = Date.now();
    let count = 0;
    socket.use((packet, next) => {
      const now = Date.now();
      if (now - windowStart >= 1000) {
        windowStart = now;
        count = 0;
      }
      if (++count > MAX_MESSAGES_PER_SEC) return socket.disconnect(true);
      next();
    });

    function leaveRoom() {
      if (!room) return;
      socket.leave(room.code);
      room.leave(member);
      room = null;
      member = null;
    }

    socket.data.leaveRoom = leaveRoom;

    const canManage = () => member && (member.userId === room.ownerId || user.role === 'admin');

    function inRoom(handler) {
      return (arg, cb) => {
        if (typeof arg === 'function') [arg, cb] = [undefined, arg];
        const reply = typeof cb === 'function' ? cb : () => {};
        if (!room) return reply({ error: 'Bạn chưa vào phòng' });
        handler(arg, reply);
      };
    }

    socket.on('room:join', async (payload, cb) => {
      if (typeof cb !== 'function') return;
      const code = String(payload?.code || '').toUpperCase();
      if (!ROOM_CODE.test(code)) return cb({ error: 'Mã phòng không hợp lệ' });

      let target;
      try {
        target = await manager.get(code);
      } catch (err) {
        console.error('[socket] nạp phòng', code, err.message);
        return cb({ error: 'Không mở được phòng, thử lại sau nhé' });
      }
      if (!target || target.status === 'closed') return cb({ error: 'Phòng không tồn tại hoặc đã đóng' });
      if (!socket.connected) return;

      leaveRoom();
      const joined = target.join({ uid: user.uid, name: user.name, userId: user.guest ? null : user.id });
      if (joined.error) return cb({ error: JOIN_ERRORS[joined.error] });
      room = target;
      member = joined.member;

      // gửi bù trước rồi mới join room, không thì gói bù đến sau gói mới
      const missed = room.missedSince(payload.epoch, payload.lastSeq);
      if (missed) missed.forEach((buf) => socket.emit('b', buf));
      socket.join(code);

      cb({
        state: room.publicState(),
        you: {
          slot: member.slot,
          team: member.team,
          nextAt: member.nextAt,
          placed: member.placed,
          canManage: canManage(),
        },
        resync: !missed,
      });
    });

    socket.on('room:leave', leaveRoom);
    socket.on('disconnect', leaveRoom);

    socket.on('p', (packed, cb) => {
      if (!room || typeof cb !== 'function') return;
      cb(room.place(member, packed));
    });

    socket.on(
      'team:pick',
      inRoom((team, reply) => reply({ ok: room.pickTeam(member, team) }))
    );

    socket.on(
      'pixel:who',
      inRoom((index, reply) => reply(room.whoPlaced(index)))
    );

    // lệnh của chủ phòng / admin

    function manage(handler) {
      return inRoom((arg, reply) => {
        if (!canManage()) return reply({ error: 'Chỉ chủ phòng mới làm được việc này' });
        handler(arg, reply);
      });
    }

    socket.on(
      'room:start',
      manage((arg, reply) => {
        if (room.mode.hasTeams) {
          const emptyTeam = room.teams.some((_, t) => !room.onlineMembers().some((m) => m.team === t));
          if (emptyTeam) return reply({ error: 'Mỗi đội cần ít nhất một người' });
        }
        reply(room.start() ? { ok: true } : { error: 'Phòng không ở sảnh chờ' });
      })
    );

    socket.on(
      'room:shuffle',
      manage((arg, reply) => reply({ ok: room.shuffleTeams() }))
    );

    socket.on(
      'room:again',
      manage((arg, reply) => reply({ ok: room.again() }))
    );

    socket.on(
      'room:end',
      manage((arg, reply) => {
        room.end('stopped');
        reply({ ok: true });
      })
    );

    socket.on(
      'room:members',
      manage((arg, reply) => {
        const list = room
          .onlineMembers()
          .slice(0, 300)
          .map((m) => ({ slot: m.slot, name: m.name, team: m.team, placed: m.placed, guest: !m.userId }));
        reply({ members: list });
      })
    );

    socket.on(
      'room:kick',
      manage((slot, reply) => {
        const target = room.kick(slot);
        if (!target) return reply({ error: 'Không mời người này ra được' });
        // 1 người có thể mở nhiều tab nên phải ngắt hết
        // TODO: khách bị mời ra vẫn vào lại được bằng biệt danh khác
        const ids = io.sockets.adapter.rooms.get(room.code) || [];
        for (const id of ids) {
          const other = io.sockets.sockets.get(id);
          if (other && other.data.user.uid === target.uid) {
            other.emit('kicked');
            other.data.leaveRoom();
          }
        }
        reply({ ok: true });
      })
    );

    socket.on(
      'room:clear',
      manage((rect, reply) => {
        if (room.mode.id !== 'free') return reply({ error: 'Chỉ dọn được tranh ở phòng Tự do' });
        const ok = rect && [rect.x, rect.y, rect.w, rect.h].every(Number.isInteger) && rect.w > 0 && rect.h > 0;
        if (!ok) return reply({ error: 'Vùng chọn không hợp lệ' });
        reply({ ok: true, cleared: room.clearRegion(rect.x, rect.y, rect.w, rect.h) });
      })
    );
  });
}
