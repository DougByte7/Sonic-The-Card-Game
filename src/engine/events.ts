import type { DefId } from './cards';
import type { EmeraldColor } from './emeralds';
import type { CardId, CardInstance, EliminationReason, PlayerId } from './state';

/** Identifies a card in an event, so events can be read without the game state. */
export interface CardRef {
  id: CardId;
  def: DefId;
  owner: PlayerId;
  copy: number;
}

export type GameEvent =
  | { type: 'gameStarted'; order: PlayerId[] }
  | { type: 'mulliganTaken'; player: PlayerId; cards: number }
  | { type: 'handKept'; player: PlayerId }
  | { type: 'turnStarted'; player: PlayerId; turn: number }
  /** `cards` is null for everyone but the player who drew them. */
  | { type: 'cardsDrawn'; player: PlayerId; count: number; cards: CardRef[] | null }
  | { type: 'cardsRevealed'; player: PlayerId; cards: CardRef[] }
  /** A card found by its type or color is revealed to everyone. `card` is null when nothing was taken. */
  | { type: 'cardTaken'; player: PlayerId; from: 'search' | 'top'; card: CardRef | null }
  | { type: 'deckShuffled'; player: PlayerId }
  | {
      type: 'cardPlayed';
      player: PlayerId;
      card: CardRef;
      targets: CardRef[];
      ringsPaid: number;
      discount: CardRef | null;
      free: boolean;
    }
  | { type: 'actionUsed'; player: PlayerId; card: CardRef; action: string; targets: CardRef[]; ringsPaid: number }
  | { type: 'heroTappedForRings'; player: PlayerId; card: CardRef }
  | { type: 'ringsGained'; player: PlayerId; amount: number }
  | { type: 'cardDiscarded'; card: CardRef; from: 'hand' | 'field' | 'deck' }
  | { type: 'cardReturned'; card: CardRef; from: 'field' | 'discard' }
  | { type: 'cardTapped'; card: CardRef }
  | { type: 'cardUntapped'; card: CardRef }
  | { type: 'untapPrevented'; card: CardRef }
  | { type: 'speedChanged'; card: CardRef; speed: number }
  | { type: 'equipmentMoved'; card: CardRef; host: CardRef }
  | { type: 'attackDeclared'; player: PlayerId; defender: PlayerId; attacker: CardRef; speed: number; unblockable: boolean }
  | { type: 'attackNegated'; player: PlayerId; attacker: CardRef; shield: CardRef }
  | {
      type: 'attackBlocked';
      player: PlayerId;
      attacker: CardRef;
      blocker: CardRef;
      attackerSpeed: number;
      blockerSpeed: number;
      outcome: BlockOutcome;
    }
  | { type: 'hitTaken'; player: PlayerId; damage: number }
  | { type: 'emeraldRevealed'; player: PlayerId; emerald: EmeraldColor }
  | { type: 'emeraldResolved'; player: PlayerId; emerald: EmeraldColor }
  | { type: 'emeraldDeclined'; player: PlayerId; emerald: EmeraldColor }
  /** The player chose no target for an ability that let them back out. */
  | { type: 'abilityCancelled'; player: PlayerId; label: string }
  | { type: 'playerEliminated'; player: PlayerId; reason: EliminationReason }
  | { type: 'gameWon'; player: PlayerId };

export type BlockOutcome = 'ringsGained' | 'blockerDiscarded' | 'attackerDiscarded';

export function cardRef({ id, def, owner, copy }: CardInstance): CardRef {
  return { id, def, owner, copy };
}

/** Removes what `viewer` is not allowed to know from an event. */
export function redactEvent(event: GameEvent, viewer: PlayerId): GameEvent {
  if (event.type === 'cardsDrawn' && event.player !== viewer) return { ...event, cards: null };
  return event;
}
