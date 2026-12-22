import { z } from 'zod';
import type { Tool } from './tools';

type Ask = (path: string, project?: string, body?: unknown) => Promise<Record<string, unknown>>;

const PROJECT = z.string().optional().describe('Project folder of the Feega editor to ask; defaults to the editor of the current folder');
const COMPONENT = z.string().describe('File of the component, relative to the project, such as src/Card.tsx');

const checked = (reply: Record<string, unknown>) => {
  if (reply.ok === false) {
    throw new Error((reply.errors as string[]).join('; '));
  }

  return reply;
};

export function propTools(ask: Ask): Record<string, Tool> {
  return {
    feega_prop_controls: {
      description: 'The props of a component that can be set, each with the control Feega shows for it: kind (text, number, toggle, select, color, image, link, font, date, array, object), the options of a select, min, max, step and unit of a number, the shape of list items and object fields, the default and whether it is required. Hidden props and handlers are left out. Reads the component source; needs Feega open in this project.',
      input: { component: COMPONENT, project: PROJECT },
      run: async ({ component, project }: { component: string; project?: string }) => checked(await ask(`/props/controls?${new URLSearchParams({ component })}`, project))
    },
    feega_set_props: {
      description: 'Set props on one instance of a component in the page source, with the same validation as the Props section of the editor: a value must fit the control (a select option, a number inside its range, a date, list items and object fields of the declared shape). Props in remove go back to their default by dropping the attribute. Nothing is written when any value is invalid, and the errors say why. Needs Feega open in this project.',
      input: {
        component: COMPONENT,
        usage: z.string().describe('Where the instance is used, as file:line:col of its opening tag, such as src/Home.tsx:12:5'),
        set: z.record(z.string(), z.unknown()).optional().describe('Prop name to new value'),
        remove: z.array(z.string()).optional().describe('Props to reset to their default'),
        project: PROJECT
      },
      run: async ({ component, usage, set, remove, project }: { component: string; usage: string; set?: Record<string, unknown>; remove?: string[]; project?: string }) => checked(await ask('/props/set', project, { component, usage, set, remove }))
    }
  };
}
