import { Kind, kindOf, pathsOfDrop, type Candidate } from '../attachments';
import { mimeOfName } from './ai-images';

export type Intake = Candidate & { file?: File; data?: string };

export type PathOf = (file: File) => string | undefined;

export type DropSource = { types: readonly string[]; getData: (type: string) => string; files: File[] };

export const URI_LIST = 'text/uri-list';
export const VSCODE_URI_LIST = 'application/vnd.code.uri-list';
export const RESOURCE_URLS = 'resourceurls';
const FILES = 'Files';

const DRAG_TYPES = [FILES, URI_LIST, VSCODE_URI_LIST, RESOURCE_URLS];

export const carriesFiles = (types: readonly string[]): boolean => DRAG_TYPES.some((type) => types.includes(type));

const nameOfPath = (path: string): string => path.split(/[\\/]/).pop() || path;

export function intakesOfFiles(files: File[], pathOf: PathOf = () => undefined): Intake[] {
  return files.map((file) => {
    const path = pathOf(file);
    const image = kindOf(file.name, file.type) === Kind.Image;
    if (path && !image) {
      return { name: file.name, mimeType: file.type, size: file.size, path };
    }

    return { name: file.name, mimeType: file.type || mimeOfName(file.name), size: file.size, file };
  });
}

export function intakesOfDrop(source: DropSource, pathOf?: PathOf): Intake[] {
  const paths = pathsOfDrop({ uriList: source.getData(URI_LIST), vscodeUriList: source.getData(VSCODE_URI_LIST), resourceUrls: source.getData(RESOURCE_URLS) });
  if (paths.length) {
    return paths.map((path) => ({ name: nameOfPath(path), mimeType: '', size: 0, path }));
  }

  return intakesOfFiles(source.files, pathOf);
}
