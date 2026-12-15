import { readFile } from 'node:fs/promises';
import { RULES, type PageProblems } from '../../inspect/src/webview/site-issues';

export const COMMENT_MARKER = '<!-- feega-pr-check -->';

const PULL_REF = /^refs\/pull\/(\d+)\//;
const PIPE = /\|/g;
const BREAKS = /\s*\n\s*/g;

export type PrTarget = { repo: string; pr: number };

export type Comments = {
  list: () => Promise<{ id: number; body: string }[]>;
  create: (body: string) => Promise<void>;
  update: (id: number, body: string) => Promise<void>;
};

const cell = (text: string): string => text.replace(BREAKS, ' ').replace(PIPE, '\\|');

const code = (text: string | null): string => (text ? `\`${cell(text)}\`` : '');

const title = (count: number): string => {
  if (count === 0) {
    return 'Feega: no design problems in this PR';
  }

  return `Feega: ${count} design ${count === 1 ? 'problem' : 'problems'} in this PR`;
};

export function prComment(pages: PageProblems[]): string {
  const rows = pages.flatMap((page) => page.issues.map((issue) => `| ${code(page.route)} | ${RULES[issue.kind].label} | ${cell(issue.message)} | ${code(issue.src)} |`));
  const table = rows.length ? ['', '| Page | Problem | Reason | File |', '| --- | --- | --- | --- |', ...rows] : [];

  return [COMMENT_MARKER, `### ${title(rows.length)}`, ...table].join('\n');
}

export function prTargetOf(flags: { repo?: string; pr?: number }, env: Record<string, string | undefined>): PrTarget | null {
  const repo = flags.repo ?? env.GITHUB_REPOSITORY;
  const pr = flags.pr ?? Number(PULL_REF.exec(env.GITHUB_REF ?? '')?.[1]);

  return repo && Number.isInteger(pr) && pr > 0 ? { repo, pr } : null;
}

export async function postPrComment(comments: Comments, body: string): Promise<void> {
  const own = (await comments.list()).find((comment) => comment.body.includes(COMMENT_MARKER));
  if (own) {
    return comments.update(own.id, body);
  }

  return comments.create(body);
}

export type Gh = (args: string[], input?: string) => Promise<string>;

export function ghComments(gh: Gh, { repo, pr }: PrTarget): Comments {
  const path = `repos/${repo}/issues/${pr}/comments`;
  const send = (method: string, endpoint: string, body: string) => gh(['api', '--method', method, endpoint, '--input', '-'], JSON.stringify({ body })).then(() => undefined);

  return {
    list: async () => JSON.parse(await gh(['api', '--paginate', '--slurp', path])).flat(),
    create: (body) => send('POST', path, body),
    update: (id, body) => send('PATCH', `repos/${repo}/issues/comments/${id}`, body)
  };
}

type PrRun = { file: string; flags: { repo?: string; pr?: number }; env: Record<string, string | undefined>; gh: Gh; say: (line: string) => void };

export async function runPrComment({ file, flags, env, gh, say }: PrRun): Promise<number> {
  const target = prTargetOf(flags, env);
  if (!target) {
    say('feega: no pull request: pass --repo and --pr, or run inside a pull_request workflow');
    return 1;
  }

  try {
    const pages: PageProblems[] = JSON.parse(await readFile(file, 'utf8'));
    await postPrComment(ghComments(gh, target), prComment(pages));
    say(`feega: commented on ${target.repo}#${target.pr}`);

    return 0;
  } catch (error) {
    say(`feega: ${(error as Error).message}`);

    return 1;
  }
}
