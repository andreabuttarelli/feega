export type EditorAsset = { type: string; cache: string };

export const NEVER_CACHED = 'no-store';

const SCRIPT = 'text/javascript';
const KEPT_FOR_GOOD = 'private, max-age=31536000, immutable';
const CHUNK = /^\/panel-chunks\/[\w-]+\.js$/;

const FIXED = new Map<string, EditorAsset>([
  ['/panel.js', { type: SCRIPT, cache: NEVER_CACHED }],
  ['/panel.css', { type: 'text/css', cache: NEVER_CACHED }]
]);

export const editorAsset = (path: string): EditorAsset | null => FIXED.get(path) ?? (CHUNK.test(path) ? { type: SCRIPT, cache: KEPT_FOR_GOOD } : null);
