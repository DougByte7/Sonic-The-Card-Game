import type { DefId } from './cards';
import type { DeckId } from './cards/decks';
import type { CostReduction, Effect, TargetSpec } from './cards/schema';
import type { EmeraldColor } from './emeralds';
import type { RngState } from './rng';

export type PlayerId = string;
export type CardId = string;

export const RULES = {
  minPlayers: 2,
  maxPlayers: 4,
  maxRings: 10,
  turnStartRings: 3,
  startingRings: 3,
  startingHand: 6,
  lethalDamage: 8,
  movesPerTurn: 1,
} as const;

/** What a card remembers while it is on the field. It is lost when the card leaves. */
export interface FieldStatus {
  tapped: boolean;
  /** For equipment: the hero holding it. */
  host: CardId | null;
  /** The next time it would untap, it stays tapped instead. */
  staysTapped: boolean;
  /** Lasts until the start of its owner's next turn. */
  lastingSpeedBonus: number;
  /** Everything below lasts until the end of the current turn. */
  copiedSpeed: number | null;
  speedBonus: number;
  attacksMade: number;
  extraAttacks: number;
  extraHits: number;
  nextAttackUnblockable: boolean;
  usedActions: string[];
}

export interface CardInstance {
  id: CardId;
  def: DefId;
  owner: PlayerId;
  /** Tells apart the copies of a card in its owner's deck, starting at 1. */
  copy: number;
  status: FieldStatus | null;
}

export type EliminationReason = 'damage' | 'emptyDeck' | 'conceded';

export interface PlayerState {
  id: PlayerId;
  deckId: DeckId;
  rings: number;
  damage: number;
  /** Index 0 is the top of the deck. */
  deck: CardId[];
  hand: CardId[];
  field: CardId[];
  discard: CardId[];
  /** Index 0 is the top of the pile. */
  emeralds: EmeraldColor[];
  emeraldDiscard: EmeraldColor[];
  mulligans: number;
  handKept: boolean;
  turnsCompleted: number;
  nextAttackUnblockable: boolean;
  /** Pending Blue Emerald effects, which replace the next turn's draw. */
  improvedDraws: number;
  /** Rings to gain at the start of the next turn. */
  pendingRings: number;
  /** Last until the end of the current turn. */
  costReductions: CostReduction[];
  eliminated: EliminationReason | null;
}

/** Work the engine still has to do. The last task of the stack is processed first. */
export type Task =
  | {
      kind: 'ability';
      player: PlayerId;
      source: CardId | null;
      label: string;
      /** Whether the player may decline to choose targets, which cancels the ability. */
      optional: boolean;
      specs: readonly TargetSpec[];
      targets: string[][];
      effects: readonly Effect[];
    }
  | { kind: 'hit'; player: PlayerId; attacker: PlayerId }
  | { kind: 'discardPlayedCard'; player: PlayerId; card: CardId }
  | { kind: 'discardEmerald'; player: PlayerId; emerald: EmeraldColor };

export type AbilityTask = Extract<Task, { kind: 'ability' }>;

export type ChoicePurpose = 'target' | 'search' | 'takeFromTop' | 'discardFromHand' | 'improvedDraw';

/** Something the game is waiting for a specific player to decide. */
export type Decision =
  | { kind: 'defense'; player: PlayerId; attacker: CardId; hits: number; unblockable: boolean }
  | { kind: 'emerald'; player: PlayerId; emerald: EmeraldColor }
  | {
      kind: 'choice';
      player: PlayerId;
      purpose: ChoicePurpose;
      label: string;
      prompt: string;
      /** Card ids, or emerald colors when choosing an emerald. */
      options: string[];
      /** Cards the player gets to look at, including those that cannot be chosen. */
      shown: CardId[];
      min: number;
      max: number;
    };

export type ChoiceDecision = Extract<Decision, { kind: 'choice' }>;

export interface GameState {
  rng: RngState;
  phase: 'mulligan' | 'playing' | 'finished';
  /** Turn order, including eliminated players. */
  order: PlayerId[];
  players: Record<PlayerId, PlayerState>;
  cards: Record<CardId, CardInstance>;
  turn: { player: PlayerId; number: number; movesPlayed: number };
  stack: Task[];
  decision: Decision | null;
  winner: PlayerId | null;
}

export function newFieldStatus(host: CardId | null = null): FieldStatus {
  return { tapped: false, host, staysTapped: false, lastingSpeedBonus: 0, ...newTurnStatus() };
}

export function newTurnStatus() {
  return {
    copiedSpeed: null,
    speedBonus: 0,
    attacksMade: 0,
    extraAttacks: 0,
    extraHits: 0,
    nextAttackUnblockable: false,
    usedActions: [] as string[],
  };
}
