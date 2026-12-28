import { randomInt } from 'node:crypto';
import { ROOM_CODE_LENGTH } from '../shared/protocol';
import { Room, RoomError } from './room';

/** No vowels or look-alikes, so codes are easy to read aloud and never spell a word. */
const CODE_ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ';
const SWEEP_INTERVAL_MS = 60_000;
const ABANDONED_ROOM_MS = 30 * 60_000;

/** All rooms of the server, in memory. Rooms nobody is connected to are eventually forgotten. */
export class RoomRegistry {
  private readonly rooms = new Map<string, Room>();
  private readonly abandonedSince = new Map<Room, number>();
  private readonly sweeper = setInterval(() => this.sweep(), SWEEP_INTERVAL_MS);

  create(): Room {
    let code: string;
    do {
      code = Array.from({ length: ROOM_CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
    } while (this.rooms.has(code));
    const room = new Room(code);
    this.rooms.set(code, room);
    return room;
  }

  find(code: string): Room {
    const room = this.rooms.get(code);
    if (!room) throw new RoomError(`Room ${code} does not exist. Check the code and try again.`);
    return room;
  }

  close(): void {
    clearInterval(this.sweeper);
    this.rooms.clear();
  }

  private sweep(): void {
    const now = Date.now();
    for (const [code, room] of this.rooms) {
      if (room.hasConnections) {
        this.abandonedSince.delete(room);
        continue;
      }
      const since = this.abandonedSince.get(room) ?? now;
      this.abandonedSince.set(room, since);
      if (room.isEmpty || now - since >= ABANDONED_ROOM_MS) {
        this.rooms.delete(code);
        this.abandonedSince.delete(room);
      }
    }
  }
}
