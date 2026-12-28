import { describe, expect, it } from 'vitest';
import { LeanTool, leanEntries } from '../../../../npx/src/mcp/families';
import { Policy, PRESETS, answerOf } from '../ai/permission-policy';
import { ActionClass, FEEGA_TOOLS, classOf, type ToolFacts } from './action-class';
import { Risk, ruleReviewer } from './auto-reviewer';
import { decide } from './decide';
import { Mode, allMode } from './policy-table';
import { TaintSource, taintOf } from './taint';

const leanCall = (tool: LeanTool, input?: Record<string, unknown>): ToolFacts => ({ kind: 'other', title: `feega: ${tool}`, ...(input && { input }) });

const MIXED_OPTIONS = [
  { id: 'always', name: 'Always allow', allows: true, always: true },
  { id: 'once', name: 'Allow once', allows: true },
  { id: 'deny', name: 'Reject', allows: false }
];

const ALWAYS_ONLY = [
  { id: 'always', name: 'Always allow', allows: true, always: true },
  { id: 'deny', name: 'Reject', allows: false }
];

const GUARDED_ACTIONS = [
  'session.share',
  'session.snapshot',
  'session.stop',
  'review.resolve',
  'deploy.set',
  'variant.discard',
  'view.delete',
  'view.card_delete',
  'boards.remove',
  'routines.remove',
  'session.discard',
  'edit.discard_worktree',
  'memory.forget',
  'edit.open_pr',
  'telegram.send',
  'app_tools.run',
  'delegate',
  'team.message',
  'swarm.start',
  'worktree'
];

const HARMLESS_LANES = new Set([LeanTool.Help, LeanTool.Ui, LeanTool.Read, LeanTool.Write, LeanTool.Remember]);

describe('lean MCP tool permissions', () => {
  it.each(Object.values(LeanTool))('registers %s in FEEGA_TOOLS', (tool) => {
    expect(FEEGA_TOOLS[tool]).toBeDefined();
    expect(FEEGA_TOOLS[tool].says).toBeTruthy();
  });

  it('keeps publish, deploy, delete, push, send, delegate and spend out of harmless tools', () => {
    const entries = leanEntries();
    const leaked = GUARDED_ACTIONS.filter((key) => {
      const entry = entries.find((each) => each.key === key);

      return !entry || HARMLESS_LANES.has(entry.lean);
    });

    expect(leaked).toEqual([]);
  });

  it.each([
    [LeanTool.Help, { target: 'boards.add' }, ActionClass.Show],
    [LeanTool.Ui, { action: 'point', args: { route: '/' } }, ActionClass.Show],
    [LeanTool.Read, { action: 'context.where' }, ActionClass.Show],
    [LeanTool.Read, { action: 'git.status' }, ActionClass.Read],
    [LeanTool.Read, { action: 'penpot.file' }, ActionClass.Network],
    [LeanTool.Read, { action: 'app_tools.find', args: { query: 'ga' } }, ActionClass.Network],
    [LeanTool.Write, { action: 'boards.add', args: { board: 'b' } }, ActionClass.Edit],
    [LeanTool.Write, { action: 'git.update' }, ActionClass.Run],
    [LeanTool.Write, undefined, ActionClass.Run],
    [LeanTool.Remember, { action: 'memory.remember', args: { text: 'x' } }, ActionClass.Memory],
    [LeanTool.Helpers, { action: 'delegate', args: { task: 'x' } }, ActionClass.Run],
    [LeanTool.Delete, { action: 'view.delete', args: { id: 'v' } }, ActionClass.Run],
    [LeanTool.Delete, { action: 'memory.forget', args: { match: 'x' } }, ActionClass.Memory],
    [LeanTool.Outward, { action: 'telegram.send', args: { text: 'hi' } }, ActionClass.Send],
    [LeanTool.Outward, { action: 'edit.open_pr' }, ActionClass.Send],
    [LeanTool.Outward, { action: 'deploy.set', args: { script: 'echo' } }, ActionClass.Send],
    [LeanTool.Outward, { action: 'session.share' }, ActionClass.Send],
    [LeanTool.Outward, { action: 'app_tools.run', args: { tool: 'slack', arguments: {} } }, ActionClass.Send]
  ])('classifies %s with %j as %s', (tool, input, expected) => {
    expect(classOf(leanCall(tool, input))).toBe(expected);
  });

  it('takes the strictest class for a multi-step call', () => {
    expect(classOf(leanCall(LeanTool.Read, { steps: [{ action: 'context.where' }, { action: 'penpot.file' }] }))).toBe(ActionClass.Network);
    expect(classOf(leanCall(LeanTool.Write, { steps: [{ action: 'boards.add' }, { action: 'git.update' }] }))).toBe(ActionClass.Run);
    expect(classOf(leanCall(LeanTool.Read, { steps: [{ action: 'context.where' }, { action: 'telegram.send' }] }))).toBe(ActionClass.Send);
    expect(classOf(leanCall(LeanTool.Write, { steps: [{ action: 'boards.add' }, { action: 'feega_proposal_approve' }] }))).toBe(ActionClass.Approve);
  });

  it('blocks a multi-step call when any step hits a blocked class in custom rules', () => {
    const rules = { table: { ...allMode(Mode.Allow), [ActionClass.Network]: Mode.Block } };
    const call = leanCall(LeanTool.Read, { steps: [{ action: 'context.where' }, { action: 'penpot.file' }] });

    expect(decide(rules, call).mode).toBe(Mode.Block);
  });

  it('prefers allow_once over allow_always and refuses auto allow_always on multi-action tools', () => {
    const read = leanCall(LeanTool.Read, { action: 'git.status' });
    const write = leanCall(LeanTool.Write, { action: 'boards.add' });

    expect(answerOf(Policy.Auto, read, MIXED_OPTIONS)).toEqual({ mode: Mode.Allow, optionId: 'once' });
    expect(answerOf(Policy.Edits, write, MIXED_OPTIONS)).toEqual({ mode: Mode.Allow, optionId: 'once' });
    expect(answerOf(Policy.Auto, write, ALWAYS_ONLY).mode).toBe(Mode.Ask);
    expect(answerOf(Policy.Auto, leanCall(LeanTool.Outward, { action: 'deploy.set' }), ALWAYS_ONLY).mode).toBe(Mode.Ask);
  });

  it('flags dangerous lean calls in the auto-reviewer and takes the highest risk in multi-step calls', async () => {
    const review = async (tool: LeanTool, input: Record<string, unknown>) => {
      const call = leanCall(tool, input);

      return ruleReviewer({ ...call, actionClass: classOf(call) });
    };

    expect((await review(LeanTool.Outward, { action: 'deploy.set' })).risk).toBe(Risk.High);
    expect((await review(LeanTool.Outward, { action: 'edit.open_pr' })).risk).toBe(Risk.Medium);
    expect((await review(LeanTool.Outward, { action: 'session.share' })).risk).toBe(Risk.Medium);
    expect((await review(LeanTool.Outward, { action: 'telegram.send' })).risk).toBe(Risk.Medium);
    expect((await review(LeanTool.Delete, { action: 'view.delete' })).risk).toBe(Risk.Medium);
    expect((await review(LeanTool.Helpers, { action: 'delegate' })).risk).toBe(Risk.Medium);
    expect((await review(LeanTool.Outward, { steps: [{ action: 'session.stop' }, { action: 'deploy.set' }] })).risk).toBe(Risk.High);
  });

  it('taints a run when penpot is called through feega_read and asks before outward send in Auto', () => {
    const read = leanCall(LeanTool.Read, { steps: [{ action: 'context.where' }, { action: 'penpot.file' }] });
    const source = taintOf(read);

    expect(source).toBe(TaintSource.Design);
    expect(answerOf(Policy.Auto, leanCall(LeanTool.Outward, { action: 'telegram.send' }), MIXED_OPTIONS, [source!]).mode).toBe(Mode.Ask);
  });

  it('confines setup mode to flows, boards, views and local reads even through lean tools', () => {
    const setup = (call: ToolFacts) => answerOf({ table: PRESETS[Policy.Auto], confined: true }, call, MIXED_OPTIONS).mode;

    expect(setup(leanCall(LeanTool.Help, { target: 'boards' }))).toBe(Mode.Allow);
    expect(setup(leanCall(LeanTool.Ui, { action: 'point' }))).toBe(Mode.Allow);
    expect(setup(leanCall(LeanTool.Read, { action: 'git.status' }))).toBe(Mode.Allow);
    expect(setup(leanCall(LeanTool.Write, { action: 'boards.add' }))).toBe(Mode.Allow);
    expect(setup(leanCall(LeanTool.Write, { action: 'flow_save' }))).toBe(Mode.Allow);
    expect(setup(leanCall(LeanTool.Write, { action: 'variant.apply' }))).toBe(Mode.Block);
    expect(setup(leanCall(LeanTool.Write, { steps: [{ action: 'boards.add' }, { action: 'variant.apply' }] }))).toBe(Mode.Block);
    expect(setup(leanCall(LeanTool.Delete, { action: 'boards.remove' }))).toBe(Mode.Block);
    expect(setup(leanCall(LeanTool.Helpers, { action: 'delegate' }))).toBe(Mode.Block);
    expect(setup(leanCall(LeanTool.Outward, { action: 'edit.open_pr' }))).toBe(Mode.Block);
  });
});
