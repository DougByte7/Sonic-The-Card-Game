import { useEffect, useRef } from 'react';
import type { GameLog } from '../connection/gameClient';
import { describeEvent } from './describeEvent';
import { useTable } from './TableContext';

export function EventLog({ log }: { log: GameLog }) {
  const { names } = useTable();
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [log]);

  return (
    <section className="log" aria-label="Event log">
      <h2>Log</h2>
      <ol ref={list} role="log" tabIndex={0}>
        {log.events.map((event, index) => {
          const text = describeEvent(event, names);
          return (
            text && (
              <li key={index} data-heading={event.type === 'turnStarted' || undefined}>
                {text}
              </li>
            )
          );
        })}
      </ol>
    </section>
  );
}
