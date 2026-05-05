import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import {
  createRoom,
  getRoomByMeetingId,
  getUserHistory,
} from '../db/index.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';

export const roomsRouter = Router();

const MEETING_ID_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateMeetingId(): string {
  return Array.from({ length: 6 }, () =>
    MEETING_ID_CHARS[Math.floor(Math.random() * MEETING_ID_CHARS.length)]
  ).join('');
}

roomsRouter.post('/', optionalAuth, async (req, res) => {
  const user = (req as any).user ?? null;
  const { title, description, password, allowAnonymous = true, isPrivate = false } = req.body ?? {};

  if (!title?.trim()) { res.status(400).json({ error: '請填寫會議主題' }); return; }
  if (isPrivate && !user) { res.status(403).json({ error: '私有房間需要登入' }); return; }

  let meetingId: string;
  let attempts = 0;
  do {
    meetingId = generateMeetingId();
    attempts++;
  } while (getRoomByMeetingId(meetingId) && attempts < 10);

  const hostSecretRaw = user ? null : uuidv4();
  const hostSecretHash = hostSecretRaw ? await bcrypt.hash(hostSecretRaw, 8) : null;
  const passwordHash = password ? await bcrypt.hash(password, 10) : null;

  const room = createRoom({
    meetingId,
    title: title.trim(),
    description: description?.trim() || null,
    hostUserId: user?.id ?? null,
    hostName: user?.name ?? (req.body.hostName?.trim() || 'Host'),
    hostSecretHash,
    passwordHash,
    isPrivate: !!isPrivate,
    allowAnonymous: !!allowAnonymous,
  });

  res.json({
    room: { ...room, hasPassword: !!passwordHash },
    hostSecret: hostSecretRaw,
  });
});

roomsRouter.get('/:meetingId', optionalAuth, (req, res) => {
  const room = getRoomByMeetingId(req.params.meetingId);
  if (!room) { res.status(404).json({ error: '找不到此會議室' }); return; }
  // Don't expose private rooms to non-members
  if (room.isPrivate && !(req as any).user) {
    res.status(403).json({ error: '此為私有會議室，請登入後再試' }); return;
  }
  res.json({ room });
});

roomsRouter.get('/', requireAuth, (req, res) => {
  const user = (req as any).user;
  const history = getUserHistory(user.id);
  res.json({ history });
});
