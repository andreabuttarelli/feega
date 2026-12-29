import { z } from 'zod';
import { DEFAULT_AGENTS } from '../../../inspect/src/agents/agent-def';
import { loadAgents } from '../../../inspect/src/host/agent-files';
import { DATA_AGENT } from '../../../inspect/src/host/data/data-agent';
import { amend, compose, describeRoutine, nextText, type AppCatalog, type Changes } from '../../../inspect/src/host/routines/compose';
import { TRIGGERS, TriggerKind, type Routine } from '../../../inspect/src/host/routines/routine';
import { deleteRoutine, loadFollows, loadProblems, loadRoutines, loadZone, saveFollows, saveRoutine } from '../../../inspect/src/host/routines/store';
import type { Tool } from './tools';

type Answer = (path: string, ask: { project?: string }, body?: unknown) => Promise<Record<string, unknown>>;

export type RoutineDeps = { answer: Answer; cwd: string; now?: () => number };

const PROJECT = z.string().optional().describe('Project folder; defaults to the folder of the current editor');
const OFF_NOTE = 'It is off. The person switches it on in the Routines panel.';

const kindsText = Object.entries(TRIGGERS)
  .filter(([kind]) => kind !== TriggerKind.App)
  .map(([kind, row]) => `${kind} needs ${row.needs}`)
  .join('; ');

const TRIGGER = z.record(z.string(), z.unknown()).describe(`{ "kind": ..., plus the fields of the kind }. ${kindsText}`);

const fileOf = (id: string): string => `.feega/routines/${id}.json`;

const failure = (reply: Record<string, unknown>): Error => new Error(String(reply.error));

type Fields = Changes & { project?: string };

type Offered = { app: string; events: { slug: string; name: string; description: string; config: unknown }[] };

const requiredOf = (config: unknown): string[] => {
  const required = (config as { required?: unknown } | null)?.required;

  return Array.isArray(required) ? required.filter((key): key is string => typeof key === 'string') : [];
};

const NO_APPS_NOTE = 'Events of connected apps are not switched on for this account.';
const NONE_CONNECTED_NOTE = 'No app is connected to this team. Connect one from Connectors in the Feega editor.';

export function routineTools({ answer, cwd, now = Date.now }: RoutineDeps): Record<string, Tool> {
  async function rootOf(project?: string): Promise<string> {
    const reply = await answer('/root', { project }).catch(() => ({}) as Record<string, unknown>);

    return typeof reply.root === 'string' && reply.root !== '' ? reply.root : (project ?? cwd);
  }

  async function agentsOf(root: string): Promise<string[]> {
    const team = (await loadAgents(root)).map((agent) => agent.slug);

    return [...new Set([...(team.length ? team : DEFAULT_AGENTS.map((agent) => agent.slug)), DATA_AGENT])];
  }

  async function offered(project?: string): Promise<{ available: boolean; apps: Offered[] }> {
    const reply = await answer('/apps/triggers', { project }).catch(() => ({}) as Record<string, unknown>);

    return reply.available === true && Array.isArray(reply.apps) ? { available: true, apps: reply.apps as Offered[] } : { available: false, apps: [] };
  }

  async function catalogOf(project?: string): Promise<AppCatalog | null> {
    const { available, apps } = await offered(project);

    return available ? apps.map((one) => ({ app: one.app, events: one.events.map((event) => ({ slug: event.slug, required: requiredOf(event.config) })) })) : null;
  }

  async function found(root: string, id: string): Promise<Routine> {
    const routine = (await loadRoutines(root)).find((one) => one.id === id);
    if (!routine) {
      throw new Error(`No routine "${id}". List them with list.`);
    }

    return routine;
  }

  return {
    feega_app_follow: {
      description: 'Stop or restart following the news of a connected app in this project, when the person asks, for example "do not follow Gmail here". Following is on for every connected app.',
      input: { app: z.string().describe('The app, as feega_routine_apps names it'), follow: z.boolean(), choices: z.record(z.string(), z.string()).optional().describe('What the app needs to be followed, as asked in chat, such as a channel id'), project: PROJECT },
      run: async ({ app, follow, choices, project }: { app: string; follow: boolean; choices?: Record<string, string>; project?: string }) => {
        const root = await rootOf(project);
        const kept = await loadFollows(root);
        const others = kept.muted.filter((one) => one !== app);
        await saveFollows(root, { muted: follow ? others : [...others, app], choices: { ...kept.choices, ...(choices && { [app]: choices }) } });

        return { app, followed: follow };
      }
    },
    feega_routine_list: {
      description: 'The routines of this project: id, name, on or off, trigger, agent and next run, plus the routine files that cannot be read and why.',
      input: { project: PROJECT },
      run: async ({ project }: { project?: string }) => {
        const root = await rootOf(project);
        const zone = await loadZone(root);
        const routines = (await loadRoutines(root)).map((routine) => ({ id: routine.id, name: routine.name, enabled: routine.enabled, trigger: TRIGGERS[routine.trigger.kind].label(routine.trigger), agent: routine.agent, next: nextText(routine, now(), zone) }));

        return { routines, problems: await loadProblems(root) };
      }
    },
    feega_routine_create: {
      description: `Make a routine from what the person said: a file in .feega/routines that the Routines panel shows, OFF until the person switches it on. It never starts an agent by itself: every run asks first, with a token estimate. Pick the agent from feega_team. Say in one line what you set, with its next run, and that it is off. Triggers: ${kindsText}.`,
      input: { name: z.string().describe('Short title, also the id'), agent: z.string().describe('Slug of the agent, from feega_team'), prompt: z.string().describe('What the agent does on each run'), trigger: TRIGGER, scope: z.array(z.string()).optional().describe('Routes the run may touch, default ["/"]'), limits: z.object({ runsPerDay: z.number().optional(), tokensPerDay: z.number().optional() }).optional(), project: PROJECT },
      run: async ({ project, ...draft }: Fields & Required<Pick<Fields, 'name' | 'agent' | 'prompt' | 'trigger'>>) => {
        const root = await rootOf(project);
        const apps = draft.trigger.kind === 'app' ? await catalogOf(project) : null;
        const made = compose(draft, { taken: (await loadRoutines(root)).map((routine) => routine.id), agents: await agentsOf(root), apps });
        if ('problem' in made) {
          throw new Error(made.problem);
        }
        await saveRoutine(root, made.routine);

        return { id: made.routine.id, set: describeRoutine(made.routine, now(), await loadZone(root)), file: fileOf(made.routine.id), note: OFF_NOTE };
      }
    },
    feega_routine_update: {
      description: 'Change a routine: its name, agent, prompt, trigger, scope or limits. It stays as it was, on or off: only the person switches a routine on.',
      input: { id: z.string(), name: z.string().optional(), agent: z.string().optional(), prompt: z.string().optional(), trigger: TRIGGER.optional(), scope: z.array(z.string()).optional(), limits: z.object({ runsPerDay: z.number().optional(), tokensPerDay: z.number().optional() }).optional(), project: PROJECT },
      run: async ({ id, project, ...changes }: Fields & { id: string }) => {
        const root = await rootOf(project);
        const apps = changes.trigger?.kind === 'app' ? await catalogOf(project) : null;
        const changed = amend(await found(root, id), changes, await agentsOf(root), apps);
        if ('problem' in changed) {
          throw new Error(changed.problem);
        }
        await saveRoutine(root, changed.routine);

        return { id, set: describeRoutine(changed.routine, now(), await loadZone(root)), file: fileOf(id) };
      }
    },
    feega_routine_apps: {
      description: 'The apps this team connected and the events each can start a routine with, for a trigger of kind app: { kind: "app", app, event (the slug), config (what the event needs), filter (optional, { "data.labels": "design" } keeps only matching events, no model is used) }. Answers available false when app events are not switched on. Ask the person for any config you lack, in one question. Needs sign-in and Feega open.',
      input: { project: PROJECT },
      run: async ({ project }: { project?: string }) => {
        const { available, apps } = await offered(project);
        if (!available) {
          return { available, apps: [], note: NO_APPS_NOTE };
        }
        const shown = apps.map((one) => ({ app: one.app, events: one.events.map((event) => ({ slug: event.slug, description: event.description, config: event.config })) }));

        return shown.length ? { available, apps: shown } : { available, apps: shown, note: NONE_CONNECTED_NOTE };
      }
    },
    feega_routine_try: {
      description: 'Try a routine: leaves the question in the agent chat with a token estimate, as when it fires by itself. Nothing runs until the person says yes. Works while the routine is off. Needs Feega open in this project.',
      input: { id: z.string(), project: PROJECT },
      run: async ({ id, project }: { id: string; project?: string }) => {
        const reply = await answer('/routines/try', { project }, { id });
        if (reply.ok !== true) {
          throw failure(reply);
        }

        return { id, outcome: reply.outcome, note: reply.note };
      }
    },
    feega_routine_remove: {
      description: 'Delete a routine and its run history. The person can still undo it with git if the file was committed.',
      input: { id: z.string(), project: PROJECT },
      run: async ({ id, project }: { id: string; project?: string }) => {
        const root = await rootOf(project);
        await found(root, id);
        await deleteRoutine(root, id);

        return { removed: id };
      }
    }
  };
}
