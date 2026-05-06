// 房主模式（Socket.io 版）
import { getSocket, getAuthToken, getOrCreateClientId, mapServerItem, mapServerComment, mapServerState } from '../socket.js';

export class HostMode {
  constructor() {
    this.socket = null;
    this.meetingId = null;
    this.name = '';
    this.retro = null;
    this.participants = new Map();

    this.onParticipantJoinCallbacks = [];
    this.onParticipantLeaveCallbacks = [];
    this.onItemUpdateCallbacks = [];
    this.onStatusChangeCallbacks = [];
    this.onTypingCallbacks = [];
    this.onErrorCallbacks = [];

    this.dataChannel = this._buildDataChannelCompat();
    this.peerManager = { peerId: null, getConnectionCount: () => this.participants.size };
  }

  static HEARTBEAT_INTERVAL = 700;

  async createMeeting(title, description, date, allowAnonymous, hostName, password) {
    this.name = hostName || 'Host';

    const headers = { 'Content-Type': 'application/json' };
    const token = getAuthToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const resp = await fetch('/api/rooms', {
      method: 'POST',
      headers,
      body: JSON.stringify({ title, description, allowAnonymous, password, hostName: this.name }),
    });

    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err.error || '建立會議失敗');
    }

    const { room, hostSecret } = await resp.json();
    this.meetingId = room.meetingId;
    if (hostSecret) localStorage.setItem(`retro_host_${room.meetingId}`, hostSecret);

    this.retro = {
      id: room.id,
      meetingId: room.meetingId,
      title: room.title,
      description: room.description,
      date: date || new Date().toISOString().split('T')[0],
      allowAnonymous: room.allowAnonymous,
      host: { name: this.name },
      status: 'collecting',
      items: {
        howDoYouFeel: [], whatWentWell: [], whatDidntGoWell: [],
        whatNeedsChange: [], shoutOuts: [],
      },
      participants: [],
    };

    this._saveToLocalHistory(room.meetingId);
    return { meetingId: room.meetingId, peerId: room.meetingId, retro: this.retro };
  }

  async connect() {
    if (!this.meetingId) throw new Error('尚未建立會議');
    this.socket = getSocket();
    this._setupHandlers();
    const hostSecret = localStorage.getItem(`retro_host_${this.meetingId}`);
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('連線逾時')), 10000);
      this.socket.once('room_state', () => { clearTimeout(timeout); resolve(); });
      this.socket.once('error', (err) => { clearTimeout(timeout); reject(new Error(err.message)); });
      this.socket.emit('join_room', {
        meetingId: this.meetingId, name: this.name,
        hostSecret: hostSecret ?? undefined,
        authToken: getAuthToken() ?? undefined,
        clientId: getOrCreateClientId(),
      });
    });
  }

  _setupHandlers() {
    const s = this.socket;

    s.on('room_state', (state) => {
      const mapped = mapServerState(state);
      this.retro = { ...this.retro, ...mapped };
      this.participants = new Map(state.participants.map(p => [p.socketId, p]));
      this._notifyItemUpdate();
    });

    s.on('participant_joined', ({ participant }) => {
      this.participants.set(participant.socketId, participant);
      if (this.retro) this.retro.participants = Array.from(this.participants.values());
      this.onParticipantJoinCallbacks.forEach(cb => cb(participant));
    });

    s.on('participant_left', ({ name, participants }) => {
      for (const [sid, p] of this.participants) {
        if (p.name === name) { this.participants.delete(sid); break; }
      }
      if (this.retro) this.retro.participants = participants;
      this.onParticipantLeaveCallbacks.forEach(cb => cb({ name }));
    });

    s.on('item_added', ({ category, item }) => {
      if (!this.retro?.items[category]) return;
      this.retro.items[category].push(mapServerItem(item));
      this._notifyItemUpdate();
    });

    s.on('item_updated', ({ itemId, text, updatedAt }) => {
      if (!this.retro) return;
      for (const list of Object.values(this.retro.items)) {
        const it = list.find(i => i.id === itemId);
        if (it) { it.text = text; it.updatedAt = updatedAt; break; }
      }
      this._notifyItemUpdate();
    });

    s.on('item_deleted', ({ itemId, category }) => {
      if (!this.retro?.items[category]) return;
      this.retro.items[category] = this.retro.items[category].filter(i => i.id !== itemId);
      this._notifyItemUpdate();
    });

    s.on('item_moved', ({ itemId, sourceCategory, targetCategory, targetIndex }) => {
      if (!this.retro) return;
      const src = this.retro.items[sourceCategory];
      const idx = src?.findIndex(i => i.id === itemId);
      if (idx === undefined || idx === -1) return;
      const [item] = src.splice(idx, 1);
      const tgt = this.retro.items[targetCategory];
      if (targetIndex !== undefined && targetIndex >= 0) tgt.splice(targetIndex, 0, item);
      else tgt.push(item);
      this._notifyItemUpdate();
    });

    s.on('reaction_updated', ({ itemId, reactions }) => {
      if (!this.retro) return;
      for (const list of Object.values(this.retro.items)) {
        const it = list.find(i => i.id === itemId);
        if (it) { it.reactions = reactions; break; }
      }
      this._notifyItemUpdate();
    });

    s.on('comment_added', ({ itemId, comment }) => {
      if (!this.retro) return;
      for (const list of Object.values(this.retro.items)) {
        const it = list.find(i => i.id === itemId);
        if (it) { it.comments = [...(it.comments || []), mapServerComment(comment)]; break; }
      }
      this._notifyItemUpdate();
    });

    s.on('comment_updated', ({ itemId, commentId, comments }) => {
      if (!this.retro) return;
      for (const list of Object.values(this.retro.items)) {
        const it = list.find(i => i.id === itemId);
        if (it) { it.comments = comments.map(mapServerComment); break; }
      }
      this._notifyItemUpdate();
    });

    s.on('comment_deleted', ({ itemId, commentId, comments }) => {
      if (!this.retro) return;
      for (const list of Object.values(this.retro.items)) {
        const it = list.find(i => i.id === itemId);
        if (it) { it.comments = comments.map(mapServerComment); break; }
      }
      this._notifyItemUpdate();
    });

    s.on('retro_started', () => {
      if (this.retro) this.retro.status = 'collecting';
      this.onStatusChangeCallbacks.forEach(cb => cb('collecting'));
    });

    s.on('retro_ended', () => {
      if (this.retro) this.retro.status = 'completed';
      this.onStatusChangeCallbacks.forEach(cb => cb('completed'));
    });

    s.on('status_changed', ({ status }) => {
      if (this.retro) this.retro.status = status;
      this.onStatusChangeCallbacks.forEach(cb => cb(status));
    });

    s.on('typing_update', (data) => {
      this.onTypingCallbacks.forEach(cb => cb(data));
    });

    s.on('error', (err) => {
      this.onErrorCallbacks.forEach(cb => cb(err));
    });
  }

  addItem(category, text, isAnonymous = false) {
    this.socket?.emit('item_add', { category, text, isAnonymous });
  }

  updateItem(itemId, text) {
    this.socket?.emit('item_update', { itemId, text });
  }

  deleteItem(itemId) {
    this.socket?.emit('item_delete', { itemId });
  }

  moveItem(itemId, sourceCategory, targetCategory, targetIndex) {
    this.socket?.emit('item_move', { itemId, targetCategory, targetIndex });
  }

  toggleReaction(itemId, emoji) {
    this.socket?.emit('reaction_toggle', { itemId, emoji });
  }

  addComment(itemId, text, isAnonymous = false) {
    this.socket?.emit('comment_add', { itemId, text, isAnonymous });
  }

  updateComment(commentId, text) {
    this.socket?.emit('comment_update', { commentId, text });
  }

  deleteComment(commentId) {
    this.socket?.emit('comment_delete', { commentId });
  }

  sendTyping(itemId, category, isTyping) {
    this.socket?.emit('typing', { itemId, category, isTyping });
  }

  changeStatus(status) {
    this.socket?.emit('status_change', { status });
  }

  kickParticipant(name) {
    this.socket?.emit('kick_participant', { name });
  }

  startRetro() { this.socket?.emit('retro_start'); }
  endRetro() { this.socket?.emit('retro_end'); }

  // 舊 API 相容 shim（供 retrospective.js 使用）
  handleAddItem(_peerId, payload) {
    this.addItem(payload.category, payload.item?.text, payload.item?.author?.isAnonymous);
  }

  handleUpdateItem(_peerId, payload) {
    this.updateItem(payload.itemId, payload.updates?.text);
  }

  handleDeleteItem(_peerId, payload) {
    this.deleteItem(payload.itemId);
  }

  handleMoveItem(_peerId, payload) {
    this.moveItem(payload.itemId, payload.sourceCategory, payload.targetCategory, payload.targetIndex);
  }

  autoSave() {}
  async saveRetro() {}
  startHeartbeat() {}
  stopHeartbeat() {}

  async restoreMeeting(retroId, meetingId) {
    this.meetingId = meetingId;
    const hostSecret = localStorage.getItem(`retro_host_${meetingId}`);
    this.name = this.retro?.host?.name || 'Host';

    const resp = await fetch(`/api/rooms/${meetingId}`).catch(() => null);
    if (resp?.ok) {
      const { room } = await resp.json();
      this.retro = this.retro || {};
      Object.assign(this.retro, {
        id: room.id, meetingId: room.meetingId, title: room.title,
        allowAnonymous: room.allowAnonymous, status: room.status,
        host: { name: room.hostName },
      });
    }

    this.socket = getSocket();
    this._setupHandlers();

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('連線逾時')), 10000);
      this.socket.once('room_state', () => {
        clearTimeout(timeout);
        resolve({ meetingId, peerId: meetingId, retro: this.retro });
      });
      this.socket.emit('join_room', {
        meetingId, name: this.name,
        hostSecret: hostSecret ?? undefined,
        authToken: getAuthToken() ?? undefined,
      });
    });
  }

  onParticipantJoin(cb) { this.onParticipantJoinCallbacks.push(cb); }
  onParticipantLeave(cb) { this.onParticipantLeaveCallbacks.push(cb); }
  onItemUpdate(cb) { this.onItemUpdateCallbacks.push(cb); }
  onStatusChange(cb) { this.onStatusChangeCallbacks.push(cb); }

  getParticipants() { return Array.from(this.participants.values()).filter(p => !p.isHost); }

  isNameDuplicate(name) {
    if (this.name?.toLowerCase() === name.toLowerCase()) return true;
    for (const p of this.participants.values()) {
      if (p.name.toLowerCase() === name.toLowerCase()) return true;
    }
    return false;
  }

  async endMeeting() {
    this.socket?.disconnect();
  }

  _notifyItemUpdate() {
    this.onItemUpdateCallbacks.forEach(cb => cb());
  }

  _saveToLocalHistory(meetingId) {
    try {
      const key = 'retro_local_history';
      const existing = JSON.parse(localStorage.getItem(key) || '[]');
      const filtered = existing.filter(id => id !== meetingId);
      filtered.unshift(meetingId);
      localStorage.setItem(key, JSON.stringify(filtered.slice(0, 50)));
    } catch {}
  }

  _buildDataChannelCompat() {
    const self = this;
    const listeners = { EDIT_START: [], EDIT_END: [] };

    // Wire typing_update socket event to EDIT_START/EDIT_END listeners
    const wireTyping = () => {
      if (!self.socket) return;
      self.socket.on('typing_update', ({ name, itemId, isTyping }) => {
        const type = isTyping ? 'EDIT_START' : 'EDIT_END';
        listeners[type]?.forEach(cb => cb(name, { itemId, editorName: name }));
      });
    };
    // Wire after socket is available (deferred)
    setTimeout(wireTyping, 100);

    return {
      send(type, payload) {
        if (!self.socket) return;
        const map = {
          REACTION:       () => self.toggleReaction(payload.itemId, payload.emoji),
          COMMENT_ADD:    () => self.addComment(payload.itemId, payload.comment?.text, payload.comment?.author?.isAnonymous),
          COMMENT_UPDATE: () => self.updateComment(payload.commentId, payload.text),
          COMMENT_DELETE: () => self.deleteComment(payload.commentId),
          MOVE_ITEM:      () => self.moveItem(payload.itemId, payload.sourceCategory, payload.targetCategory, payload.targetIndex),
          STATUS_CHANGE:  () => self.changeStatus(payload.status),
          EDIT_START:     () => self.sendTyping(payload.itemId, null, true),
          EDIT_END:       () => self.sendTyping(payload.itemId, null, false),
        };
        map[type]?.();
      },
      on(type, callback) {
        if (listeners[type]) listeners[type].push(callback);
      },
    };
  }
}
