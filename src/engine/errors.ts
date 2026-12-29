/** Why something is not allowed. The message is meant to be read by the player. */
export interface RuleIssue {
  code: RuleIssueCode;
  message: string;
}

export type RuleIssueCode =
  | 'invalid-setup'
  | 'game-over'
  | 'eliminated'
  | 'not-mulligan'
  | 'hand-already-kept'
  | 'no-mulligans-left'
  | 'not-started'
  | 'not-your-turn'
  | 'waiting-for-decision'
  | 'no-such-decision'
  | 'unknown-card'
  | 'unknown-action'
  | 'not-enough-rings'
  | 'move-limit'
  | 'no-legal-target'
  | 'invalid-target'
  | 'invalid-discount'
  | 'invalid-discard'
  | 'already-used'
  | 'cannot-attack'
  | 'cannot-tap'
  | 'invalid-defense';

export function issue(code: RuleIssueCode, message: string): RuleIssue {
  return { code, message };
}

/** Thrown inside the engine to abort an illegal command; `applyCommand` turns it into a result. */
export class RuleError extends Error {
  readonly issue: RuleIssue;

  constructor(code: RuleIssueCode, message: string) {
    super(message);
    this.issue = issue(code, message);
  }
}

export function assertAllowed(problem: RuleIssue | null): void {
  if (problem) throw new RuleError(problem.code, problem.message);
}
