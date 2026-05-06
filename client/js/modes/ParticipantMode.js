// 參與者模式（Socket.io 版）
import { getSocket, getAuthToken, getOrCreateClientId, mapServerItem, mapServerComment, mapServerState } from '../socket.js';

export class ParticipantMode {
  constructor() {
    this.socket = null;
    this.meetingId = null;
    this.name = '';
    this.retro = null;
    this.participants = [];

    this.onConnectedCallbacks = [];
    this.onDisconnectedCallbacks = [];
    this.onItemUpdateCallbacks = [];
    this.onStatusChangeCallbacks = [];
    this.onKickedCallbacks = [];
    this.onParticipantsUpdateCallbacks = [];
    this.onConnectionStatusChangeCallbacks = [];
    this.onTypingCallbacks = [];

    this.connectionStatus = 'disconnected';
    this.isConnected = false;
    this.hasReceivedSync = false;

    this.dataChannel = this._buildDataChannelCompat();
    this.peerManager = { peerId: null, getConnectionCount: () => 0 };
  }

  static HEARTBEAT_TIMEOUT = 2000;

  getConnectionStatus() { return this.connectionStatus; }
  getRetro() { return this.retro; }

  setConnectionStatus(status) {
    if (this.connectionStatus === status) return;
    this.connectionStatus = status;
    this.onConnectionStatusChangeCallbacks.forEach(cb => cb(status));
  }

  async joinMeeting(meetingId, _hostPeerId, name, _retroId) {
    this.meetingId = meetingId;
    this.name = name;
    this.socket = getSocket();
    this._setupHandlers();

    const password = sessionStorage.getItem(`retro_room_pwd_${meetingId}`) || undefined;

    this.socket.emit('join_room', {
      meetingId, name,
      password,
      authToken: getAuthToken() ?? undefined,
      clientId: getOrCreateClientId(),
    });
    this.setConnectionStatus('reconnecting');
  }

  _setupHandlers() {
    const s = this.socket;

    s.on('room_state', (state) => {
      const mapped = mapServerState(state);
      this.retro = mapped;
      this.participants = state.participants || [];
      this.isConnected = true;
      this.hasReceivedSync = true;
      this.setConnectionStatus('connected');
      this.onConnectedCallbacks.forEach(cb => cb());
      this._notifyItemUpdate();
      this.onParticipantsUpdateCallbacks.forEach(cb => cb(this.participants));
    });

    s.on('participant_joined', ({ participant }) => {
      if (!this.participants.find(p => p.socketId === participant.socketId)) {
        this.participants.push(participant);
      }
      this.onParticipantsUpdateCallbacks.forEach(cb => cb(this.participants));
    });

    s.on('participant_left', ({ name, participants }) => {
      this.participants = participants;
      this.onParticipantsUpdateCallbacks.forEach(cb => cb(this.participants));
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

    s.on('kicked', () => {
      this.setConnectionStatus('disconnected');
      this.onKickedCallbacks.forEach(cb => cb());
    });

    s.on('typing_update', (data) => {
      this.onTypingCallbacks.forEach(cb => cb(data));
    });

    s.on('disconnect', () => {
      this.isConnected = false;
      this.setConnectionStatus('disconnected');
      this.onDisconnectedCallbacks.forEach(cb => cb());
    });

    s.on('error', (err) => {
      console.error('Socket error:', err);
    });
  }

  addItem(category, item) {
    this.socket?.emit('item_add', {
      category,
      text: item?.text,
      isAnonymous: item?.author?.isAnonymous || false,
    });
  }

  updateItem(category, itemId, updates) {
    this.socket?.emit('item_update', { itemId, text: updates?.text });
  }

  deleteItem(category, itemId) {
    this.socket?.emit('item_delete', { itemId });
  }

  moveItem(itemId, sourceCategory, targetCategory, targetIndex) {
    this.socket?.emit('item_move', { itemId, targetCategory, targetIndex });
  }

  addReaction(category, itemId, emoji, remove) {
    this.socket?.emit('reaction_toggle', { itemId, emoji });
  }

  addComment(category, itemId, comment) {
    this.socket?.emit('comment_add', {
      itemId,
      text: comment?.text,
      isAnonymous: comment?.author?.isAnonymous || false,
    });
  }

  updateComment(category, itemId, commentId, text) {
    this.socket?.emit('comment_update', { commentId, text });
  }

  deleteComment(category, itemId, commentId) {
    this.socket?.emit('comment_delete', { commentId });
  }

  sendTyping(itemId, category, isTyping) {
    this.socket?.emit('typing', { itemId, category, isTyping });
  }

  onConnected(cb) { this.onConnectedCallbacks.push(cb); }
  onDisconnected(cb) { this.onDisconnectedCallbacks.push(cb); }
  onItemUpdate(cb) { this.onItemUpdateCallbacks.push(cb); }
  onStatusChange(cb) { this.onStatusChangeCallbacks.push(cb); }
  onKicked(cb) { this.onKickedCallbacks.push(cb); }
  onParticipantsUpdate(cb) { this.onParticipantsUpdateCallbacks.forEach; this.onParticipantsUpdateCallbacks.push(cb); }
  onConnectionStatusChange(cb) { this.onConnectionStatusChangeCallbacks.push(cb); }

  _notifyItemUpdate() {
    this.onItemUpdateCallbacks.forEach(cb => cb());
  }

  disconnect() {
    this.socket?.disconnect();
  }

  _buildDataChannelCompat() {
    const self = this;
    const listeners = { EDIT_START: [], EDIT_END: [] };

    const wireTyping = () => {
      if (!self.socket) return;
      self.socket.on('typing_update', ({ name, itemId, isTyping }) => {
        const type = isTyping ? 'EDIT_START' : 'EDIT_END';
        listeners[type]?.forEach(cb => cb(name, { itemId, editorName: name }));
      });
    };
    setTimeout(wireTyping, 100);

    return {
      send() {},
      on(type, callback) {
        if (listeners[type]) listeners[type].push(callback);
      },
    };
  }
}
