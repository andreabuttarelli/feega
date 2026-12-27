type VitePlugin = { name: string };

export function dropProjectPlugin(editorPlugin: VitePlugin): VitePlugin & { configResolved(config: { plugins: VitePlugin[] }): void };
export function freshBridge(dir: string): VitePlugin;
