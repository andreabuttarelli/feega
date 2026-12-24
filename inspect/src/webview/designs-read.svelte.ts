import { ToHost, type DesignsAnswer } from '../messages';
import { designVersion } from './designs-list.svelte';

type Detail = NonNullable<DesignsAnswer['detail']>;

type Ask = { kind: ToHost.DesignsFiles; project: string } | { kind: ToHost.DesignsFile; file: string } | { kind: ToHost.DesignsPictures; file: string; ids: string[] };

const PROJECT_KEY = 'feega.figma.project.v1';
const FRAMES_PER_READ = 24;

const remembered = (): string => {
  try {
    return localStorage.getItem(PROJECT_KEY) ?? '';
  } catch {
    return '';
  }
};

export const reads = $state<{ project: string; files: NonNullable<DesignsAnswer['files']> | null; detail: Detail | null; pictures: Record<string, string | null>; latest: Record<string, string | null>; known: Record<string, Detail>; error: string | null }>({ project: remembered(), files: null, detail: null, pictures: {}, latest: {}, known: {}, error: null });

export const wire: { send: (message: Ask) => void } = { send: () => undefined };

let opening: string | null = null;

export function askFiles(project: string) {
  reads.project = project.trim();
  reads.error = null;
  try {
    localStorage.setItem(PROJECT_KEY, reads.project);
  } catch {
    reads.error = null;
  }
  wire.send({ kind: ToHost.DesignsFiles, project: reads.project });
}

export function openFile(key: string) {
  opening = key;
  reads.detail = null;
  reads.error = null;
  wire.send({ kind: ToHost.DesignsFile, file: key });
}

export function checkVersion(key: string) {
  wire.send({ kind: ToHost.DesignsFile, file: key });
}

export function closeFile() {
  opening = null;
  reads.detail = null;
}

export function askPictures(file: string, ids: string[]) {
  const missing = ids.filter((id) => reads.pictures[`${file}|${id}`] === undefined).slice(0, FRAMES_PER_READ);
  if (missing.length > 0) {
    wire.send({ kind: ToHost.DesignsPictures, file, ids: missing });
  }
}

export function heardDesigns(answer: DesignsAnswer) {
  if (answer.error) {
    reads.error = answer.error;
    return;
  }
  if (answer.files) {
    reads.files = answer.files;
  }
  if (answer.detail) {
    reads.known = { ...reads.known, [answer.detail.key]: answer.detail };
    reads.latest = { ...reads.latest, [answer.detail.key]: answer.detail.version };
    designVersion(answer.detail.key, answer.detail.version);
    if (opening === answer.detail.key) {
      reads.detail = answer.detail;
    }
  }
  if (answer.pictures && answer.file) {
    const file = answer.file;
    reads.pictures = { ...reads.pictures, ...Object.fromEntries(Object.entries(answer.pictures).map(([id, url]) => [`${file}|${id}`, url])) };
  }
}
