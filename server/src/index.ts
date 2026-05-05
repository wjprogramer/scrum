import 'dotenv/config';
import http from 'http';
import { app } from './app.js';
import { initSocket } from './socket.js';

const PORT = parseInt(process.env.PORT || '3000', 10);

const server = http.createServer(app);
initSocket(server);

server.listen(PORT, () => {
  console.log(`Server running → http://localhost:${PORT}`);
});
