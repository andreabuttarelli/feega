import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const CONTENT_DIRS = ['src/content/posts', 'src/content/usecases'];
const USE_CASES_DIR = 'src/content/usecases';
const ARCHIVED_FLAG = /^archived: true$/m;
const TAG_LINE = /^tags: \[(.*)\]$/m;

export const MIN_TAG_POSTS = 3;

export const tagSlug = (tag) => tag.toLowerCase().replace(/[^a-z0-9]+/g, '-');

const tagsOf = (source) =>
  (TAG_LINE.exec(source)?.[1] ?? '')
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);

const liveEntries = () =>
  CONTENT_DIRS.flatMap((dir) =>
    readdirSync(resolve(process.cwd(), dir)).flatMap((name) => {
      const source = readFileSync(resolve(process.cwd(), dir, name), 'utf8');
      return ARCHIVED_FLAG.test(source) ? [] : [{ id: `${dir}/${name}`, dir, source }];
    })
  );

export function tagPosts() {
  const posts = new Map();

  for (const { id, source } of liveEntries()) {
    for (const slug of new Set(tagsOf(source).map(tagSlug))) {
      posts.set(slug, new Set([...(posts.get(slug) ?? []), id]));
    }
  }

  return posts;
}

export const tagPostCounts = () => new Map([...tagPosts()].map(([slug, ids]) => [slug, ids.size]));

export const thinTagPaths = () =>
  [...tagPostCounts()].filter(([, n]) => n < MIN_TAG_POSTS).map(([slug]) => `/tags/${slug}/`);

const isSubset = (small, big) => [...small].every((id) => big.has(id));

export function duplicateTagPaths() {
  const useCases = new Set(liveEntries().filter((e) => e.dir === USE_CASES_DIR).map((e) => e.id));
  const kept = [useCases];
  const duplicates = [];
  const candidates = [...tagPosts()]
    .filter(([, ids]) => ids.size >= MIN_TAG_POSTS)
    .sort(([a, x], [b, y]) => y.size - x.size || a.localeCompare(b));

  for (const [slug, ids] of candidates) {
    if (kept.some((listing) => isSubset(ids, listing))) {
      duplicates.push(`/tags/${slug}/`);
      continue;
    }
    kept.push(ids);
  }

  return duplicates;
}

export const unindexedTagPaths = () => [...thinTagPaths(), ...duplicateTagPaths()];
