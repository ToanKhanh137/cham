import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import http, { getAccessToken, refreshSession } from '../api/http.js';
import { useToast } from '../context/ToastContext.jsx';
import BoardModel from '../lib/BoardModel.js';
import { ERR, packPixel, decodeBatch, decodeSnapshot } from '../lib/protocol.js';
import { precheck, errorText } from '../lib/rules.js';

// cách đồng bộ tranh, ai sửa file này đọc kỹ chỗ này:
// - vào phòng bằng socket trước, từ đó nhận các gói 'b' có seq
// - tải cả tranh qua HTTP, gói nào tới lúc đang tải thì xếp hàng, tải xong áp các gói có seq lớn hơn
// - rớt mạng nối lại thì gửi seq cuối, server gửi bù. Không bù được hoặc hụt gói thì tải lại cả tranh
export default function useRoom(code) {
  const toast = useToast();
  const [model] = useState(() => new BoardModel());
  const [room, setRoom] = useState(null);
  const [you, setYou] = useState(null);
  const [live, setLive] = useState({ online: 0, scores: [], top: [] });
  const [members, setMembers] = useState([]);
  const [readyAt, setReadyAt] = useState(0); // theo đồng hồ máy này
  const [endsAt, setEndsAt] = useState(0);
  const [connected, setConnected] = useState(false);
  const [fatal, setFatal] = useState(null);
  const [treasureHint, setTreasureHint] = useState(null);

  const socketRef = useRef(null);
  const clockOffset = useRef(0); // giờ server - giờ máy này
  const latest = useRef({});
  useEffect(() => {
    latest.current = { room, you, readyAt };
  });

  useEffect(() => {
    const sync = { seq: 0, epoch: null, ready: false, queue: [], ticket: 0 };
    const lobby = new Map();
    let mySlot = -1;
    let alive = true;

    const socket = io({
      auth: (cb) => cb({ token: getAccessToken() }),
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    async function loadBoard() {
      const ticket = ++sync.ticket;
      sync.ready = false;
      sync.queue = [];
      try {
        const res = await http.get(`/rooms/${code}/board`, { responseType: 'arraybuffer' });
        if (!alive || ticket !== sync.ticket) return;
        const snap = decodeSnapshot(res.data);
        model.load(snap.width, snap.height, snap.cells);
        sync.seq = snap.seq;
        sync.ready = true;
        const queued = sync.queue;
        sync.queue = [];
        queued.forEach(applyBatch);
      } catch {
        setTimeout(() => {
          if (alive && ticket === sync.ticket) loadBoard();
        }, 2000);
      }
    }

    function applyBatch(batch) {
      if (!sync.ready) {
        sync.queue.push(batch);
      } else if (batch.seq === sync.seq + 1) {
        model.apply(batch.pixels);
        sync.seq = batch.seq;
      } else if (batch.seq > sync.seq) {
        loadBoard(); // hụt gói ở giữa -> tải lại
      }
    }

    function showState(state) {
      clockOffset.current = state.now - Date.now();
      setRoom(state);
      setEndsAt(state.endsAt ? state.endsAt - clockOffset.current : 0);
      setLive({
        online: state.online,
        scores: state.teams.map((t) => t.score),
        top: state.result ? state.result.top : [],
      });
      if (state.members) replaceLobby(state.members);
    }

    function replaceLobby(list) {
      lobby.clear();
      list.forEach((m) => lobby.set(m.slot, m));
      showLobby();
    }

    function showLobby() {
      setMembers([...lobby.values()]);
      const me = lobby.get(mySlot);
      if (me) setYou((y) => (y && y.team !== me.team ? { ...y, team: me.team } : y));
    }

    async function join() {
      let res;
      try {
        res = await socket.timeout(8000).emitWithAck('room:join', {
          code,
          lastSeq: sync.ready ? sync.seq : undefined,
          epoch: sync.epoch,
        });
      } catch {
        if (alive && socket.connected) join();
        return;
      }
      if (!alive) return;
      if (res.error) {
        setFatal(res.error);
        socket.disconnect();
        return;
      }

      mySlot = res.you.slot;
      const otherRound = res.state.epoch !== sync.epoch;
      sync.epoch = res.state.epoch;
      if (otherRound) setTreasureHint(null);
      setYou(res.you);
      showState(res.state);
      setReadyAt(res.you.nextAt - clockOffset.current);
      if (res.resync || otherRound || !sync.ready) loadBoard();
      setConnected(true);
    }

    socket.on('connect', join);
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', async (err) => {
      // lỗi mạng thì socket.io tự nối lại, riêng token hết hạn thì phải tự xin token mới
      if (err.message !== 'unauthorized') return;
      try {
        await refreshSession();
        if (alive) socket.connect();
      } catch {
        if (alive) setFatal('Phiên của bạn đã hết hạn. Tải lại trang để vào lại nhé.');
      }
    });

    socket.on('b', (buffer) => applyBatch(decodeBatch(buffer)));

    socket.on('room:state', (state) => {
      if (mySlot < 0) return; // chưa join xong thì bỏ qua, state đầy đủ có trong ack của room:join
      if (state.epoch !== sync.epoch) {
        // ván mới: server xóa trắng tranh và đếm seq lại từ 0
        sync.epoch = state.epoch;
        sync.seq = 0;
        sync.queue = [];
        sync.ready = true;
        sync.ticket++;
        model.reset(state.config.width, state.config.height);
        setReadyAt(0);
        setTreasureHint(null);
        setYou((y) => y && { ...y, placed: 0 });
      }
      showState(state);
    });

    socket.on('score', (data) => setLive((old) => ({ ...old, ...data })));

    // Server gửi riêng cho người vừa đào, cùng epoch của ván hiện tại.
    socket.on('treasure:hint', (hint) => {
      if (hint?.epoch === sync.epoch && Number.isInteger(hint.index) && hint.index >= 0) {
        setTreasureHint(hint);
      }
    });

    socket.on('members', replaceLobby);
    socket.on('lobby', ({ upsert, remove, online }) => {
      remove.forEach((slot) => lobby.delete(slot));
      upsert.forEach((m) => lobby.set(m.slot, m));
      showLobby();
      setLive((old) => ({ ...old, online }));
    });

    socket.on('kicked', () => {
      setFatal('Chủ phòng đã mời bạn ra khỏi phòng này.');
      socket.disconnect();
    });

    return () => {
      alive = false;
      socket.disconnect();
    };
  }, [code, model]);

  // vẽ luôn lên tranh cho nhanh, server từ chối thì trả lại màu cũ
  const place = useCallback(
    (x, y, color) => {
      const { room, you, readyAt } = latest.current;
      const socket = socketRef.current;
      if (!room || room.status !== 'playing' || !you) return;
      if (!socket.connected) return toast('Đang mất kết nối, chờ nối lại đã nhé', 'error');
      if (Date.now() < readyAt) return;

      const index = y * model.width + x;
      const paint = room.mode === 'territory' && you.team >= 0 ? room.teams[you.team].color : color;
      const before = model.cells[index];
      if (before === paint) return;

      const problem = precheck(room, you, model, index, paint);
      if (problem) return toast(errorText(problem, room.mode), 'error');

      model.set(index, paint);
      setReadyAt(Date.now() + room.config.cooldownMs);
      setYou((y2) => ({ ...y2, placed: y2.placed + 1 }));

      const undo = () => {
        // chỉ trả lại nếu chưa bị ai đè lên
        if (model.cells[index] === paint) model.set(index, before);
        setYou((y2) => ({ ...y2, placed: Math.max(0, y2.placed - 1) }));
      };

      socket.timeout(5000).emit('p', packPixel(index, color), (timeout, err) => {
        if (timeout) {
          undo();
          return toast('Máy chủ không phản hồi, ô vừa rồi chưa được đặt', 'error');
        }
        if (err === ERR.OK) return;
        undo();
        // bị từ chối vì lý do khác cooldown thì trả lại lượt
        if (err !== ERR.COOLDOWN) setReadyAt(readyAt);
        const text = errorText(err, room.mode);
        if (text) toast(text, 'error');
      });
    },
    [model, toast]
  );

  const send = useCallback(async (event, arg) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return { error: 'Đang mất kết nối' };
    try {
      return (await socket.timeout(8000).emitWithAck(event, arg)) || {};
    } catch {
      return { error: 'Máy chủ không phản hồi' };
    }
  }, []);

  return { model, room, you, live, members, readyAt, endsAt, connected, fatal, treasureHint, place, send };
}
