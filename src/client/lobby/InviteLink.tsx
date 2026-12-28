import { useRef, useState } from 'react';
import { roomUrl } from '../connection/gameClient';

export function InviteLink({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(roomUrl(code));
      setCopied(true);
    } catch {
      // The clipboard is only available on secure pages; leave the link ready to be copied by hand.
      input.current?.select();
    }
  };

  return (
    <div className="invite">
      <p>
        Room code <strong className="invite__code">{code}</strong>
      </p>
      <div className="invite__link">
        <input ref={input} readOnly value={roomUrl(code)} aria-label="Invitation link" onFocus={(event) => event.target.select()} />
        <button type="button" className="button" onClick={() => void copy()}>
          {copied ? 'Copied' : 'Copy link'}
        </button>
      </div>
    </div>
  );
}
