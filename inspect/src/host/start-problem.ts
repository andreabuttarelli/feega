import { plain } from './dev-output';
import type { Source } from '../messages';

export enum ProblemAction {
  Install = 'install',
  Open = 'open',
  OtherPort = 'other-port',
  Retry = 'retry',
  Logs = 'logs',
  Link = 'link'
}

export type StartProblem = {
  sentence: string;
  action: { label: string; do: ProblemAction; at?: Source; url?: string };
};

type Found = string[];

type Row = { pattern: RegExp; problem: (found: Found) => StartProblem };

const PACKAGE_JSON: Source = { file: 'package.json', line: 1, col: 0 };
const NODE_DOWNLOAD = 'https://nodejs.org/en/download';
export const NODE_NOT_GOT = 'Feega could not download Node from nodejs.org. check the network or the proxy.';
export const nodeNeedsMacOS = (version: string): string => `this site needs Node. Feega can get it on macOS ${version} or newer.`;
const FILE_URL = /^file:\/\//;

const missingPackage = ([name]: Found): StartProblem => ({
  sentence: `the package ${name} does not exist. remove it or change its name.`,
  action: { label: 'open package.json', do: ProblemAction.Open, at: PACKAGE_JSON }
});

const noNetwork = (): StartProblem => ({
  sentence: 'there is no network, so the packages cannot be downloaded.',
  action: { label: 'try again', do: ProblemAction.Retry }
});

const nodeNotGot = (): StartProblem => ({
  sentence: NODE_NOT_GOT,
  action: { label: 'try again', do: ProblemAction.Retry }
});

const macOSTooOld = ([version]: Found): StartProblem => ({
  sentence: nodeNeedsMacOS(version),
  action: { label: 'get Node', do: ProblemAction.Link, url: NODE_DOWNLOAD }
});

const portBusy = ([port]: Found): StartProblem => ({
  sentence: `another project uses port ${port}.`,
  action: { label: 'use another port', do: ProblemAction.OtherPort }
});

const wrongNode = ([range]: Found): StartProblem => ({
  sentence: `this project needs Node ${range}.`,
  action: { label: 'get Node', do: ProblemAction.Link, url: NODE_DOWNLOAD }
});

const noDevScript = (): StartProblem => ({
  sentence: 'package.json has no dev script.',
  action: { label: 'open package.json', do: ProblemAction.Open, at: PACKAGE_JSON }
});

const notInstalled = (): StartProblem => ({
  sentence: 'the packages are not installed yet.',
  action: { label: 'install them', do: ProblemAction.Install }
});

const configError = ([path, line, col]: Found): StartProblem => ({
  sentence: `${path.split('/').pop()}, line ${line}, has an error.`,
  action: { label: 'show me', do: ProblemAction.Open, at: { file: path, line: Number(line), col: Number(col ?? 0) } }
});

const PORT = /EADDRINUSE[^\n]*?:(\d{2,5})\b|[Pp]ort (\d{2,5}) is (?:already )?in use/;
const NODE_NEEDED = /(?:requires|needs) Node(?:\.js)?(?: version)?:? ?((?:>=|\^|~)? ?\d+(?:\.\d+)*\+?)|Node\.js version ((?:>=|\^|~)? ?\d+(?:\.\d+)*\+?) or higher|EBADENGINE[\s\S]*?required: \{ node: '([^']+)'/i;
const NO_PACKAGE = /'((?:@[^'@\s]+\/)?[^'@\s]+)(?:@[^']*)?' is not in this registry|404 Not Found - GET https?:\/\/[^/\s]+\/(\S+?) - Not [Ff]ound|404[^\n]*?'((?:@[^'@\s]+\/)?[^'@\s]+)@[^']*' could not be found/;
const NETWORK = /ENOTCACHED|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ECONNREFUSED|ECONNRESET|ENETUNREACH|network (?:request|error)/i;
const NO_SCRIPT = /Missing script: "?dev"?|no dev script/i;
const NOT_INSTALLED = /ERR_MODULE_NOT_FOUND|Cannot find (?:module|package)|(?:vite|next|nuxt|astro|svelte-kit|webpack): (?:command )?not found|command not found: (?:vite|next|nuxt|astro|svelte-kit)|[Dd]ependencies aren't installed/;
const CONFIG_FILE = /((?:file:\/\/)?[^\s()'"?]*(?:svelte|vite|next|nuxt|astro|tailwind|postcss|webpack)\.config\.[cm]?[jt]s)\??[^\s:)]*:(\d+)(?::(\d+))?/;

const ROWS: Row[] = [
  { pattern: new RegExp(NODE_NOT_GOT), problem: nodeNotGot },
  { pattern: /Feega can get it on macOS ([\d.]+) or newer/, problem: macOSTooOld },
  { pattern: PORT, problem: portBusy },
  { pattern: NODE_NEEDED, problem: wrongNode },
  { pattern: NO_PACKAGE, problem: missingPackage },
  { pattern: NETWORK, problem: noNetwork },
  { pattern: NO_SCRIPT, problem: noDevScript },
  { pattern: NOT_INSTALLED, problem: notInstalled },
  { pattern: CONFIG_FILE, problem: ([path, line, col]) => configError([path.replace(FILE_URL, ''), line, col]) }
];

const FALLBACK: StartProblem = { sentence: 'the project does not start.', action: { label: 'show logs', do: ProblemAction.Logs } };

export const problemOf = (log: string): StartProblem => {
  const text = plain(log);
  for (const row of ROWS) {
    const found = text.match(row.pattern);
    if (found) {
      return row.problem(found.slice(1).filter(Boolean));
    }
  }

  return FALLBACK;
};
