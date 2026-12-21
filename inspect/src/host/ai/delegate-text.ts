export enum Isolation {
  Worktree = 'worktree',
  Project = 'project'
}

export const DELEGATE_BRIEF = 'Another agent started you as a background task. Work on it alone and end with a short summary of what you did and found: your last message goes back to that agent.';

const REPLY_MAX_CHARS = 2000;

const WORKTREE_NOTE = 'It worked in its own worktree: the user reviews its changes before they reach the project.';

export type DelegateOutcome = { reply: string } | { error: string };

const capped = (text: string): string => (text.length > REPLY_MAX_CHARS ? `${text.slice(0, REPLY_MAX_CHARS).trimEnd()}…` : text);

export function resultText(outcome: DelegateOutcome, isolation: Isolation): string {
  if ('error' in outcome) {
    return `could not finish: ${outcome.error}`;
  }

  return isolation === Isolation.Worktree ? `${capped(outcome.reply)}\n\n${WORKTREE_NOTE}` : capped(outcome.reply);
}
