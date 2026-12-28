import { createContext, useContext } from 'react';
import type { CardId, GameView, PlayerId } from '../../engine';
import type { Names } from './names';
import type { Selection } from './useInteraction';

/** What every part of the table needs to draw cards and react to them. */
export interface Table {
  view: GameView;
  names: Names;
  selection: Selection | null;
  inspected: CardId | null;
  onCardClick: (id: CardId) => void;
  onCardHover: (id: CardId | null) => void;
  onOpenDiscard: (player: PlayerId) => void;
  isConnected: (player: PlayerId) => boolean;
}

export const TableContext = createContext<Table | null>(null);

export function useTable(): Table {
  const table = useContext(TableContext);
  if (!table) throw new Error('useTable must be used inside a TableContext');
  return table;
}
