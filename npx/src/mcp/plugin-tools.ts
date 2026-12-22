import { z } from 'zod';
import { checkProjectPlugin, projectPluginNames, projectVersions, readProjectPlugin, revertProjectPlugin, saveProjectPlugin } from '../../../packages/plugin-store/src/project';
import { PLUGIN_GUIDE } from './plugin-guide';
import { Picture, type Tool } from './tools';

type Ask = (path: string, ask: { project?: string }) => Promise<Record<string, unknown>>;

const PROJECT = z.string().optional().describe('Project folder; defaults to the folder of the current editor');
const NAME = z.string().describe('Name of the tool: lowercase letters, digits and dashes, for example corner-radius. It names the folder .feega/plugins/<name>');

const TELL_PERSON = 'Tell the person in one line: the editor asks them once to approve it, in its own dialog. You cannot approve it. Then call status until it is running.';

export function pluginTools(answer: Ask, cwd: string): Record<string, Tool> {
  async function rootOf(project?: string): Promise<string> {
    const reply = await answer('/root', { project }).catch(() => ({}) as Record<string, unknown>);
    return typeof reply.root === 'string' && reply.root !== '' ? reply.root : (project ?? cwd);
  }

  const editor = async (path: string, project?: string) => answer(path, { project }).catch((error: Error) => ({ editor: 'not reachable', reason: error.message }));

  const failed = (reason: string) => new Error(reason);

  return {
    feega_plugin_guide: {
      description: 'How to build a tool that shows in the Feega editor: the loop, the manifest, the permissions, the API, the rules and two complete examples. Read it before the first write.',
      input: {},
      run: async () => ({ guide: PLUGIN_GUIDE })
    },
    feega_plugin_list: {
      description: 'The tools of this project in .feega/plugins, each with its standing in the editor: running, waiting-for-approval, stopped.',
      input: { project: PROJECT },
      run: async ({ project }: { project?: string }) => {
        const root = await rootOf(project);
        const names = await projectPluginNames(root);
        return { plugins: await Promise.all(names.map(async (name) => ({ name, ...(await editor(`/plugins/status?${new URLSearchParams({ name })}`, project)) }))) };
      }
    },
    feega_plugin_read: {
      description: 'The manifest, the script and the version of a tool, to read before you change it.',
      input: { name: NAME, project: PROJECT },
      run: async ({ name, project }: { name: string; project?: string }) => {
        const read = await readProjectPlugin(await rootOf(project), name);
        if (!read.ok) {
          throw failed(read.reason);
        }
        return { name, version: read.version, manifest: read.manifest, script: read.script };
      }
    },
    feega_plugin_write: {
      description: `Create a tool, or write a new version of it, from its manifest and its script. Feega sets the id, the version and builds the file, keeps every version, and refuses a manifest or a script that does not parse. A change reloads in place. The tool runs only after the person approves its permissions in the editor. Read feega_plugin_guide first. ${TELL_PERSON}`,
      input: {
        name: NAME,
        manifest: z.record(z.string(), z.unknown()).describe('name, permissions and contributions. Do not set id, version or main'),
        script: z.string().describe('The body of the plugin, plain JavaScript using api. No import, no export, no function wrapper'),
        project: PROJECT
      },
      run: async ({ name, manifest, script, project }: { name: string; manifest: Record<string, unknown>; script: string; project?: string }) => {
        const saved = await saveProjectPlugin(await rootOf(project), { name, manifest, script });
        if (!saved.ok) {
          throw failed(saved.reason);
        }
        await editor('/plugins/refresh', project);
        return { name, version: saved.version, file: `.feega/plugins/${name}`, permissions: saved.words, next: 'Call check, fix what it lists, then tell the person to approve.' };
      }
    },
    feega_plugin_check: {
      description: 'Check a tool: the manifest, the script, the permissions in plain words and, when the editor is open, a dry run in the sandbox against a fake selection (what it draws, what it proposes, what it prints, what throws). Fix every problem it lists and write again.',
      input: { name: NAME, project: PROJECT },
      run: async ({ name, project }: { name: string; project?: string }) => {
        const reply = await editor(`/plugins/check?${new URLSearchParams({ name })}`, project);
        if ('editor' in reply) {
          return { checked: await checkProjectPlugin(await rootOf(project), name), dryRun: null, note: 'The editor is not open, so there was no dry run. Open Feega in this project and check again.' };
        }
        return reply;
      }
    },
    feega_plugin_status: {
      description: `Where a tool stands in the editor: running, not-loaded, waiting-for-approval, changed-waiting-for-approval, stopped (it hung or threw) or missing, with its permissions in words, its problems and the last lines of its console and errors. ${TELL_PERSON}`,
      input: { name: NAME, project: PROJECT },
      run: async ({ name, project }: { name: string; project?: string }) => editor(`/plugins/status?${new URLSearchParams({ name })}`, project)
    },
    feega_plugin_versions: {
      description: 'Every version of a tool, oldest first, and which one is current. Each write is a version.',
      input: { name: NAME, project: PROJECT },
      run: async ({ name, project }: { name: string; project?: string }) => ({ name, versions: await projectVersions(await rootOf(project), name) })
    },
    feega_plugin_revert: {
      description: 'Go back to an earlier version of a tool: it becomes a new version with that content and reloads in place. The person approves the content again in the editor, since approval is of the exact content.',
      input: { name: NAME, to: z.number().int().describe('The version number from versions'), project: PROJECT },
      run: async ({ name, to, project }: { name: string; to: number; project?: string }) => {
        const saved = await revertProjectPlugin(await rootOf(project), name, to);
        if (!saved.ok) {
          throw failed(saved.reason);
        }
        await editor('/plugins/refresh', project);
        return { name, version: saved.version, restoredFrom: to };
      }
    },
    feega_plugin_screenshot: {
      description: 'A picture of the editor with the tool in place, to see it as the person does. selection true crops to the selected element.',
      input: { selection: z.boolean().optional(), project: PROJECT },
      run: async ({ selection, project }: { selection?: boolean; project?: string }) => {
        const { png } = await answer(selection ? '/screenshot?selection=1' : '/screenshot', { project });
        if (typeof png !== 'string') {
          throw failed('Feega could not capture the tab. Open the Feega panel and wait for the page to load.');
        }
        return new Picture(png);
      }
    }
  };
}
