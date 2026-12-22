import { StepId, type Facts, type Step } from './welcome';

const LISTED_PAGES = 30;
const LISTED_COMPONENTS = 24;
const LISTED_STYLES = 12;

const titleOf = (path: string): string => path.split('/').pop()!.replace(/\.\w+$/, '');

const viewOf = (files: string[]) => ({ title: 'Data', blocks: files.map((path) => ({ kind: 'table', title: titleOf(path), source: { kind: 'file', path, format: path.split('.').pop() } })) });

type How = (step: Step, facts: Facts, wish: string) => string;

const HOW: Record<StepId, How> = {
  [StepId.Flows]: ({ count }) =>
    `Flows: save ${count === 1 ? '1 flow' : `${count} flows`} with feega_flow_save, one main path each, 2 to 4 steps. Read the page files first and use only labels that are written in them. Save each one as soon as it is ready.`,
  [StepId.Board]: () =>
    'Board: with feega_boards create one board titled "Start here". Add a text item with the colours, one with the fonts, then component_add for two or three of the components below, each with one or two variants, and one frame: a small announcement card in the style of this project. No made-up numbers, quotes or customers.',
  [StepId.Data]: (_, { dataFiles }) =>
    dataFiles.length
      ? `Data: call feega_view create once, with id "data" and this view: ${JSON.stringify(viewOf(dataFiles))}`
      : 'Data: look for data files, content folders and tables in the code. If there is something Feega can read, create one view with feega_view. If there is nothing, make no view and say so in one line.',
  [StepId.View]: (_step, _facts, wish) =>
    `View: with feega_view create what the person asked for: "${wish}". Use only data that exists in the project. If the data is not there, make a view with a short note that says what is missing.`
};

function listed(title: string, values: string[], most: number): string[] {
  if (values.length === 0) {
    return [];
  }
  const more = values.length > most ? ` and ${values.length - most} more` : '';

  return [`${title}: ${values.slice(0, most).join(', ')}${more}`];
}

export function setupBrief(steps: Step[], facts: Facts, wish: string): string {
  const folders = [...new Set(steps.map(({ folder }) => folder))].join(', ');

  return [
    'This is the first setup of this project in Feega. The person has just said yes to exactly these steps and is watching.',
    ...steps.map((step, at) => `${at + 1}. ${HOW[step.id](step, facts, wish)}`),
    `Rules: do not change the code of the app. Write only through the Feega tools above, in ${folders}. You have the file reader, search and the Feega tools: no shell, no other agents, no web. Do the steps in this order and ask no questions. Read all the files you need in one go, few of them. Do not take pictures to check your work: the person sees it live.`,
    ...listed('Framework', facts.framework ? [facts.framework] : [], 1),
    ...listed('Pages', facts.pages, LISTED_PAGES),
    ...listed('Components', facts.components.map(({ name, file }) => `${name} (${file})`), LISTED_COMPONENTS),
    ...listed('Colours', facts.colours, LISTED_STYLES),
    ...listed('Fonts', facts.fonts, LISTED_STYLES),
    'Before each step write one short line about what you start. At the end write at most three short lines: what you made, and anything you could not make and why. Plain words, no praise.'
  ].join('\n');
}

export const TALK_BRIEF =
  'This is the first message of a person who is new to Feega. Answer it. In Feega they can edit the running app by hand (Design), map paths (Flows), design freely (Boards) and see data (Data). If a setup would help, say what you would make and wait for a yes before you write files.';
