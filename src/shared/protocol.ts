import { z } from 'zod';
import { DECK_IDS, type Command, type DeckId, type GameEvent, type GameView, type PlayerId } from '../engine';

/** Messages exchanged between client and server over the WebSocket. */

export const NICKNAME_MAX_LENGTH = 16;
export const ROOM_CODE_LENGTH = 4;

const id = z.string().max(40);
const ids = z.array(id).max(40);
const targets = z.array(ids).max(4).optional();

const commandSchema: z.ZodType<Command> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('mulligan') }),
  z.object({ type: z.literal('keepHand') }),
  z.object({
    type: z.literal('playCard'),
    card: id,
    targets,
    discount: id.nullable().optional(),
    discard: ids.optional(),
    skipAbility: z.boolean().optional(),
  }),
  z.object({ type: z.literal('useAction'), card: id, action: id, targets }),
  z.object({ type: z.literal('tapForRings'), card: id }),
  z.object({ type: z.literal('attack'), attacker: id, defender: id }),
  z.object({
    type: z.literal('defend'),
    defense: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('negate'), shield: id }),
      z.object({ kind: z.literal('block'), blocker: id }),
      z.object({ kind: z.literal('takeHit') }),
    ]),
  }),
  z.object({ type: z.literal('answerEmerald'), resolve: z.boolean() }),
  z.object({ type: z.literal('choose'), chosen: ids }),
  z.object({ type: z.literal('endTurn') }),
  z.object({ type: z.literal('concede') }),
]);

const nickname = z.string().trim().min(1).max(NICKNAME_MAX_LENGTH);
const code = z.string().trim().toUpperCase().length(ROOM_CODE_LENGTH);

export const clientMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('createRoom'), nickname }),
  z.object({ type: z.literal('joinRoom'), code, nickname }),
  /** Takes back a seat after a refresh or disconnection. */
  z.object({ type: z.literal('rejoinRoom'), code, token: z.string().max(64) }),
  z.object({ type: z.literal('chooseDeck'), deck: z.enum(DECK_IDS) }),
  z.object({ type: z.literal('startGame') }),
  z.object({ type: z.literal('command'), command: commandSchema }),
  /** After a game, brings the whole room back to the lobby. */
  z.object({ type: z.literal('returnToLobby') }),
  z.object({ type: z.literal('leaveRoom') }),
]);

export type ClientMessage = z.infer<typeof clientMessageSchema>;

export interface RoomView {
  code: string;
  hostId: PlayerId;
  status: 'lobby' | 'playing';
  members: { id: PlayerId; nickname: string; deck: DeckId | null; connected: boolean }[];
}

export type ServerMessage =
  | { type: 'joined'; code: string; playerId: PlayerId; token: string }
  | { type: 'room'; room: RoomView }
  /** `isHistory` marks the full list of past events, sent when a player (re)joins a game. */
  | { type: 'game'; view: GameView; events: GameEvent[]; isHistory: boolean }
  /** The last request was refused; the session continues. */
  | { type: 'rejected'; message: string }
  /** The client no longer has a seat in the room. */
  | { type: 'sessionEnded'; reason: 'left' | 'replaced' | 'unavailable'; message: string | null };
