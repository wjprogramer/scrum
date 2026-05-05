import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { createUser, getUserByEmail } from '../db/index.js';
import { requireAuth, signToken } from '../middleware/auth.js';

export const authRouter = Router();

authRouter.post('/register', async (req, res) => {
  const { email, password, name } = req.body ?? {};
  if (!email || !password || !name) {
    res.status(400).json({ error: '缺少必要欄位' }); return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: '密碼至少需要 8 個字元' }); return;
  }
  if (getUserByEmail(email)) {
    res.status(409).json({ error: '此 Email 已被使用' }); return;
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const user = createUser(email, passwordHash, name);
  const token = signToken(user.id);
  res.json({ token, user: { id: user.id, email: user.email, name: user.name } });
});

authRouter.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {};
  if (!email || !password) {
    res.status(400).json({ error: '缺少必要欄位' }); return;
  }
  const user = getUserByEmail(email);
  if (!user) { res.status(401).json({ error: 'Email 或密碼錯誤' }); return; }
  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) { res.status(401).json({ error: 'Email 或密碼錯誤' }); return; }
  const token = signToken(user.id);
  res.json({ token, user: { id: user.id, email: user.email, name: user.name } });
});

authRouter.get('/me', requireAuth, (req, res) => {
  const user = (req as any).user;
  res.json({ user: { id: user.id, email: user.email, name: user.name } });
});
