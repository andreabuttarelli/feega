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
    'Board: call feega_boards start once, with the title "Start here". Feega lays the board out, you only choose what goes in: the name of the product and its square mark if there is an .svg one, whether the app looks dark or light, its one brand colour, three or four post titles of 3 to 5 words taken from its real copy with the same upper and lower case, up to 8 colours with short names, its font, and the one component that looks best on its own, with real props. No claims, numbers or names that are not in the app. Add and change nothing else on the board.',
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
    'Before each step write one short line about what you start. Feega shows the person what you made, so end with one word: Done. Only if a step failed, end with one sentence of at most fifteen words that says which and why.'
  ].join('\n');
}

export const TALK_BRIEF =
  'This is the first message of a person who is new to Feega. If it asks for a change to the app, however open, make it now: their message is the yes. If it only asks a question, answer it. In Feega they can edit the running app by hand (Design), map paths (Flows), design freely (Boards) and see data (Data). Only flows, boards and data views they did not ask for need a yes first.';
