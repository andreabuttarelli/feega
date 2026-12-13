import { ArticleKind, VisualKind, table, type Article, type FlowLane, type Question, type Rich, type Source } from '../alternative';
import { BUTTON_DIFF, OWN_STEPS, PROPERTIES_VISUAL, TAILWIND_DIFF } from '../rich/shared';
import { cite } from '../extras/sources';
import { FEEGA_ROWS, FEEGA_SOURCES, type Aspect } from './feega';

export const VS_CHECKED = '2026-12-13';

export type Fact = { readonly text: string; readonly source: Source };

export type Beat = { readonly heading: string; readonly paragraphs: readonly [string, string] };

export type Competitor = {
  readonly slug: string;
  readonly name: string;
  readonly forWhom: string;
  readonly verdict: string;
  readonly facts: Readonly<Record<Aspect, Fact>>;
  readonly pickThem: readonly string[];
  readonly pickFeega: readonly string[];
  readonly beats: readonly [Beat, Beat, Beat];
  readonly theirFlow: FlowLane;
  readonly cost: readonly string[];
  readonly mistakes: readonly Question[];
  readonly questions: readonly Question[];
  readonly closing: string;
};

const ASPECTS: readonly Aspect[] = ['what', 'where', 'price', 'openSource', 'frameworks', 'writes', 'ai', 'collab'];

const ASPECT_LABELS: Readonly<Record<Aspect, string>> = {
  what: 'What it is',
  where: 'Where you work',
  price: 'Price, as of December 2026',
  openSource: 'Open source',
  frameworks: 'Frameworks',
  writes: 'Writes to your source code',
  ai: 'AI and credits',
  collab: 'Collaboration'
};

const withSource = (f: Fact): string => `${f.text} (${cite(f.source)})`;

const uniqueSources = (sources: readonly Source[]): Source[] => [...new Map(sources.map((s) => [s.href, s])).values()];

const snapshotOf = (c: Competitor): string =>
  table(
    ['', c.name, 'Feega'],
    ASPECTS.map((a) => [ASPECT_LABELS[a], withSource(c.facts[a]), FEEGA_ROWS[a]])
  );

const richOf = (c: Competitor): Rich => {
  const [one, two, three] = c.beats;

  return {
    verdict: c.verdict,
    snapshotHeading: `Feega and ${c.name} side by side`,
    snapshot: snapshotOf(c),
    highlights: [
      { ...one, visual: PROPERTIES_VISUAL, caption: 'Feega as a panel in your editor, with the Properties bar for the selected element.' },
      { ...two, visual: TAILWIND_DIFF, caption: 'What Feega hands you: a plain diff in your files.' },
      {
        ...three,
        visual: {
          kind: VisualKind.Flow,
          them: c.theirFlow,
          us: { title: 'Feega', steps: ['Open your project', 'Click and edit', 'Read the diff', 'Commit with your own tools'] }
        },
        caption: 'Neutral illustration of the two workflows.'
      }
    ],
    cost: { heading: `What ${c.name} and Feega cost`, paragraphs: c.cost },
    stepsHeading: 'Try Feega on your project in five steps',
    steps: OWN_STEPS,
    closing: c.closing,
    moreQuestions: c.questions
  };
};

export const vsArticle = (c: Competitor): Article => ({
  kind: ArticleKind.Single,
  title: `Feega vs ${c.name}: which one fits your project | Feega`,
  description: `Feega and ${c.name} compared on price, open source, frameworks, writing to your source code and AI, with a source for every claim about ${c.name}.`,
  heading: `Feega vs ${c.name}`,
  hook: c.forWhom,
  lead: c.verdict,
  pickThem: { name: c.name, points: c.pickThem },
  pickFeega: c.pickFeega,
  sections: [],
  mistakes: c.mistakes,
  questions: SHARED_QUESTIONS(c.name),
  sources: uniqueSources([...ASPECTS.map((a) => c.facts[a].source), ...FEEGA_SOURCES]),
  rich: richOf(c),
  checked: VS_CHECKED
});

const SHARED_QUESTIONS = (name: string): readonly Question[] => [
  { q: `Can I use Feega and ${name} on the same project?`, a: 'Feega writes plain files in your repo and never commits, so it can sit next to any tool that also works on those files. Commit between sessions to keep each diff easy to read.' },
  { q: 'What does Feega not do?', a: 'It is not for drawing from scratch. Angular, Create React App and plain static HTML without Vite are not supported, and CSS-in-JS libraries are not documented.' },
  { q: `Is this comparison neutral?`, a: `We make Feega, so read our column with that in mind. Every claim about ${name} links to the page it comes from, and the date is on this page. If something is wrong, write to hi@feega.app.` }
];
