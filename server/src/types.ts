export type RoomStatus = 'preparing' | 'collecting' | 'discussing' | 'completed';
export type ItemCategory =
  | 'howDoYouFeel'
  | 'whatWentWell'
  | 'whatDidntGoWell'
  | 'whatNeedsChange'
  | 'shoutOuts';

export const ITEM_CATEGORIES: ItemCategory[] = [
  'howDoYouFeel',
  'whatWentWell',
  'whatDidntGoWell',
  'whatNeedsChange',
  'shoutOuts',
];

export interface User {
  id: string;
  email: string;
  name: string;
  createdAt: number;
}

export interface Room {
  id: string;
  meetingId: string;
  title: string;
  description: string | null;
  hostUserId: string | null;
  hostName: string;
  hasPassword: boolean;
  isPrivate: boolean;
  allowAnonymous: boolean;
  status: RoomStatus;
  createdAt: number;
  updatedAt: number;
}

export interface RetroItem {
  id: string;
  roomId: string;
  category: ItemCategory;
  text: string;
  authorName: string;
  authorUserId: string | null;
  isAnonymous: boolean;
  position: number;
  createdAt: number;
  updatedAt: number;
  reactions: Record<string, { count: number; users: string[] }>;
  comments: ItemComment[];
}

export interface ItemComment {
  id: string;
  itemId: string;
  text: string;
  authorName: string;
  authorUserId: string | null;
  isAnonymous: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Participant {
  socketId: string;
  userId: string | null;
  clientId: string | null; // userId（登入）或 guestId（localStorage UUID）
  name: string;
  isHost: boolean;
  joinedAt: number;
}

export interface RoomState {
  room: Room;
  participants: Participant[];
  items: Record<ItemCategory, RetroItem[]>;
}

// Socket session data attached to each socket
export interface SocketData {
  userId: string | null;
  clientId: string | null;
  userName: string;
  meetingId: string | null;
  isHost: boolean;
}
