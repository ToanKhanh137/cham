import { Router } from 'express';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import manager from '../game/roomManager.js';
import gameModes from '../game/modes/index.js';
import { readToken, requireAuth, requireUser, requireAdmin } from '../middlewares/auth.js';
import { loginLimiter, guestLimiter } from '../middlewares/rateLimit.js';
import * as auth from '../controllers/auth.controller.js';
import * as rooms from '../controllers/room.controller.js';
import * as matches from '../controllers/match.controller.js';
import * as templates from '../controllers/template.controller.js';
import * as admin from '../controllers/admin.controller.js';
import { getLeaderboard } from '../controllers/leaderboard.controller.js';

const router = Router();

// script tải thử đọc số này qua /api/health
const loopDelay = monitorEventLoopDelay({ resolution: 20 });
loopDelay.enable();

router.get('/health', (req, res) => {
  const body = {
    ok: true,
    uptimeSec: Math.round(process.uptime()),
    sockets: manager.io ? manager.io.engine.clientsCount : 0,
    ...manager.stats(),
    memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
    loopDelayMs: {
      mean: +(loopDelay.mean / 1e6).toFixed(1),
      p99: +(loopDelay.percentile(99) / 1e6).toFixed(1),
      max: +(loopDelay.max / 1e6).toFixed(1),
    },
  };
  loopDelay.reset();
  res.json(body);
});

// mấy route này không đọc access token (lúc refresh thì token cũ thường hết hạn rồi)
router.post('/auth/register', loginLimiter, auth.register);
router.post('/auth/login', loginLimiter, auth.login);
router.post('/auth/refresh', auth.refresh);
router.post('/auth/logout', auth.logout);
router.post('/auth/guest', guestLimiter, auth.guest);

router.use(readToken);

router.get('/auth/me', requireAuth, auth.me);
router.get('/modes', (req, res) => res.json(Object.keys(gameModes)));

router.get('/rooms', rooms.listPublicRooms);
router.post('/rooms', requireUser, rooms.createRoom);
router.get('/rooms/mine', requireUser, rooms.listMyRooms);
router.get('/rooms/:code', rooms.getRoom);
router.get('/rooms/:code/board', rooms.getBoard);
router.delete('/rooms/:code', requireUser, rooms.closeRoom);

router.get('/matches', requireUser, matches.listMyMatches);
router.get('/matches/:id', matches.getMatch);
router.get('/matches/:id/replay', matches.getReplay);

router.get('/leaderboard', getLeaderboard);

router.get('/templates', templates.listTemplates);
router.post('/templates', requireAdmin, templates.createTemplate);
router.delete('/templates/:id', requireAdmin, templates.deleteTemplate);

router.get('/admin/overview', requireAdmin, admin.overview);
router.get('/admin/users', requireAdmin, admin.listUsers);
router.patch('/admin/users/:id', requireAdmin, admin.setBanned);
router.get('/admin/rooms', requireAdmin, admin.listRooms);

export default router;
