import { expect, it } from 'vitest';
import { ToolStatus, type ToolView } from '../host/ai/agent-session';
import { ItemKind, type Item } from '../host/ai/transcript';
import { activityOf } from './chat-activity';

const user: Item = { kind: ItemKind.User, text: 'go', context: null };
const running = (tool: Partial<ToolView>): Item[] => [user, { kind: ItemKind.Tool, tool: { id: 't', title: '', kind: 'execute', status: ToolStatus.Running, diffs: [], ...tool } }];

it('says what a command does in the words of the agent, or names the command', () => {
  expect(activityOf(running({ command: 'npx vitest run', input: { description: 'Running the chat tests' } }))).toBe('Running the chat tests…');
  expect(activityOf(running({ command: 'cd /tmp/site && CI=1 npm run build | tail -3' }))).toBe('Running npm run build…');
  expect(activityOf(running({ title: '`/usr/bin/git status`' }))).toBe('Running git status…');
  expect(activityOf(running({ command: 'cd /tmp' }))).toBe('Running cd tmp…');
});

it('says which step of the plan is under way between two tools', () => {
  const plan: Item = { kind: ItemKind.Plan, entries: [{ content: 'Read the page', status: 'completed' }, { content: 'Fix the menu', status: 'in_progress' }] };

  expect(activityOf([user, plan])).toBe('Fix the menu…');
});
