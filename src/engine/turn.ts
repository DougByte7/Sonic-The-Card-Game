import { cardRef } from './events';
import { setTapped } from './effects';
import { fieldStatus, getCard, getPlayer, livingPlayers } from './queries';
import { newTurnStatus, RULES, type PlayerId } from './state';
import { changeRings, drawCards, type Context } from './zones';

export function beginTurn(ctx: Context, playerId: PlayerId): void {
  const { state, events } = ctx;
  const player = getPlayer(state, playerId);
  state.turn = { player: playerId, number: state.turn.number + 1, movesPlayed: 0 };
  events.push({ type: 'turnStarted', player: playerId, turn: state.turn.number });

  for (const id of player.field) {
    const status = fieldStatus(state, id);
    if (status) status.lastingSpeedBonus = 0;
    setTapped(ctx, id, false);
  }

  player.rings = Math.max(player.rings, RULES.turnStartRings);
  changeRings(ctx, playerId, player.pendingRings);
  player.pendingRings = 0;

  if (player.improvedDraws > 0) improvedDraw(ctx, playerId);
  else drawCards(ctx, playerId, 1);
}

/** N pending Blue Emerald effects: reveal 1 + 2N, keep 1 + N, discard the rest. A short deck discards fewer. */
function improvedDraw(ctx: Context, playerId: PlayerId): void {
  const { state, events } = ctx;
  const player = getPlayer(state, playerId);
  const pending = player.improvedDraws;
  player.improvedDraws = 0;

  const revealed = player.deck.slice(0, 1 + 2 * pending);
  const discards = Math.max(0, revealed.length - (1 + pending));
  events.push({ type: 'cardsRevealed', player: playerId, cards: revealed.map((id) => cardRef(getCard(state, id))) });
  if (discards === 0) {
    player.hand.push(...player.deck.splice(0, revealed.length));
    return;
  }
  state.decision = {
    kind: 'choice',
    purpose: 'improvedDraw',
    player: playerId,
    label: 'Blue Emerald',
    prompt: `Choose ${discards} revealed ${discards === 1 ? 'card' : 'cards'} to discard. You keep the rest.`,
    options: revealed,
    shown: revealed,
    min: discards,
    max: discards,
  };
}

/** Ends the current turn and starts the next living player's. */
export function passTurn(ctx: Context): void {
  const { state } = ctx;
  const current = getPlayer(state, state.turn.player);
  current.turnsCompleted += 1;

  for (const card of Object.values(state.cards)) {
    if (card.status) Object.assign(card.status, newTurnStatus());
  }

  for (const player of Object.values(state.players)) player.costReductions = [];

  beginTurn(ctx, nextLivingPlayer(ctx, current.id));
}

function nextLivingPlayer(ctx: Context, after: PlayerId): PlayerId {
  const { order } = ctx.state;
  const position = order.indexOf(after);
  const living = livingPlayers(ctx.state);
  const next = [...order.slice(position + 1), ...order.slice(0, position)].find((id) => living.includes(id));
  if (!next) throw new Error('There is no player left to take a turn');
  return next;
}
