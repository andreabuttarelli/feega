import { figure, type Topic } from '../topic';
import { FEEGA_SOURCE, MARKETPLACE } from '../shared';
import { DOCS_COMPONENTS, DOCS_CLASSES, DOCS_SHARED, DOCS_TAILWIND } from './shared';

const IMG = '/img/features';
const CHECKED = '2026-12-17';

export const SHARED_COMPONENTS: Topic = {
  title: 'See where a shared React component is used before you edit',
  description: 'Select a component in your running React app and Feega shows how many places and files an edit reaches. Change all of them, or detach one usage.',
  heading: 'See where a shared component is used before you edit it',
  hook: 'Click a Button, read how many files it reaches, then change every usage or only this one.',
  short:
    'Feega shows an impact label under the breadcrumb as soon as you select a component in the running app, such as Button component · used in 4 places · ×4 here, and you can click it to list the files. To change one usage only, press This element only: Feega copies the component and points just that usage at the copy.',
  cover: figure(`${IMG}/shared-impact.webp`, 'The Feega editor on a Pricing page with the Choose Pro button selected, and the right bar showing the label Button component used in 4 places, the choices This element only and Everywhere, and the list of four files', { width: 1200, height: 750 }),
  sections: [
    {
      heading: 'The problem with editing a shared component',
      html: `<p>You open a page, click a button, and make it wider. In a design file that is one layer. In a React project the button is usually a component: one file, imported by many pages. The change you meant for the pricing page lands on the checkout page, the header and the home page too, and you find out in review, or after the deploy.</p>
<p>Most visual editors hide this. Figma is clear about it in its own world, where a main component lives in a design file and instances follow it. In a codebase the component is a file in your repository, so the scope of your edit is the scope of the code change. Feega puts that scope on screen before you touch anything.</p>
<p>The sample app on this page is a small Vite and React project. A <code>Button</code> component sits in <code>src/components/Button.tsx</code> and is used by the header, the home page, the pricing page and the checkout page. The pricing page has three of them, one per plan. Everything below was done on that project, in the editor from this repository.</p>`
    },
    {
      heading: 'Select a component and read the impact label',
      html: `<p>Open the running app in Feega and click an element. In the right bar, under the breadcrumb, one line says where an edit to it would land. It updates when you select something else and when the state, the breakpoint or the theme changes.</p>
<p>For the Choose Pro button of the sample app it reads <strong>Button component · used in 4 places · ×4 here</strong>. The first number is how many files use the component. The second, <strong>×4 here</strong>, is how many instances are on the current page, and it appears only when there is more than one. Here the three plan buttons and the one in the header add up to four.</p>
<p>The label has other forms, and each one means something different:</p>
<ul>
<li><strong>This element only</strong> means the edit stays in this element. When the same markup is drawn several times, in a list for example, it reads <strong>This file only · ×N on this page</strong>.</li>
<li><strong>.card used in 14 places · 3 files</strong> and <strong>--brand used in 7 places</strong> mean the edit lands in a CSS class or a variable that many elements share.</li>
<li><strong>Impact unknown</strong> means Feega cannot tell where the edit lands. Hover the label to read the reason.</li>
</ul>
<p>A component, a class and a variable are three different ways to share a style, and the label tells you which one you are about to change.</p>`,
      figure: figure(`${IMG}/shared-files.webp`, 'The impact label of the Feega right bar reading Button component used in 4 places and x4 here, with This element only and Everywhere beside it, and a list of four files with their line numbers', { width: 900, height: 510 })
    },
    {
      heading: 'Click the label to list the files',
      html: `<p>A count is easy to ignore, so the label is also a button. Click it and the files that use the component are listed, each with the line of the usage. In the sample app that is <code>src/components/Header.tsx:10</code>, <code>src/pages/Checkout.tsx:8</code>, <code>src/pages/Pricing.tsx:8</code> and <code>src/pages/Home.tsx:8</code>.</p>
<p>Click a file and it opens at the usage. Tests and stories do not count toward the number, so a Storybook file will not make a button look more shared than it is. The Components tab in the left sidebar shows the same count for every component in the project, so you can see which ones are shared before you select anything.</p>
<p>This is the part that answers the question in the title. You do not need to search the repository for the component name, and you do not need to trust that you remember every place it is used. The editor read the imports for you.</p>`
    },
    {
      heading: 'This element, or every instance',
      html: `<p>The scope toggle sits below the impact label and has two buttons. <strong>This element</strong> edits the selected element. When the element has several instances it shows the count, as in <strong>This element ×4</strong>. The second button edits the rule of the first class of the element, for every element that has that class. In the sample app it reads <strong>All ._button_1pv2n_1 (4)</strong>, because the project uses a CSS module and the class name is the generated one. In a project with a plain class it reads like <strong>All .card (14)</strong>.</p>
<p>The class button is disabled when the element has no class with a CSS rule, and in Tailwind projects. In Tailwind the styling is in utility classes on the element itself, so there is no shared rule to edit once. An edit to a class used in more than one element opens a preview with the diff first, and Apply writes it. It then appears in Changes as a class edit that you can undo.</p>
<p>A variable is the third case. It has no per-element override, so Feega only warns that the edit changes every place that uses it.</p>`
    },
    {
      heading: 'Detach one usage and change only that one',
      html: `<p>The component choice is next to the label. <strong>This element only</strong> is opposite <strong>Everywhere</strong>, and Everywhere is the current state, shown as selected. Press This element only and Feega detaches that usage. The same action is in the right-click menu of the selected element as <strong>Detach instance</strong>.</p>
<p>Detach is for the case where one usage needs to be different and the rest should stay as they are. The pay button on a checkout page is the usual one: it should look more serious than a Choose Pro button, and it must not make the pricing page shift.</p>
<p>After the detach on the sample app, the label for the selected button reads <strong>ButtonPricing component · used in 1 place</strong> and the file list holds one line, <code>src/pages/Pricing.tsx:10</code>. The other two plan buttons and the three other pages still use <code>Button</code>. From here, edits to the selected button reach only that one place.</p>`,
      figure: figure(`${IMG}/shared-detached.webp`, 'The impact label of the Feega right bar after a detach, reading ButtonPricing component used in 1 place, with a single file listed, src pages Pricing.tsx line 10', { width: 900, height: 510 })
    },
    {
      heading: 'Exactly what Detach writes',
      html: `<p>Detach is a code change, so here is the whole of it. It does three things.</p>
<ol>
<li>It copies the component file next to the original. The copy is named after the page or route that uses it, so <code>Button.tsx</code> used from <code>Pricing.tsx</code> becomes <code>ButtonPricing.tsx</code>. If that name is taken, a number is added.</li>
<li>It renames the component inside the copy, here from <code>Button</code> to <code>ButtonPricing</code>.</li>
<li>It points only that usage, its import and its tag, at the copy.</li>
</ol>
<p>On the sample app, this is the new file next to <code>Button.tsx</code>. It differs from the original in the name only.</p>
<pre><code>// src/components/ButtonPricing.tsx
import styles from './Button.module.css';

type ButtonProps = { children: string };

export function ButtonPricing({ children }: ButtonProps) {
  return &lt;button className={styles.button}&gt;{children}&lt;/button&gt;;
}</code></pre>
<p>And this is what changed in the usage, in <code>src/pages/Pricing.tsx</code>. The two other buttons on the page are not touched.</p>
<pre><code>  import { Button } from '../components/Button';
+ import { ButtonPricing } from '../components/ButtonPricing';

- &lt;div className="plan"&gt;...&lt;Button&gt;Choose Pro&lt;/Button&gt;&lt;/div&gt;
+ &lt;div className="plan"&gt;...&lt;ButtonPricing&gt;Choose Pro&lt;/ButtonPricing&gt;&lt;/div&gt;</code></pre>
<p>Edits to the copy no longer reach the other instances, and edits to the original no longer reach the detached one. Note that the copy still imports the same CSS module here, so a change to the shared class rule still moves both. To make the detached one different, edit the element, not the class. Detach is one undo step. Undo removes the copy and restores the usage.</p>`
    },
    {
      heading: 'Frameworks and styling it works with',
      html: `<p>Detach works on React components in <code>.tsx</code> and <code>.jsx</code> files, and on Svelte, Vue and Astro components. On other files the action is disabled and says why. The sample app on this page is React with Vite. We did not run the same steps on the other three.</p>
<p>The styling you use does not change the label. Feega writes to Tailwind classes when the project has Tailwind, to CSS modules next to the component in React and Next.js, to the component's own <code>&lt;style&gt;</code> block in Svelte, Vue and Astro, and to plain CSS rules. Only the class scope depends on it, as described above: it is off in Tailwind projects. The docs pages for <a href="https://docs.feega.app/styling/tailwind/" rel="noopener">Tailwind</a> and CSS modules say what is written in each.</p>`
    },
    {
      heading: 'Where it stops',
      html: `<p><strong>Loops.</strong> Feega refuses to detach a usage that is rendered in a loop, because every iteration shares it. It tells you the reason, and you can restructure the code, or move the one item out of the loop first.</p>
<p><strong>Dynamic components.</strong> If the tag is chosen at runtime, Feega cannot tell which usage you mean and refuses with that reason. The same goes for a component that is not imported straight from its file, such as one that goes through a re-export.</p>
<p><strong>Other file types.</strong> Detach is for React, Svelte, Vue and Astro components. On anything else the action is disabled and says why.</p>
<p><strong>Variables.</strong> A CSS variable has no per-element override, so there is nothing to detach. The label says how many places use it, and the editor warns you.</p>
<p><strong>Impact unknown.</strong> Sometimes the label cannot say where an edit lands. It says so, and gives the reason on hover, instead of guessing a number.</p>
<p><strong>Tailwind.</strong> The class scope is disabled, as covered above. The component label and Detach still work.</p>
<p>The reference for all of this is the docs page <a href="https://docs.feega.app/editing/edit-shared-component-or-one-instance/" rel="noopener">Edit a shared component everywhere or one instance only</a>.</p>`
    }
  ],
  checked: CHECKED,
  howChecked: `<p>We make Feega, so read this as our own description. On 17 December 2026 we built the editor from this repository, opened the sample Vite and React app described above, selected the button, read the label, listed the files and pressed This element only. The labels, the file list, the new file and the usage change on this page are from that run, and the screenshots are from it too. The rules for what Detach refuses come from the detach code and the docs page. We did not test Svelte, Vue or Astro detaches for this page, and we did not try a Tailwind project, so those statements rest on the docs and the code.</p>`,
  tryIt: [
    'Run npx feega in your React project folder, or open the project with the extension.',
    'Click a button or card that you think is shared, and read the impact label under the breadcrumb.',
    'Click the label to list the files, and open one at the usage.',
    'Press This element only to detach the usage, then check the new file and the changed import in Changes, and undo it if you want to.'
  ],
  mistakes: [
    { q: 'Editing a shared button on the page where it looks wrong.', a: 'The edit lands in the component file. Read the label first, and detach the usage if only this page should change.' },
    { q: 'Expecting a detached copy to have its own styles.', a: 'The copy is the same code with a new name. If it imports a shared CSS module, a change to that class still reaches both.' },
    { q: 'Detaching a usage inside a loop.', a: 'Every iteration shares it, so Feega refuses. Move the item out of the loop or change the component for all of them.' },
    { q: 'Reading the second number as a file count.', a: 'In ×4 here, the number is the instances on the page. The files are the first number, and the list opens when you click the label.' }
  ],
  questions: [
    { q: 'Does the label show every file where a component is used?', a: 'It lists the files that use it, with the line of each usage, when you click it. Tests and stories do not count.' },
    { q: 'What does Detach write to my project?', a: 'A copy of the component next to the original, named after the route, the renamed component inside it, and a new import and tag in that one usage. It is one undo step.' },
    { q: 'Does it work with Tailwind?', a: 'The component label and Detach do. The All class button is disabled in Tailwind projects, since styles are utilities on the element.' },
    { q: 'Which frameworks can detach?', a: 'React in tsx and jsx files, Svelte, Vue and Astro. On other files the action is disabled and says why.' }
  ],
  sources: [FEEGA_SOURCE, MARKETPLACE, DOCS_SHARED, DOCS_COMPONENTS, DOCS_CLASSES, DOCS_TAILWIND],
  readNext: ['/features/git-based-cms', '/features/realtime-collaboration', '/for/react', '/for/tailwind', '/pricing', '/download']
};
