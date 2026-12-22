import { describe, expect, it } from 'vitest';
import type { AgentEnv } from '../agents';
import { AcpId, acpAgents, adapterOf, launchOf, usesGateway } from './acp-agents';

const envWith = (held: string[], suffixes: string[] = ['']): AgentEnv => ({ path: ['/usr/bin'], home: '/home/me', exists: (p) => held.includes(p), appName: 'Visual Studio Code', extensions: [], suffixes });

const byId = (env: AgentEnv, id: AcpId) => acpAgents(env).find((a) => a.id === id)!;

describe('the ACP agent catalog', () => {
  it('marks nothing installed on a bare machine and tells how to install each', () => {
    const all = acpAgents(envWith([]));

    expect(all.every((a) => !a.installed)).toBe(true);
    expect(all.every((a) => a.install.length > 0)).toBe(true);
  });

  it('finds OpenCode when Windows only has the .cmd shim', () => {
    expect(byId(envWith(['/usr/bin/opencode.cmd'], ['', '.exe', '.cmd', '.bat', '.ps1']), AcpId.OpenCode).installed).toBe(true);
    expect(byId(envWith(['/usr/bin/opencode.cmd']), AcpId.OpenCode).installed).toBe(false);
  });

  it('finds a native agent by its binary', () => {
    expect(byId(envWith(['/usr/bin/opencode']), AcpId.OpenCode).installed).toBe(true);
    expect(byId(envWith(['/usr/bin/grok']), AcpId.Grok).installed).toBe(true);
    expect(byId(envWith(['/usr/bin/gemini']), AcpId.Gemini).installed).toBe(true);
  });

  it('reuses the agent clues for Claude Code and Codex', () => {
    expect(byId(envWith(['/home/me/.claude']), AcpId.Claude).installed).toBe(true);
    expect(byId(envWith(['/home/me/.codex']), AcpId.Codex).installed).toBe(true);
  });

  it('flags the agents that run through an npx adapter', () => {
    const all = acpAgents(envWith([]));

    expect(all.filter((a) => a.adapter).map((a) => a.id)).toEqual([AcpId.Claude, AcpId.Codex, AcpId.Pi, AcpId.Feega]);
  });

  it('launches each agent the way its ACP entry says', () => {
    expect(launchOf(AcpId.OpenCode)).toEqual({ command: 'opencode', args: ['acp'] });
    expect(launchOf(AcpId.Gemini)).toEqual({ command: 'gemini', args: ['--acp'] });
    expect(launchOf(AcpId.Grok)).toEqual({ command: 'grok', args: ['agent', 'stdio'] });
    expect(launchOf(AcpId.Claude)).toBeNull();
    expect(adapterOf(AcpId.Claude)).toMatchObject({ pkg: '@agentclientprotocol/claude-agent-acp', version: '0.119.0', own: { binary: 'claude', env: 'CLAUDE_CODE_EXECUTABLE' } });
  });

  it('launches the agents added from the ACP list the way their docs say', () => {
    expect(launchOf(AcpId.Kiro)).toEqual({ command: 'kiro-cli', args: ['acp'] });
    expect(launchOf(AcpId.Devin)).toEqual({ command: 'devin', args: ['acp'] });
    expect(launchOf(AcpId.Augment)).toEqual({ command: 'auggie', args: ['--acp'] });
    expect(launchOf(AcpId.Cline)).toEqual({ command: 'cline', args: ['--acp'] });
    expect(launchOf(AcpId.Kimi)).toEqual({ command: 'kimi', args: ['acp'] });
    expect(launchOf(AcpId.Qoder)).toEqual({ command: 'qodercli', args: ['--acp'] });
    expect(launchOf(AcpId.Droid)).toEqual({ command: 'droid', args: ['exec', '--output-format', 'acp'] });
    expect(launchOf(AcpId.Vibe)).toEqual({ command: 'vibe-acp', args: [] });
    expect(launchOf(AcpId.Antigravity)).toEqual({ command: 'agy', args: ['acp'] });
    expect(adapterOf(AcpId.Antigravity)).toBeNull();
    expect(adapterOf(AcpId.Pi)).toEqual({ pkg: 'pi-acp', version: '0.0.35' });
  });

  it('finds the added agents by their binary', () => {
    expect(byId(envWith(['/usr/bin/kiro-cli']), AcpId.Kiro).installed).toBe(true);
    expect(byId(envWith(['/usr/bin/pi']), AcpId.Pi).installed).toBe(true);
    expect(byId(envWith(['/usr/bin/vibe-acp']), AcpId.Vibe).installed).toBe(true);
    expect(byId(envWith(['/usr/bin/agy']), AcpId.Antigravity).installed).toBe(true);
  });

  it('lists Feega next to the other providers, offered only when signed in and the Feega models are on', () => {
    const feega = byId({ ...envWith([]), feega: true }, AcpId.Feega);

    expect(byId(envWith([]), AcpId.Feega).installed).toBe(false);
    expect(feega).toMatchObject({ label: 'Feega', installed: true, adapter: true });
    expect(adapterOf(AcpId.Feega)).toEqual(adapterOf(AcpId.Claude));
    expect(launchOf(AcpId.Feega)).toBeNull();
  });

  it('sends only Feega through the Feega gateway', () => {
    expect(Object.values(AcpId).filter(usesGateway)).toEqual([AcpId.Feega]);
  });
});
