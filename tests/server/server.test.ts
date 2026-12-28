import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import type { Command, GameView } from '../../src/engine';
import { createGameServer } from '../../src/server/server';
import type { ClientMessage, ServerMessage } from '../../src/shared/protocol';
import { randomCommand } from '../engine/randomPlayer';

type Received<T extends ServerMessage['type']> = Extract<ServerMessage, { type: T }>;

let server: ReturnType<typeof createGameServer>;
let clients: TestClient[] = [];

/** A player connected over a real WebSocket. */
class TestClient {
  readonly received: ServerMessage[] = [];
  private cursor = 0;
  private wake: () => void = () => undefined;

  private constructor(private readonly socket: WebSocket) {
    socket.on('message', (data: Buffer) => {
      this.received.push(JSON.parse(data.toString()) as ServerMessage);
      this.wake();
    });
  }

  static async connect(): Promise<TestClient> {
    const socket = new WebSocket(`ws://localhost:${(server.address() as AddressInfo).port}/ws`);
    const client = new TestClient(socket);
    clients.push(client);
    await new Promise((resolve) => socket.once('open', resolve));
    return client;
  }

  send(message: ClientMessage): void {
    this.sendRaw(JSON.stringify(message));
  }

  sendRaw(data: string): void {
    this.socket.send(data);
  }

  command(command: Command): void {
    this.send({ type: 'command', command });
  }

  close(): void {
    this.socket.close();
  }

  /** Waits for the next message of a type that satisfies the condition, skipping others. */
  async next<T extends ServerMessage['type']>(type: T, matches: (message: Received<T>) => boolean = () => true): Promise<Received<T>> {
    for (;;) {
      while (this.cursor < this.received.length) {
        const message = this.received[this.cursor++];
        if (message?.type === type && matches(message as Received<T>)) return message as Received<T>;
      }
      await new Promise<void>((resolve) => (this.wake = resolve));
    }
  }
}

async function seat(nickname: string, code?: string) {
  const client = await TestClient.connect();
  client.send(code ? { type: 'joinRoom', code, nickname } : { type: 'createRoom', nickname });
  const { playerId, token, code: roomCode } = await client.next('joined');
  return { client, id: playerId, token, code: roomCode };
}

async function startedGame(playerCount = 2) {
  const host = await seat('Player 0');
  const seats = [host];
  for (let i = 1; i < playerCount; i++) seats.push(await seat(`Player ${i}`, host.code));
  seats.forEach(({ client }, i) => client.send({ type: 'chooseDeck', deck: (['blue', 'red', 'yellow'] as const)[i % 3] ?? 'blue' }));
  await host.client.next('room', ({ room }) => room.members.length === playerCount && room.members.every(({ deck }) => deck));
  host.client.send({ type: 'startGame' });
  return seats;
}

beforeEach(async () => {
  server = createGameServer('dist');
  await new Promise<void>((resolve) => server.listen(0, resolve));
});

afterEach(async () => {
  clients.forEach((client) => client.close());
  clients = [];
  await new Promise((resolve) => server.close(resolve));
});

describe('lobby', () => {
  it('creates a room that others join by code, up to 4 players', async () => {
    const host = await seat('Alice');
    await seat('Bob', host.code.toLowerCase());
    await seat('Carol', host.code);
    await seat('Dave', host.code);
    const { room } = await host.client.next('room', (message) => message.room.members.length === 4);
    expect(room).toMatchObject({ hostId: host.id, status: 'lobby' });
    const extra = await TestClient.connect();
    extra.send({ type: 'joinRoom', code: host.code, nickname: 'Eve' });
    expect((await extra.next('rejected')).message).toMatch(/full/);
  });

  it('refuses unknown rooms, repeated nicknames and malformed messages', async () => {
    const { code } = await seat('Alice');
    const client = await TestClient.connect();
    client.send({ type: 'joinRoom', code: 'ZZZZ', nickname: 'Bob' });
    expect((await client.next('rejected')).message).toMatch(/does not exist/);
    client.send({ type: 'joinRoom', code, nickname: 'alice' });
    expect((await client.next('rejected')).message).toMatch(/nickname/);
    for (const garbage of ['{', '{"type":"nope"}', '{"type":"createRoom","nickname":"   "}', 'null']) {
      client.sendRaw(garbage);
      expect((await client.next('rejected')).message).toMatch(/understand/);
    }
    client.send({ type: 'startGame' });
    expect((await client.next('rejected')).message).toMatch(/Join a room/);
  });

  it('only lets the host start, with 2 players who chose a deck', async () => {
    const host = await seat('Alice');
    host.client.send({ type: 'startGame' });
    expect((await host.client.next('rejected')).message).toMatch(/At least 2/);
    const guest = await seat('Bob', host.code);
    guest.client.send({ type: 'startGame' });
    expect((await guest.client.next('rejected')).message).toMatch(/Only the host/);
    host.client.send({ type: 'chooseDeck', deck: 'red' });
    host.client.send({ type: 'startGame' });
    expect((await host.client.next('rejected')).message).toMatch(/Bob has not chosen/);
  });

  it('passes the room on when the host leaves', async () => {
    const host = await seat('Alice');
    const guest = await seat('Bob', host.code);
    host.client.send({ type: 'leaveRoom' });
    await host.client.next('sessionEnded');
    const { room } = await guest.client.next('room', (message) => message.room.members.length === 1);
    expect(room.hostId).toBe(guest.id);
  });
});

describe('game', () => {
  it('sends each player only their own hand', async () => {
    const [a, b] = await startedGame();
    if (!a || !b) throw new Error('Two players expected');
    const viewA = (await a.client.next('game')).view;
    const viewB = (await b.client.next('game')).view;
    expect(viewA.hand).toHaveLength(6);
    expect(viewB.hand).toHaveLength(6);
    const sentToB = JSON.stringify(b.client.received);
    expect(viewA.hand.some(({ id }) => sentToB.includes(id))).toBe(false);
    expect(sentToB).not.toContain(a.token);
  });

  it('refuses illegal commands and joining a game in progress', async () => {
    const [a] = await startedGame();
    if (!a) throw new Error('Players expected');
    await a.client.next('game');
    a.client.command({ type: 'endTurn' });
    expect((await a.client.next('rejected')).message).toMatch(/kept their hand/);
    const late = await TestClient.connect();
    late.send({ type: 'joinRoom', code: a.code, nickname: 'Late' });
    expect((await late.next('rejected')).message).toMatch(/already started/);
  });

  it('lets a disconnected player take back their seat with the full history', async () => {
    const [a, b] = await startedGame();
    if (!a || !b) throw new Error('Two players expected');
    const { hand } = (await a.client.next('game')).view;
    a.client.close();
    await b.client.next('room', ({ room }) => room.members.some(({ connected }) => !connected));

    const returned = await TestClient.connect();
    returned.send({ type: 'rejoinRoom', code: a.code, token: a.token });
    expect(await returned.next('joined')).toMatchObject({ playerId: a.id });
    const game = await returned.next('game');
    expect(game).toMatchObject({ isHistory: true, view: { hand }, events: [{ type: 'gameStarted' }] });

    const thief = await TestClient.connect();
    thief.send({ type: 'rejoinRoom', code: a.code, token: 'guess' });
    expect((await thief.next('sessionEnded')).message).toMatch(/no longer available/);
  });

  it('gives the seat to the newest connection', async () => {
    const [a] = await startedGame();
    if (!a) throw new Error('Players expected');
    const second = await TestClient.connect();
    second.send({ type: 'rejoinRoom', code: a.code, token: a.token });
    await second.next('game');
    expect((await a.client.next('sessionEnded')).message).toMatch(/another tab/);
    a.client.command({ type: 'keepHand' });
    expect((await a.client.next('rejected')).message).toMatch(/Join a room/);
  });

  it('counts leaving as conceding, and returns to the lobby afterwards', async () => {
    const [a, b] = await startedGame();
    if (!a || !b) throw new Error('Two players expected');
    a.client.send({ type: 'returnToLobby' });
    expect((await a.client.next('rejected')).message).toMatch(/not over/);
    b.client.send({ type: 'leaveRoom' });
    const { view } = await a.client.next('game', (message) => message.view.phase === 'finished');
    expect(view.winner).toBe(a.id);
    a.client.send({ type: 'returnToLobby' });
    const { room } = await a.client.next('room', (message) => message.room.status === 'lobby' && message.room.members.length === 1);
    expect(room.members[0]?.nickname).toBe('Player 0');
  });

  it.each([2, 3, 4])('plays a whole game with %i players', async (playerCount) => {
    const seats = await startedGame(playerCount);
    const playUntilTheEnd = async ({ client }: (typeof seats)[number]): Promise<GameView> => {
      for (;;) {
        const { view } = await client.next('game');
        if (view.phase === 'finished') return view;
        const command = randomCommand(view, Math.random);
        if (command) client.command(command);
      }
    };
    const views = await Promise.all(seats.map(playUntilTheEnd));
    expect(new Set(views.map(({ winner }) => winner)).size).toBe(1);
    expect(views[0]?.winner).not.toBeNull();
  }, 30_000);
});
