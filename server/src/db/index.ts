import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import {
  ItemCategory,
  ITEM_CATEGORIES,
  ItemComment,
  Participant,
  RetroItem,
  Room,
  RoomState,
  User,
} from '../types.js';

const DB_PATH = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(process.cwd(), 'data', 'retro.db');

export const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL");
db.exec("PRAGMA foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    meeting_id TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    host_user_id TEXT,
    host_name TEXT NOT NULL,
    host_secret_hash TEXT,
    password_hash TEXT,
    is_private INTEGER NOT NULL DEFAULT 0,
    allow_anonymous INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'collecting',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (host_user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS retro_items (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL,
    category TEXT NOT NULL,
    text TEXT NOT NULL,
    author_name TEXT NOT NULL,
    author_user_id TEXT,
    is_anonymous INTEGER NOT NULL DEFAULT 0,
    position INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (author_user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS reactions (
    id TEXT PRIMARY KEY,
    item_id TEXT NOT NULL,
    emoji TEXT NOT NULL,
    author_name TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    UNIQUE(item_id, emoji, author_name),
    FOREIGN KEY (item_id) REFERENCES retro_items(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS comments (
    id TEXT PRIMARY KEY,
    item_id TEXT NOT NULL,
    text TEXT NOT NULL,
    author_name TEXT NOT NULL,
    author_user_id TEXT,
    is_anonymous INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (item_id) REFERENCES retro_items(id) ON DELETE CASCADE,
    FOREIGN KEY (author_user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS user_room_history (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    room_id TEXT NOT NULL,
    last_visited_at INTEGER NOT NULL,
    UNIQUE(user_id, room_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
  );
`);

// ── helpers ──────────────────────────────────────────────────────────────────

type Row = Record<string, unknown>;

function mapRoom(row: Row): Room {
  return {
    id: row.id as string,
    meetingId: row.meeting_id as string,
    title: row.title as string,
    description: row.description as string | null,
    hostUserId: row.host_user_id as string | null,
    hostName: row.host_name as string,
    hasPassword: !!(row.password_hash),
    isPrivate: !!(row.is_private),
    allowAnonymous: !!(row.allow_anonymous),
    status: row.status as Room['status'],
    createdAt: row.created_at as number,
    updatedAt: row.updated_at as number,
  };
}

function mapComment(row: Row): ItemComment {
  return {
    id: row.id as string,
    itemId: row.item_id as string,
    text: row.text as string,
    authorName: row.author_name as string,
    authorUserId: row.author_user_id as string | null,
    isAnonymous: !!(row.is_anonymous),
    createdAt: row.created_at as number,
    updatedAt: row.updated_at as number,
  };
}

function buildItemWithData(row: Row): RetroItem {
  const reactionRows = db
    .prepare('SELECT * FROM reactions WHERE item_id = ?')
    .all(row.id as string) as Row[];

  const reactionsMap: Record<string, { count: number; users: string[] }> = {};
  for (const r of reactionRows) {
    const emoji = r.emoji as string;
    const name = r.author_name as string;
    if (!reactionsMap[emoji]) reactionsMap[emoji] = { count: 0, users: [] };
    reactionsMap[emoji].count++;
    reactionsMap[emoji].users.push(name);
  }

  const commentRows = db
    .prepare('SELECT * FROM comments WHERE item_id = ? ORDER BY created_at')
    .all(row.id as string) as Row[];

  return {
    id: row.id as string,
    roomId: row.room_id as string,
    category: row.category as ItemCategory,
    text: row.text as string,
    authorName: row.author_name as string,
    authorUserId: row.author_user_id as string | null,
    isAnonymous: !!(row.is_anonymous),
    position: row.position as number,
    createdAt: row.created_at as number,
    updatedAt: row.updated_at as number,
    reactions: reactionsMap,
    comments: commentRows.map(mapComment),
  };
}

// ── User queries ──────────────────────────────────────────────────────────────

export function createUser(email: string, passwordHash: string, name: string): User {
  const id = uuidv4();
  const now = Date.now();
  db.prepare('INSERT INTO users (id, email, password_hash, name, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(id, email, passwordHash, name, now);
  return { id, email, name, createdAt: now };
}

export function getUserByEmail(email: string): (User & { passwordHash: string }) | undefined {
  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as Row | undefined;
  if (!row) return undefined;
  return {
    id: row.id as string,
    email: row.email as string,
    name: row.name as string,
    createdAt: row.created_at as number,
    passwordHash: row.password_hash as string,
  };
}

export function getUserById(id: string): User | undefined {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Row | undefined;
  if (!row) return undefined;
  return { id: row.id as string, email: row.email as string, name: row.name as string, createdAt: row.created_at as number };
}

// ── Room queries ──────────────────────────────────────────────────────────────

export function createRoom(params: {
  meetingId: string; title: string; description?: string | null;
  hostUserId: string | null; hostName: string; hostSecretHash: string | null;
  passwordHash: string | null; isPrivate: boolean; allowAnonymous: boolean;
}): Room {
  const id = uuidv4();
  const now = Date.now();
  db.prepare(`
    INSERT INTO rooms
      (id, meeting_id, title, description, host_user_id, host_name, host_secret_hash,
       password_hash, is_private, allow_anonymous, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'collecting', ?, ?)
  `).run(
    id, params.meetingId, params.title, params.description ?? null,
    params.hostUserId, params.hostName, params.hostSecretHash,
    params.passwordHash, params.isPrivate ? 1 : 0, params.allowAnonymous ? 1 : 0,
    now, now,
  );
  return getRoomById(id)!;
}

export function getRoomByMeetingId(meetingId: string): Room | undefined {
  const row = db.prepare('SELECT * FROM rooms WHERE meeting_id = ?').get(meetingId) as Row | undefined;
  return row ? mapRoom(row) : undefined;
}

export function getRoomById(id: string): Room | undefined {
  const row = db.prepare('SELECT * FROM rooms WHERE id = ?').get(id) as Row | undefined;
  return row ? mapRoom(row) : undefined;
}

export function getRoomHostSecretHash(roomId: string): string | null {
  const row = db.prepare('SELECT host_secret_hash FROM rooms WHERE id = ?').get(roomId) as Row | undefined;
  return (row?.host_secret_hash as string) ?? null;
}

export function getRoomPasswordHash(roomId: string): string | null {
  const row = db.prepare('SELECT password_hash FROM rooms WHERE id = ?').get(roomId) as Row | undefined;
  return (row?.password_hash as string) ?? null;
}

export function updateRoomStatus(roomId: string, status: string): void {
  db.prepare('UPDATE rooms SET status = ?, updated_at = ? WHERE id = ?').run(status, Date.now(), roomId);
}

export function touchRoom(roomId: string): void {
  db.prepare('UPDATE rooms SET updated_at = ? WHERE id = ?').run(Date.now(), roomId);
}

// ── Room state ────────────────────────────────────────────────────────────────

export function getRoomState(roomId: string, participants: Participant[]): RoomState {
  const room = getRoomById(roomId)!;
  const itemRows = db
    .prepare('SELECT * FROM retro_items WHERE room_id = ? ORDER BY position, created_at')
    .all(roomId) as Row[];

  const grouped: Record<ItemCategory, RetroItem[]> = {
    howDoYouFeel: [], whatWentWell: [], whatDidntGoWell: [],
    whatNeedsChange: [], shoutOuts: [],
  };
  for (const row of itemRows) {
    const item = buildItemWithData(row);
    if (ITEM_CATEGORIES.includes(item.category)) {
      grouped[item.category].push(item);
    }
  }

  return { room, participants, items: grouped };
}

// ── Item queries ──────────────────────────────────────────────────────────────

export function addItem(params: {
  roomId: string; category: ItemCategory; text: string;
  authorName: string; authorUserId: string | null; isAnonymous: boolean;
}): RetroItem {
  const id = uuidv4();
  const now = Date.now();
  const posRow = db
    .prepare('SELECT MAX(position) as m FROM retro_items WHERE room_id = ? AND category = ?')
    .get(params.roomId, params.category) as Row;
  const maxPos = (posRow?.m as number | null) ?? -1;

  db.prepare(`
    INSERT INTO retro_items
      (id, room_id, category, text, author_name, author_user_id, is_anonymous, position, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, params.roomId, params.category, params.text, params.authorName,
    params.authorUserId, params.isAnonymous ? 1 : 0, maxPos + 1, now, now);

  return buildItemWithData(db.prepare('SELECT * FROM retro_items WHERE id = ?').get(id) as Row);
}

export function updateItemText(itemId: string, text: string): RetroItem | undefined {
  const now = Date.now();
  db.prepare('UPDATE retro_items SET text = ?, updated_at = ? WHERE id = ?').run(text, now, itemId);
  const row = db.prepare('SELECT * FROM retro_items WHERE id = ?').get(itemId) as Row | undefined;
  return row ? buildItemWithData(row) : undefined;
}

export function deleteItem(itemId: string): boolean {
  return (db.prepare('DELETE FROM retro_items WHERE id = ?').run(itemId) as any).changes > 0;
}

export function getItem(itemId: string): RetroItem | undefined {
  const row = db.prepare('SELECT * FROM retro_items WHERE id = ?').get(itemId) as Row | undefined;
  return row ? buildItemWithData(row) : undefined;
}

export function moveItem(params: {
  itemId: string;
  targetCategory: ItemCategory;
  targetIndex?: number;
}): RetroItem | undefined {
  const row = db.prepare('SELECT * FROM retro_items WHERE id = ?').get(params.itemId) as Row | undefined;
  if (!row) return undefined;

  const now = Date.now();
  const roomId = row.room_id as string;

  const targets = db
    .prepare('SELECT id FROM retro_items WHERE room_id = ? AND category = ? AND id != ? ORDER BY position, created_at')
    .all(roomId, params.targetCategory, params.itemId) as Row[];

  const insertAt = params.targetIndex !== undefined
    ? Math.max(0, Math.min(params.targetIndex, targets.length))
    : targets.length;

  targets.splice(insertAt, 0, { id: params.itemId });

  const updatePos = db.prepare('UPDATE retro_items SET category = ?, position = ?, updated_at = ? WHERE id = ?');
  for (let i = 0; i < targets.length; i++) {
    updatePos.run(params.targetCategory, i, now, targets[i].id as string);
  }

  return buildItemWithData(db.prepare('SELECT * FROM retro_items WHERE id = ?').get(params.itemId) as Row);
}

// ── Reaction queries ──────────────────────────────────────────────────────────

export function toggleReaction(
  itemId: string, emoji: string, authorName: string
): Record<string, { count: number; users: string[] }> {
  const existing = db
    .prepare('SELECT id FROM reactions WHERE item_id = ? AND emoji = ? AND author_name = ?')
    .get(itemId, emoji, authorName);

  if (existing) {
    db.prepare('DELETE FROM reactions WHERE item_id = ? AND emoji = ? AND author_name = ?')
      .run(itemId, emoji, authorName);
  } else {
    db.prepare('INSERT INTO reactions (id, item_id, emoji, author_name, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(uuidv4(), itemId, emoji, authorName, Date.now());
  }

  const rows = db.prepare('SELECT * FROM reactions WHERE item_id = ?').all(itemId) as Row[];
  const map: Record<string, { count: number; users: string[] }> = {};
  for (const r of rows) {
    const e = r.emoji as string;
    if (!map[e]) map[e] = { count: 0, users: [] };
    map[e].count++;
    map[e].users.push(r.author_name as string);
  }
  return map;
}

// ── Comment queries ───────────────────────────────────────────────────────────

export function addComment(params: {
  itemId: string; text: string;
  authorName: string; authorUserId: string | null; isAnonymous: boolean;
}): ItemComment {
  const id = uuidv4();
  const now = Date.now();
  db.prepare(`
    INSERT INTO comments (id, item_id, text, author_name, author_user_id, is_anonymous, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, params.itemId, params.text, params.authorName, params.authorUserId,
    params.isAnonymous ? 1 : 0, now, now);
  return mapComment(db.prepare('SELECT * FROM comments WHERE id = ?').get(id) as Row);
}

export function updateComment(commentId: string, text: string): ItemComment | undefined {
  const now = Date.now();
  db.prepare('UPDATE comments SET text = ?, updated_at = ? WHERE id = ?').run(text, now, commentId);
  const row = db.prepare('SELECT * FROM comments WHERE id = ?').get(commentId) as Row | undefined;
  return row ? mapComment(row) : undefined;
}

export function deleteComment(commentId: string): boolean {
  return (db.prepare('DELETE FROM comments WHERE id = ?').run(commentId) as any).changes > 0;
}

export function getComment(commentId: string): ItemComment | undefined {
  const row = db.prepare('SELECT * FROM comments WHERE id = ?').get(commentId) as Row | undefined;
  return row ? mapComment(row) : undefined;
}

export function getItemComments(itemId: string): ItemComment[] {
  return (db.prepare('SELECT * FROM comments WHERE item_id = ? ORDER BY created_at').all(itemId) as Row[])
    .map(mapComment);
}

// ── History queries ───────────────────────────────────────────────────────────

export function upsertRoomHistory(userId: string, roomId: string): void {
  const existing = db
    .prepare('SELECT id FROM user_room_history WHERE user_id = ? AND room_id = ?')
    .get(userId, roomId);
  if (existing) {
    db.prepare('UPDATE user_room_history SET last_visited_at = ? WHERE user_id = ? AND room_id = ?')
      .run(Date.now(), userId, roomId);
  } else {
    db.prepare('INSERT INTO user_room_history (id, user_id, room_id, last_visited_at) VALUES (?, ?, ?, ?)')
      .run(uuidv4(), userId, roomId, Date.now());
  }
}

export function getUserHistory(userId: string): { room: Room; lastVisitedAt: number }[] {
  const rows = db.prepare(`
    SELECT r.*, h.last_visited_at
    FROM user_room_history h
    JOIN rooms r ON r.id = h.room_id
    WHERE h.user_id = ?
    ORDER BY h.last_visited_at DESC
    LIMIT 100
  `).all(userId) as Row[];

  return rows.map(row => ({
    room: mapRoom(row),
    lastVisitedAt: row.last_visited_at as number,
  }));
}
