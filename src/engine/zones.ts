import { eliminate } from './elimination';
import { cardRef, type GameEvent } from './events';
import { defOf, equipmentOn, getCard, getPlayer } from './queries';
import { shuffle } from './rng';
import { newFieldStatus, RULES, type CardId, type GameState, type PlayerId } from './state';

/** A command in progress: a private copy of the state that is mutated, and the events so far. */
export interface Context {
  state: GameState;
  events: GameEvent[];
}

export function remove<T>(list: T[], item: T): void {
  const index = list.indexOf(item);
  if (index >= 0) list.splice(index, 1);
}

export function changeRings(ctx: Context, playerId: PlayerId, amount: number): void {
  const player = getPlayer(ctx.state, playerId);
  const before = player.rings;
  player.rings = Math.min(RULES.maxRings, before + amount);
  if (player.rings > before) ctx.events.push({ type: 'ringsGained', player: playerId, amount: player.rings - before });
}

/** Draws cards one by one. A player who must draw from an empty deck is eliminated. */
export function drawCards(ctx: Context, playerId: PlayerId, count: number): void {
  const player = getPlayer(ctx.state, playerId);
  const drawn = player.deck.splice(0, count);
  player.hand.push(...drawn);
  if (drawn.length > 0) {
    const cards = drawn.map((id) => cardRef(getCard(ctx.state, id)));
    ctx.events.push({ type: 'cardsDrawn', player: playerId, count: drawn.length, cards });
  }
  if (drawn.length < count) eliminate(ctx, playerId, 'emptyDeck');
}

export function shuffleDeck(ctx: Context, playerId: PlayerId): void {
  shuffle(getPlayer(ctx.state, playerId).deck, ctx.state.rng);
  ctx.events.push({ type: 'deckShuffled', player: playerId });
}

export function discardFrom(ctx: Context, zone: 'hand' | 'deck', cardId: CardId): void {
  const card = getCard(ctx.state, cardId);
  const player = getPlayer(ctx.state, card.owner);
  remove(player[zone], cardId);
  player.discard.push(cardId);
  ctx.events.push({ type: 'cardDiscarded', card: cardRef(card), from: zone });
}

export function enterField(ctx: Context, cardId: CardId, host: CardId | null): void {
  const card = getCard(ctx.state, cardId);
  card.status = newFieldStatus(host);
  getPlayer(ctx.state, card.owner).field.push(cardId);
}

/** Moves a card from the field to its owner's hand or discard pile, dropping what it held. */
export function leaveField(ctx: Context, cardId: CardId, to: 'hand' | 'discard'): void {
  const card = getCard(ctx.state, cardId);
  if (!card.status) return;

  if (defOf(ctx.state, cardId).type === 'hero') {
    const equipment = equipmentOn(ctx.state, cardId);
    if (equipment) leaveField(ctx, equipment, 'discard');
  }

  const owner = getPlayer(ctx.state, card.owner);
  card.status = null;
  remove(owner.field, cardId);
  owner[to].push(cardId);
  ctx.events.push(
    to === 'discard'
      ? { type: 'cardDiscarded', card: cardRef(card), from: 'field' }
      : { type: 'cardReturned', card: cardRef(card), from: 'field' },
  );
}

export function returnFromDiscard(ctx: Context, cardId: CardId): void {
  const card = getCard(ctx.state, cardId);
  const owner = getPlayer(ctx.state, card.owner);
  remove(owner.discard, cardId);
  owner.hand.push(cardId);
  ctx.events.push({ type: 'cardReturned', card: cardRef(card), from: 'discard' });
}
