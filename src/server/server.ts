import { createServer, type Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { RoomRegistry } from './roomRegistry';
import { Session } from './session';
import { serveStatic } from './staticFiles';

const HEARTBEAT_MS = 20_000;
const MAX_MESSAGE_BYTES = 16 * 1024;

/** Creates the HTTP server that serves the client and hosts the game over a WebSocket at /ws. */
export function createGameServer(staticDir: string): Server {
  const rooms = new RoomRegistry();
  const server = createServer((request, response) => void serveStatic(staticDir, request, response));
  const sockets = new WebSocketServer({ server, path: '/ws', maxPayload: MAX_MESSAGE_BYTES });
  const alive = new WeakSet<WebSocket>();

  sockets.on('connection', (socket) => {
    const session = new Session(rooms, {
      send: (message) => {
        if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(message));
      },
    });
    alive.add(socket);
    socket.on('pong', () => alive.add(socket));
    socket.on('message', (data: Buffer) => session.receive(data.toString('utf8')));
    socket.on('close', () => session.close());
    // A broken socket also emits "close", which is where the player is marked as disconnected.
    socket.on('error', () => socket.terminate());
  });

  // Detects players whose connection vanished without being closed.
  const heartbeat = setInterval(() => {
    for (const socket of sockets.clients) {
      if (!alive.delete(socket)) socket.terminate();
      else socket.ping();
    }
  }, HEARTBEAT_MS);

  server.on('close', () => {
    clearInterval(heartbeat);
    rooms.close();
  });
  return server;
}
