import { AgentId } from '../../messages';
import { AGENT_CLUES, Probe, seen, type AgentEnv, type Clue } from '../agents';
import type { Launch } from './agent-session';
import type { OwnCliSpec } from './own-cli';

export enum AcpId {
  Claude = 'claude',
  Codex = 'codex',
  OpenCode = 'opencode',
  Gemini = 'gemini',
  Grok = 'grok',
  Cursor = 'cursor',
  Copilot = 'copilot',
  Goose = 'goose',
  Qwen = 'qwen',
  Kiro = 'kiro',
  Pi = 'pi',
  Devin = 'devin',
  Augment = 'augment',
  Cline = 'cline',
  Kimi = 'kimi',
  Qoder = 'qoder',
  Droid = 'droid',
  Vibe = 'vibe',
  Antigravity = 'antigravity',
  Feega = 'feega'
}

export type AdapterSpec = { pkg: string; version: string; overrides?: Record<string, string>; own?: OwnCliSpec };

type Entry = { label: string; launch: Launch | null; adapter: AdapterSpec | null; clues: Clue[]; install: string; gateway?: true; adapterHome?: AcpId; metered?: true; keyEnv?: string[]; loginStatus?: LoginStatus; opensPage?: true };

export type LoginStatus = { binary: string; args: string[]; byUse: RegExp };

const binary = (value: string): Clue[] => [{ probe: Probe.Binary, value }];

const CLAUDE_ADAPTER: AdapterSpec = { pkg: '@agentclientprotocol/claude-agent-acp', version: '0.119.0', overrides: { '@anthropic-ai/claude-agent-sdk': '0.3.354' }, own: { binary: 'claude', env: 'CLAUDE_CODE_EXECUTABLE', minimum: '2.1.327', bundled: '2.1.354' } };

const ENTRIES: Record<AcpId, Entry> = {
  [AcpId.Claude]: { label: 'Claude Code', launch: null, adapter: CLAUDE_ADAPTER, clues: AGENT_CLUES[AgentId.ClaudeCode], install: 'npm i -g @anthropic-ai/claude-code', keyEnv: ['ANTHROPIC_API_KEY'], loginStatus: { binary: 'claude', args: ['auth', 'status', '--json'], byUse: /"authMethod"\s*:\s*"(api[_-]?key|console)/i } },
  [AcpId.Codex]: { label: 'Codex', launch: null, adapter: { pkg: '@agentclientprotocol/codex-acp', version: '2.15.0', overrides: { '@openai/codex': '0.177.4' }, own: { binary: 'codex', env: 'CODEX_PATH', minimum: '0.177.4', bundled: '0.177.4' } }, clues: AGENT_CLUES[AgentId.Codex], install: 'npm i -g @openai/codex', keyEnv: ['OPENAI_API_KEY'], loginStatus: { binary: 'codex', args: ['login', 'status'], byUse: /api key/i } },
  [AcpId.OpenCode]: { label: 'OpenCode', launch: { command: 'opencode', args: ['acp'] }, adapter: null, clues: binary('opencode'), install: 'npm i -g opencode-ai', metered: true },
  [AcpId.Gemini]: { label: 'Gemini CLI', launch: { command: 'gemini', args: ['--acp'] }, adapter: null, clues: AGENT_CLUES[AgentId.Gemini], install: 'npm i -g @google/gemini-cli', keyEnv: ['GEMINI_API_KEY', 'GOOGLE_API_KEY'] },
  [AcpId.Grok]: { label: 'Grok Build', launch: { command: 'grok', args: ['agent', 'stdio'] }, adapter: null, clues: binary('grok'), install: 'npm i -g @xai-official/grok', opensPage: true },
  [AcpId.Cursor]: { label: 'Cursor Agent', launch: { command: 'cursor-agent', args: ['acp'] }, adapter: null, clues: binary('cursor-agent'), install: 'curl https://cursor.com/install -fsS | bash' },
  [AcpId.Copilot]: { label: 'GitHub Copilot', launch: { command: 'copilot', args: ['--acp'] }, adapter: null, clues: binary('copilot'), install: 'npm i -g @github/copilot' },
  [AcpId.Goose]: { label: 'Goose', launch: { command: 'goose', args: ['acp'] }, adapter: null, clues: binary('goose'), install: 'brew install block-goose-cli' },
  [AcpId.Qwen]: { label: 'Qwen Code', launch: { command: 'qwen', args: ['--acp'] }, adapter: null, clues: binary('qwen'), install: 'npm i -g @qwen-code/qwen-code' },
  [AcpId.Kiro]: { label: 'Kiro', launch: { command: 'kiro-cli', args: ['acp'] }, adapter: null, clues: binary('kiro-cli'), install: 'curl -fsSL https://cli.kiro.dev/install | bash' },
  [AcpId.Pi]: { label: 'Pi', launch: null, adapter: { pkg: 'pi-acp', version: '0.0.35' }, clues: binary('pi'), install: 'npm i -g @earendil-works/pi-coding-agent' },
  [AcpId.Devin]: { label: 'Devin', launch: { command: 'devin', args: ['acp'] }, adapter: null, clues: binary('devin'), install: 'https://docs.devin.ai/cli' },
  [AcpId.Augment]: { label: 'Augment', launch: { command: 'auggie', args: ['--acp'] }, adapter: null, clues: binary('auggie'), install: 'npm i -g @augmentcode/auggie' },
  [AcpId.Cline]: { label: 'Cline', launch: { command: 'cline', args: ['--acp'] }, adapter: null, clues: binary('cline'), install: 'npm i -g cline' },
  [AcpId.Kimi]: { label: 'Kimi CLI', launch: { command: 'kimi', args: ['acp'] }, adapter: null, clues: binary('kimi'), install: 'uv tool install kimi-cli' },
  [AcpId.Qoder]: { label: 'Qoder', launch: { command: 'qodercli', args: ['--acp'] }, adapter: null, clues: binary('qodercli'), install: 'npm i -g @qoder-ai/qodercli' },
  [AcpId.Droid]: { label: 'Factory Droid', launch: { command: 'droid', args: ['exec', '--output-format', 'acp'] }, adapter: null, clues: binary('droid'), install: 'curl -fsSL https://app.factory.ai/cli | sh' },
  [AcpId.Vibe]: { label: 'Mistral Vibe', launch: { command: 'vibe-acp', args: [] }, adapter: null, clues: binary('vibe-acp'), install: 'uv tool install mistral-vibe' },
  [AcpId.Antigravity]: { label: 'Antigravity', launch: { command: 'agy', args: ['acp'] }, adapter: null, clues: binary('agy'), install: 'https://antigravity.google', opensPage: true },
  [AcpId.Feega]: { label: 'Feega', launch: null, adapter: CLAUDE_ADAPTER, clues: [{ probe: Probe.FeegaOffered, value: '' }], install: 'Sign in to Feega', gateway: true, adapterHome: AcpId.Claude, metered: true }
};

export type AcpAgent = { id: AcpId; label: string; installed: boolean; install: string; adapter: boolean; billing?: Billing; helpers?: boolean; failing?: boolean; compacts?: boolean; model?: string };

export const offered = (env: AgentEnv, id: AcpId): boolean => !env.onlyFeega || id === AcpId.Feega;

export const acpAgents = (env: AgentEnv): AcpAgent[] =>
  (Object.keys(ENTRIES) as AcpId[]).map((id) => ({ id, label: ENTRIES[id].label, installed: offered(env, id) && ENTRIES[id].clues.some((clue) => seen(env, clue)), install: ENTRIES[id].install, adapter: ENTRIES[id].adapter !== null }));

export const runnable = (env: AgentEnv, id: AcpId): boolean => ENTRIES[id].clues.some((clue) => seen(env, clue));

export const usesGateway = (id: AcpId): boolean => ENTRIES[id].gateway === true;

export const opensPageOnStart = (id: AcpId): boolean => ENTRIES[id].opensPage === true;

export const launchOf = (id: AcpId): Launch | null => ENTRIES[id].launch;

export const adapterOf = (id: AcpId): AdapterSpec | null => ENTRIES[id].adapter;

export const adapterHome = (id: AcpId): AcpId => ENTRIES[id].adapterHome ?? id;

export const ADAPTED = (Object.keys(ENTRIES) as AcpId[]).filter((id) => ENTRIES[id].adapter !== null && adapterHome(id) === id);

export enum Billing {
  Subscription = 'subscription',
  ByUse = 'by use',
  Checking = 'checking'
}

export const billingOf = (id: AcpId, env: NodeJS.ProcessEnv = process.env): Billing => {
  const entry = ENTRIES[id];

  return entry.metered || entry.keyEnv?.some((name) => env[name]) ? Billing.ByUse : Billing.Subscription;
};

export const loginStatusOf = (id: AcpId): LoginStatus | undefined => ENTRIES[id].loginStatus;
