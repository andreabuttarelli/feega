import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PLUGIN = resolve(ROOT, 'plugins/feega');
const MCP_URL = 'https://oh.feega.app/mcp';
const SKILLS_DIR = 'skills';
const SKILL_FILE = 'skills/feega/SKILL.md';
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SEMVER = /^\d+\.\d+\.\d+$/;
const PNG_WIDTH_AT = 16;
const MIN_LOGO_PX = 128;

const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const inPlugin = (path: string) => resolve(PLUGIN, path);

const claude = json(inPlugin('.claude-plugin/plugin.json'));
const cursor = json(inPlugin('.cursor-plugin/plugin.json'));
const codex = json(inPlugin('.codex-plugin/plugin.json'));
const antigravity = json(inPlugin('.antigravity-plugin/plugin.json'));

const MCP_FILES = [inPlugin('.mcp.json'), inPlugin('mcp.json'), inPlugin('mcp_config.json')];

function frontmatter(path: string): Record<string, string> {
  const block = readFileSync(path, 'utf8').match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
  return Object.fromEntries(block.split('\n').map((line) => [line.split(':')[0].trim(), line.slice(line.indexOf(':') + 1).trim()]));
}

describe('one source of truth', () => {
  it('every MCP config points at the same URL', () => {
    for (const path of MCP_FILES) {
      expect(json(path).mcpServers.feega.url, path).toBe(MCP_URL);
    }
  });

  it('Cursor and Codex read the shared MCP files', () => {
    expect(inPlugin(cursor.mcpServers)).toBe(inPlugin('mcp.json'));
    expect(inPlugin(codex.mcpServers)).toBe(inPlugin('.mcp.json'));
  });

  it('every manifest finds both skill folders', () => {
    expect(existsSync(inPlugin(SKILL_FILE))).toBe(true);
    expect(claude.skills).toEqual(['./skills/feega', './skills/feega-test']);
    expect(inPlugin(cursor.skills)).toBe(inPlugin(SKILLS_DIR));
    expect(inPlugin(codex.skills)).toBe(inPlugin(SKILLS_DIR));
    expect(antigravity.skills).toBeUndefined();
  });

  it('every manifest carries the Claude version', () => {
    for (const manifest of [cursor, codex, antigravity]) {
      expect(manifest.version).toBe(claude.version);
    }
  });

  it('the Gemini extension is not built', () => {
    expect(existsSync(resolve(ROOT, 'gemini-extension.json'))).toBe(false);
  });
});

describe('Cursor plugin', () => {
  it('has a kebab-case name and a logo', () => {
    expect(cursor.name).toMatch(KEBAB);
    expect(cursor.version).toMatch(SEMVER);
    expect(existsSync(inPlugin(cursor.logo))).toBe(true);
  });

  it('is listed in the root marketplace', () => {
    const market = json(resolve(ROOT, '.cursor-plugin/marketplace.json'));
    expect(market.name).toMatch(KEBAB);
    expect(market.owner.name).toBeTruthy();
    const entry = market.plugins.find((p: { name: string }) => p.name === cursor.name);
    expect(existsSync(resolve(ROOT, entry.source, '.cursor-plugin/plugin.json'))).toBe(true);
  });
});

describe('Codex plugin', () => {
  it('has name, version, description and interface', () => {
    expect(codex.name).toMatch(KEBAB);
    expect(codex.version).toMatch(SEMVER);
    expect(codex.description).toBeTruthy();
    expect(codex.interface.displayName).toBeTruthy();
    expect(codex.interface.category).toBeTruthy();
  });

  it('is listed in the repo marketplace with policy and category', () => {
    const market = json(resolve(ROOT, '.agents/plugins/marketplace.json'));
    expect(market.name).toMatch(KEBAB);
    const entry = market.plugins.find((p: { name: string }) => p.name === codex.name);
    expect(entry.source.source).toBe('local');
    expect(entry.source.path.startsWith('./')).toBe(true);
    expect(existsSync(resolve(ROOT, entry.source.path, '.codex-plugin/plugin.json'))).toBe(true);
    expect(entry.policy.installation).toBe('AVAILABLE');
    expect(entry.policy.authentication).toBeTruthy();
    expect(entry.category).toBeTruthy();
  });
});

describe('Antigravity plugin', () => {
  it('has the Marketplace fields', () => {
    expect(antigravity.name).toMatch(KEBAB);
    expect(antigravity.displayName).toBeTruthy();
    expect(antigravity.description).toBeTruthy();
    expect(antigravity.version).toMatch(SEMVER);
    expect(antigravity.author.url.startsWith('https://')).toBe(true);
    expect(antigravity.homepage.startsWith('https://')).toBe(true);
  });

  it('has a logo of at least 128px', () => {
    const logo = readFileSync(inPlugin(antigravity.logo));
    expect(logo.readUInt32BE(PNG_WIDTH_AT)).toBeGreaterThanOrEqual(MIN_LOGO_PX);
  });
});

describe('Kiro power', () => {
  it('has POWER.md frontmatter and a root mcp.json', () => {
    const meta = frontmatter(inPlugin('POWER.md'));
    expect(meta.name).toMatch(KEBAB);
    expect(meta.displayName).toBeTruthy();
    expect(meta.description).toBeTruthy();
    expect(meta.author).toBeTruthy();
  });
});

describe('Copilot', () => {
  it('reads the Claude layout unchanged', () => {
    expect(existsSync(inPlugin('plugin.json'))).toBe(false);
    expect(existsSync(resolve(ROOT, '.claude-plugin/marketplace.json'))).toBe(true);
  });
});
