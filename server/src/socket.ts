import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import bcrypt from 'bcryptjs';
import {
  addComment,
  addItem,
  deleteComment,
  deleteItem,
  getComment,
  getItem,
  getItemComments,
  getRoomByMeetingId,
  getRoomHostSecretHash,
  getRoomPasswordHash,
  getRoomState,
  moveItem,
  toggleReaction,
  touchRoom,
  updateComment,
  updateItemText,
  updateRoomStatus,
  upsertRoomHistory,
} from './db/index.js';
import { verifyToken } from './middleware/auth.js';
import { ItemCategory, Participant, SocketData } from './types.js';

// In-memory participant registry per room
// meetingId → Map<socketId, Participant>
const roomParticipants = new Map<string, Map<string, Participant>>();

function getParticipants(meetingId: string): Participant[] {
  return Array.from(roomParticipants.get(meetingId)?.values() ?? []);
}

function addParticipant(meetingId: string, p: Participant): void {
  if (!roomParticipants.has(meetingId)) roomParticipants.set(meetingId, new Map());
  roomParticipants.get(meetingId)!.set(p.socketId, p);
}

function removeParticipant(meetingId: string, socketId: string): Participant | undefined {
  const map = roomParticipants.get(meetingId);
  const p = map?.get(socketId);
  map?.delete(socketId);
  if (map?.size === 0) roomParticipants.delete(meetingId);
  return p;
}

// 以 clientId 找舊連線並移除，回傳被移除的 socketId（用於踢掉舊 socket）
function evictByClientId(meetingId: string, clientId: string): string | undefined {
  const map = roomParticipants.get(meetingId);
  if (!map) return undefined;
  for (const [sid, p] of map) {
    if (p.clientId && p.clientId === clientId) {
      map.delete(sid);
      return sid;
    }
  }
  return undefined;
}

function isNameTaken(meetingId: string, name: string, excludeClientId?: string | null): boolean {
  const map = roomParticipants.get(meetingId);
  if (!map) return false;
  for (const [, p] of map) {
    if (excludeClientId && p.clientId === excludeClientId) continue;
    if (p.name.toLowerCase() === name.toLowerCase()) return true;
  }
  return false;
}

export function initSocket(server: HttpServer): Server {
  const io = new Server(server, { cors: { origin: '*' } });

  io.on('connection', (socket: Socket) => {
    const data: SocketData = { userId: null, clientId: null, userName: '', meetingId: null, isHost: false };

    // ── join_room ──────────────────────────────────────────────────────────
    socket.on('join_room', async (payload: {
      meetingId: string;
      name: string;
      password?: string;
      hostSecret?: string;
      authToken?: string;
      clientId?: string; // userId（登入）或 guestId（localStorage UUID）
    }) => {
      try {
        const { meetingId, name, password, hostSecret, authToken, clientId } = payload;
        if (!meetingId || !name?.trim()) {
          socket.emit('error', { code: 'INVALID_PARAMS', message: '缺少必要參數' }); return;
        }

        const room = getRoomByMeetingId(meetingId);
        if (!room) { socket.emit('error', { code: 'ROOM_NOT_FOUND', message: '找不到此會議室' }); return; }

        // Password check
        if (room.hasPassword) {
          const hash = getRoomPasswordHash(room.id);
          if (!hash || !password || !(await bcrypt.compare(password, hash))) {
            socket.emit('error', { code: 'WRONG_PASSWORD', message: '密碼錯誤' }); return;
          }
        }

        // Determine host status
        let isHost = false;
        let userId: string | null = null;

        if (authToken) {
          const tokenPayload = verifyToken(authToken);
          if (tokenPayload) {
            userId = tokenPayload.userId;
            isHost = room.hostUserId === userId;
          }
        }

        if (!isHost && hostSecret) {
          const secretHash = getRoomHostSecretHash(room.id);
          if (secretHash && await bcrypt.compare(hostSecret, secretHash)) {
            isHost = true;
          }
        }

        // Effective clientId：登入用戶用 userId，guest 用傳入的 guestId
        const effectiveClientId: string | null = userId ?? clientId ?? null;

        // 若有 clientId，踢掉同一個人的舊連線（重整場景）
        if (effectiveClientId) {
          const oldSocketId = evictByClientId(meetingId, effectiveClientId);
          if (oldSocketId) {
            const oldSocket = io.sockets.sockets.get(oldSocketId);
            if (oldSocket) {
              oldSocket.leave(meetingId);
              oldSocket.disconnect(true);
            }
            // 通知其他人舊連線已離開（靜默，不顯示「離開」訊息）
            // 不 emit participant_left，因為同一個人馬上會以新 socket 重新加入
          }
        }

        // 名稱重複檢查（排除自己的 clientId，避免重連時誤判）
        if (isNameTaken(meetingId, name.trim(), effectiveClientId)) {
          socket.emit('error', { code: 'NAME_TAKEN', message: '此名稱已被使用，請選擇其他名稱' }); return;
        }

        // Save session
        data.userId = userId;
        data.clientId = effectiveClientId;
        data.userName = name.trim();
        data.meetingId = meetingId;
        data.isHost = isHost;

        const participant: Participant = {
          socketId: socket.id,
          userId,
          clientId: effectiveClientId,
          name: data.userName,
          isHost,
          joinedAt: Date.now(),
        };

        addParticipant(meetingId, participant);
        socket.join(meetingId);

        // Record history for logged-in users
        if (userId) upsertRoomHistory(userId, room.id);

        // Send current state to new participant
        const state = getRoomState(room.id, getParticipants(meetingId));
        socket.emit('room_state', state);

        // Notify others
        socket.to(meetingId).emit('participant_joined', { participant });
      } catch (err) {
        console.error('join_room error:', err);
        socket.emit('error', { code: 'SERVER_ERROR', message: '伺服器錯誤' });
      }
    });

    // ── retro_start ────────────────────────────────────────────────────────
    socket.on('retro_start', () => {
      if (!data.meetingId || !data.isHost) return;
      const room = getRoomByMeetingId(data.meetingId);
      if (!room) return;
      updateRoomStatus(room.id, 'collecting');
      io.to(data.meetingId).emit('retro_started');
    });

    // ── retro_end ──────────────────────────────────────────────────────────
    socket.on('retro_end', () => {
      if (!data.meetingId || !data.isHost) return;
      const room = getRoomByMeetingId(data.meetingId);
      if (!room) return;
      updateRoomStatus(room.id, 'completed');
      io.to(data.meetingId).emit('retro_ended');
    });

    // ── item_add ───────────────────────────────────────────────────────────
    socket.on('item_add', (payload: {
      category: ItemCategory; text: string; isAnonymous?: boolean;
    }) => {
      if (!data.meetingId || !data.userName) return;
      const room = getRoomByMeetingId(data.meetingId);
      if (!room || room.status === 'completed') return;
      if (!payload.category || !payload.text?.trim()) return;

      const item = addItem({
        roomId: room.id,
        category: payload.category,
        text: payload.text.trim(),
        authorName: data.userName,
        authorUserId: data.userId,
        isAnonymous: !!(payload.isAnonymous && room.allowAnonymous),
      });
      touchRoom(room.id);
      io.to(data.meetingId).emit('item_added', { category: payload.category, item });
    });

    // ── item_update ────────────────────────────────────────────────────────
    socket.on('item_update', (payload: { itemId: string; text: string }) => {
      if (!data.meetingId) return;
      const item = getItem(payload.itemId);
      if (!item) return;
      const room = getRoomByMeetingId(data.meetingId);
      if (!room || item.roomId !== room.id) return;
      // Only author or host can edit
      if (item.authorName !== data.userName && !data.isHost) return;
      const updated = updateItemText(payload.itemId, payload.text?.trim() || item.text);
      if (updated) {
        touchRoom(room.id);
        io.to(data.meetingId).emit('item_updated', { itemId: payload.itemId, text: updated.text, updatedAt: updated.updatedAt });
      }
    });

    // ── item_delete ────────────────────────────────────────────────────────
    socket.on('item_delete', (payload: { itemId: string }) => {
      if (!data.meetingId) return;
      const item = getItem(payload.itemId);
      if (!item) return;
      const room = getRoomByMeetingId(data.meetingId);
      if (!room || item.roomId !== room.id) return;
      if (item.authorName !== data.userName && !data.isHost) return;
      if (deleteItem(payload.itemId)) {
        touchRoom(room.id);
        io.to(data.meetingId).emit('item_deleted', { itemId: payload.itemId, category: item.category });
      }
    });

    // ── item_move ──────────────────────────────────────────────────────────
    socket.on('item_move', (payload: {
      itemId: string; targetCategory: ItemCategory; targetIndex?: number;
    }) => {
      if (!data.meetingId) return;
      const item = getItem(payload.itemId);
      if (!item) return;
      const room = getRoomByMeetingId(data.meetingId);
      if (!room || item.roomId !== room.id) return;
      const updated = moveItem({ itemId: payload.itemId, targetCategory: payload.targetCategory, targetIndex: payload.targetIndex });
      if (updated) {
        touchRoom(room.id);
        io.to(data.meetingId).emit('item_moved', {
          itemId: payload.itemId,
          sourceCategory: item.category,
          targetCategory: payload.targetCategory,
          targetIndex: payload.targetIndex,
        });
      }
    });

    // ── reaction_toggle ────────────────────────────────────────────────────
    socket.on('reaction_toggle', (payload: { itemId: string; emoji: string }) => {
      if (!data.meetingId || !data.userName) return;
      const item = getItem(payload.itemId);
      if (!item) return;
      const room = getRoomByMeetingId(data.meetingId);
      if (!room || item.roomId !== room.id) return;
      const reactions = toggleReaction(payload.itemId, payload.emoji, data.userName);
      io.to(data.meetingId).emit('reaction_updated', { itemId: payload.itemId, reactions });
    });

    // ── comment_add ────────────────────────────────────────────────────────
    socket.on('comment_add', (payload: { itemId: string; text: string; isAnonymous?: boolean }) => {
      if (!data.meetingId || !data.userName) return;
      if (!payload.text?.trim()) return;
      const item = getItem(payload.itemId);
      if (!item) return;
      const room = getRoomByMeetingId(data.meetingId);
      if (!room || item.roomId !== room.id) return;
      const comment = addComment({
        itemId: payload.itemId,
        text: payload.text.trim(),
        authorName: data.userName,
        authorUserId: data.userId,
        isAnonymous: !!(payload.isAnonymous && room.allowAnonymous),
      });
      io.to(data.meetingId).emit('comment_added', { itemId: payload.itemId, comment });
    });

    // ── comment_update ─────────────────────────────────────────────────────
    socket.on('comment_update', (payload: { commentId: string; text: string }) => {
      if (!data.meetingId || !data.userName) return;
      const comment = getComment(payload.commentId);
      if (!comment) return;
      if (comment.authorName !== data.userName && !data.isHost) return;
      const updated = updateComment(payload.commentId, payload.text?.trim() || comment.text);
      if (updated) {
        const comments = getItemComments(comment.itemId);
        io.to(data.meetingId).emit('comment_updated', { itemId: comment.itemId, commentId: payload.commentId, comments });
      }
    });

    // ── comment_delete ─────────────────────────────────────────────────────
    socket.on('comment_delete', (payload: { commentId: string }) => {
      if (!data.meetingId || !data.userName) return;
      const comment = getComment(payload.commentId);
      if (!comment) return;
      if (comment.authorName !== data.userName && !data.isHost) return;
      if (deleteComment(payload.commentId)) {
        const comments = getItemComments(comment.itemId);
        io.to(data.meetingId).emit('comment_deleted', { itemId: comment.itemId, commentId: payload.commentId, comments });
      }
    });

    // ── typing ─────────────────────────────────────────────────────────────
    socket.on('typing', (payload: { itemId?: string; category?: string; isTyping: boolean }) => {
      if (!data.meetingId || !data.userName) return;
      socket.to(data.meetingId).emit('typing_update', {
        name: data.userName,
        itemId: payload.itemId,
        category: payload.category,
        isTyping: payload.isTyping,
      });
    });

    // ── kick_participant ───────────────────────────────────────────────────
    socket.on('kick_participant', (payload: { name: string }) => {
      if (!data.meetingId || !data.isHost) return;
      const map = roomParticipants.get(data.meetingId);
      if (!map) return;
      for (const [sid, p] of map) {
        if (p.name === payload.name && sid !== socket.id) {
          io.to(sid).emit('kicked', { reason: 'KICKED_BY_HOST' });
          io.sockets.sockets.get(sid)?.leave(data.meetingId);
          removeParticipant(data.meetingId, sid);
          io.to(data.meetingId).emit('participant_left', {
            name: payload.name,
            participants: getParticipants(data.meetingId),
          });
          break;
        }
      }
    });

    // ── status_change (host changes phase) ────────────────────────────────
    socket.on('status_change', (payload: { status: string }) => {
      if (!data.meetingId || !data.isHost) return;
      const room = getRoomByMeetingId(data.meetingId);
      if (!room) return;
      const allowed = ['preparing', 'collecting', 'discussing', 'completed'];
      if (!allowed.includes(payload.status)) return;
      updateRoomStatus(room.id, payload.status);
      io.to(data.meetingId).emit('status_changed', { status: payload.status });
    });

    // ── disconnect ─────────────────────────────────────────────────────────
    socket.on('disconnect', () => {
      if (!data.meetingId) return;
      const p = removeParticipant(data.meetingId, socket.id);
      if (p) {
        io.to(data.meetingId).emit('participant_left', {
          name: p.name,
          participants: getParticipants(data.meetingId),
        });
      }
    });
  });

  return io;
}
