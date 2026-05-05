import express from 'express';
import cors from 'cors';
import path from 'path';
import { authRouter } from './routes/auth.js';
import { roomsRouter } from './routes/rooms.js';

export const app = express();

app.use(cors());
app.use(express.json());

// Serve static client files
const clientPath = path.join(process.cwd(), '..', 'client');
app.use(express.static(clientPath));

// API routes
app.use('/api/auth', authRouter);
app.use('/api/rooms', roomsRouter);

// SPA fallback
app.get('*', (_req, res) => {
  res.sendFile(path.join(clientPath, 'index.html'));
});
