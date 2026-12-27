declare module '*?worker&inline' {
  const Worker: new () => globalThis.Worker;
  export default Worker;
}

interface ImportMeta {
  glob: (pattern: string, options: { query: string; import: string }) => Record<string, () => Promise<string>>;
}

declare module '*.css?inline' {
  const css: string;
  export default css;
}

declare module '*?raw' {
  const text: string;
  export default text;
}
