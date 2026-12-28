import { useState } from 'react';
import type { ActionOption, CardRef, Command, GameView, PlayOption, TargetStep } from '../../engine';

/** Something the player is being asked to pick, on the table or in a dialog. */
export interface Selection {
  title: string;
  prompt: string;
  options: string[];
  /** Cards to display when the options are not visible on the table. */
  shown: CardRef[];
  /** Whether the options are cards the player can click on the table. */
  onTable: boolean;
  min: number;
  max: number;
  picked: string[];
  toggle: (id: string) => void;
  confirm: () => void;
  /** Goes on without picking anything, when that is allowed. */
  skip: { label: string; run: () => void } | null;
  /** Backs out of what the player started. Decisions asked by the game cannot be cancelled. */
  cancel: (() => void) | null;
}

export interface Payment {
  option: PlayOption;
  targets: string[][];
  usesAbility: boolean;
}

type Intent = { kind: 'play'; option: PlayOption } | { kind: 'action'; option: ActionOption };

type Stage = { kind: 'targeting'; intent: Intent; step: TargetStep; chosen: string[][] } | { kind: 'payment'; payment: Payment };

/**
 * Collects what a command needs (targets, then payment) before sending it. Progress belongs to
 * the view it was started from: when the game changes, its options may no longer be valid.
 */
export function useInteraction(view: GameView, send: (command: Command) => void) {
  const [started, setStarted] = useState<{ view: GameView; stage: Stage } | null>(null);
  const [picks, setPicks] = useState<{ step: unknown; ids: string[] }>({ step: null, ids: [] });
  const stage = started?.view === view ? started.stage : null;

  const enter = (next: Stage) => setStarted({ view, stage: next });
  const cancel = () => setStarted(null);

  const proceed = (intent: Intent, targets: string[][], usesAbility = true) => {
    if (intent.kind === 'play') {
      enter({ kind: 'payment', payment: { option: intent.option, targets, usesAbility } });
      return;
    }
    cancel();
    send({ type: 'useAction', card: intent.option.card, action: intent.option.action, targets });
  };

  const start = (intent: Intent) => {
    const step = intent.option.targets;
    if (step) enter({ kind: 'targeting', intent, step, chosen: [] });
    else proceed(intent, []);
  };

  const buildSelection = (): Selection | null => {
    const request = stage?.kind === 'targeting' ? targetingRequest(stage) : decisionRequest();
    if (!request) return null;
    const { step, max, options, submit } = request;
    const picked = picks.step === step ? picks.ids : [];
    return {
      ...request,
      onTable: isOnTable(view, options),
      picked,
      toggle: (id) => {
        if (!options.includes(id)) return;
        if (max === 1) return submit([id]);
        const ids = picked.includes(id) ? picked.filter((other) => other !== id) : [...picked, id].slice(-max);
        setPicks({ step, ids });
      },
      confirm: () => submit(picked),
    };
  };

  const targetingRequest = ({ intent, step, chosen }: Extract<Stage, { kind: 'targeting' }>) => ({
    step,
    title: 'Choose a target',
    ...step,
    shown: discardedCards(view, step.options),
    submit: (ids: string[]) => {
      const targets = [...chosen, ids];
      const next = step.next?.[ids[0] ?? ''];
      if (next) enter({ kind: 'targeting', intent, step: next, chosen: targets });
      else proceed(intent, targets);
    },
    skip:
      intent.kind === 'play' && intent.option.optionalAbility
        ? { label: 'Play without its ability', run: () => proceed(intent, [], false) }
        : null,
    cancel,
  });

  const decisionRequest = () => {
    const { decision } = view;
    if (decision?.kind !== 'choice' || decision.player !== view.viewer || !decision.choice) return null;
    const submit = (chosen: string[]) => send({ type: 'choose', chosen });
    return {
      step: decision,
      title: decision.label,
      ...decision.choice,
      submit,
      skip:
        decision.choice.min === 0
          ? { label: decision.purpose === 'target' ? 'Cancel the effect' : 'Take nothing', run: () => submit([]) }
          : null,
      cancel: null,
    };
  };

  return {
    selection: buildSelection(),
    payment: stage?.kind === 'payment' ? stage.payment : null,
    startPlay: (option: PlayOption) => start({ kind: 'play', option }),
    startAction: (option: ActionOption) => start({ kind: 'action', option }),
    confirmPayment: (command: Command) => {
      cancel();
      send(command);
    },
    cancel: stage ? cancel : null,
  };
}

function isOnTable(view: GameView, options: string[]): boolean {
  const visible = new Set([...view.hand, ...Object.values(view.players).flatMap(({ field }) => field)].map(({ id }) => id));
  return options.length > 0 && options.every((id) => visible.has(id));
}

function discardedCards(view: GameView, ids: string[]): CardRef[] {
  return Object.values(view.players)
    .flatMap(({ discard }) => discard)
    .filter(({ id }) => ids.includes(id));
}
