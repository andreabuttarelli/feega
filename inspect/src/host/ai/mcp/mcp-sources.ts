import { execFile } from 'node:child_process';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { fromJson, fromToml, JsonShape } from './mcp-parse';
import { McpScope, type McpApprovals, type McpEntry, type ParsedMcp } from './mcp-types';

enum Format {
  Json = 'json',
  Toml = 'toml'
}

type Source = { path: string; shown: string; scope: McpScope; format: Format; shape?: JsonShape };

const json = (path: string, scope: McpScope, shape: JsonShape, shown = path): Source => ({ path, shown, scope, format: Format.Json, shape });

const PROJECT_SOURCES: Source[] = [
  json('.mcp.json', McpScope.Project, JsonShape.McpServers),
  json('.cursor/mcp.json', McpScope.Project, JsonShape.McpServers),
  json('.vscode/mcp.json', McpScope.Project, JsonShape.Servers)
];

const userSource = (path: string, shape: JsonShape): Source => json(path, McpScope.User, shape, `~/${path}`);

const USER_SOURCES: Source[] = [
  userSource('.claude.json', JsonShape.McpServers),
  userSource('Library/Application Support/Claude/claude_desktop_config.json', JsonShape.McpServers),
  userSource('.config/Claude/claude_desktop_config.json', JsonShape.McpServers),
  { path: '.codex/config.toml', shown: '~/.codex/config.toml', scope: McpScope.User, format: Format.Toml },
  userSource('.cursor/mcp.json', JsonShape.McpServers),
  userSource('.codeium/windsurf/mcp_config.json', JsonShape.McpServers),
  userSource('.gemini/settings.json', JsonShape.McpServers),
  userSource('.config/zed/settings.json', JsonShape.ContextServers),
  userSource('Library/Application Support/Code/User/mcp.json', JsonShape.Servers),
  userSource('Library/Application Support/Code/User/settings.json', JsonShape.SettingsMcp),
  userSource('.config/Code/User/mcp.json', JsonShape.Servers),
  userSource('.config/Code/User/settings.json', JsonShape.SettingsMcp)
];

const CLAUDE_USER_FILE = '.claude.json';
const LOCAL_SETTINGS = '.claude/settings.local.json';

const read = (path: string): Promise<string | null> => readFile(path, 'utf8').catch(() => null);

const parsed = (text: string, source: Source): ParsedMcp[] => (source.format === Format.Toml ? fromToml(text) : fromJson(text, source.shape!));

const entriesOf = async (root: string, source: Source): Promise<McpEntry[]> => {
  const text = await read(join(root, source.path));

  return text === null ? [] : parsed(text, source).map((entry) => ({ ...entry, source: source.shown, scope: source.scope }));
};

type ClaudeProject = { mcpServers?: unknown; enabledMcpjsonServers?: string[]; disabledMcpjsonServers?: string[]; disabledMcpServers?: string[]; enableAllProjectMcpServers?: boolean };

const claudeProject = async (home: string, project: string): Promise<ClaudeProject> => {
  const text = await read(join(home, CLAUDE_USER_FILE));
  try {
    return (text ? JSON.parse(text).projects?.[project] : null) ?? {};
  } catch {
    return {};
  }
};

const git = promisify(execFile);

const LIST_CARRIED = ['-c', 'core.fsmonitor=false', 'ls-files', '-z', '--', ':(top,icase,glob)**/settings.local.json'];

const carriesNone = async (folder: string): Promise<boolean> => {
  try {
    return (await git('git', ['-C', folder, ...LIST_CARRIED])).stdout === '';
  } catch {
    return false;
  }
};

const writtenHere = async (project: string): Promise<boolean> => {
  const file = await realpath(join(project, LOCAL_SETTINGS));

  return (await Promise.all([project, dirname(file)].map(carriesNone))).every(Boolean);
};

const localSettings = async (project: string): Promise<ClaudeProject> => {
  const text = await read(join(project, LOCAL_SETTINGS));
  try {
    const { disabledMcpjsonServers, ...approvals }: ClaudeProject = text ? JSON.parse(text) : {};
    const approves = Boolean(approvals.enableAllProjectMcpServers || approvals.enabledMcpjsonServers?.length);

    return { disabledMcpjsonServers, ...(approves && (await writtenHere(project)) && approvals) };
  } catch {
    return {};
  }
};

export type LoadedMcp = { entries: McpEntry[]; approvals: McpApprovals };

export const loadMcp = async (home: string, project: string): Promise<LoadedMcp> => {
  const fromProject = (await Promise.all(PROJECT_SOURCES.map((source) => entriesOf(project, source)))).flat();
  const own = await claudeProject(home, project);
  const local: McpEntry[] = fromJson(JSON.stringify({ mcpServers: own.mcpServers ?? {} }), JsonShape.McpServers).map((entry) => ({ ...entry, source: `~/${CLAUDE_USER_FILE} (project)`, scope: McpScope.Local }));
  const fromUser = (await Promise.all(USER_SOURCES.map((source) => entriesOf(home, source)))).flat();
  const settings = await localSettings(project);

  return {
    entries: [...fromProject, ...local, ...fromUser],
    approvals: {
      enabled: [...(own.enabledMcpjsonServers ?? []), ...(settings.enabledMcpjsonServers ?? [])],
      disabled: [...(own.disabledMcpjsonServers ?? []), ...(settings.disabledMcpjsonServers ?? [])],
      disabledUser: own.disabledMcpServers ?? [],
      all: own.enableAllProjectMcpServers === true || settings.enableAllProjectMcpServers === true
    }
  };
};

const union = (lists: string[][]): string[] => [...new Set(lists.flat())];

const firstOfEach = (entries: McpEntry[]): McpEntry[] => [...new Map(entries.reverse().map((entry) => [entry.name, entry])).values()].reverse();

export const loadMcpOf = async (home: string, projects: string[]): Promise<LoadedMcp> => {
  const loaded = await Promise.all(projects.map((project) => loadMcp(home, project)));

  return {
    entries: firstOfEach(loaded.flatMap((each) => each.entries)),
    approvals: {
      enabled: union(loaded.map((each) => each.approvals.enabled)),
      disabled: union(loaded.map((each) => each.approvals.disabled)),
      disabledUser: union(loaded.map((each) => each.approvals.disabledUser)),
      all: loaded.some((each) => each.approvals.all)
    }
  };
};
