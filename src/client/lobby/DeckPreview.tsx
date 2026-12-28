import { cardDef, deckList, type DeckId } from '../../engine';
import { CardFace } from '../cards/CardFace';
import { COLOR_NAMES, shortName } from '../cards/cardText';
import { Dialog } from '../ui/Dialog';

function uniqueCards(deck: DeckId) {
  return [...new Set(deckList(deck))];
}

export function deckHeroes(deck: DeckId): string[] {
  return uniqueCards(deck)
    .filter((id) => cardDef(id).type === 'hero')
    .map(shortName);
}

export function DeckPreview({ deck, onClose }: { deck: DeckId; onClose: () => void }) {
  const cards = deckList(deck);
  return (
    <Dialog
      title={`${COLOR_NAMES[deck]} deck, ${cards.length} cards`}
      size="wide"
      onClose={onClose}
      footer={
        <button type="button" className="button button--primary" onClick={onClose}>
          Close
        </button>
      }
    >
      <ul className="card-grid">
        {uniqueCards(deck).map((id) => (
          <li key={id}>
            <div className="card-frame">
              <CardFace id={id} />
            </div>
            <span>× {cards.filter((card) => card === id).length}</span>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
