type ElectronVite = { resolveConfig: (inline: { root: string }, command: 'serve', mode: 'development') => Promise<{ config?: { renderer?: object } }> };

export declare function rendererConfigOf(dir: string, loadElectronVite: () => Promise<ElectronVite>): Promise<object | null>;
