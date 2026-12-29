import { EMERALDS, type CardRef, type EmeraldColor } from '../../../engine';
import { CardFace } from '../../cards/CardFace';
import { cardName } from '../../cards/cardText';
import { Dialog } from '../../ui/Dialog';
import { Emerald } from '../../ui/Emerald';
import type { Selection } from '../useInteraction';

/** Picks among cards that are not on the table (from a deck or discard pile), or among emeralds. */
export function PickerDialog({ selection, onHide }: { selection: Selection; onHide: (() => void) | null }) {
  const { title, prompt, options, shown, min, max, picked, skip, cancel } = selection;
  const picksSeveral = max > 1;
  const emeralds = options.filter((option): option is EmeraldColor => option in EMERALDS);

  return (
    <Dialog
      title={title}
      size="wide"
      onClose={cancel ?? undefined}
      footer={
        <>
          {picksSeveral && (
            <button type="button" className="button button--primary" disabled={picked.length < Math.max(1, min)} onClick={selection.confirm}>
              Confirm {picked.length}/{max}
            </button>
          )}
          {skip && (
            <button type="button" className="button" onClick={skip.run}>
              {skip.label}
            </button>
          )}
          {cancel && (
            <button type="button" className="button" onClick={cancel}>
              Cancel
            </button>
          )}
          {onHide && (
            <button type="button" className="button button--quiet" onClick={onHide}>
              Look at the table
            </button>
          )}
        </>
      }
    >
      <p>{prompt}</p>
      {options.length === 0 && <p className="hint">There is nothing here you can take.</p>}
      <ul className="card-grid">
        {(picksSeveral ? shown.map((card) => ({ card, copies: 1 })) : groupCopies(shown)).map(({ card, copies }) => {
          const isOption = options.includes(card.id);
          const isPicked = picked.includes(card.id);
          return (
            <li key={card.id}>
              <button
                type="button"
                className="card-frame card-frame--button"
                disabled={!isOption}
                aria-label={`${cardName(card.def)}${picksSeveral ? ` #${card.copy}` : ''}${isOption ? '' : ', cannot be chosen'}`}
                aria-pressed={picksSeveral ? isPicked : undefined}
                onClick={() => selection.toggle(card.id)}
              >
                <CardFace id={card.def} copy={picksSeveral ? card.copy : undefined} />
              </button>
              {isPicked && <span>✓ Chosen</span>}
              {copies > 1 && <span>× {copies}</span>}
            </li>
          );
        })}
        {emeralds.map((color) => (
          <li key={color}>
            <button type="button" className="emerald-choice" onClick={() => selection.toggle(color)}>
              <Emerald color={color} size="large" />
              <b>{EMERALDS[color].name}</b>
              <span>{EMERALDS[color].text}</span>
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

/** Copies of a card are interchangeable when picking one, so each card is shown once with its number of copies. */
function groupCopies(cards: readonly CardRef[]): { card: CardRef; copies: number }[] {
  return cards
    .filter((card, index) => cards.findIndex(({ def }) => def === card.def) === index)
    .map((card) => ({ card, copies: cards.filter(({ def }) => def === card.def).length }));
}
