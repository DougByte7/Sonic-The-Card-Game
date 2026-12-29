import type { DeckId } from './cards/decks';
import type { EmeraldColor } from './emeralds';
import { cardRef, type CardRef } from './events';
import { nextMulliganSize } from './commands';
import { defenseOptions, playerOptions, type DefenseOptions, type PlayerOptions } from './options';
import { canResolveEmerald, getCard, getPlayer, heroSpeed } from './queries';
import type { ChoicePurpose, EliminationReason, FieldStatus, GameState, PlayerId } from './state';

/** The part of a game that one player is allowed to see. */
export interface GameView {
  phase: GameState['phase'];
  viewer: PlayerId;
  order: PlayerId[];
  turn: GameState['turn'];
  players: Record<PlayerId, PlayerView>;
  hand: CardRef[];
  /** Hand size after another mulligan, or 0 if there are none left. */
  nextMulligan: number;
  decision: DecisionView | null;
  options: PlayerOptions;
  winner: PlayerId | null;
}

export interface PlayerView {
  id: PlayerId;
  deckId: DeckId;
  rings: number;
  damage: number;
  handCount: number;
  deckCount: number;
  emeraldCount: number;
  emeraldDiscard: EmeraldColor[];
  field: FieldCardView[];
  discard: CardRef[];
  handKept: boolean;
  nextAttackUnblockable: boolean;
  improvedDraws: number;
  pendingRings: number;
  eliminated: EliminationReason | null;
}

export interface FieldCardView extends CardRef, Pick<FieldStatus, 'tapped' | 'staysTapped' | 'host' | 'extraHits' | 'nextAttackUnblockable'> {
  /** Current speed of a hero; 0 for equipment. */
  speed: number;
}

export type DecisionView =
  | { kind: 'defense'; player: PlayerId; attacker: CardRef; hits: number; options: DefenseOptions }
  | { kind: 'emerald'; player: PlayerId; emerald: EmeraldColor; canResolve: boolean }
  | {
      kind: 'choice';
      player: PlayerId;
      purpose: ChoicePurpose;
      label: string;
      /** Null for players who may only know that the choice is being made. */
      choice: { prompt: string; options: string[]; shown: CardRef[]; min: number; max: number } | null;
    };

export function viewFor(state: GameState, viewer: PlayerId): GameView {
  const player = getPlayer(state, viewer);
  return {
    phase: state.phase,
    viewer,
    order: state.order,
    turn: state.turn,
    players: Object.fromEntries(state.order.map((id) => [id, playerView(state, id)])),
    hand: player.hand.map((id) => cardRef(getCard(state, id))),
    nextMulligan: Math.max(0, nextMulliganSize(player.mulligans)),
    decision: decisionView(state, viewer),
    options: playerOptions(state, viewer),
    winner: state.winner,
  };
}

function playerView(state: GameState, id: PlayerId): PlayerView {
  const player = getPlayer(state, id);
  return {
    id,
    deckId: player.deckId,
    rings: player.rings,
    damage: player.damage,
    handCount: player.hand.length,
    deckCount: player.deck.length,
    emeraldCount: player.emeralds.length,
    emeraldDiscard: player.emeraldDiscard,
    field: player.field.flatMap((cardId) => {
      const card = getCard(state, cardId);
      if (!card.status) return [];
      const { tapped, staysTapped, host, extraHits, nextAttackUnblockable } = card.status;
      return [{ ...cardRef(card), tapped, staysTapped, host, extraHits, nextAttackUnblockable, speed: heroSpeed(state, cardId) }];
    }),
    discard: player.discard.map((cardId) => cardRef(getCard(state, cardId))),
    handKept: player.handKept,
    nextAttackUnblockable: player.nextAttackUnblockable,
    improvedDraws: player.improvedDraws,
    pendingRings: player.pendingRings,
    eliminated: player.eliminated,
  };
}

function decisionView(state: GameState, viewer: PlayerId): DecisionView | null {
  const { decision } = state;
  if (!decision) return null;
  const { player } = decision;
  switch (decision.kind) {
    case 'defense':
      return {
        kind: 'defense',
        player,
        attacker: cardRef(getCard(state, decision.attacker)),
        hits: decision.hits,
        options: defenseOptions(state, decision),
      };
    case 'emerald':
      return { kind: 'emerald', player, emerald: decision.emerald, canResolve: canResolveEmerald(state, player, decision.emerald) };
    case 'choice': {
      const { purpose, label, prompt, options, min, max } = decision;
      const isVisible = player === viewer || purpose === 'improvedDraw';
      const shown = decision.shown.map((id) => cardRef(getCard(state, id)));
      return { kind: 'choice', player, purpose, label, choice: isVisible ? { prompt, options, shown, min, max } : null };
    }
  }
}
