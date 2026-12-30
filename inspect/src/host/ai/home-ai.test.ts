import { readdirSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { AiState, ToHost, ToView, type HostMessage, type ViewMessage } from '../../messages';
import { isCrowded } from '../crowded';
import { AcpId } from './acp-agents';
import { AgentEventKind, ConfigCategory, type AgentSession } from './agent-session';
import { AppCategory, AppsStep } from '../apps-view';
import { homeApps } from '../home/home-apps';
import { homeAi, HomeAiMode, waitTransport } from './home-ai';
import type { Transport } from '../platform';

const TEST_ENV = () => ({
  home: '/home/test',
  path: ['/bin'],
  exists: (p: string) => p.endsWith('/opencode') || p.endsWith('/claude'),
  vars: {},
  appName: '',
  extensions: []
});

function fakeTransport() {
  const sent: ViewMessage[] = [];
  const handlers: ((m: HostMessage) => void)[] = [];
  const transport: Transport = {
    send: (m) => sent.push(m),
    receive: (h) => handlers.push(h)
  };
  const deliver = (m: HostMessage) => handlers.forEach((h) => h(m));

  return { transport, sent, deliver };
}

function fakeSession(id: string, configs: { id: string; name: string; category: ConfigCategory; current: string; values: { id: string; name: string; description: string }[] }[]): AgentSession {
  return {
    id,
    resumed: false,
    send: vi.fn(async () => undefined),
    cancel: vi.fn(async () => undefined),
    answer: vi.fn(),
    setMode: vi.fn(async () => undefined),
    setConfig: vi.fn(async () => undefined),
    close: vi.fn(),
    configs
  } as unknown as AgentSession;
}

describe('homeAi', () => {
  it('answers AiList, AiStart, and AiWake with providers and live models while waiting on Home', async () => {
    const sent: ViewMessage[] = [];
    const modelConfig = { id: 'model', name: 'Model', category: ConfigCategory.Model, current: 'sonnet', values: [{ id: 'sonnet', name: 'Sonnet', description: '' }] };
    const open = vi.fn(async (_launch, deps) => {
      deps.emit({ kind: AgentEventKind.Config, options: [modelConfig] }, 0);

      return fakeSession('sess-1', [modelConfig]);
    });

    const home = homeAi({
      root: '/tmp',
      env: TEST_ENV,
      open,
      post: (m) => sent.push(m)
    });

    expect(home.handles({ kind: ToHost.AiList })).toBe(true);
    expect(home.handles({ kind: ToHost.AiWake })).toBe(true);
    expect(home.handles({ kind: ToHost.GitBranches })).toBe(false);

    await home.hear({ kind: ToHost.AiList });
    const agentsMsg = sent.find((m): m is Extract<ViewMessage, { kind: ToView.AiAgents }> => m.kind === ToView.AiAgents);
    expect(agentsMsg?.agents.some((a) => a.id === AcpId.OpenCode && a.installed)).toBe(true);
    expect(sent.some((m) => m.kind === ToView.AiChats)).toBe(true);

    await home.hear({ kind: ToHost.AiStart, agent: AcpId.OpenCode });
    const chatMsg = sent.findLast((m): m is Extract<ViewMessage, { kind: ToView.AiChat }> => m.kind === ToView.AiChat);
    expect(chatMsg?.agent).toBe(AcpId.OpenCode);
    expect(chatMsg?.state).toBe(AiState.Ready);

    await home.hear({ kind: ToHost.AiWake, chat: chatMsg?.chat ?? undefined });
    await vi.waitFor(() => {
      expect(sent.some((m) => m.kind === ToView.AiEvent && m.event.kind === AgentEventKind.Config)).toBe(true);
    });

    await home.stop();
  });

  it('never starts an agent in the home folder, where its file search asks for music and photos', async () => {
    const cwds: string[] = [];
    const open = vi.fn(async (_launch, deps) => {
      cwds.push(deps.cwd);

      return fakeSession('sess-1', []);
    });
    const home = homeAi({ env: TEST_ENV, open, post: () => undefined });

    await home.hear({ kind: ToHost.AiStart, agent: AcpId.OpenCode });
    await home.hear({ kind: ToHost.AiWake });
    await vi.waitFor(() => expect(cwds.length).toBeGreaterThan(0));

    for (const cwd of cwds) {
      expect(isCrowded(cwd)).toBe(false);
      expect(readdirSync(cwd)).toEqual([]);
    }
    await home.stop();
  });

  it('buffers non-AI messages while waiting and replays them on handoff to project session', async () => {
    const { transport, deliver } = fakeTransport();
    const handled: HostMessage[] = [];
    const stopped = vi.fn(async () => undefined);
    const wrapped = waitTransport(transport, {
      handles: (m) => m.kind === ToHost.AiList,
      hear: (m) => void handled.push(m),
      stop: stopped
    });

    deliver({ kind: ToHost.AiList });
    deliver({ kind: ToHost.GitRefresh });
    expect(handled).toEqual([{ kind: ToHost.AiList }]);

    const projectTransport = await wrapped.handoff();
    expect(stopped).toHaveBeenCalledTimes(1);

    const projectReceived: HostMessage[] = [];
    projectTransport.receive((m) => projectReceived.push(m));
    expect(projectReceived).toEqual([{ kind: ToHost.GitRefresh }]);

    deliver({ kind: ToHost.AiList });
    expect(handled).toHaveLength(1);
    expect(projectReceived).toEqual([{ kind: ToHost.GitRefresh }, { kind: ToHost.AiList }]);
  });
});

describe('the waiting home', () => {
  const APPS_FILTER = { search: '', category: AppCategory.All };

  function waitingHome(signedIn: boolean) {
    const { transport, sent, deliver } = fakeTransport();
    const list = vi.fn(async () => ({ team: 'acme', canManage: true, toolkits: [] }));
    const connect = vi.fn(async () => ({ redirectUrl: 'https://apps.test/connect' }));
    const openExternal = vi.fn();
    const apps = homeApps({ api: { list, connect, disconnect: vi.fn(async () => null) }, signedIn: async () => signedIn, post: transport.send, openExternal });
    waitTransport(transport, apps);

    return { sent, deliver, list, openExternal };
  }

  it('offers sign in when the apps are asked signed out', async () => {
    const { sent, deliver, list } = waitingHome(false);

    deliver({ kind: ToHost.AppsList, filter: APPS_FILTER });

    await vi.waitFor(() => expect(sent).toMatchObject([{ kind: ToView.ConnectedApps, view: { step: AppsStep.SignedOut } }]));
    expect(list).not.toHaveBeenCalled();
  });

  it('shows the apps when signed in', async () => {
    const { sent, deliver } = waitingHome(true);

    deliver({ kind: ToHost.AppsList, filter: APPS_FILTER });

    await vi.waitFor(() => expect(sent).toMatchObject([{ kind: ToView.ConnectedApps, view: { step: AppsStep.Ready, team: 'acme' } }]));
  });

  it('opens the provider when an app is connected', async () => {
    const { deliver, openExternal } = waitingHome(true);

    deliver({ kind: ToHost.AppsConnect, toolkit: 'slack' });

    await vi.waitFor(() => expect(openExternal).toHaveBeenCalledWith('https://apps.test/connect'));
  });
});

describe('homeAi in list-only mode', () => {
  it('answers AiList without starting an agent and delivers held messages once in order', async () => {
    const { transport, sent, deliver } = fakeTransport();
    const open = vi.fn();
    const ai = homeAi({ mode: HomeAiMode.ListOnly, env: TEST_ENV, open, post: transport.send });
    const waiting = waitTransport(transport, ai);

    deliver({ kind: ToHost.AiList });
    deliver({ kind: ToHost.AiStart, agent: AcpId.OpenCode });
    deliver({ kind: ToHost.AiSend, text: 'hello' } as HostMessage);

    expect(open).not.toHaveBeenCalled();
    expect(sent.some((m) => m.kind === ToView.AiAgents)).toBe(true);
    expect(sent.some((m) => m.kind === ToView.AiChats)).toBe(true);

    const next = await waiting.handoff();
    const received: HostMessage[] = [];
    next.receive((m) => received.push(m));
    expect(received).toEqual([{ kind: ToHost.AiStart, agent: AcpId.OpenCode }, { kind: ToHost.AiSend, text: 'hello' }]);
  });

  it('returns held AiSend and AiStart as MessageRefused when waiting fails', async () => {
    const { transport, sent, deliver } = fakeTransport();
    const ai = homeAi({ mode: HomeAiMode.ListOnly, env: TEST_ENV, post: transport.send });
    const waiting = waitTransport(transport, ai);

    deliver({ kind: ToHost.AiSend, text: 'do not lose this' } as HostMessage);
    await waiting.refuse('Files did not arrive.');

    expect(sent).toContainEqual({ kind: ToView.MessageRefused, of: ToHost.AiSend, reason: 'Files did not arrive.' });
  });
});
