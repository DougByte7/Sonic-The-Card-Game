import { getPlayer, livingPlayers } from './queries';
import type { Decision, EliminationReason, GameState, PlayerId } from './state';
import type { Context } from './zones';

/** Removes a player with all of their cards and pending effects, and ends the game if one is left. */
export function eliminate(ctx: Context, playerId: PlayerId, reason: EliminationReason): void {
  const { state, events } = ctx;
  const player = getPlayer(state, playerId);
  if (player.eliminated) return;

  player.eliminated = reason;
  events.push({ type: 'playerEliminated', player: playerId, reason });

  state.stack = state.stack.filter((task) => task.player !== playerId && !(task.kind === 'hit' && task.attacker === playerId));
  if (state.decision && isDecisionStale(state, state.decision, playerId)) state.decision = null;

  for (const card of Object.values(state.cards)) {
    if (card.owner === playerId) Reflect.deleteProperty(state.cards, card.id);
  }
  Object.assign(player, {
    rings: 0,
    deck: [],
    hand: [],
    field: [],
    discard: [],
    emeralds: [],
    emeraldDiscard: [],
    nextAttackUnblockable: false,
    improvedDraws: 0,
    pendingRings: 0,
    costReductions: [],
  });

  const [survivor, ...others] = livingPlayers(state);
  if (survivor && others.length === 0) {
    state.phase = 'finished';
    state.winner = survivor;
    state.stack = [];
    state.decision = null;
    events.push({ type: 'gameWon', player: survivor });
  }
}

/**
 * A decision goes away with the player making it or with the attack that caused it. Target choices
 * are also dropped: the task that asked is still on the stack and asks again with what is left.
 */
function isDecisionStale(state: GameState, decision: Decision, eliminated: PlayerId): boolean {
  if (decision.player === eliminated) return true;
  if (decision.kind === 'defense') return state.cards[decision.attacker]?.owner === eliminated;
  return decision.kind === 'choice' && decision.purpose === 'target';
}
