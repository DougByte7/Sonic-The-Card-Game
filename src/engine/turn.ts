import { cardRef } from './events';
import { setTapped } from './effects';
import { getCard, getPlayer, livingPlayers } from './queries';
import { newTurnStatus, RULES, type PlayerId } from './state';
import { drawCards, type Context } from './zones';

const IMPROVED_DRAW = 3;

export function beginTurn(ctx: Context, playerId: PlayerId): void {
  const { state, events } = ctx;
  const player = getPlayer(state, playerId);
  state.turn = { player: playerId, number: state.turn.number + 1, movesPlayed: 0 };
  events.push({ type: 'turnStarted', player: playerId, turn: state.turn.number });

  player.field.forEach((id) => setTapped(ctx, id, false));

  player.rings = Math.max(player.rings, RULES.turnStartRings);
  if (player.improvedDraw) improvedDraw(ctx, playerId);
  else drawCards(ctx, playerId, 1);
}

/** Blue Emerald: reveal 3, discard 1, keep the rest. Nothing is discarded unless 2 are revealed. */
function improvedDraw(ctx: Context, playerId: PlayerId): void {
  const { state, events } = ctx;
  const player = getPlayer(state, playerId);
  player.improvedDraw = false;

  const revealed = player.deck.slice(0, IMPROVED_DRAW);
  events.push({ type: 'cardsRevealed', player: playerId, cards: revealed.map((id) => cardRef(getCard(state, id))) });
  if (revealed.length < 2) {
    player.hand.push(...player.deck.splice(0, revealed.length));
    return;
  }
  state.decision = {
    kind: 'choice',
    purpose: 'improvedDraw',
    player: playerId,
    label: 'Blue Emerald',
    prompt: 'Choose 1 revealed card to discard. You keep the rest.',
    options: revealed,
    shown: revealed,
    min: 1,
    max: 1,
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
