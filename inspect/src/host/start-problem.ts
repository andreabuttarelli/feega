import { plain } from './dev-output';

export type StartProblem = { sentence: string };

type Found = string[];

type Row = { pattern: RegExp; sentence: (found: Found) => string };

export const NODE_NOT_GOT = 'Feega could not download Node from nodejs.org. check the network or the proxy.';
export const nodeNeedsMacOS = (version: string): string => `this site needs Node. Feega can get it on macOS ${version} or newer.`;

const NO_DEV_SCRIPT = 'package.json has no dev script.';
const FILE_URL = /^file:\/\//;

const PORT = /EADDRINUSE[^\n]*?:(\d{2,5})\b|[Pp]ort (\d{2,5}) is (?:already )?in use/;
const NODE_NEEDED = /(?:requires|needs) Node(?:\.js)?(?: version)?:? ?((?:>=|\^|~)? ?\d+(?:\.\d+)*\+?)|Node\.js version ((?:>=|\^|~)? ?\d+(?:\.\d+)*\+?) or higher|EBADENGINE[\s\S]*?required: \{ node: '([^']+)'/i;
const NO_PACKAGE = /'((?:@[^'@\s]+\/)?[^'@\s]+)(?:@[^']*)?' is not in this registry|404 Not Found - GET https?:\/\/[^/\s]+\/(\S+?) - Not [Ff]ound|404[^\n]*?'((?:@[^'@\s]+\/)?[^'@\s]+)@[^']*' could not be found/;
const NETWORK = /ENOTCACHED|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ECONNREFUSED|ECONNRESET|ENETUNREACH|network (?:request|error)/i;
const NO_SCRIPT = /Missing script: "?dev"?|no dev script/i;
const NOT_INSTALLED = /ERR_MODULE_NOT_FOUND|Cannot find (?:module|package)|(?:vite|next|nuxt|astro|svelte-kit|webpack): (?:command )?not found|command not found: (?:vite|next|nuxt|astro|svelte-kit)|[Dd]ependencies (?:aren't|are not) installed/;
const CONFIG_FILE = /((?:file:\/\/)?[^\s()'"?]*(?:svelte|vite|next|nuxt|astro|tailwind|postcss|webpack)\.config\.[cm]?[jt]s)\??[^\s:)]*:(\d+)(?::(\d+))?/;

const SEVERAL_APPS = /This repository holds \d+ apps/;

const ROWS: Row[] = [
  { pattern: new RegExp(NODE_NOT_GOT), sentence: () => NODE_NOT_GOT },
  { pattern: /Feega can get it on macOS ([\d.]+) or newer/, sentence: ([version]) => nodeNeedsMacOS(version) },
  { pattern: SEVERAL_APPS, sentence: () => 'this folder holds several apps and none is chosen.' },
  { pattern: PORT, sentence: ([port]) => `another project uses port ${port}.` },
  { pattern: NODE_NEEDED, sentence: ([range]) => `this project needs Node ${range}.` },
  { pattern: NO_PACKAGE, sentence: ([name]) => `the package ${name} does not exist. remove it or change its name.` },
  { pattern: NETWORK, sentence: () => 'there is no network, so the packages cannot be downloaded.' },
  { pattern: NO_SCRIPT, sentence: () => NO_DEV_SCRIPT },
  { pattern: NOT_INSTALLED, sentence: () => 'the packages are not installed yet.' },
  { pattern: CONFIG_FILE, sentence: ([path, line]) => `${path.replace(FILE_URL, '').split('/').pop()}, line ${line}, has an error.` }
];

const FALLBACK = 'the project does not start.';

export const problemOf = (log: string): StartProblem => {
  const text = plain(log);
  for (const row of ROWS) {
    const found = text.match(row.pattern);
    if (found) {
      return { sentence: row.sentence(found.slice(1).filter(Boolean)) };
    }
  }

  return { sentence: FALLBACK };
};
