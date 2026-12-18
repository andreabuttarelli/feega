import { App, Scope, type Draft } from './found';
import { frontmatterOf, yamlOf, type YamlValue } from './mini-yaml';
import { tomlOf } from './toml';

export type Parser = (stem: string, text: string) => Draft[];

export type Detector = { app: App; scope: Scope; base: string; pattern: RegExp; parse: Parser };

const MARKDOWN = /^(.+)\.md$/;
const MARKDOWN_OR_MDC = /^(.+)\.mdc?$/;
const COPILOT_AGENT = /^(.+?)(?:\.agent)?\.md$/;
const TOML = /^(.+)\.toml$/;
const RECIPE = /^(.+)\.ya?ml$/;
const ROOT = '.';
const ENABLED = 'true';
const AGENTS_NAME = 'AGENTS.md';
const AGENTS_DESCRIPTION = 'Instructions for coding agents';
const PARAGRAPH = '\n\n';

const str = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

const listOf = (value: YamlValue | undefined): string[] | undefined => {
  const items = Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : typeof value === 'string'
      ? value.split(',')
      : value
        ? Object.entries(value).filter(([, on]) => on === ENABLED).map(([key]) => key)
        : [];
  const clean = items.map((item) => item.trim()).filter(Boolean);

  return clean.length ? clean : undefined;
};

const draft = (name: string, description: string, prompt: string, extra: Partial<Draft> = {}): Draft[] => (prompt || description ? [{ name, description, prompt, ...extra }] : []);

const markdown: Parser = (stem, text) => {
  const { fields, body } = frontmatterOf(text);

  return draft(str(fields.name) || stem, str(fields.description), body, { model: str(fields.model) || undefined, tools: listOf(fields.tools) });
};

const codexAgent: Parser = (stem, text) => {
  const doc = tomlOf(text);

  return draft(doc.name || stem, doc.description ?? '', doc.developer_instructions ?? '', { model: doc.model || undefined });
};

const wholeFile: Parser = (_stem, text) => draft(AGENTS_NAME, AGENTS_DESCRIPTION, text.trim());

const recipe: Parser = (stem, text) => {
  const doc = yamlOf(text);
  const settings = typeof doc.settings === 'object' && !Array.isArray(doc.settings) ? doc.settings : {};
  const prompt = [str(doc.instructions), str(doc.prompt)].filter(Boolean).join(PARAGRAPH);

  return draft(str(doc.title) || stem, str(doc.description), prompt, { model: str(settings.goose_model) || undefined });
};

const parsedModes = (text: string): unknown[] => {
  try {
    const json = JSON.parse(text) as { customModes?: unknown[] };

    return json.customModes ?? [];
  } catch {
    const modes = yamlOf(text).customModes;

    return Array.isArray(modes) ? modes : [];
  }
};

const modes: Parser = (_stem, text) =>
  parsedModes(text).flatMap((mode) => {
    const fields = mode as Record<string, unknown>;
    const slug = str(fields.slug);
    const prompt = [str(fields.roleDefinition), str(fields.customInstructions)].filter(Boolean).join(PARAGRAPH);

    return slug ? draft(str(fields.name) || slug, str(fields.whenToUse) || str(fields.description), prompt, { key: slug }) : [];
  });

const repo = (app: App, base: string, pattern: RegExp, parse: Parser): Detector => ({ app, scope: Scope.Repo, base, pattern, parse });
const user = (app: App, base: string, pattern: RegExp, parse: Parser): Detector => ({ app, scope: Scope.User, base, pattern, parse });

export const DETECTORS: Detector[] = [
  repo(App.ClaudeCode, '.claude/agents', MARKDOWN, markdown),
  repo(App.Codex, '.codex/agents', TOML, codexAgent),
  repo(App.Cursor, '.cursor/agents', MARKDOWN, markdown),
  repo(App.Cursor, '.cursor/rules', MARKDOWN_OR_MDC, markdown),
  repo(App.Copilot, '.github/agents', COPILOT_AGENT, markdown),
  repo(App.OpenCode, '.opencode/agent', MARKDOWN, markdown),
  repo(App.OpenCode, '.opencode/agents', MARKDOWN, markdown),
  repo(App.Gemini, '.gemini/agents', MARKDOWN, markdown),
  repo(App.Windsurf, '.windsurf/rules', MARKDOWN, markdown),
  repo(App.OpenHands, '.openhands/microagents', MARKDOWN, markdown),
  repo(App.Goose, '.goose/recipes', RECIPE, recipe),
  repo(App.Agents, ROOT, /^(AGENTS)\.md$/, wholeFile),
  repo(App.Roo, ROOT, /^(\.roomodes)$/, modes),
  repo(App.Kilo, ROOT, /^(\.kilocodemodes)$/, modes),
  user(App.ClaudeCode, '.claude/agents', MARKDOWN, markdown),
  user(App.Codex, '.codex/agents', TOML, codexAgent),
  user(App.Codex, '.codex/prompts', MARKDOWN, markdown),
  user(App.Cursor, '.cursor/agents', MARKDOWN, markdown),
  user(App.OpenCode, '.config/opencode/agent', MARKDOWN, markdown),
  user(App.OpenCode, '.config/opencode/agents', MARKDOWN, markdown),
  user(App.Gemini, '.gemini/agents', MARKDOWN, markdown),
  user(App.Goose, '.config/goose/recipes', RECIPE, recipe),
  user(App.OpenHands, '.openhands/microagents', MARKDOWN, markdown)
];

const inRow = (row: Detector, path: string): boolean => {
  const slash = path.lastIndexOf('/');
  const dir = slash < 0 ? ROOT : path.slice(0, slash);

  return dir === row.base && row.pattern.test(path.slice(slash + 1));
};

export const isRepoSource = (path: string): boolean => DETECTORS.some((row) => row.scope === Scope.Repo && inRow(row, path));

export const watchedBases =(scope: Scope): string[] => [...new Set(DETECTORS.filter((row) => row.scope === scope).map((row) => row.base))];
