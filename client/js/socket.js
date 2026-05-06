// Socket.io 連線工廠（單例）
// 透過 /socket.io/socket.io.esm.min.js 載入（由 Express 伺服器提供）

let _socket = null;

export function getSocket() {
  if (!_socket) {
    _socket = window.io();
  }
  return _socket;
}

export function disconnectSocket() {
  if (_socket) {
    _socket.disconnect();
    _socket = null;
  }
}

// 取得儲存的 auth token
export function getAuthToken() {
  return localStorage.getItem('retro_auth_token');
}

// 取得持久識別 ID：登入用戶回傳 userId，guest 回傳 localStorage 中的 UUID
export function getOrCreateClientId() {
  const user = getCurrentUser();
  if (user?.id) return user.id;
  let guestId = localStorage.getItem('retro_guest_id');
  if (!guestId) {
    guestId = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `g-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    localStorage.setItem('retro_guest_id', guestId);
  }
  return guestId;
}

// 取得目前登入使用者（快取於 localStorage）
export function getCurrentUser() {
  const raw = localStorage.getItem('retro_current_user');
  try { return raw ? JSON.parse(raw) : null; } catch { return null; }
}

export function setCurrentUser(user, token) {
  if (user) {
    localStorage.setItem('retro_current_user', JSON.stringify(user));
    localStorage.setItem('retro_auth_token', token);
  } else {
    localStorage.removeItem('retro_current_user');
    localStorage.removeItem('retro_auth_token');
  }
}

// 將伺服器傳來的 item 格式轉為客戶端格式
export function mapServerItem(item) {
  return {
    id: item.id,
    text: item.text,
    author: {
      name: item.authorName,
      isAnonymous: item.isAnonymous,
    },
    reactions: item.reactions || {},
    comments: (item.comments || []).map(mapServerComment),
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    position: item.position,
  };
}

export function mapServerComment(c) {
  return {
    id: c.id,
    text: c.text,
    author: { name: c.authorName, isAnonymous: c.isAnonymous },
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

export function mapServerState(state) {
  const items = {};
  for (const [cat, list] of Object.entries(state.items || {})) {
    items[cat] = list.map(mapServerItem);
  }
  return {
    id: state.room.id,
    meetingId: state.room.meetingId,
    title: state.room.title,
    description: state.room.description,
    allowAnonymous: state.room.allowAnonymous,
    isPrivate: state.room.isPrivate,
    host: { name: state.room.hostName },
    status: state.room.status,
    createdAt: state.room.createdAt,
    updatedAt: state.room.updatedAt,
    items,
    participants: state.participants || [],
  };
}
