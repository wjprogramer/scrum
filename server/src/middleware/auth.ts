import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { getUserById } from '../db/index.js';

const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_in_production';

export function signToken(userId: string): string {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: '30d' });
}

export function verifyToken(token: string): { userId: string } | null {
  try {
    return jwt.verify(token, JWT_SECRET) as { userId: string };
  } catch {
    return null;
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!token) { res.status(401).json({ error: '未登入' }); return; }
  const payload = verifyToken(token);
  if (!payload) { res.status(401).json({ error: 'Token 無效或已過期' }); return; }
  const user = getUserById(payload.userId);
  if (!user) { res.status(401).json({ error: '使用者不存在' }); return; }
  (req as any).user = user;
  next();
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (token) {
    const payload = verifyToken(token);
    if (payload) (req as any).user = getUserById(payload.userId) ?? null;
  }
  next();
}

function extractToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (auth?.startsWith('Bearer ')) return auth.slice(7);
  return null;
}
