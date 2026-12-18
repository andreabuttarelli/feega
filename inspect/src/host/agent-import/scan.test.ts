import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { App, Scope } from '../../agents/agent-import/found';
import { scanAgents } from './scan';

const FIXTURES = fileURLToPath(new URL('../../../test/fixtures/agent-import', import.meta.url));
const root = `${FIXTURES}/repo`;
const home = `${FIXTURES}/home`;

const only = async (app: App, scope = Scope.Repo) => (await scanAgents({ root, home })).filter((found) => found.app === app && found.scope === scope);

describe('scanAgents', () => {
  it('reads Claude Code agents with name, description, model and tools', async () => {
    const found = await only(App.ClaudeCode);

    expect(found.map((each) => each.name).sort()).toEqual(['code-reviewer', 'planner']);
    expect(found.find((each) => each.name === 'code-reviewer')).toMatchObject({ ref: '.claude/agents/reviewer.md', description: 'Reviews diffs for bugs and style. Use after every change.', model: 'opus', tools: ['Read', 'Grep', 'Glob'], prompt: 'You review code changes.\nReport bugs first, style second.' });
    expect(found.find((each) => each.name === 'planner')?.tools).toEqual(['Read', 'WebSearch']);
  });

  it('reads Codex TOML agents', async () => {
    expect(await only(App.Codex)).toMatchObject([{ ref: '.codex/agents/auditor.toml', name: 'auditor', description: 'Audits dependencies', model: 'gpt-5-codex', prompt: 'List outdated dependencies.\nFlag the risky ones.' }]);
  });

  it('reads Cursor agents and rules', async () => {
    const found = await only(App.Cursor);

    expect(found.map((each) => each.name).sort()).toEqual(['style', 'verifier']);
    expect(found.find((each) => each.name === 'style')).toMatchObject({ description: 'House style for components', prompt: 'Use named exports. Keep components small.' });
  });

  it('reads Copilot agents named after the file', async () => {
    expect(await only(App.Copilot)).toMatchObject([{ ref: '.github/agents/triage.agent.md', name: 'triage', tools: ['search', 'githubRepo'], model: 'GPT-4.1' }]);
  });

  it('reads OpenCode agents and keeps only the enabled tools', async () => {
    expect(await only(App.OpenCode)).toMatchObject([{ name: 'docs', description: 'Writes docs', model: 'anthropic/claude-sonnet-4', tools: ['bash'] }]);
  });

  it('reads Gemini, Windsurf and OpenHands definitions', async () => {
    expect((await only(App.Gemini))[0]).toMatchObject({ name: 'scout', model: 'gemini-2.5-pro', tools: ['read_file', 'grep'] });
    expect((await only(App.Windsurf))[0]).toMatchObject({ name: 'api', description: 'API conventions' });
    expect((await only(App.OpenHands))[0]).toMatchObject({ name: 'deploy', prompt: 'Run the deploy script, then check health.' });
  });

  it('reads AGENTS.md as one agent', async () => {
    expect(await only(App.Agents)).toMatchObject([{ ref: 'AGENTS.md', name: 'AGENTS.md', prompt: '# Repo guide\n\nRun npm test before pushing.' }]);
  });

  it('reads every mode of a Roo file with a ref per mode', async () => {
    expect(await only(App.Roo)).toMatchObject([{ ref: '.roomodes#docs-writer', name: 'Docs Writer', prompt: 'You write clear documentation.\n\nKeep it short.' }]);
  });

  it('shows user-level agents apart', async () => {
    expect((await only(App.ClaudeCode, Scope.User)).map((each) => each.ref)).toEqual(['~/.claude/agents/global-helper.md']);
    expect((await only(App.Codex, Scope.User)).map((each) => each.ref)).toEqual(['~/.codex/prompts/refactor.md']);
    expect((await only(App.OpenCode, Scope.User)).map((each) => each.name)).toEqual(['helper']);
    expect((await only(App.Goose, Scope.User))[0]).toMatchObject({ ref: '~/.config/goose/recipes/release.yaml', name: 'Release notes', prompt: 'Read the merged PRs.\nWrite the notes.', model: 'claude-sonnet-4' });
  });

  it('never lists credentials or config files', async () => {
    const refs = (await scanAgents({ root, home })).map((found) => found.ref);

    expect(refs.filter((ref) => /auth|config\.toml|\.env|token/i.test(ref))).toEqual([]);
  });

  it('finds nothing in an empty folder', async () => {
    expect(await scanAgents({ root: `${FIXTURES}/none`, home: `${FIXTURES}/none` })).toEqual([]);
  });
});
