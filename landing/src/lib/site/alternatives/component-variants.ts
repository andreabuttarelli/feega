import { ArticleKind, CalloutTone, DiffSign, VisualKind, diff, table, type Article, type Rich, type Shot, type Source } from './alternative';
import { cite } from './extras/sources';
import { OWN_STEPS } from './rich/shared';

export const VARIANTS_SLUG = 'storybook-alternatives';
export const VARIANTS_CHECKED = '2026-12-17';

const SB_REPO: Source = { label: 'Storybook on GitHub', href: 'https://github.com/storybookjs/storybook' };
const SB_STORIES: Source = { label: 'Storybook docs: writing stories', href: 'https://storybook.js.org/docs/writing-stories' };
const SB_CONTROLS: Source = { label: 'Storybook docs: controls', href: 'https://storybook.js.org/docs/essentials/controls' };
const SB_FRAMEWORKS: Source = { label: 'Storybook docs: frameworks', href: 'https://storybook.js.org/docs/get-started/frameworks' };
const SB_PUBLISH: Source = { label: 'Storybook docs: publish Storybook', href: 'https://storybook.js.org/docs/sharing/publish-storybook' };
const SB_VISUAL: Source = { label: 'Storybook docs: visual testing', href: 'https://storybook.js.org/docs/writing-tests/visual-testing' };
const SB_DOCS: Source = { label: 'Storybook docs: writing docs', href: 'https://storybook.js.org/docs/writing-docs' };
const SB_ADDONS: Source = { label: 'Storybook docs: addons', href: 'https://storybook.js.org/docs/addons' };
const SB_DECORATORS: Source = { label: 'Storybook docs: decorators', href: 'https://storybook.js.org/docs/writing-stories/decorators' };
const LADLE_INTRO: Source = { label: 'Ladle docs', href: 'https://ladle.dev/docs' };
const LADLE_STORIES: Source = { label: 'Ladle docs: stories', href: 'https://ladle.dev/docs/stories' };
const LADLE_CONTROLS: Source = { label: 'Ladle docs: controls', href: 'https://ladle.dev/docs/controls' };
const LADLE_ADDONS: Source = { label: 'Ladle docs: addons', href: 'https://ladle.dev/docs/addons' };
const LADLE_PROVIDERS: Source = { label: 'Ladle docs: providers', href: 'https://ladle.dev/docs/providers' };
const LADLE_REPO: Source = { label: 'Ladle on GitHub', href: 'https://github.com/tajo/ladle' };
const HISTOIRE_START: Source = { label: 'Histoire docs: getting started', href: 'https://histoire.dev/guide/getting-started' };
const HISTOIRE_REACT: Source = { label: 'Histoire docs: React stories', href: 'https://histoire.dev/guide/react/stories' };
const HISTOIRE_VUE: Source = { label: 'Histoire docs: Vue 3 stories', href: 'https://histoire.dev/guide/vue3/stories' };
const HISTOIRE_REPO: Source = { label: 'Histoire on GitHub', href: 'https://github.com/histoire-dev/histoire' };
const FEEGA_FOCUS: Source = { label: 'Feega docs: focus on a component', href: 'https://docs.feega.app/editing/focus/' };

const HERO: Shot = {
  src: '/img/alternatives/focus-variants-grid.webp',
  alt: 'The Feega Focus view on a React Button with variant, size and disabled props: a grid of 18 combinations on a grey canvas, and the Props section with its selects and toggle on the right',
  width: 1096,
  height: 780,
  caption: 'A real capture: a Vite and React Button with variant, size and disabled props. The Variants grid shows all 18 combinations, read from the prop types, with no story file.'
};

const DOWNLOAD = { text: 'Open a component of your own and press F. It takes two minutes: install the extension, or run npx feega in the project folder.', label: 'Download Feega', href: '/download' };

const STORY_FILE = diff(
  [DiffSign.Keep, "import { Button } from './Button';"],
  [DiffSign.Keep, ''],
  [DiffSign.Add, "const meta = { component: Button };"],
  [DiffSign.Add, 'export default meta;'],
  [DiffSign.Add, ''],
  [DiffSign.Add, "export const Primary = { args: { variant: 'primary' } };"],
  [DiffSign.Add, "export const Secondary = { args: { variant: 'secondary' } };"],
  [DiffSign.Add, "export const Ghost = { args: { variant: 'ghost' } };"],
  [DiffSign.Add, "export const Disabled = { args: { disabled: true } };"]
);

const PROP_TYPES = diff(
  [DiffSign.Keep, 'type ButtonProps = {'],
  [DiffSign.Keep, "  variant?: 'primary' | 'secondary' | 'ghost';"],
  [DiffSign.Keep, "  size?: 'sm' | 'md' | 'lg';"],
  [DiffSign.Keep, '  disabled?: boolean;'],
  [DiffSign.Keep, '};']
);

const rich: Rich = {
  verdict:
    'Storybook is the right tool when components need a shared catalogue, visual regression in CI and a published documentation site. Ladle is the quick, Vite-only way to get Storybook-style stories for React. Histoire is the same idea for Vue, Svelte and, now, React. Feega answers a smaller question: what does this component look like in every state, in my real app, right now. It reads the props from your types, so there is no story file to write and nothing to keep in sync.',
  snapshotHeading: 'Storybook, Ladle, Histoire and Feega at a glance',
  snapshot: table(
    ['', 'Storybook', 'Ladle', 'Histoire', 'Feega Focus'],
    [
      ['Frameworks', 'React, Vue, Angular, Svelte, Web Components, Preact and more', 'React only', 'Vue 3, React, Svelte, Nuxt, SvelteKit', 'React, Vue, Svelte, Next.js, Nuxt, Astro'],
      ['Variants are declared in', 'Story files in Component Story Format', 'Story files, one named export each', 'Story files with Variant elements', 'Nothing. Read from your prop types'],
      ['Controls', 'Panel built from args and argTypes', 'Panel built from args and argTypes', 'Controls you declare, on the story', 'Props section built from your types'],
      ['Grid of variants', 'Each story is its own canvas, plus an autogenerated docs page', 'Not described in the docs we read', 'Grid layout for variants', 'Variants grid, up to 24 combinations'],
      ['Runs on', 'Its own build, with your decorators', 'Its own Vite server, with your providers', 'Its own Vite server', 'Your running app and its providers (React)'],
      ['Visual regression', 'Chromatic, or the visual tests addon', 'Index for tools such as Playwright', 'Lists visual testing as a feature', 'None'],
      ['Static build for CI', 'Yes', 'Yes, with Rollup', 'Yes, a standalone build', 'No'],
      ['Licence', 'MIT', 'MIT', 'MIT', 'Apache-2.0']
    ]
  ),
  takeaways: [
    'Storybook, Ladle and Histoire render your components from story files. Feega renders them from your app and your prop types.',
    'Storybook leads on visual regression, addons, documentation sites and big shared libraries.',
    'Ladle is React only and fast. Histoire covers Vue, Svelte and React.',
    'Feega has no static build and no regression testing. It is a place to look at variants and change the source.'
  ],
  tables: [
    {
      heading: 'What you do before you see the first variant',
      head: ['Step', 'Storybook', 'Ladle', 'Histoire', 'Feega'],
      rows: [
        ['Install', 'Add Storybook and pick a framework builder', 'Add the Ladle package', 'Add the Histoire plugin, Node 22 and Vite 7 or 8', 'Install the extension, or run npx feega'],
        ['Describe the component', 'A story file with meta and args', 'A story file', 'A story file', 'Nothing'],
        ['Add one more variant', 'Another named export', 'Another named export', 'Another Variant element', 'It appears when a prop gets a new option'],
        ['Provide context', 'A decorator in the preview file', 'A Provider in .ladle/components.tsx', 'Not described in the pages we read', 'React: the providers of your entry file']
      ],
      callout: { tone: CalloutTone.Note, title: 'Checked 17 December 2026', text: 'Storybook, Ladle and Histoire facts come from their official docs and repositories on that date. Versions and features change, so check the source.' }
    }
  ],
  hero: HERO,
  highlights: [
    {
      heading: 'Declared in a story file, or read from the types',
      paragraphs: [
        `Per the Storybook docs on writing stories, a Storybook story lives in a file next to the component and follows the Component Story Format. The default export is the meta, and each named export is one story with its own args. More variants mean more exports. Ladle works the same way, and per ${LADLE_STORIES.label} each named export in a story file becomes a story.`,
        `The Histoire docs for React describe a story file that renders a Story element with Variant elements inside it. That gives you an explicit, named list of states, which is also documentation. The cost is a file per component to write and keep current.`,
        `Feega reads the props type of the component itself. A union of literals becomes a select and a boolean becomes a toggle, and the Variants grid crosses them. Per ${FEEGA_FOCUS.label}, the same rules apply in React, Vue, Svelte and Astro, and a type imported from another file resolves in React.`
      ],
      visual: { kind: VisualKind.Diff, file: 'src/Button.stories.tsx', lines: STORY_FILE },
      caption: 'The story file a Storybook-style tool needs for four variants of one Button. Feega needs none of it.'
    },
    {
      heading: 'Controls and the variant grid',
      paragraphs: [
        `The Storybook docs on controls say controls are generated from args and argTypes, and that adding the component annotation lets docgen derive them from the component and its TypeScript types. Ladle generates its controls from args and argTypes as well, with radio, select, check and range types, per its controls docs. Histoire’s React page says automatic prop controls are not available there, so you declare them.`,
        `For side by side, the Histoire docs for Vue 3 describe a grid layout for variants. In Storybook the autogenerated docs page lists your existing stories, per its docs on writing docs. We did not find a grid of variants in the Ladle docs we read.`,
        'Feega puts one prop across the columns and the others down the rows. Hover, focus and disabled simulation works on every cell, so one screen answers whether the focus ring survives the ghost variant at every size. The grid holds at most 24 combinations, and the bar says which props were left out when there are more.'
      ],
      visual: { kind: VisualKind.Diff, file: 'src/Button.tsx', lines: PROP_TYPES },
      caption: 'The only input Feega needs: the prop types. The grid in the capture above comes from these five lines.'
    },
    {
      heading: 'Your real app, or a copy of it',
      paragraphs: [
        `A story renders in a separate environment, so context has to be rebuilt there. Storybook does it with decorators, and the Storybook docs on decorators say a global decorator in the preview file applies to all stories. Ladle uses a global Provider in .ladle/components.tsx, per its providers docs.`,
        'Feega renders the real component, served by your own dev server. In React it wraps the component in the providers around your app in the entry file, such as a theme, router or query client. Props start from the instance you selected on the page, and Apply to page writes the edited props back into the tag that renders it.',
        'The limits are real. Vue and Svelte have no providers, and Next.js does not apply the providers in layout. When the component cannot render alone, Feega shows a snapshot of the page with no props section and says why in the bottom bar.'
      ],
      visual: {
        kind: VisualKind.Flow,
        them: { title: 'Story-file tools', steps: ['Write a story file', 'Rebuild context in a decorator', 'Open the tool', 'Compare the variants'] },
        us: { title: 'Feega Focus', steps: ['Select the component', 'Press F', 'Open Variants', 'Edit, and the source changes'] }
      },
      caption: 'The two paths, in plain words.'
    },
    {
      heading: 'Where Storybook wins, plainly',
      paragraphs: [
        `Storybook is the standard for a reason. The Storybook framework docs list official support for React, Vue, Angular, Svelte, Web Components and Preact, and community frameworks for Astro, Nuxt and Solid. Its addon docs describe addons as extensions that add features and integrations, and says most of Storybook’s own features are addons.`,
        `For testing, Storybook’s visual testing docs describe visual tests that compare the rendered pixels of every story against saved baselines, through Chromatic, a cloud service made by the Storybook team. For publishing, the publishing docs describe a static build that any web server can host, and a workflow that gives every pull request a link.`,
        'Feega has none of this. There is no regression suite, no static build, no addon catalogue and no documentation site. If a design system team or a large organisation needs a catalogue that outlives any one developer’s machine, use Storybook.'
      ],
      visual: {
        kind: VisualKind.Flow,
        them: { title: 'Storybook', steps: ['Stories in the repo', 'Static build in CI', 'Chromatic checks pixels', 'Published docs for everyone'] },
        us: { title: 'Feega', steps: ['Your running app', 'Variants grid on your machine', 'Edit in the grid', 'Review the diff'] }
      },
      caption: 'Different jobs. Both can sit in one project.'
    }
  ],
  cost: {
    heading: 'What each costs, and under which licence',
    paragraphs: [
      `On 17 December 2026 the Storybook, Ladle and Histoire repositories on GitHub show an MIT licence, and Feega is Apache-2.0. All four are free to run locally. Storybook’s docs call Chromatic a free publishing service made for Storybook, and visual testing runs through the same cloud service, so check its own page for what your team would pay.`,
      'Feega is free in the editor. Live share and Studio come with every Feega Cloud plan, from €20 a month for the whole team, and are not needed for the Variants grid. See pricing for current figures.'
    ]
  },
  stepsHeading: 'See your own variants in four steps',
  steps: [
    OWN_STEPS[0],
    { title: 'Select a component', text: 'Click an element inside it on the running page, then press F. The component opens in place of the page.' },
    { title: 'Open Variants', text: 'Press Variants in the Props section. Every combination of the selects and toggles appears in one grid.' },
    { title: 'Apply what you like', text: 'Set the props you want and press Apply to page. The tag that renders the instance changes, and the edit appears in Changes.' }
  ],
  closing:
    'Pick Storybook for a catalogue, tests and docs your whole team shares. Pick Ladle or Histoire for a lighter version of the same idea. Pick Feega when you only want to see the real component in all its states, and to change it, without writing a story first.',
  moreQuestions: [
    { q: 'Does Feega replace Storybook?', a: 'No. It has no visual regression, no static build and no addons. It shows variants of the component in your running app, and it can sit beside Storybook.' },
    { q: 'Which frameworks does the Variants grid cover?', a: 'The Focus view covers React, Vue, Svelte, Next.js, Nuxt and Astro, per the Feega docs. React Router shows a snapshot.' },
    { q: 'What happens with more than 24 combinations?', a: 'The grid holds at most 24. The last props are left out and the bar says which.' },
    { q: 'What if my component needs a provider?', a: 'In React the providers of your entry file wrap it. In Vue and Svelte, or when a provider lives inside App, you see a snapshot and the reason.' }
  ]
};

export const VARIANT_ARTICLES: Readonly<Record<string, Article>> = {
  [VARIANTS_SLUG]: {
    kind: ArticleKind.Roundup,
    title: 'Storybook alternatives to compare component variants',
    description: 'Storybook, Ladle, Histoire and Feega Focus compared for viewing component variants side by side: setup, frameworks, testing and licence.',
    heading: 'Storybook alternatives for viewing variants side by side',
    hook: 'Keep Storybook for the catalogue. Use Focus to see the real component in every state.',
    lead: 'Keep Storybook if you need visual regression, addons, a documentation site or a shared catalogue for a large team. Ladle and Histoire are lighter versions of the same story-file idea. Feega Focus takes another route: it reads your prop types and shows every combination of the real component in a grid, with no story file.',
    pickThem: {
      name: 'Storybook, Ladle or Histoire',
      points: ['You need visual regression tests in CI.', 'A design system team publishes a catalogue and docs.', 'You want named, documented states for every component.']
    },
    pickFeega: ['You want to see variants now, without writing stories.', 'The component should render in your real app with its providers.', 'You want edits to land in the source from the grid.'],
    sections: [
      {
        heading: 'Where Ladle and Histoire fit',
        html: `<p>Ladle is built for speed. ${cite(LADLE_INTRO)} say it supports only React, that it is built on Vite and skips bundling in development, and that it is a drop-in alternative to Storybook. ${cite(LADLE_ADDONS)} lists built-in addons such as accessibility checks with Axe, a dark theme and a width control, and says third-party addons are not supported yet. If you write React and want stories without Storybook’s weight, Ladle is the direct answer.</p>
<p>Histoire is the one to look at for Vue and Svelte. ${cite(HISTOIRE_START)} lists Vue 3, Svelte 4 and 5 and React 18 and 19 with story support, and requires Node 22.12 or later and Vite 7 or 8. ${cite(HISTOIRE_REPO)} describes a Vite-powered playground with a standalone build option. Both tools keep your components in a separate workbench, so context has to be rebuilt for them.</p>`
      },
      {
        heading: 'Where Feega stops',
        html: `<p>Feega is a place to look at variants and edit them, not a testing or publishing tool. It has no pixel comparison, no static site for reviewers and no addons. Its grid is limited to 24 combinations and to select and toggle props. Vue and Svelte get no providers, Next.js does not apply the providers in layout, and Turbopack cannot mount components. In those cases you see a snapshot of the page, and the bottom bar tells you why. The <a href="/alternatives/visual-editor-for-your-codebase">roundup of visual editors</a> shows where this editor sits among others, and the <a href="/download">download page</a> has the install.</p>`,
        callout: { tone: CalloutTone.Warning, title: 'Not a regression tool', text: 'Nothing in Feega compares pixels between runs. If you need that, keep Storybook with Chromatic, or Playwright against Ladle.' },
        cta: DOWNLOAD
      }
    ],
    mistakes: [
      { q: 'Judging a variant without its providers.', a: 'A button on a bare page can look fine and break under your theme. Check it where the real context applies.' },
      { q: 'Replacing the catalogue to save a file.', a: 'If other teams read your Storybook, removing it takes their documentation away. Add Feega beside it.' },
      { q: 'Expecting every prop in the grid.', a: 'The grid crosses selects and toggles only, up to 24 combinations. Strings and numbers stay in the Props section.' }
    ],
    questions: [
      { q: 'Is Ladle only for React?', a: 'Yes. Its docs say it supports only React.' },
      { q: 'Does Histoire support React?', a: 'Its getting started page lists React 18 and 19 beside Vue 3 and Svelte 4 and 5.' },
      { q: 'Is Storybook open source?', a: 'Yes. Its repository is under the MIT licence.' }
    ],
    sources: [
      SB_REPO,
      SB_STORIES,
      SB_CONTROLS,
      SB_FRAMEWORKS,
      SB_PUBLISH,
      SB_VISUAL,
      SB_DOCS,
      SB_ADDONS,
      SB_DECORATORS,
      LADLE_INTRO,
      LADLE_STORIES,
      LADLE_CONTROLS,
      LADLE_ADDONS,
      LADLE_PROVIDERS,
      LADLE_REPO,
      HISTOIRE_START,
      HISTOIRE_REACT,
      HISTOIRE_VUE,
      HISTOIRE_REPO,
      FEEGA_FOCUS
    ],
    rich,
    checked: VARIANTS_CHECKED
  }
};
