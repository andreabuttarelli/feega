import { applyEdits, Refusal, type Edit } from './apply';
import { seoEdits, type Changes } from './seo/index';
import type { Source } from './match';

export interface RepoPort {
  head(): Promise<string>;
  files(): Promise<Source[]>;
  commit(files: Source[], message: string, parent: string): Promise<string>;
}

export type Snapshot = { head: string; files: Source[] };

export type Committed = { ok: true; sha: string; changed: string[] } | { ok: false; refusal: Refusal; edit: Edit };

export enum Surface {
  Studio = 'studio',
  Chrome = 'chrome-extension',
  Editor = 'editor'
}

const SURFACE_NAME: Record<Surface, string> = {
  [Surface.Studio]: 'Feega Studio',
  [Surface.Chrome]: 'Feega Chrome extension',
  [Surface.Editor]: 'Feega editor'
};

export const surfaceOf = (value: unknown): Surface => Object.values(Surface).find((surface) => surface === value) ?? Surface.Studio;

export const trailerOf = (surface: Surface): string => `Edited-with: ${SURFACE_NAME[surface]}`;

const SUBJECT = 'Edit site text';

export async function snapshotOf(port: RepoPort): Promise<Snapshot> {
  const head = await port.head();

  return { head, files: await port.files() };
}

export type Editor = { name: string; email: string };

const EDITOR_TRAILER = 'Feega-Editor';
const MAX_IDENTITY = 100;
const plain = (text: string) => text.replace(/[\r\n<>]+/g, ' ').trim().slice(0, MAX_IDENTITY);

const editorLine = (editor?: Editor) => (editor ? [`${EDITOR_TRAILER}: ${plain(editor.name)} <${plain(editor.email)}>`] : []);

const seoLine = ({ route, changes }: SeoPlan) => `- ${route}: SEO ${Object.keys(changes).join(', ')}`;

const messageOf = (edits: Edit[], surface: Surface, editor?: Editor, seo: SeoPlan[] = []) => [SUBJECT, '', ...edits.map(({ file, before, after }) => `- ${file}: "${before}" -> "${after}"`), ...seo.map(seoLine), '', trailerOf(surface), ...editorLine(editor)].join('\n');

export type SeoPlan = { route: string; changes: Changes; root?: string };

const within = (root: string | undefined, path: string) => (root && path.startsWith(`${root}/`) ? path.slice(root.length + 1) : null);

const scoped = (files: Source[], root?: string): Source[] => (root ? files.flatMap((file) => (within(root, file.path) ? [{ path: within(root, file.path)!, text: file.text }] : [])) : files);

const rooted = (files: Source[], root?: string): Source[] => (root ? files.map((file) => ({ path: `${root}/${file.path}`, text: file.text })) : files);

const SEO_REFUSED = { file: '', before: '', after: '', occurrence: 0 };

const overlay = (files: Source[], changed: Source[]): Source[] => [...files.filter((file) => !changed.some((one) => one.path === file.path)), ...changed];

export async function commitEdits(port: RepoPort, edits: Edit[], editor?: Editor, surface: Surface = Surface.Studio, seo: SeoPlan[] = []): Promise<Committed> {
  const { head, files } = await snapshotOf(port);
  const applied = applyEdits(files, edits);
  if (!applied.ok) {
    return applied;
  }
  let current = overlay(files, applied.files);
  const touched = new Map(applied.files.map((file) => [file.path, file]));
  for (const plan of seo) {
    const out = seoEdits(scoped(current, plan.root), plan.route, plan.changes);
    if (!out.ok) {
      return { ok: false, refusal: Refusal.Seo, edit: { ...SEO_REFUSED, file: plan.route, before: out.reason } };
    }
    const written = rooted(out.files, plan.root);
    written.forEach((file) => touched.set(file.path, file));
    current = overlay(current, written);
  }
  const changedFiles = [...touched.values()];
  const sha = await port.commit(changedFiles, messageOf(edits, surface, editor, seo), head);

  return { ok: true, sha, changed: changedFiles.map(({ path }) => path) };
}
