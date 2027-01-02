import { designTools } from './design-tools';
import { z } from 'zod';
import { editorFor, missingText, type EditorEntry, type EditorRegistry, type Want } from '../../../inspect/src/host/local-bridge/editors';
import { LinkMode, liveOf, reviewLinkOf, type Git } from '../../../inspect/src/host/review-link';
import { Picture, type Tool } from './tools';
import { swarmTools } from './swarm-tools';
import { loopTools } from './loop-tools';
import { personaTools } from './persona-tools';
import { viewTools } from './view-tools';
import { catalogAt } from '../../../cli/lib/scaffold/node-ports';
import { boardTools } from './board-tools';
import { templateTools } from './template-tools';
import { navTools } from './nav-tools';
import { teamTools } from './team-tools';
import { appTools } from './app-tools';
import { penpotTools } from './penpot-tools';
import { penpotFile } from '../../../inspect/src/host/penpot/client';
import { penpotCredentials } from '../../../inspect/src/host/penpot/credentials';
import { fileAccessKeys } from '../../../inspect/src/host/penpot/access-keys';
import { fileTrustedHosts } from '../../../inspect/src/host/penpot/hosts';
import { projectVars } from '../../../inspect/src/host/data/env-file';
import { editTools } from './edit-tools';
import { propTools } from './prop-tools';
import { pluginTools } from './plugin-tools';
import { prototypeTools } from './prototype-tools';
import { flowTools } from './flow-tools';
import { gitTools } from './git-tools';
import { worktreeTools } from './worktree-tools';
import { otherProjectTools } from './other-project-tools';
import { delegateTools } from './delegate-tools';
import { memoryTools } from './memory-tools';
import { neverTools } from './never-tools';
import { notifyTools } from './notify-tools';
import { inboxTools } from './inbox-tools';
import { outboxTools } from './outbox-tools';
import { deployTools } from './deploy-tools';
import { variantTools } from './variant-tools';
import { proposalTools } from './proposal-tools';
import { signalTools } from './signal-tools';
import { routineTools } from './routine-tools';
import { autoPoint, pointTools } from './point-tools';
import { showTools } from './show-tools';
import { CanvasTarget, canvasShotQuery, type CanvasShotAsk } from '../../../inspect/src/agents/canvas-shot';
import { promptOf, type ChangeLike } from '../../../inspect/src/host/session-prompt';

export type LocalDeps = { registry: EditorRegistry; send: typeof fetch; cwd: string; git: Git; cloud: string; chat?: string; editorMs?: number };

const EDITOR_ANSWER_MS = 60_000;

const CAPTURE_FAILED = 'Feega could not capture the tab. Open the Feega panel and wait for the page to load.';
const NOTHING_SELECTED = 'Nothing is selected in Feega. Click an element in the editor.';
const PROJECT = z.string().optional().describe('Project folder of the Feega editor to ask; defaults to the editor of the current folder');

type Ask = { project?: string };

type ShotAsk = Ask & { selection?: boolean; canvas?: CanvasTarget; focus?: string };

type LinkAsk = Ask & { mode?: LinkMode };

export function localTools({ registry, send, cwd, git, cloud, chat, editorMs = EDITOR_ANSWER_MS }: LocalDeps): Record<string, Tool> {
  async function answer(path: string, want: Want, body?: unknown, timeoutMs: number = editorMs): Promise<Record<string, unknown>> {
    const editor = editorFor(registry.list(), want);
    if (!editor) {
      throw new Error(missingText(registry.list()));
    }
    const headers = { authorization: `Bearer ${editor.token}` };
    const signal = AbortSignal.timeout(timeoutMs);
    const request = body === undefined ? { headers, signal } : { method: 'POST', headers, body: JSON.stringify(body), signal };
    let reply: Awaited<ReturnType<typeof fetch>>;
    try {
      reply = await send(`http://127.0.0.1:${editor.port}${path}`, request);
    } catch {
      if (signal.aborted) {
        throw new Error(`Feega did not answer within ${Math.round(timeoutMs / 1000)} s (${path.split('?')[0]}). The editor is running; this request did not finish in time. Try again.`);
      }
      registry.drop(editor);
      return answer(path, want, body, timeoutMs);
    }
    const read = (await reply.json()) as Record<string, unknown>;
    if (reply.ok === false && typeof read.error === 'string') {
      throw new Error(read.error);
    }

    return read;
  }

  const wantOf = ({ project }: Ask): Want => ({ cwd, project });

  async function canvasPicture(ask: CanvasShotAsk, want: Want) {
    const { png, note } = await answer(`/canvas-shot?${canvasShotQuery(ask)}`, want);
    if (typeof png !== 'string') {
      throw new Error(typeof note === 'string' ? note : CAPTURE_FAILED);
    }

    return new Picture(png);
  }

  const liveHere = (want: Want) => answer('/session', want).then(liveOf, () => null);

  async function reviewLink(input: LinkAsk) {
    const want = wantOf(input);
    const live = input.mode === LinkMode.Branch ? null : await liveHere(want);
    const mode = input.mode ?? (live ? LinkMode.Live : LinkMode.Branch);
    return reviewLinkOf({ git, cwd: want.project ?? cwd, base: cloud, mode, live });
  }

  const show = (query: string, project?: string) => answer(`/point?${query}`, wantOf({ project }));
  const showView = (query: string, project?: string) => answer(`/show?${query}`, wantOf({ project }));

  return autoPoint({
    ...pointTools(show, chat),
    ...showTools(showView, chat),
    feega_selection: {
      description: 'The element the user selected in the running Feega editor: source file, line, selector, component and view, to edit exactly that element instead of guessing from a description. Same text as Copy for agent. Needs Feega open in this project (npx feega or the VS Code panel); no sign-in.',
      input: { project: PROJECT },
      run: async (input: Ask) => {
        const { context } = await answer('/selection', wantOf(input));
        return context ? { context } : { context: null, note: NOTHING_SELECTED };
      }
    },
    feega_screenshot: {
      description: 'A screenshot of the tab the user is looking at in the running Feega editor (the page, or the focused component), as an image. Pass selection to crop it to the selected element. Pass canvas to get the Flows map or the page editor canvas with its device frames instead, drawn off screen from the cards it already holds: the user camera and view never move. Needs Feega open in this project; no sign-in. Stays on this machine.',
      input: {
        project: PROJECT,
        selection: z.boolean().optional().describe('Crop to the selected element instead of the whole tab'),
        canvas: z.nativeEnum(CanvasTarget).optional().describe('flows: the Flows map, which must be open. page: the device frames of the page open in the editor canvas.'),
        focus: z.string().optional().describe('With canvas: frame the shot on a route such as /about, a flow id, or a frame such as /about::phone or phone. Default: everything on the canvas.')
      },
      run: async (input: ShotAsk) => {
        if (input.canvas) {
          return canvasPicture({ target: input.canvas, focus: input.focus }, wantOf(input));
        }
        const { png } = await answer(input.selection ? '/screenshot?selection=1' : '/screenshot', wantOf(input));
        if (typeof png !== 'string') {
          throw new Error(CAPTURE_FAILED);
        }
        return new Picture(png);
      }
    },
    feega_context: {
      description: 'The context block of the Feega composer: the selected elements with source, selector and component, and the view (page, preview width, breakpoint, theme, state, focused component). Unlike feega_selection it answers even when nothing is selected. Needs Feega open in this project; no sign-in.',
      input: { project: PROJECT },
      run: async (input: Ask) => ({ context: (await answer('/context', wantOf(input))).context })
    },
    feega_where: {
      description: 'Where the user is in the running Feega editor, live: the mode (design, flows, boards, design-system, data, cms, personas, changes) and what that mode has open, such as the page, the CMS collection and entry, the Flows frame and device, the open board, or the selected persona. Call it mid-task to check the user has not moved. Needs Feega open in this project; no sign-in.',
      input: { project: PROJECT },
      run: (input: Ask) => answer('/where', wantOf(input))
    },
    feega_changes: {
      description: 'The visual edits made in the running Feega editor this session: property, value, scope and the source files each one touched. Pass format "prompt" for one Markdown block of every change, with file:line, kind, and the value before and after. Needs Feega open in this project; no sign-in.',
      input: { project: PROJECT, format: z.enum(['prompt']).optional().describe('prompt returns one Markdown block of every change, ordered by file and source line') },
      run: async (input: Ask & { format?: 'prompt' }) => {
        const changes = (await answer('/changes', wantOf(input))).changes as ChangeLike[];
        if (input.format === 'prompt') {
          return { prompt: promptOf(changes) };
        }

        return { changes };
      }
    },
    feega_session: {
      description: 'Where the user is editing: local (npx feega or the VS Code panel) or a Feega Cloud room joined with npx feega connect, with its repo, branch, local folder and the people in the room. In both modes edit the files in the project folder: the browser updates live.',
      input: { project: PROJECT },
      run: (input: Ask) => answer('/session', wantOf(input))
    },
    feega_review_link: {
      description: 'A link that opens this change in Feega Cloud on any device, for the user to review after a visual change. Live: the Feega Cloud room this folder joined with npx feega connect, with the edits not yet pushed. Branch: the current branch as pushed to GitHub; when it is not pushed, warning gives the exact git push command to run first. Defaults to live when a session is active. Opening it needs GitHub sign-in for private repos.',
      input: { project: PROJECT, mode: z.nativeEnum(LinkMode).optional().describe('live (the connect room) or branch (the pushed branch); default: live when a session is active') },
      run: reviewLink
    },
    ...variantTools(cwd),
    ...proposalTools(cwd),
    ...signalTools(cwd),
    ...routineTools({ answer: (path, ask, body) => answer(path, wantOf(ask), body), cwd }),
    ...swarmTools((path, project) => answer(path, wantOf({ project })), cwd),
    ...personaTools((path, ask) => answer(path, wantOf(ask)), cwd),
    ...viewTools((path, ask) => answer(path, wantOf(ask)), cwd),
    ...boardTools((path, ask) => answer(path, wantOf(ask)), cwd, send),
    ...prototypeTools((path, ask) => answer(path, wantOf(ask)), cwd),
    ...templateTools(cwd, () => catalogAt(__dirname)),
    ...navTools((path, ask) => answer(path, wantOf(ask)), cwd),
    ...loopTools((path, ask, body) => answer(path, wantOf(ask), body), cwd, (ask) => editorFor(registry.list(), wantOf(ask)) !== null, chat),
    ...gitTools((path, project, body) => answer(path, wantOf({ project }), body)),
    ...worktreeTools((path, project, body, timeoutMs) => answer(path, wantOf({ project }), body, timeoutMs), chat),
    ...otherProjectTools((path, project, body, timeoutMs) => answer(path, wantOf({ project }), body, timeoutMs), chat),
    ...delegateTools((path, project, body) => answer(path, wantOf({ project }), body), chat),
    ...memoryTools((path, project, body) => answer(path, wantOf({ project }), body), chat),
    ...neverTools({ ask: (path, project, body) => answer(path, wantOf({ project }), body), hasEditor: (project) => editorFor(registry.list(), wantOf({ project })) !== null, cwd }),
    ...notifyTools((path, project, body) => answer(path, wantOf({ project }), body), chat),
    ...inboxTools((path, project, body) => answer(path, wantOf({ project }), body), chat),
    ...outboxTools((path, project, body) => answer(path, wantOf({ project }), body), chat),
    ...deployTools((path, project, body) => answer(path, wantOf({ project }), body)),
    ...editTools((path, project, body) => answer(path, wantOf({ project }), body)),
    ...propTools((path, project, body) => answer(path, wantOf({ project }), body)),
    ...pluginTools((path, ask) => answer(path, wantOf(ask)), cwd),
    ...flowTools((path, project, body) => answer(path, wantOf({ project }), body)),
    ...teamTools((path, project, body) => answer(path, wantOf({ project }), body), chat),
    ...appTools({
      findTools: async (query) => (await answer(`/apps/tools?${new URLSearchParams({ query })}`, { cwd })).tools as unknown[],
      runTool: async (tool, args) => {
        const reply = await answer('/apps/run', { cwd }, { tool, arguments: args });
        if (typeof reply.error === 'string') {
          throw new Error(reply.error);
        }

        return reply.data;
      }
    }),
    ...designTools((path, project, body) => answer(path, wantOf({ project }), body)),
    ...penpotTools({ credentials: penpotCredentials({ vars: () => projectVars(cwd), keys: fileAccessKeys(), trusted: fileTrustedHosts() }), read: penpotFile }),
    feega_editors: {
      description: 'The Feega editors running on this machine, with the project of each and when it was last used.',
      input: {},
      run: async () => ({ editors: registry.list().map(({ projectRoot, lastActiveAt }: EditorEntry) => ({ project: projectRoot, lastActiveAt })) })
    }
  }, show, chat);
}
