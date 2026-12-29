import { cardRef } from './events';
import { executeEffect } from './effects';
import { eliminate } from './elimination';
import { getCard, getPlayer, legalTargets } from './queries';
import { RULES, type AbilityTask, type ChoiceDecision, type Task } from './state';
import { passTurn } from './turn';
import { discardFrom, remove, shuffleDeck, type Context } from './zones';

/** Processes queued work until the game has to wait for a player. */
export function run(ctx: Context): void {
  const { state } = ctx;
  while (state.phase === 'playing' && !state.decision) {
    const task = state.stack.at(-1);
    if (task) processTask(ctx, task);
    else if (getPlayer(state, state.turn.player).eliminated) passTurn(ctx);
    else return;
  }
}

function processTask(ctx: Context, task: Task): void {
  const { state } = ctx;
  switch (task.kind) {
    case 'ability':
      return processAbility(ctx, task);
    case 'hit':
      state.stack.pop();
      return takeHit(ctx, task.player);
    case 'discardPlayedCard':
      state.stack.pop();
      getPlayer(state, task.player).discard.push(task.card);
      return;
    case 'discardEmerald':
      state.stack.pop();
      getPlayer(state, task.player).emeraldDiscard.push(task.emerald);
      return;
  }
}

function processAbility(ctx: Context, task: AbilityTask): void {
  const { state } = ctx;
  const spec = task.specs[task.targets.length];
  if (spec) {
    const options = legalTargets(state, task, spec, task.targets);
    if (options.length === 0) {
      state.stack.pop();
      return;
    }
    state.decision = {
      kind: 'choice',
      purpose: 'target',
      player: task.player,
      label: task.label,
      prompt: spec.prompt,
      options,
      shown: spec.from === 'yourDiscard' ? options : [],
      min: task.optional ? 0 : 1,
      max: spec.max ?? 1,
    };
    return;
  }

  const [effect, ...remaining] = task.effects;
  if (remaining.length === 0) state.stack.pop();
  else task.effects = remaining;
  if (effect) executeEffect(ctx, task, effect);
}

function takeHit(ctx: Context, playerId: string): void {
  const player = getPlayer(ctx.state, playerId);
  player.damage += 1;
  ctx.events.push({ type: 'hitTaken', player: playerId, damage: player.damage });
  if (player.damage >= RULES.lethalDamage) return eliminate(ctx, playerId, 'damage');

  const emerald = player.emeralds.shift();
  if (!emerald) return;
  ctx.events.push({ type: 'emeraldRevealed', player: playerId, emerald });
  ctx.state.decision = { kind: 'emerald', player: playerId, emerald };
}

/** Applies a validated answer to a choice. */
export function answerChoice(ctx: Context, choice: ChoiceDecision, chosen: string[]): void {
  const { state, events } = ctx;
  const player = getPlayer(state, choice.player);
  const [first] = chosen;
  state.decision = null;

  switch (choice.purpose) {
    case 'target': {
      const task = state.stack.at(-1);
      if (task?.kind !== 'ability') throw new Error('A target choice needs its ability on top of the stack');
      if (first) {
        task.targets.push(chosen);
      } else {
        state.stack.pop();
        events.push({ type: 'abilityCancelled', player: player.id, label: task.label });
      }
      return;
    }
    case 'search':
    case 'takeFromTop': {
      const isSearch = choice.purpose === 'search';
      if (first) {
        remove(player.deck, first);
        player.hand.push(first);
      }
      const card = first ? cardRef(getCard(state, first)) : null;
      events.push({ type: 'cardTaken', player: player.id, from: isSearch ? 'search' : 'top', card });
      if (isSearch) return shuffleDeck(ctx, player.id);
      const rest = choice.shown.filter((id) => id !== first);
      rest.forEach((id) => remove(player.deck, id));
      player.deck.push(...rest);
      return;
    }
    case 'discardFromHand':
      if (first) discardFrom(ctx, 'hand', first);
      return;
    case 'improvedDraw':
      chosen.forEach((id) => discardFrom(ctx, 'deck', id));
      player.hand.push(...player.deck.splice(0, choice.shown.length - chosen.length));
      return;
  }
}
