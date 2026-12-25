export const BLOCKERS_GLOBAL = 'feegaRestBlockers';

export enum Blocker {
  Working = 'working',
  Unsent = 'unsent',
  Pending = 'pending'
}

const WORKING = ['ai-cancel', 'ai-thinking', 'ai-chat-running', 'worktree-running'];
const QUEUED = ['ai-queued'];
const PENDING = ['publish-deploy-busy', 'sign-in-busy'];

const present = (doc: Document, testids: string[]) => testids.some((id) => doc.querySelector(`[data-testid="${id}"]`) !== null);

const typed = (doc: Document) => [...doc.querySelectorAll<HTMLTextAreaElement>('[data-testid="ai-input"], [data-testid="ai-queued-input"]')].some((field) => field.value.trim() !== '');

export const blockersOf = (doc: Document): Blocker[] => {
  const found: Blocker[] = [];
  present(doc, WORKING) && found.push(Blocker.Working);
  (typed(doc) || present(doc, QUEUED)) && found.push(Blocker.Unsent);
  (present(doc, PENDING) || doc.querySelector('[aria-busy="true"]') !== null) && found.push(Blocker.Pending);

  return found;
};
