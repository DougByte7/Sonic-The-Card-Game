import { useEffect } from 'react';

const VISIBLE_MS = 5000;

/** A short message that disappears on its own, used for refused actions. */
export function Notice({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [onDismiss]);

  return (
    <div className="notice" role="alert">
      <span>{text}</span>
      <button type="button" className="button button--quiet" onClick={onDismiss}>
        Dismiss
      </button>
    </div>
  );
}
