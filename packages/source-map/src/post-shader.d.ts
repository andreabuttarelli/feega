export const SHADER_ATTR: string;

export function watchPosts(win: Window & typeof globalThis, root: ParentNode, stills?: () => Promise<{ STILLS: Record<string, string> }>): { destroy(): void };

export function withSharpPosts<T>(doc: Document, scale: number, draw: () => Promise<T>): Promise<T>;
