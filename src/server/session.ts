import { clientMessageSchema, type ClientMessage } from '../shared/protocol';
import { RoomError, type Client, type Member, type Room } from './room';
import type { RoomRegistry } from './roomRegistry';

/** Translates the messages of one connection into calls to the room it is seated in. */
export class Session {
  private seat: { room: Room; member: Member } | null = null;

  constructor(
    private readonly rooms: RoomRegistry,
    private readonly client: Client,
  ) {}

  receive(data: string): void {
    const message = parseMessage(data);
    if (!message) return this.client.send({ type: 'rejected', message: 'The server did not understand that request.' });
    try {
      this.handle(message);
    } catch (error) {
      if (!(error instanceof RoomError)) console.error('Failed to handle a message:', error);
      const text = error instanceof RoomError ? error.message : 'Something went wrong on the server.';
      if (message.type === 'rejoinRoom') this.client.send({ type: 'sessionEnded', reason: 'unavailable', message: text });
      else this.client.send({ type: 'rejected', message: text });
    }
  }

  close(): void {
    this.seat?.room.disconnect(this.seat.member, this.client);
    this.seat = null;
  }

  private handle(message: ClientMessage): void {
    switch (message.type) {
      case 'createRoom':
        return this.sit(this.rooms.create(), (room) => room.join(message.nickname, this.client));
      case 'joinRoom':
        return this.sit(this.rooms.find(message.code), (room) => room.join(message.nickname, this.client));
      case 'rejoinRoom':
        return this.sit(this.rooms.find(message.code), (room) => room.rejoin(message.token, this.client));
      default:
        break;
    }

    // A connection whose seat was taken over by a newer one no longer speaks for that player.
    if (this.seat?.member.client !== this.client) throw new RoomError('Join a room first.');
    const { room, member } = this.seat;
    switch (message.type) {
      case 'chooseDeck':
        return room.chooseDeck(member, message.deck);
      case 'startGame':
        return room.start(member);
      case 'command':
        return room.command(member, message.command);
      case 'returnToLobby':
        return room.returnToLobby();
      case 'leaveRoom':
        room.leave(member);
        this.seat = null;
        return this.client.send({ type: 'sessionEnded', reason: 'left', message: null });
    }
  }

  private sit(room: Room, join: (room: Room) => Member): void {
    if (this.seat?.member.client === this.client) throw new RoomError('You are already in a room.');
    this.seat = { room, member: join(room) };
  }
}

function parseMessage(data: string): ClientMessage | null {
  try {
    return clientMessageSchema.safeParse(JSON.parse(data)).data ?? null;
  } catch {
    return null;
  }
}
