import { describe, expect, it } from 'vitest';
import { ActionClass } from './action-class';
import { Risk, reviewed, ruleReviewer } from './auto-reviewer';
import { Mode } from './policy-table';

const run = (command: string) => ({ kind: 'execute', title: command, command, actionClass: ActionClass.Run });

describe('the rule-based reviewer', () => {
  it.each(['sudo apt install x', 'git reset --hard HEAD~3', 'git clean -fd', 'npm publish', 'git push origin main', 'chmod -R 777 .', 'DROP TABLE users', 'dd if=/dev/zero of=/dev/sda'])('scores %s high', async (command) => {
    expect((await ruleReviewer(run(command))).risk).toBe(Risk.High);
  });

  it.each(['curl -X POST https://example.com -d x', 'git push origin feature', 'npm install -g tool', 'pip install requests'])('scores %s medium', async (command) => {
    expect((await ruleReviewer(run(command))).risk).toBe(Risk.Medium);
  });

  it.each(['ls -la', 'npm test', 'git status', 'cat README.md'])('scores %s low', async (command) => {
    expect((await ruleReviewer(run(command))).risk).toBe(Risk.Low);
  });

  it('scores a message sent outside the project at least medium', async () => {
    expect((await ruleReviewer({ kind: 'other', title: 'composio GMAIL_SEND_EMAIL', actionClass: ActionClass.Send })).risk).toBe(Risk.Medium);
  });

  it('scores a delete at least medium', async () => {
    expect((await ruleReviewer({ kind: 'delete', title: 'Delete a.ts', actionClass: ActionClass.Edit })).risk).toBe(Risk.Medium);
  });

  it('says why', async () => {
    expect((await ruleReviewer(run('git reset --hard'))).reason).toMatch(/hard reset/);
  });
});

describe('what a review changes', () => {
  const high = { risk: Risk.High, reason: 'a hard reset throws work away' };

  it('turns an allowed risky action into a question and says why', () => {
    expect(reviewed({ mode: Mode.Allow }, high)).toEqual({ mode: Mode.Ask, reason: 'Asking: a hard reset throws work away.' });
  });

  it('lets a low-risk action through', () => {
    expect(reviewed({ mode: Mode.Allow }, { risk: Risk.Low, reason: '' })).toEqual({ mode: Mode.Allow });
  });

  it('never loosens a question or a block', () => {
    expect(reviewed({ mode: Mode.Ask }, { risk: Risk.Low, reason: '' }).mode).toBe(Mode.Ask);
    expect(reviewed({ mode: Mode.Block, reason: 'no' }, { risk: Risk.Low, reason: '' })).toEqual({ mode: Mode.Block, reason: 'no' });
  });
});
