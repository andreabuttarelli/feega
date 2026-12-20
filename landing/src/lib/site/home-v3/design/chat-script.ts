import { AiState } from '../../../../../../inspect/src/messages';
import { ToolStatus } from '../../../../../../inspect/src/host/ai/agent-session';
import { ItemKind, type Item } from '../../../../../../inspect/src/host/ai/transcript';

export const ASK = 'change the headline, make the button blue, and left align the hero';

type Step = { id: string; at: number; title: string; kind: string; done: number };

const STEPS: readonly Step[] = [
  { id: 'read', at: 0.05, title: 'Read Hero.svelte', kind: 'read', done: 0.09 },
  { id: 'heading', at: 0.1, title: 'Edit heading text', kind: 'edit', done: 0.3 },
  { id: 'button', at: 0.38, title: 'Edit button style', kind: 'edit', done: 0.62 },
  { id: 'layout', at: 0.7, title: 'Edit hero layout', kind: 'edit', done: 0.86 }
];

const ASK_AT = 0.01;
const REPLY_AT = 0.88;
const REPLY = 'Done. The headline, the button and the layout changed in every frame.';

const toolOf = (step: Step, p: number): Item => ({
  kind: ItemKind.Tool,
  tool: { id: step.id, title: step.title, kind: step.kind, status: p >= step.done ? ToolStatus.Done : ToolStatus.Running, diffs: [] }
});

export const itemsAt = (p: number): Item[] => [
  ...(p >= ASK_AT ? [{ kind: ItemKind.User, text: ASK, context: null } as Item] : []),
  ...STEPS.filter((step) => p >= step.at).map((step) => toolOf(step, p)),
  ...(p >= REPLY_AT ? [{ kind: ItemKind.Agent, text: REPLY } as Item] : [])
];

export const stateAt = (p: number): AiState => (p >= REPLY_AT ? AiState.Ready : AiState.Busy);

export const signatureAt = (p: number): string => `${itemsAt(p).length}:${STEPS.map((step) => (p >= step.done ? 1 : 0)).join('')}:${stateAt(p)}`;
