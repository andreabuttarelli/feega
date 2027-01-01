import { parseComponent } from './component';
import { blankConnector, parseConnector, serializeConnector } from './connector';
import { DEFAULT_FRAME, frameSource } from './frame';
import { ItemKind } from './model';
import { SHAPES, ShapeId, blankShape, parseShape, serializeShape } from './shape';
import { blankView, parseView, serializeView } from './view';

export type LinkContent = { url: string; title: string; domain: string; image: string };

export enum Inner {
  None = 'none',
  Source = 'source',
  App = 'app'
}

type KindSpec = {
  label: string;
  inner: Inner;
  ext: string;
  size: { w: number; h: number };
  blank: string;
  valid: (content: string) => boolean;
};

export const IMAGE_MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml' };

export const parseLink = (content: string): LinkContent | null => {
  try {
    const raw = JSON.parse(content);
    if (typeof raw?.url !== 'string' || !/^https?:\/\//i.test(raw.url)) {
      return null;
    }

    return { url: raw.url, title: String(raw.title ?? ''), domain: String(raw.domain ?? ''), image: String(raw.image ?? '') };
  } catch {
    return null;
  }
};

export const linkContent = (url: string): string => {
  const domain = new URL(url).hostname.replace(/^www\./, '');

  return JSON.stringify({ url, title: '', domain, image: '' });
};

const anyText = () => true;

const DEFAULT_VIEW_SIZE = { w: 390, h: 844 };

export const KINDS: Record<ItemKind, KindSpec> = {
  [ItemKind.Text]: { label: 'Text', inner: Inner.None, ext: 'txt', size: { w: 280, h: 60 }, blank: 'Text', valid: anyText },
  [ItemKind.Doc]: { label: 'Doc', inner: Inner.None, ext: 'md', size: { w: 420, h: 520 }, blank: '# Untitled\n\n', valid: anyText },
  [ItemKind.Link]: { label: 'Link', inner: Inner.None, ext: 'json', size: { w: 320, h: 120 }, blank: '', valid: (content) => parseLink(content) !== null },
  [ItemKind.Frame]: { label: 'Frame', inner: Inner.Source, ext: 'tsx', size: DEFAULT_FRAME, blank: frameSource(DEFAULT_FRAME), valid: anyText },
  [ItemKind.View]: { label: 'App view', inner: Inner.App, ext: 'json', size: DEFAULT_VIEW_SIZE, blank: serializeView(blankView('/', null)), valid: (content) => parseView(content) !== null },
  [ItemKind.Component]: { label: 'Component', inner: Inner.Source, ext: 'json', size: { w: 420, h: 200 }, blank: '', valid: (content) => parseComponent(content) !== null },
  [ItemKind.Image]: { label: 'Image', inner: Inner.None, ext: 'png', size: { w: 360, h: 240 }, blank: '', valid: (content) => content.startsWith('data:image/') },
  [ItemKind.Shape]: { label: 'Shape', inner: Inner.None, ext: 'json', size: SHAPES[ShapeId.Rect].defaultSize, blank: serializeShape(blankShape()), valid: (content) => parseShape(content) !== null },
  [ItemKind.Connector]: { label: 'Connector', inner: Inner.None, ext: 'json', size: { w: 240, h: 80 }, blank: serializeConnector(blankConnector()), valid: (content) => parseConnector(content) !== null }
};

export const extOfImage = (name: string): string | null => {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';

  return ext in IMAGE_MIME ? ext : null;
};

const HEADING = /^# +/;

export const headingOf = (content: string): string | null => (HEADING.test(content) ? content.replace(HEADING, '') : null);
