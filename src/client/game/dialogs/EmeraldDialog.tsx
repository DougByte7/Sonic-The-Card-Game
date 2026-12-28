import { EMERALDS, type Command, type DecisionView } from '../../../engine';
import { Dialog } from '../../ui/Dialog';
import { Emerald } from '../../ui/Emerald';

interface EmeraldDialogProps {
  decision: Extract<DecisionView, { kind: 'emerald' }>;
  send: (command: Command) => void;
  onHide: () => void;
}

export function EmeraldDialog({ decision, send, onHide }: EmeraldDialogProps) {
  const { name, text } = EMERALDS[decision.emerald];
  const answer = (resolve: boolean) => send({ type: 'answerEmerald', resolve });
  return (
    <Dialog
      title={`You revealed the ${name}`}
      footer={
        <>
          {decision.canResolve && (
            <button type="button" className="button button--primary" onClick={() => answer(true)}>
              Resolve it
            </button>
          )}
          <button type="button" className={`button ${decision.canResolve ? '' : 'button--primary'}`} onClick={() => answer(false)}>
            {decision.canResolve ? 'Do not resolve' : 'Continue'}
          </button>
          <button type="button" className="button button--quiet" onClick={onHide}>
            Look at the table
          </button>
        </>
      }
    >
      <div className="emerald-reveal">
        <Emerald color={decision.emerald} size="large" />
        <div>
          <p>{text}</p>
          {!decision.canResolve && <p className="hint">There is nothing it can be used on right now.</p>}
        </div>
      </div>
    </Dialog>
  );
}
