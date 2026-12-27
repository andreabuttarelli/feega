import { grammarOf } from './code-lang';

type Highlighter = typeof import('highlight.js/lib/core').default;

let loaded: Highlighter | null = null;

export async function loadHighlight(): Promise<void> {
  if (loaded) {
    return;
  }
  const [core, xml, css, javascript, typescript, json, bash] = await Promise.all([
    import('highlight.js/lib/core'),
    import('highlight.js/lib/languages/xml'),
    import('highlight.js/lib/languages/css'),
    import('highlight.js/lib/languages/javascript'),
    import('highlight.js/lib/languages/typescript'),
    import('highlight.js/lib/languages/json'),
    import('highlight.js/lib/languages/bash')
  ]);
  const engine = core.default;
  engine.registerLanguage('xml', xml.default);
  engine.registerLanguage('css', css.default);
  engine.registerLanguage('javascript', javascript.default);
  engine.registerLanguage('typescript', typescript.default);
  engine.registerLanguage('json', json.default);
  engine.registerLanguage('bash', bash.default);
  loaded = engine;
}

export const isHighlightLoaded = (): boolean => loaded !== null;

export function highlighted(code: string, lang: string): string | null {
  const grammar = grammarOf(lang);
  if (!loaded || !grammar) {
    return null;
  }

  return loaded.highlight(code, { language: grammar, ignoreIllegals: true }).value;
}
