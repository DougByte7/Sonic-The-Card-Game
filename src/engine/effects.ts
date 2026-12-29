import { cardDef, matchesCard } from './cards';
import type { Effect, Selector } from './cards/schema';
import { EMERALDS, type EmeraldColor } from './emeralds';
import { cardRef } from './events';
import { allFieldCards, defOf, fieldStatus, getCard, getPlayer, heroSpeed, matchesFieldFilter } from './queries';
import type { AbilityTask, CardId, FieldStatus, PlayerId } from './state';
import { drawCards, leaveField, returnFromDiscard, shuffleDeck, type Context } from './zones';

/**
 * Carries out one effect primitive. Effects that need a choice set `state.decision`; the rest of
 * the ability waits on the stack until it is answered.
 */
export function executeEffect(ctx: Context, ability: AbilityTask, effect: Effect): void {
  const { state } = ctx;
  const player = getPlayer(state, ability.player);

  switch (effect.kind) {
    case 'draw':
      return drawCards(ctx, player.id, effect.count);
    case 'gainRingsNextTurn':
      player.pendingRings += effect.amount;
      return;
    case 'discardFromField':
      return selectCards(ctx, ability, effect.cards).forEach((id) => leaveField(ctx, id, 'discard'));
    case 'returnToHand':
      return selectCards(ctx, ability, effect.cards).forEach((id) => returnToHand(ctx, id));
    case 'tap':
      return selectCards(ctx, ability, effect.cards).forEach((id) => setTapped(ctx, id, true));
    case 'untap':
      return selectCards(ctx, ability, effect.cards).forEach((id) => setTapped(ctx, id, false));
    case 'preventNextUntap':
      return selectCards(ctx, ability, effect.cards).forEach((id) => {
        const status = fieldStatus(state, id);
        if (status) status.staysTapped = true;
      });
    case 'addSpeed':
      return selectCards(ctx, ability, effect.cards).forEach((id) =>
        changeSpeed(ctx, id, (status) => (status[effect.until ? 'lastingSpeedBonus' : 'speedBonus'] += effect.amount)),
      );
    case 'copySpeed': {
      const [target] = selectCards(ctx, ability, 'targets');
      if (!ability.source || !target) return;
      const speed = heroSpeed(state, target);
      return changeSpeed(ctx, ability.source, (status) => Object.assign(status, { copiedSpeed: speed, speedBonus: 0, lastingSpeedBonus: 0 }));
    }
    case 'addAttack':
      return withSource(ctx, ability, (status) => (status.extraAttacks += 1));
    case 'addHit':
      return withSource(ctx, ability, (status) => (status.extraHits += 1));
    case 'makeNextAttackUnblockable':
      if (effect.scope === 'player') player.nextAttackUnblockable = true;
      else withSource(ctx, ability, (status) => (status.nextAttackUnblockable = true));
      return;
    case 'improveNextTurnDraw':
      player.improvedDraws += 1;
      return;
    case 'reduceCosts': {
      const { match, amount, minimum } = effect;
      player.costReductions.push({ match, amount, minimum });
      return;
    }
    case 'shuffleHandIntoDeck':
      player.deck.push(...player.hand.splice(0));
      return shuffleDeck(ctx, player.id);
    case 'moveEquipment':
      return moveEquipment(ctx, ability);
    case 'chooseDiscardFromHand':
      state.decision = {
        kind: 'choice',
        purpose: 'discardFromHand',
        player: player.id,
        label: ability.label,
        prompt: 'Choose a card from your hand to discard',
        options: [...player.hand],
        shown: [],
        min: 1,
        max: 1,
      };
      return;
    case 'searchDeck': {
      // Sorted by name so that the options say nothing about the order of the deck.
      const options = player.deck
        .filter((id) => matchesCard(defOf(state, id), effect.match))
        .sort((a, b) => defOf(state, a).name.localeCompare(defOf(state, b).name) || a.localeCompare(b));
      state.decision = {
        kind: 'choice',
        purpose: 'search',
        player: player.id,
        label: ability.label,
        prompt: effect.prompt,
        options,
        shown: options,
        min: 0,
        max: 1,
      };
      return;
    }
    case 'takeFromTop': {
      const shown = player.deck.slice(0, effect.count);
      if (shown.length === 0) return;
      state.decision = {
        kind: 'choice',
        purpose: 'takeFromTop',
        player: player.id,
        label: ability.label,
        prompt: effect.prompt,
        options: shown.filter((id) => matchesCard(defOf(state, id), effect.match)),
        shown,
        min: 0,
        max: 1,
      };
      return;
    }
    case 'playTargetMoveForFree': {
      const move = ability.targets[0]?.[0];
      if (move) playMoveForFree(ctx, player.id, move);
      return;
    }
    case 'resolveTargetEmerald': {
      const emerald = ability.targets[0]?.[0] as EmeraldColor | undefined;
      if (emerald) startEmerald(ctx, player.id, emerald);
      return;
    }
  }
}

/** Queues an emerald's ability. Its targets are asked for when the task is processed. */
export function startEmerald(ctx: Context, player: PlayerId, emerald: EmeraldColor): void {
  const { name, targets = [], effects } = EMERALDS[emerald];
  ctx.events.push({ type: 'emeraldResolved', player, emerald });
  ctx.state.stack.push({ kind: 'ability', player, source: null, label: name, optional: true, specs: targets, targets: [], effects });
}

/** The move stays in the discard pile while it resolves, which is where it would return to. */
function playMoveForFree(ctx: Context, player: PlayerId, cardId: CardId): void {
  const card = getCard(ctx.state, cardId);
  const { name, play } = cardDef(card.def);
  if (!play) return;
  ctx.events.push({ type: 'cardPlayed', player, card: cardRef(card), targets: [], ringsPaid: 0, discount: null, free: true });
  ctx.state.stack.push({
    kind: 'ability',
    player,
    source: cardId,
    label: name,
    optional: false,
    specs: play.targets ?? [],
    targets: [],
    effects: play.effects,
  });
}

function selectCards(ctx: Context, ability: AbilityTask, selector: Selector): CardId[] {
  const { state } = ctx;
  switch (selector) {
    case 'source':
      return ability.source ? [ability.source] : [];
    case 'host': {
      const host = ability.source && fieldStatus(state, ability.source)?.host;
      return host ? [host] : [];
    }
    case 'targets':
      // A target can disappear while an ability waits, if its owner concedes.
      return (ability.targets[0] ?? []).filter((id) => state.cards[id]);
    default:
      return allFieldCards(state).filter((id) => matchesFieldFilter(state, id, selector.all, ability));
  }
}

function withSource(ctx: Context, ability: AbilityTask, change: (status: FieldStatus) => void): void {
  const status = ability.source && fieldStatus(ctx.state, ability.source);
  if (status) change(status);
}

function returnToHand(ctx: Context, id: CardId): void {
  if (fieldStatus(ctx.state, id)) leaveField(ctx, id, 'hand');
  else returnFromDiscard(ctx, id);
}

/** Taps or untaps a card. A card that must stay tapped uses that up instead of untapping. */
export function setTapped(ctx: Context, id: CardId, tapped: boolean): void {
  const card = getCard(ctx.state, id);
  if (!card.status || card.status.tapped === tapped) return;
  if (!tapped && card.status.staysTapped) {
    card.status.staysTapped = false;
    ctx.events.push({ type: 'untapPrevented', card: cardRef(card) });
    return;
  }
  card.status.tapped = tapped;
  ctx.events.push({ type: tapped ? 'cardTapped' : 'cardUntapped', card: cardRef(card) });
}

function changeSpeed(ctx: Context, id: CardId, change: (status: FieldStatus) => void): void {
  const card = getCard(ctx.state, id);
  if (!card.status) return;
  change(card.status);
  ctx.events.push({ type: 'speedChanged', card: cardRef(card), speed: heroSpeed(ctx.state, id) });
}

function moveEquipment(ctx: Context, ability: AbilityTask): void {
  const [equipmentId, hostId] = ability.targets.map(([id]) => id);
  if (!equipmentId || !hostId) return;
  const equipment = getCard(ctx.state, equipmentId);
  if (!equipment.status) return;
  equipment.status.host = hostId;
  ctx.events.push({ type: 'equipmentMoved', card: cardRef(equipment), host: cardRef(getCard(ctx.state, hostId)) });
}
