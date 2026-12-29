import { cardActions, cardDef, EMERALDS, RULES, type Ability, type CardRef, type GameEvent, type PlayerId } from '../../engine';
import { copyName } from '../cards/cardText';
import { listNames, plural, type Names } from './names';

const cards = (refs: readonly CardRef[]) => listNames(refs.map(copyName));

/** What a player does to the chosen targets: " and return Shield #1 to your hand", " on Bob's Ray #2". */
function onTargets(player: PlayerId, targets: readonly CardRef[], ability: Ability | undefined, names: Names): string {
  const [first] = targets;
  if (!first) return '';
  const list = listNames(targets.map((card) => (card.owner === player ? '' : `${names.possessive(card.owner)} `) + copyName(card)));
  const effect = ability?.effects.find((candidate) => 'cards' in candidate && candidate.cards === 'targets');
  switch (effect?.kind) {
    case 'returnToHand':
      return ` and ${names.verb(player, 'return')} ${cards(targets)} to ${names.possessive(first.owner)} hand`;
    case 'discardFromField':
      return ` and ${names.verb(player, 'discard')} ${list}`;
    default:
      return ` on ${list}`;
  }
}

/** One line of the event log, or null for events that need no line of their own. */
export function describeEvent(event: GameEvent, names: Names): string | null {
  switch (event.type) {
    case 'gameStarted':
      return `The game begins. Turn order: ${listNames(event.order.map((id) => names.object(id)))}.`;
    case 'mulliganTaken':
      return `${names.does(event.player, 'mulligan')} into ${plural(event.cards, 'new card')}.`;
    case 'handKept':
      return `${names.does(event.player, 'keep')} the opening hand.`;
    case 'turnStarted':
      return `Turn ${event.turn}: ${names.subject(event.player)}`;
    case 'cardsDrawn':
      return `${names.does(event.player, 'draw')} ${event.cards ? cards(event.cards) : plural(event.count, 'card')}.`;
    case 'cardsRevealed':
      return `${names.does(event.player, 'reveal')} ${event.cards.length > 0 ? cards(event.cards) : 'no cards: the deck is empty'}.`;
    case 'cardTaken': {
      const card = event.card ? copyName(event.card) : 'nothing';
      return `${names.does(event.player, 'take')} ${card} from ${event.from === 'search' ? 'the deck' : 'the top of the deck'}.`;
    }
    case 'cardPlayed': {
      const target = onTargets(event.player, event.targets, cardDef(event.card.def).play, names);
      const discount = event.discount ? `, discarding ${copyName(event.discount)}` : '';
      const payment = event.free ? 'free' : `${plural(event.ringsPaid, 'ring')}${discount}`;
      return `${names.does(event.player, 'play')} ${copyName(event.card)}${target} (${payment}).`;
    }
    case 'actionUsed': {
      const action = cardActions(cardDef(event.card.def)).find(({ name }) => name === event.action);
      const target = onTargets(event.player, event.targets, action, names);
      const ability = event.action === 'Active' ? '' : `: ${event.action}`;
      return `${names.does(event.player, 'use')} ${copyName(event.card)}${ability}${target}.`;
    }
    case 'heroTappedForRings':
      return `${names.does(event.player, 'tap')} ${copyName(event.card)} for rings.`;
    case 'ringsGained':
      return `${names.does(event.player, 'gain')} ${plural(event.amount, 'ring')}.`;
    case 'cardDiscarded':
      return `${copyName(event.card)} is discarded from ${names.possessive(event.card.owner)} ${event.from}.`;
    case 'cardReturned':
      return `${copyName(event.card)} returns to ${names.possessive(event.card.owner)} hand.`;
    case 'cardTapped':
      return `${copyName(event.card)} (${names.object(event.card.owner)}) becomes tapped.`;
    case 'cardUntapped':
      return `${copyName(event.card)} (${names.object(event.card.owner)}) untaps.`;
    case 'untapPrevented':
      return `${copyName(event.card)} (${names.object(event.card.owner)}) stays tapped instead of untapping.`;
    case 'speedChanged':
      return `${copyName(event.card)} (${names.object(event.card.owner)}) now has ${event.speed} Speed.`;
    case 'equipmentMoved':
      return `${copyName(event.card)} (${names.object(event.card.owner)}) moves to ${copyName(event.host)}.`;
    case 'attackDeclared':
      return `${names.does(event.player, 'attack')} ${names.object(event.defender)} with ${copyName(event.attacker)} (${event.speed} Speed)${event.unblockable ? '. It cannot be blocked' : ''}.`;
    case 'attackNegated':
      return `${names.does(event.player, 'negate')} the attack with ${copyName(event.shield)}.`;
    case 'attackBlocked': {
      const blocker = copyName(event.blocker);
      if (event.outcome === 'ringsGained') return `${names.does(event.player, 'block')} with ${blocker}.`;
      const speeds = `${event.attackerSpeed} against ${event.blockerSpeed} Speed`;
      const loser = event.outcome === 'blockerDiscarded' ? event.blocker : event.attacker;
      return `${names.does(event.player, 'block')} with tapped ${blocker}: ${speeds}, so ${names.possessive(loser.owner)} ${copyName(loser)} loses.`;
    }
    case 'hitTaken':
      return `${names.does(event.player, 'take')} a hit: ${event.damage} of ${RULES.lethalDamage} damage.`;
    case 'emeraldRevealed':
      return `${names.does(event.player, 'reveal')} the ${EMERALDS[event.emerald].name}.`;
    case 'emeraldResolved':
      return `${names.does(event.player, 'resolve')} the ${EMERALDS[event.emerald].name}.`;
    case 'emeraldDeclined':
      return `${names.does(event.player, 'leave')} the ${EMERALDS[event.emerald].name} unresolved.`;
    case 'abilityCancelled':
      return `${names.does(event.player, 'choose')} no target for ${event.label}.`;
    case 'playerEliminated': {
      const reasons = { damage: `${RULES.lethalDamage} damage`, emptyDeck: 'no cards left to draw', conceded: 'conceded' };
      return `${names.does(event.player, 'are', 'is')} eliminated (${reasons[event.reason]}).`;
    }
    case 'gameWon':
      return `${names.does(event.player, 'win')} the game!`;
    case 'deckShuffled':
      return null;
  }
}
