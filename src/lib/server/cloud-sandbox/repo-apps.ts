import { appChoicesIn, FRAMEWORK_LABELS, planFile, textsWanted } from '../../../../packages/dev-run/src/run-plan';

export type RepoApp = { app: string; name: string; framework: string };

export type RepoPort = {
  treeAt: (repo: string, commit: string) => Promise<{ path: string; sha: string }[]>;
  blobText: (repo: string, sha: string) => Promise<string>;
};

const ROOT = '.';
const MAX_MANIFESTS_READ = 40;
const NOT_AN_APP_FOLDERS = new Set(['test', 'tests', '__tests__', 'fixtures', 'fixture', '__fixtures__', 'e2e', 'template', 'templates', 'example', 'examples', 'sample', 'samples', 'demo', 'demos', 'playground']);

const inNotAnApp = (path: string): boolean => path.split('/').slice(0, -1).some((segment) => NOT_AN_APP_FOLDERS.has(segment.toLowerCase()));

function nameOf(dir: string, manifest: string | undefined, repo: string): string {
  const declared = manifest ? (JSON.parse(manifest) as { name?: unknown }).name : null;
  if (typeof declared === 'string' && declared) {
    return declared;
  }

  return (dir || repo).split('/').pop() as string;
}

export async function appsOfRepo(port: RepoPort, repo: string, commit: string): Promise<RepoApp[]> {
  const tree = (await port.treeAt(repo, commit)).filter(({ path }) => !inNotAnApp(path));
  const shaOf = new Map(tree.map(({ path, sha }) => [path, sha]));
  const files = tree.map(({ path }) => path).filter(planFile);
  const manifests = textsWanted(files).filter((path) => path.endsWith('package.json')).slice(0, MAX_MANIFESTS_READ);
  const texts = Object.fromEntries(await Promise.all(manifests.map(async (path) => [path, await port.blobText(repo, shaOf.get(path) as string)] as const)));

  return appChoicesIn({ files, texts }).map(({ dir, framework }) => ({
    app: dir || ROOT,
    name: nameOf(dir, texts[dir ? `${dir}/package.json` : 'package.json'], repo),
    framework: FRAMEWORK_LABELS[framework]
  }));
}
