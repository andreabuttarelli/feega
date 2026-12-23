export type LocalEditor = { url: string; editorOrigin: string };

export function localEditorOf(address: string | undefined, development: boolean): LocalEditor | null {
  if (!development || !address) {
    return null;
  }

  try {
    return { url: address, editorOrigin: new URL(address).origin };
  } catch {
    return null;
  }
}
