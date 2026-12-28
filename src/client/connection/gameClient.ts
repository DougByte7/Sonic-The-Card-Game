import type { Command, GameEvent, GameView, PlayerId } from '../../engine';
import type { ClientMessage, RoomView, ServerMessage } from '../../shared/protocol';
import { clearCurrentSeat, currentSeat, forgetSeat, saveNickname, saveSeat, type Seat } from './seats';

export interface GameLog {
  /** Changes when the log is replaced instead of extended, that is, after (re)joining. */
  id: number;
  events: GameEvent[];
  /** Events before this index are history, and are not animated. */
  liveFrom: number;
}

export interface GameSnapshot {
  view: GameView;
  log: GameLog;
}

export interface ClientState {
  status: 'connecting' | 'online' | 'offline';
  /** True while trying to take back a stored seat. */
  isResuming: boolean;
  session: { code: string; playerId: PlayerId } | null;
  room: RoomView | null;
  game: GameSnapshot | null;
  notice: { id: number; text: string } | null;
}

const RECONNECT_DELAYS_MS = [500, 1000, 2000, 5000];
const LOGGED_OUT = { isResuming: false, session: null, room: null, game: null } as const;

/** Holds the connection to the server and what it has told us, as a store React can subscribe to. */
export class GameClient {
  private state: ClientState = { ...LOGGED_OUT, status: 'connecting', notice: null };
  private readonly listeners = new Set<() => void>();
  private socket: WebSocket | null = null;
  private failedAttempts = 0;
  private seat: Seat | null = null;
  private nickname = '';
  private nextId = 1;
  /** A command was sent and not answered yet. */
  private isWaitingForReply = false;

  constructor() {
    const stored = currentSeat();
    const invited = roomCodeFromUrl();
    if (stored && (!invited || invited === stored.code)) {
      this.seat = stored;
      this.state = { ...this.state, isResuming: true };
    }
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getState = (): ClientState => this.state;

  readonly dismissNotice = (): void => this.update({ notice: null });

  connect(): void {
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(`${protocol}//${location.host}/ws`);
    this.socket = socket;
    socket.onopen = () => {
      this.failedAttempts = 0;
      this.update({ status: 'online' });
      if (this.seat) this.send({ type: 'rejoinRoom', code: this.seat.code, token: this.seat.token });
    };
    socket.onmessage = (event: MessageEvent<string>) => this.receive(JSON.parse(event.data) as ServerMessage);
    socket.onclose = () => {
      this.isWaitingForReply = false;
      this.update({ status: 'offline' });
      const delay = RECONNECT_DELAYS_MS[Math.min(this.failedAttempts++, RECONNECT_DELAYS_MS.length - 1)];
      setTimeout(() => this.connect(), delay);
    };
  }

  createRoom(nickname: string): void {
    this.rememberNickname(nickname);
    this.send({ type: 'createRoom', nickname });
  }

  joinRoom(code: string, nickname: string): void {
    this.rememberNickname(nickname);
    this.send({ type: 'joinRoom', code, nickname });
  }

  rejoin(seat: Seat): void {
    this.seat = seat;
    this.nickname = seat.nickname;
    this.update({ isResuming: true });
    this.send({ type: 'rejoinRoom', code: seat.code, token: seat.token });
  }

  /** Commands sent before the previous one is answered are ignored: they are accidental double clicks. */
  command(command: Command): void {
    if (this.isWaitingForReply) return;
    this.isWaitingForReply = this.socket?.readyState === WebSocket.OPEN;
    this.send({ type: 'command', command });
  }

  send(message: ClientMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
    else this.notify('Not connected to the server. Try again in a moment.');
  }

  private rememberNickname(nickname: string): void {
    this.nickname = nickname;
    saveNickname(nickname);
  }

  private receive(message: ServerMessage): void {
    switch (message.type) {
      case 'joined':
        this.seat = { code: message.code, token: message.token, nickname: this.seat?.nickname ?? this.nickname };
        saveSeat(this.seat);
        showRoomInUrl(message.code);
        return this.update({ session: { code: message.code, playerId: message.playerId }, isResuming: false });
      case 'room':
        return this.update({ room: message.room, ...(message.room.status === 'lobby' && { game: null }) });
      case 'game':
        this.isWaitingForReply = false;
        return this.update({ game: { view: message.view, log: this.nextLog(message.events, message.isHistory) } });
      case 'rejected':
        this.isWaitingForReply = false;
        return this.notify(message.message);
      case 'sessionEnded':
        if (message.reason === 'replaced') clearCurrentSeat();
        else if (this.seat) forgetSeat(this.seat.token);
        this.seat = null;
        if (message.reason === 'left') showRoomInUrl(null);
        this.update(LOGGED_OUT);
        if (message.message) this.notify(message.message);
        return;
    }
  }

  private nextLog(events: GameEvent[], isHistory: boolean): GameLog {
    const current = this.state.game?.log;
    if (current && !isHistory) return { ...current, events: [...current.events, ...events] };
    return { id: this.nextId++, events, liveFrom: isHistory ? events.length : 0 };
  }

  private notify(text: string): void {
    this.update({ notice: { id: this.nextId++, text } });
  }

  private update(change: Partial<ClientState>): void {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((listener) => listener());
  }
}

export function roomCodeFromUrl(): string | null {
  return new URLSearchParams(location.search).get('room')?.toUpperCase() ?? null;
}

export function roomUrl(code: string): string {
  return `${location.origin}/?room=${code}`;
}

function showRoomInUrl(code: string | null): void {
  history.replaceState(null, '', code ? roomUrl(code) : '/');
}
