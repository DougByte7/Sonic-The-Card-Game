import type { ReactNode } from 'react';
import type { Command, DecisionView, GameView } from '../../engine';
import { listNames, plural, type Names } from './names';
import { useTable } from './TableContext';

interface StatusBannerProps {
  send: (command: Command) => void;
  /** Set when the player hid the dialog of a decision (or of the result) to look at the table. */
  onShowDialog: (() => void) | null;
}

/** Says whose turn it is and what the game is waiting for, with the actions that answer it. */
export function StatusBanner({ send, onShowDialog }: StatusBannerProps) {
  const { view, names, selection } = useTable();
  const { title, detail, isYours } = describeStatus(view, names);

  if (selection?.onTable) {
    return (
      <Banner title={selection.title} detail={selection.prompt} isYours>
        {selection.max > 1 && (
          <button type="button" className="button button--primary" disabled={selection.picked.length < Math.max(1, selection.min)} onClick={selection.confirm}>
            Confirm {selection.picked.length}/{selection.max}
          </button>
        )}
        {selection.skip && (
          <button type="button" className="button" onClick={selection.skip.run}>
            {selection.skip.label}
          </button>
        )}
        {selection.cancel && (
          <button type="button" className="button" onClick={selection.cancel}>
            Cancel
          </button>
        )}
      </Banner>
    );
  }

  return (
    <Banner title={title} detail={detail} isYours={isYours}>
      {onShowDialog && (
        <button type="button" className="button button--primary" onClick={onShowDialog}>
          {view.phase === 'finished' ? 'Show result' : 'Decide'}
        </button>
      )}
      {view.phase === 'mulligan' && isYours && (
        <>
          <button type="button" className="button button--primary" onClick={() => send({ type: 'keepHand' })}>
            Keep hand
          </button>
          {view.nextMulligan > 0 && (
            <button type="button" className="button" onClick={() => send({ type: 'mulligan' })}>
              Mulligan (draw {view.nextMulligan})
            </button>
          )}
        </>
      )}
      {view.phase === 'playing' && !view.options.endTurn.blocked && (
        <button type="button" className="button button--primary" onClick={() => send({ type: 'endTurn' })}>
          End turn
        </button>
      )}
    </Banner>
  );
}

function Banner({ title, detail, isYours, children }: { title: string; detail: string; isYours: boolean; children: ReactNode }) {
  return (
    <div className="banner" data-yours={isYours || undefined}>
      <div className="banner__text" role="status">
        <strong>{title}</strong>
        <span>{detail}</span>
      </div>
      <div className="banner__actions">{children}</div>
    </div>
  );
}

function describeStatus(view: GameView, names: Names): { title: string; detail: string; isYours: boolean } {
  const { viewer, players, turn, decision, winner } = view;
  if (view.phase === 'finished') {
    return { title: 'Game over', detail: winner ? `${names.does(winner, 'win')} the game.` : '', isYours: false };
  }
  if (view.phase === 'mulligan') {
    if (!players[viewer]?.handKept && !players[viewer]?.eliminated) {
      return {
        title: 'Your opening hand',
        detail: view.nextMulligan > 0 ? 'Keep it, or shuffle it back and draw a new one.' : 'There are no mulligans left.',
        isYours: true,
      };
    }
    const undecided = Object.values(players).filter((player) => !player.handKept && !player.eliminated);
    return { title: 'Opening hands', detail: `Waiting for ${listNames(undecided.map(({ id }) => names.object(id)))}.`, isYours: false };
  }

  const title = turn.player === viewer ? 'Your turn' : `${names.possessive(turn.player)} turn`;
  if (decision) {
    const isYours = decision.player === viewer;
    const task = describeDecision(decision, names);
    return { title, detail: isYours ? `The game waits for you to ${task}.` : `Waiting for ${names.object(decision.player)} to ${task}.`, isYours };
  }
  if (turn.player === viewer) {
    return { title, detail: `Play cards, use abilities, tap heroes for rings or attack. You have ${plural(players[viewer]?.rings ?? 0, 'ring')}.`, isYours: true };
  }
  const watching = players[viewer]?.eliminated ? 'You are eliminated and watching. ' : '';
  return { title, detail: `${watching}Waiting for ${names.object(turn.player)} to act.`, isYours: false };
}

function describeDecision(decision: DecisionView, names: Names): string {
  switch (decision.kind) {
    case 'defense':
      return `defend against ${names.possessive(decision.attacker.owner)} attack`;
    case 'emerald':
      return 'decide on the revealed emerald';
    case 'choice':
      return `make a choice for ${decision.label}`;
  }
}
