export type EditorAsset = { type: string; cache: string };

export const NEVER_CACHED = 'no-store';

const SCRIPT = 'text/javascript';
const STYLE = 'text/css';
const FONT = 'font/woff2';
const KEPT_FOR_GOOD = 'private, max-age=31536000, immutable';
const CHUNK = /^\/panel-chunks\/[\w-]+\.(js|css|woff2)$/;

const CHUNK_TYPES: Record<string, string> = {
  js: SCRIPT,
  css: STYLE,
  woff2: FONT
};

const FIXED = new Map<string, EditorAsset>([
  ['/panel.js', { type: SCRIPT, cache: NEVER_CACHED }],
  ['/panel.css', { type: STYLE, cache: NEVER_CACHED }]
]);

export const editorAsset = (path: string): EditorAsset | null => {
  const fixed = FIXED.get(path);
  if (fixed) {
    return fixed;
  }

  const match = CHUNK.exec(path);
  if (!match) {
    return null;
  }

  return { type: CHUNK_TYPES[match[1]], cache: KEPT_FOR_GOOD };
};
