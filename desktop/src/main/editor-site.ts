const EDITOR_HOST = 'localhost';

export function editorSiteUrl(url: string): string {
  if (!URL.canParse(url)) {
    return url;
  }

  const editor = new URL(url);
  editor.hostname = EDITOR_HOST;

  return editor.toString();
}
