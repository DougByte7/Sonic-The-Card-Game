import { randomUUID } from 'node:crypto';
import {
  applyCommand,
  createGame,
  redactEvent,
  RULES,
  viewFor,
  type Command,
  type DeckId,
  type GameEvent,
  type GameState,
  type PlayerId,
} from '../engine';
import type { RoomView, ServerMessage } from '../shared/protocol';

/** How long a player who drops out of the lobby keeps their seat. In a game it is kept forever. */
const LOBBY_GRACE_MS = 30_000;

/** The room's end of a connection. */
export interface Client {
  send(message: ServerMessage): void;
}

export interface Member {
  id: PlayerId;
  /** Secret that proves ownership of the seat when rejoining. */
  token: string;
  nickname: string;
  deck: DeckId | null;
  client: Client | null;
  /** Left for good during a game; kept so that the others still see the name. */
  hasLeft: boolean;
  removalTimer: NodeJS.Timeout | null;
}

/** A request that cannot be fulfilled, with a message for the player. */
export class RoomError extends Error {}

/** A group of players, and the authoritative state of the game they are playing. */
export class Room {
  readonly code: string;
  private members: Member[] = [];
  private nextMemberNumber = 1;
  private game: { state: GameState; history: GameEvent[] } | null = null;

  constructor(code: string) {
    this.code = code;
  }

  get isEmpty(): boolean {
    return this.members.every((member) => member.hasLeft);
  }

  get hasConnections(): boolean {
    return this.members.some((member) => member.client);
  }

  join(nickname: string, client: Client): Member {
    if (this.game) throw new RoomError('This game has already started.');
    if (this.members.length >= RULES.maxPlayers) throw new RoomError('This room is full.');
    if (this.members.some((member) => member.nickname.toLowerCase() === nickname.toLowerCase())) {
      throw new RoomError('Someone in this room already uses that nickname.');
    }
    const member: Member = {
      id: `p${this.nextMemberNumber++}`,
      token: randomUUID(),
      nickname,
      deck: null,
      client: null,
      hasLeft: false,
      removalTimer: null,
    };
    this.members.push(member);
    this.attach(member, client);
    return member;
  }

  rejoin(token: string, client: Client): Member {
    const member = this.members.find((candidate) => candidate.token === token && !candidate.hasLeft);
    if (!member) throw new RoomError('Your seat in this room is no longer available.');
    member.client?.send({ type: 'sessionEnded', reason: 'replaced', message: 'You joined from another tab or device.' });
    this.attach(member, client);
    return member;
  }

  /** Called when a connection closes. Ignored if the seat was already taken over by a newer one. */
  disconnect(member: Member, client: Client): void {
    if (member.client !== client) return;
    member.client = null;
    if (!this.game) this.scheduleRemoval(member);
    this.broadcastRoom();
  }

  leave(member: Member): void {
    if (this.game && !this.game.state.players[member.id]?.eliminated && this.game.state.phase !== 'finished') {
      this.command(member, { type: 'concede' });
    }
    member.client = null;
    if (this.game) member.hasLeft = true;
    else this.removeMember(member);
    this.broadcastRoom();
  }

  chooseDeck(member: Member, deck: DeckId): void {
    if (this.game) throw new RoomError('Decks cannot be changed during a game.');
    member.deck = deck;
    this.broadcastRoom();
  }

  start(member: Member): void {
    if (this.game) throw new RoomError('This game has already started.');
    if (member !== this.members[0]) throw new RoomError('Only the host can start the game.');
    if (this.members.length < RULES.minPlayers) throw new RoomError(`At least ${RULES.minPlayers} players are needed.`);
    if (!this.members.every(({ client }) => client)) throw new RoomError('Wait until every player is connected.');
    const players = this.members.map(({ id, nickname, deck }) => {
      if (!deck) throw new RoomError(`${nickname} has not chosen a deck yet.`);
      return { id, deck };
    });

    const { state, events } = createGame({ seed: randomUUID(), players });
    this.game = { state, history: events };
    this.broadcastRoom();
    this.broadcastGame(events);
  }

  command(member: Member, command: Command): void {
    if (!this.game) throw new RoomError('The game has not started.');
    const result = applyCommand(this.game.state, member.id, command);
    if (!result.ok) throw new RoomError(result.error.message);
    this.game.state = result.state;
    this.game.history.push(...result.events);
    this.broadcastGame(result.events);
  }

  returnToLobby(): void {
    if (this.game?.state.phase !== 'finished') throw new RoomError('The game is not over yet.');
    this.game = null;
    this.members = this.members.filter((member) => !member.hasLeft);
    this.members.filter((member) => !member.client).forEach((member) => this.scheduleRemoval(member));
    this.broadcastRoom();
  }

  private attach(member: Member, client: Client): void {
    if (member.removalTimer) clearTimeout(member.removalTimer);
    member.removalTimer = null;
    member.client = client;
    client.send({ type: 'joined', code: this.code, playerId: member.id, token: member.token });
    this.broadcastRoom();
    if (this.game) this.sendGame(member, this.game.history, true);
  }

  private scheduleRemoval(member: Member): void {
    member.removalTimer = setTimeout(() => {
      if (this.game) return;
      this.removeMember(member);
      this.broadcastRoom();
    }, LOBBY_GRACE_MS);
    member.removalTimer.unref();
  }

  private removeMember(member: Member): void {
    if (member.removalTimer) clearTimeout(member.removalTimer);
    this.members = this.members.filter((other) => other !== member);
  }

  private view(): RoomView {
    return {
      code: this.code,
      hostId: this.members[0]?.id ?? '',
      status: this.game ? 'playing' : 'lobby',
      members: this.members.map(({ id, nickname, deck, client }) => ({ id, nickname, deck, connected: client !== null })),
    };
  }

  private broadcastRoom(): void {
    const room = this.view();
    for (const { client } of this.members) client?.send({ type: 'room', room });
  }

  private broadcastGame(events: GameEvent[]): void {
    for (const member of this.members) this.sendGame(member, events, false);
  }

  /** The only place where game data leaves the server: always filtered for its receiver. */
  private sendGame(member: Member, events: GameEvent[], isHistory: boolean): void {
    if (!this.game || !member.client) return;
    member.client.send({
      type: 'game',
      view: viewFor(this.game.state, member.id),
      events: events.map((event) => redactEvent(event, member.id)),
      isHistory,
    });
  }
}
