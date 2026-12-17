import { afterEach, describe, expect, it } from 'vitest';
import { loopTools } from '../../../../npx/src/mcp/loop-tools';
import { ToView, type ViewMessage } from '../../messages';
import { startBridge, type Bridge } from '../local-bridge/server';
import { AuditScope, AuditState, DesignSeverity, type DesignAudit, type DesignAuditResult } from './design-audit';
import { scoreHost } from './score-host';

const scored: DesignAuditResult = {
  state: AuditState.Ready,
  score: { score: 64, letter: 'D', desktop: 66, mobile: 62, categories: [{ id: 'typography', label: 'Typography', score: 70, mobile: 58, reason: 'loose' }] },
  findings: [{ rule: 'score-typography', name: 'Loose leading', description: '', severity: DesignSeverity.Warning, category: 'Typography', file: null, line: 0, selector: 'h1.title', snippet: '', measured: '1.4', why: 'Too loose.', fix: 'Use 1.05.' }]
};

let open: Bridge | null = null;

afterEach(async () => {
  await open?.close();
  open = null;
});

async function rig(base: string | null = 'http://localhost:5173', chat?: string) {
  const posted: ViewMessage[] = [];
  const ran: unknown[] = [];
  const audit: DesignAudit = { run: async (scope, url) => (ran.push([scope, url]), scored) };
  const score = scoreHost({
    audit: () => audit,
    base: () => base,
    shown: () => '/pricing',
    post: (message) => void posted.push(message),
    sources: async (selectors) => Object.fromEntries(selectors.map((one) => [one, 'src/Hero.svelte:12:4'])),
    nameOf: async (chat) => (chat === 'chat-1' ? 'Ada' : null)
  });
  open = await startBridge({ selection: () => null, changes: () => [], screenshot: async () => null, context: async () => null, score: score.ask });
  const answer = async (path: string) => (await fetch(`http://127.0.0.1:${open!.port}${path}`, { headers: { authorization: `Bearer ${open!.token}` } })).json();
  const tools = loopTools((path) => answer(path), '/p', () => true, chat);

  return { posted, ran, tools, score };
}

describe('feega_score reaches the editor through the same audit as the Audit design button', () => {
  it('runs the browser audit on the page shown in the editor and pushes the result to the webview', async () => {
    const { tools, posted, ran } = await rig();

    const report = (await tools.feega_score.run({ agent: 'Ada' })) as { overall: number; route: string; by: string };

    expect(ran).toEqual([[AuditScope.Browser, 'http://localhost:5173/pricing']]);
    expect(posted).toEqual([{ kind: ToView.DesignFindings, scope: AuditScope.Browser, by: 'Ada', route: '/pricing', ...scored }]);
    expect(report).toMatchObject({ overall: 64, route: '/pricing', by: 'Ada' });
  });

  it('audits the route the agent names', async () => {
    const { tools, ran, posted } = await rig();

    await tools.feega_score.run({ route: '/about', agent: 'Ada' });

    expect(ran).toEqual([[AuditScope.Browser, 'http://localhost:5173/about']]);
    expect(posted[0]).toMatchObject({ route: '/about' });
  });

  it('returns each finding with the source file and line the editor resolved', async () => {
    const { tools } = await rig();

    const report = (await tools.feega_score.run({ agent: 'Ada' })) as { findings: unknown[] };

    expect(report.findings).toEqual([{ rule: 'score-typography', category: 'Typography', name: 'Loose leading', severity: 'warning', selector: 'h1.title', source: 'src/Hero.svelte:12:4', measured: '1.4', why: 'Too loose.', fix: 'Use 1.05.' }]);
  });

  it('names the agent after its chat when it gives no name', async () => {
    const { tools, posted } = await rig('http://localhost:5173', 'chat-1');

    await tools.feega_score.run({});

    expect(posted[0]).toMatchObject({ by: 'Ada' });
  });

  it('refuses a route that leaves the app', async () => {
    const { tools, posted } = await rig();

    await expect(tools.feega_score.run({ route: 'http://evil.example/x', agent: 'Ada' })).rejects.toThrow('route of the app');
    expect(posted).toEqual([]);
  });

  it('says the dev server is not running', async () => {
    const { tools } = await rig(null);

    await expect(tools.feega_score.run({ agent: 'Ada' })).rejects.toThrow('dev server is not running');
  });

  it('the Audit design click pushes through the same function', async () => {
    const { score, posted } = await rig();

    await score.run(AuditScope.Browser, 'http://localhost:5173/');

    expect(posted).toEqual([{ kind: ToView.DesignFindings, scope: AuditScope.Browser, ...scored }]);
  });
});
