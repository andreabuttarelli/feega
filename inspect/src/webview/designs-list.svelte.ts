import { designLinkIn, figmaKeyOf } from './design-link';
import type { ImportSource } from './import-sources';

export type DesignEntry = { source: ImportSource; url: string; name: string; at: number; inCode: boolean; version?: string | null };

const KEY = 'feega.designs.v1';
const MAX_KEPT = 40;

const read = (project: string): DesignEntry[] => {
  try {
    return JSON.parse(localStorage.getItem(`${KEY}.${project}`) ?? '[]');
  } catch {
    return [];
  }
};

const write = (project: string, list: DesignEntry[]) => {
  try {
    localStorage.setItem(`${KEY}.${project}`, JSON.stringify(list.slice(0, MAX_KEPT)));
  } catch {
    return;
  }
};

export const designs = $state<{ project: string; list: DesignEntry[]; current: string | null }>({ project: '', list: [], current: null });

export function designsFor(project: string) {
  designs.project = project;
  designs.list = read(project);
}

export function designSeen(url: string) {
  const link = designLinkIn(url);
  if (!link) {
    return;
  }
  const before = designs.list.find((one) => one.url === link.url);
  designs.current = link.url;
  designs.list = [{ ...link, at: Date.now(), inCode: before?.inCode ?? false, version: before?.version }, ...designs.list.filter((one) => one.url !== link.url)];
  write(designs.project, designs.list);
}

export function designInCode() {
  designs.list = designs.list.map((one) => (one.url === designs.current ? { ...one, inCode: true, version: null } : one));
  write(designs.project, designs.list);
}

export function designVersion(key: string, version: string | null) {
  const stamped = designs.list.map((one) => (one.inCode && one.version === null && figmaKeyOf(one.url) === key ? { ...one, version } : one));
  if (stamped.some((one, at) => one !== designs.list[at])) {
    designs.list = stamped;
    write(designs.project, designs.list);
  }
}
