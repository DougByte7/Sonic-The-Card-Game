import { useState } from 'react';
import type { CardId, CardRef, Command } from '../../../engine';
import { cardName, copyName } from '../../cards/cardText';
import { Dialog } from '../../ui/Dialog';
import { plural } from '../names';
import { useTable } from '../TableContext';
import type { Payment } from '../useInteraction';

interface PaymentDialogProps {
  payment: Payment;
  onConfirm: (command: Command) => void;
  onCancel: () => void;
}

/** Last step before playing a card: how it is paid for. Nothing is spent until it is confirmed. */
export function PaymentDialog({ payment, onConfirm, onCancel }: PaymentDialogProps) {
  const { view } = useTable();
  const { option, targets } = payment;
  const deckIsEmpty = view.players[view.viewer]?.deckCount === 0;
  const asksAboutAbility = option.optionalAbility?.available === true && !option.targets;

  const [discount, setDiscount] = useState<CardId | null>(null);
  const [discard, setDiscard] = useState<CardId[]>([]);
  const [usesAbility, setUsesAbility] = useState(asksAboutAbility ? !deckIsEmpty : payment.usesAbility);

  const inHand = (id: CardId): CardRef | undefined => view.hand.find((card) => card.id === id);
  const card = inHand(option.card);
  if (!card) return null;

  const rings = view.players[view.viewer]?.rings ?? 0;
  const discountValue = option.discounts.find((candidate) => candidate.card === discount)?.value ?? 0;
  const total = option.cost - discountValue;
  const missingDiscards = option.discardCost - discard.length;
  const problem =
    total > rings
      ? `You are ${plural(total - rings, 'ring')} short.${option.discounts.length > 0 ? ' Discard a hero to pay less.' : ''}`
      : missingDiscards > 0
        ? `Choose ${plural(missingDiscards, 'card')} to discard.`
        : null;

  const toggleDiscard = (id: CardId) =>
    setDiscard((chosen) => (chosen.includes(id) ? chosen.filter((other) => other !== id) : [...chosen, id].slice(-option.discardCost)));

  return (
    <Dialog
      title={`Play ${cardName(card.def)} #${card.copy}`}
      onClose={onCancel}
      footer={
        <>
          <button
            type="button"
            className="button button--primary"
            disabled={problem !== null}
            onClick={() => onConfirm({ type: 'playCard', card: option.card, targets, discount, discard, skipAbility: !usesAbility })}
          >
            Pay {plural(total, 'ring')}
          </button>
          <button type="button" className="button" onClick={onCancel}>
            Cancel
          </button>
          {problem && <p className="dialog__problem">{problem}</p>}
        </>
      }
    >
      <dl className="receipt">
        <div>
          <dt>Printed cost</dt>
          <dd>{option.printedCost}</dd>
        </div>
        {option.cost !== option.printedCost && (
          <div>
            <dt>Reduction from your heroes</dt>
            <dd>−{option.printedCost - option.cost}</dd>
          </div>
        )}
        {discountValue > 0 && (
          <div>
            <dt>Discarded hero</dt>
            <dd>−{discountValue}</dd>
          </div>
        )}
        <div className="receipt__total">
          <dt>You pay</dt>
          <dd>{plural(total, 'ring')}</dd>
        </div>
        <div>
          <dt>Rings left</dt>
          <dd>{total > rings ? `${rings}, not enough` : `${rings} → ${rings - total}`}</dd>
        </div>
      </dl>

      {option.discounts.length > 0 && (
        <fieldset>
          <legend>Discard a hero to pay less (optional)</legend>
          <label className="choice">
            <input type="radio" name="discount" checked={discount === null} onChange={() => setDiscount(null)} />
            No discount
          </label>
          {option.discounts.map(({ card: id, value }) => {
            const hero = inHand(id);
            return (
              hero && (
                <label key={id} className="choice">
                  <input type="radio" name="discount" checked={discount === id} onChange={() => setDiscount(id)} />
                  {copyName(hero)} <b>−{value}</b>
                </label>
              )
            );
          })}
        </fieldset>
      )}

      {option.discardCost > 0 && (
        <fieldset>
          <legend>Discard {plural(option.discardCost, 'card')} as an additional cost</legend>
          {option.discardable.map((id) => {
            const candidate = inHand(id);
            return (
              candidate && (
                <label key={id} className="choice">
                  <input type="checkbox" checked={discard.includes(id)} onChange={() => toggleDiscard(id)} />
                  {copyName(candidate)}
                </label>
              )
            );
          })}
        </fieldset>
      )}

      {asksAboutAbility && (
        <label className="choice">
          <input type="checkbox" checked={usesAbility} onChange={(event) => setUsesAbility(event.target.checked)} />
          <span>
            Use its ability. {option.optionalAbility?.text}
            {deckIsEmpty && ' Your deck is empty: drawing a card would eliminate you.'}
          </span>
        </label>
      )}
      {option.optionalAbility?.available === false && <p className="hint">Its ability has no legal target, so only the hero is played.</p>}
    </Dialog>
  );
}
