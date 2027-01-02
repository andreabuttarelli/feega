import { coalesced } from './chunk-coalescer';
import { randomUUID } from 'node:crypto';
import { turnOf } from '../usage/tokens';
import { childEnvOf } from '../child-env';
import { tellingLine } from './telling-line';
import { execFileSync, spawn } from 'node:child_process';
import { isAbsolute } from 'node:path';
import { Readable, Writable } from 'node:stream';
import { client, methods, ndJsonStream, PROTOCOL_VERSION, type RequestPermissionRequest, type SessionNotification, type ToolCall, type ToolCallContent, type ToolCallUpdate } from '@agentclientprotocol/sdk';
import type { McpServer, SessionConfigOption } from '@agentclientprotocol/sdk';
import { CAUTIOUS, Mode, type Caution } from '../governance/policy-table';
import { Touch, blockedPath, NO_BLOCKS } from '../governance/hard-blocks';
import { ActionClass, classOf, isMultiAction } from '../governance/action-class';
import { ruleReviewer } from '../governance/auto-reviewer';
import { isPolicyFile } from '../governance/decide';
import { taintOf, taintOfPrompt, tainting, type TaintSource } from '../governance/taint';
import { answerOf, rulesOf } from './permission-policy';
import { ASKING_MODE, AgentEventKind, RULES_OFF_MODES, ConfigCategory, TaskKind, TaskState, ToolStatus, type AgentDeps, type AgentSession, type ConfigView, type McpServerSpec, type DiffView, type Launch, type ModeView, type OptionView, type Picture, type TaskView, type ToolView } from './agent-session';
import { taskWatch } from './task-watch';
import { importSeal } from './import-seal';
import { pictureRef } from './picture-ref';
import { promptBlocks } from './prompt-blocks';
import { jsonLines } from './json-lines';
import { asOpened, realFolder } from './linked-folder';
import { QUOTA_STATUS, QUOTA_UPDATE, quotaOf } from '../usage/quota';

const CLIENT_NAME = 'feega';
const CANCELLED = { outcome: { outcome: 'cancelled' as const } };
const AUTH_REQUIRED = -32000;
const SIGN_IN_REQUIRED = 'Authentication required';
const RESUMED_MODEL_WARNING = /This session was recorded with model \S+ but is resuming with \S+\./;
const TAINT_GATED_WORDS: Partial<Record<ActionClass, string>> = { [ActionClass.Send]: 'sending', [ActionClass.Memory]: 'writing memory' };
const RULES_WORDS = 'changing the rules';

const gatedOf = ({ taintAsks, policyFileAsks }: Caution): string => [...taintAsks.map((each) => TAINT_GATED_WORDS[each]), ...(policyFileAsks ? [RULES_WORDS] : [])].join(', ').replace(/, ([^,]*)$/, ' and $1');

const POLICY_REFUSED = 'Blocked: a run that read untrusted content cannot change the rules agents follow.';
const ALLOW_ALWAYS = 'allow_always';
const ALLOWS = new Set(['allow_once', ALLOW_ALWAYS]);

const STATUSES: Record<string, ToolStatus> = {
  pending: ToolStatus.Pending,
  in_progress: ToolStatus.Running,
  completed: ToolStatus.Done,
  failed: ToolStatus.Failed
};

const textsOf = (content: ToolCallContent[] | null | undefined): string[] => (content ?? []).flatMap((part) => (part.type === 'content' && part.content.type === 'text' ? [part.content.text] : []));

const picturesOf = (content: ToolCallContent[] | null | undefined): Picture[] =>
  (content ?? []).flatMap((part) => (part.type === 'content' && part.content.type === 'image' ? [{ mimeType: part.content.mimeType, data: part.content.data }] : []));

const diffsOf = (content: ToolCallContent[] | null | undefined): DiffView[] =>
  (content ?? []).flatMap((part) => (part.type === 'diff' ? [{ path: part.path, before: part.oldText ?? null, after: part.newText }] : []));

const commandOf = (input: unknown): string | undefined => {
  const given = (input as { command?: unknown } | null | undefined)?.command;
  if (typeof given === 'string') {
    return given;
  }
  if (!Array.isArray(given)) {
    return undefined;
  }
  const parts = given.filter((part): part is string => typeof part === 'string');
  if (!parts.length) {
    return undefined;
  }
  const script = parts.length >= 3 && /^-[a-z]*c$/.test(parts[1] ?? '') ? parts[2]! : parts.join(' ');

  return script;
};

const recordOf = (input: unknown): Record<string, unknown> | undefined => (input && typeof input === 'object' && !Array.isArray(input) ? (input as Record<string, unknown>) : undefined);

const backgroundOf = (input: unknown): boolean => {
  const record = recordOf(input);

  return record?.run_in_background === true || record?.background === true || typeof record?.backgroundTaskId === 'string' || typeof record?.background_task_id === 'string';
};

const SUBAGENT_TOOLS = new Set(['Task', 'Agent', 'Subagent', 'subagent', 'spawn_agent']);

const SUBAGENT_KEYS = ['subagent_type', 'agent_type', 'subagentType'];

type ClaudeMeta = { toolName?: unknown; parentToolUseId?: unknown };

const claudeMetaOf = (update: ToolCall | ToolCallUpdate): ClaudeMeta | undefined => (update._meta as { claudeCode?: ClaudeMeta } | null | undefined)?.claudeCode;

const subagentOf = (update: ToolCall | ToolCallUpdate): string | undefined => {
  const input = recordOf(update.rawInput);
  const name = claudeMetaOf(update)?.toolName ?? update.name;
  const named = SUBAGENT_TOOLS.has(String(name)) || SUBAGENT_KEYS.some((key) => typeof input?.[key] === 'string');
  if (!named) {
    return undefined;
  }

  return typeof input?.description === 'string' ? input.description : (update.title ?? undefined);
};

const parentOf = (update: ToolCall | ToolCallUpdate): string | undefined => {
  const parent = claudeMetaOf(update)?.parentToolUseId;

  return typeof parent === 'string' ? parent : undefined;
};

const CATEGORIES = new Set<string>(Object.values(ConfigCategory));

const CATEGORY_BY_ID: Record<string, ConfigCategory> = {
  model: ConfigCategory.Model,
  thought_level: ConfigCategory.Effort,
  reasoning_effort: ConfigCategory.Effort,
  effort: ConfigCategory.Effort,
  reasoning: ConfigCategory.Effort
};

const categoryOf = (option: SessionConfigOption): ConfigCategory | null => {
  if (option.category && CATEGORIES.has(option.category)) {
    return option.category as ConfigCategory;
  }

  return CATEGORY_BY_ID[option.id.toLowerCase()] ?? null;
};

const valuesOf = (option: SessionConfigOption & { type: 'select' }) =>
  option.options.flatMap((entry) => ('group' in entry ? entry.options : [entry])).map((v) => ({ id: v.value, name: v.name, description: v.description ?? '' }));

const configsOf = (options: SessionConfigOption[] | null | undefined): ConfigView[] =>
  (options ?? []).flatMap((o) => {
    const category = o.type === 'select' ? categoryOf(o) : null;

    return o.type === 'select' && category ? [{ id: o.id, name: o.name, category, current: o.currentValue, values: valuesOf(o) }] : [];
  });

const SESSION_MODEL_ID = 'model';
const SET_MODEL_METHOD = 'session/set_model';
const FORK_METHOD = 'session/fork';
const STEER_METHOD = '_session/steering';
const STEER_INJECTED = 'injected';
const STEER_ONLY_WHILE_RUNNING = { steering: { idleBehavior: 'promptRequired' } };

type ForkReply = { sessionId: string; modes?: { currentModeId: string; availableModes: { id: string; name: string; description?: string | null }[] }; configOptions?: SessionConfigOption[]; models?: SessionModels };

type SessionModels = { currentModelId: string; availableModels: { modelId: string; name: string; description?: string | null }[] };

enum ConfigSource {
  Option = 'option',
  Model = 'model'
}

const modelsOf = (models: SessionModels | null | undefined): ConfigView | null =>
  models?.availableModels.length
    ? { id: SESSION_MODEL_ID, name: 'Model', category: ConfigCategory.Model, current: models.currentModelId, values: models.availableModels.map((m) => ({ id: m.modelId, name: m.name, description: m.description ?? '' })) }
    : null;

const pairs = (values: Record<string, string>) => Object.entries(values).map(([name, value]) => ({ name, value }));

const mcpOf = (servers: McpServerSpec[], takes: { http?: boolean; sse?: boolean }): McpServer[] =>
  servers.flatMap((server): McpServer[] => {
    if (!('type' in server)) {
      return [{ ...server, env: pairs(server.env) }];
    }
    if (!takes[server.type]) {
      return [];
    }
    const { name, url, headers } = server;

    return [server.type === 'http' ? { type: 'http', name, url, headers: pairs(headers) } : { type: 'sse', name, url, headers: pairs(headers) }];
  });

const OUTPUT_TAIL_CHARS = 2000;
const CLOSE_GRACE_MS = 500;
const CONNECTION_CLOSED = /connection closed/i;

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const childrenOf = (pid: number): number[] => {
  try {
    return execFileSync('pgrep', ['-P', String(pid)], { encoding: 'utf8' }).split('\n').filter(Boolean).map(Number);
  } catch {
    return [];
  }
};

const killTree = (pid: number): void => {
  childrenOf(pid).forEach(killTree);
  try {
    process.kill(pid);
  } catch {
    return;
  }
};

export const openAcpAgent = async (launch: Launch, given: AgentDeps): Promise<AgentSession> => {
  const emitter = coalesced(given.emit);
  const deps: AgentDeps = { ...given, cwd: realFolder(given.cwd), directories: given.directories.map(realFolder), emit: emitter };
  const underOpened = asOpened([given.cwd, ...given.directories]);
  const baseEnv = childEnvOf(process.env);
  const child = spawn(launch.command, launch.args, { cwd: deps.cwd, env: { ...baseEnv, ...launch.env }, stdio: ['pipe', 'pipe', 'pipe'], shell: process.platform === 'win32' && !isAbsolute(launch.command) });
  const watch = child.pid ? taskWatch({ pid: child.pid, emit: (task) => deps.emit({ kind: AgentEventKind.Task, task }) }) : null;
  given.abort?.addEventListener('abort', () => (child.pid ? killTree(child.pid) : child.kill()));
  const tools = new Map<string, ToolView>();
  const subagentTasks = new Map<string, TaskView>();
  const asking = new Map<string, (optionId: string | null) => void>();
  let asked = 0;
  let taint: TaintSource[] = [];
  const seal = importSeal();
  let sessionId = '';
  let available: ModeView[] = [];
  let configs: ConfigView[] = [];
  let models: ConfigView | null = null;
  let replaying = false;
  let carried = false;
  let opened = false;
  let closing = false;
  let output = '';

  const heard = (text: string) => {
    output = `${output}${text}\n`.slice(-OUTPUT_TAIL_CHARS);
  };

  const exitReason = (code: number | null, signal: NodeJS.Signals | null): string => {
    const detail = tellingLine(output);
    return detail ? `the agent exited (${code ?? signal}): ${detail}` : `the agent exited (${code ?? signal})`;
  };

  const closed = new Promise<string>((resolve) => {
    child.on('error', (error) => resolve(messageOf(error)));
    child.on('close', (code, signal) => resolve(exitReason(code, signal)));
  });

  const afterClose = (): Promise<string | null> => Promise.race([closed, new Promise<null>((resolve) => setTimeout(() => resolve(null), CLOSE_GRACE_MS))]);

  const alive = <T>(work: Promise<T>): Promise<T> =>
    Promise.race([
      work.catch(async (error) => {
        const reason = CONNECTION_CLOSED.test(messageOf(error)) ? await afterClose() : null;
        throw reason === null ? error : new Error(reason);
      }),
      closed.then((reason) => {
        throw new Error(reason);
      })
    ]);

  child.stderr!.setEncoding('utf8').on('data', heard);

  const modeChanged = (current: string) => deps.emit({ kind: AgentEventKind.Modes, available, current });

  const shown = (): ConfigView[] => (models && !configs.some((c) => c.category === ConfigCategory.Model) ? [models, ...configs] : configs);

  const announceConfig = (always = false) => {
    const options = shown();
    if (options.length || always) {
      deps.emit({ kind: AgentEventKind.Config, options });
    }
  };

  const configChanged = (options: SessionConfigOption[] | null | undefined, always = false) => {
    configs = configsOf(options);
    announceConfig(always);
  };

  const toolOf = (update: ToolCall | ToolCallUpdate): ToolView => {
    const known = tools.get(update.toolCallId);
    const pictures = update.content ? picturesOf(update.content) : [];
    const kind = update.kind ?? known?.kind ?? 'other';
    const title = update.title ?? known?.title ?? '';
    const command = commandOf(update.rawInput) ?? known?.command ?? (kind === 'execute' && title ? title : undefined);
    const background = backgroundOf(update.rawInput) || backgroundOf(update.rawOutput) || backgroundOf(known?.input) || known?.background === true;
    const next: ToolView = {
      id: update.toolCallId,
      title,
      kind,
      status: update.status ? STATUSES[update.status] : (known?.status ?? ToolStatus.Pending),
      diffs: update.content ? diffsOf(update.content).map((diff) => ({ ...diff, path: underOpened(diff.path) })) : (known?.diffs ?? []),
      command,
      paths: update.locations ? update.locations.map((at) => underOpened(at.path)) : known?.paths,
      input: recordOf(update.rawInput) ?? known?.input,
      subagent: subagentOf(update) ?? known?.subagent,
      parent: parentOf(update) ?? known?.parent,
      ...(background && { background: true }),
      images: pictures.length ? pictures.map(pictureRef) : known?.images
    };
    tools.set(next.id, next);
    return pictures.length ? { ...next, pictures } : next;
  };

  const taskOf = (update: SessionNotification['update']): TaskView | null => {
    if (update.sessionUpdate !== 'subagent_update') {
      return null;
    }
    const known = subagentTasks.get(update.sessionId);
    const state = update.state?.state;
    const end = state === 'idle';
    const title = update.title ?? update.description ?? known?.title ?? '';
    const status = update.description ?? state ?? known?.status ?? '';
    const task: TaskView = { id: update.sessionId, kind: TaskKind.Subagent, title, status, state: end ? TaskState.Done : TaskState.Running };
    end ? subagentTasks.delete(update.sessionId) : subagentTasks.set(update.sessionId, task);

    return task;
  };

  const priced = (from: string, cost: { amount: number; currency: string } | null | undefined) => {
    if (cost && from === sessionId) {
      deps.onCost?.({ session: from, amount: cost.amount, currency: cost.currency, carried });
    }
  };

  const used = (reply: unknown) => {
    const model = shown().find((each) => each.category === ConfigCategory.Model)?.current ?? '';
    const turn = turnOf(reply, model, randomUUID());
    turn && deps.onTokens?.(turn);
  };

  const updated = ({ sessionId: from, update }: SessionNotification) => {
    if (replaying) {
      return;
    }
    if (update.sessionUpdate === 'agent_message_chunk' && update.content.type === 'text') {
      if (RESUMED_MODEL_WARNING.test(update.content.text)) {
        return;
      }
      deps.emit({ kind: AgentEventKind.Text, text: update.content.text });
    } else if (update.sessionUpdate === 'agent_thought_chunk' && update.content.type === 'text') {
      deps.emit({ kind: AgentEventKind.Thought, text: update.content.text });
    } else if (update.sessionUpdate === 'tool_call' || update.sessionUpdate === 'tool_call_update') {
      const tool = toolOf(update);
      deps.emit({ kind: AgentEventKind.Tool, tool });
      watch?.tool(tool);
      textsOf(update.content).forEach(seal.heard);
      if (tool.status === ToolStatus.Running || tool.status === ToolStatus.Done) {
        tainted(taintOf(tool));
      }
    } else if (update.sessionUpdate === 'current_mode_update') {
      modeChanged(update.currentModeId);
    } else if (update.sessionUpdate === 'config_option_update') {
      configChanged(update.configOptions);
    } else if (update.sessionUpdate === 'usage_update') {
      deps.emit({ kind: AgentEventKind.Usage, used: update.used, size: update.size });
      priced(from, update.cost);
    } else if (update.sessionUpdate === 'plan') {
      deps.emit({ kind: AgentEventKind.Plan, entries: update.entries.map((e) => ({ content: e.content, status: e.status })) });
    } else {
      const task = taskOf(update);
      task && deps.emit({ kind: AgentEventKind.Task, task });
    }
  };

  const reviewOf = async (tool: ToolView) => {
    const actionClass = classOf(tool);

    return actionClass === ActionClass.Read ? undefined : await (deps.reviewer ?? ruleReviewer)({ ...tool, actionClass });
  };

  const permitted = async (request: RequestPermissionRequest): Promise<typeof CANCELLED | { outcome: { outcome: 'selected'; optionId: string } }> => {
    const id = String(++asked);
    const options: OptionView[] = request.options.map((o) => ({ id: o.optionId, name: o.name, allows: ALLOWS.has(o.kind), ...(o.kind === ALLOW_ALWAYS && { always: true }) }));
    const tool = toolOf(request.toolCall as ToolCallUpdate);
    const first = answerOf(deps.policy(), tool, options, taint);
    const sealed = first.mode === Mode.Block ? [] : seal.touched(tool);
    const review = rulesOf(deps.policy()).review && first.mode === Mode.Allow ? await reviewOf(tool) : undefined;
    const { mode, optionId, reason } = review ? answerOf(deps.policy(), tool, options, taint, review) : first;
    reason && deps.emit({ kind: AgentEventKind.Notice, text: reason });
    if (mode !== Mode.Ask && !sealed.length) {
      deps.emit({ kind: AgentEventKind.Tool, tool });
      return Promise.resolve(optionId === null ? CANCELLED : { outcome: { outcome: 'selected' as const, optionId } });
    }
    const offered = isMultiAction(tool) && options.some((o) => o.allows && !o.always) ? options.filter((o) => !o.always) : options;
    return new Promise((resolve) => {
      asking.set(id, (optionId) => resolve(optionId === null ? CANCELLED : { outcome: { outcome: 'selected', optionId } }));
      deps.emit({ kind: AgentEventKind.Permission, id, tool, options: offered, ...(reason && { reason }), ...(sealed.length && { rewrites: sealed }) });
    });
  };

  const tainted = (source: TaintSource | null) => {
    if (source === null || taint.includes(source)) {
      return;
    }
    taint = tainting(taint, source);
    deps.emit({ kind: AgentEventKind.Notice, text: `This run read ${source}. Feega now asks before ${gatedOf(rulesOf(deps.policy()).caution ?? CAUTIOUS)}.` });
  };

  const guarded = (path: string, touch: Touch) => {
    const reason = blockedPath(path, rulesOf(deps.policy()).blocks ?? NO_BLOCKS, touch) ?? (touch === Touch.Write && taint.length && rulesOf(deps.policy()).caution?.policyFileAsks !== false && isPolicyFile(path) ? POLICY_REFUSED : null);
    if (reason !== null) {
      deps.emit({ kind: AgentEventKind.Notice, text: reason });
      throw new Error(reason);
    }
  };

  const app = client({ name: CLIENT_NAME })
    .onNotification(methods.client.session.update, (cx) => updated(cx.params))
    .onRequest(methods.client.session.requestPermission, (cx) => permitted(cx.params))
    .onNotification(QUOTA_UPDATE, (params) => params, (cx) => {
      const quota = quotaOf(cx.params);
      if (quota) {
        deps.onQuota?.(quota);
      }
    })
    .onRequest(methods.client.fs.readTextFile, async (cx) => {
      guarded(cx.params.path, Touch.Read);
      return { content: await deps.files.read(underOpened(cx.params.path), cx.params.line ?? undefined, cx.params.limit ?? undefined) };
    })
    .onRequest(methods.client.fs.writeTextFile, async (cx) => {
      guarded(cx.params.path, Touch.Write);
      await deps.files.write(underOpened(cx.params.path), cx.params.content);
      return {};
    });

  const connection = app.connect(ndJsonStream(Writable.toWeb(child.stdin!), Readable.toWeb(child.stdout!.pipe(jsonLines(heard))) as ReadableStream<Uint8Array>));

  void closed.then((reason) => {
    watch?.stop();
    if (opened && !closing) {
      deps.emit({ kind: AgentEventKind.Failed, reason });
    }
  });

  const hello = await alive(connection.agent.request(methods.agent.initialize, { protocolVersion: PROTOCOL_VERSION, clientCapabilities: { fs: { readTextFile: true, writeTextFile: true } }, clientInfo: { name: CLIENT_NAME, version: '1' } }));

  const takesImages = hello.agentCapabilities?.promptCapabilities?.image === true;

  const takesSteering = (hello as { _meta?: { steering?: { supported?: boolean } } })._meta?.steering?.supported === true;

  const takesMcp = (hello.agentCapabilities as { mcpCapabilities?: { http?: boolean; sse?: boolean } } | undefined)?.mcpCapabilities ?? {};

  const takesFork = (hello.agentCapabilities as { sessionCapabilities?: { fork?: object } } | undefined)?.sessionCapabilities?.fork !== undefined;
  const takesDirectories = (hello.agentCapabilities as { sessionCapabilities?: { additionalDirectories?: object } } | undefined)?.sessionCapabilities?.additionalDirectories !== undefined;

  const takesQuota = (hello.agentCapabilities as { quota?: object } | undefined)?.quota !== undefined;

  const readQuota = async () => {
    const rawRequest = connection.agent.request as unknown as (method: string, params: object) => Promise<unknown>;

    return quotaOf(await rawRequest.call(connection.agent, QUOTA_STATUS, {}));
  };

  const directoriesOf = () => (takesDirectories && deps.directories.length ? { additionalDirectories: deps.directories } : {});

  const limits = deps.denied?.length ? { _meta: { claudeCode: { options: { disallowedTools: deps.denied, strictMcpConfig: true } } } } : {};

  const newSession = () => connection.agent.request(methods.agent.session.new, { cwd: deps.cwd, mcpServers: mcpOf(deps.mcp, takesMcp), ...directoriesOf(), ...limits });

  const signedIn = async () => {
    for (const method of hello.authMethods ?? []) {
      const ok = await connection.agent.request(methods.agent.authenticate, { methodId: method.id }).then(() => true, () => false);
      if (ok) {
        return true;
      }
    }
    return false;
  };

  const fresh = () =>
    newSession().catch(async (error) => {
      if ((error as { code?: number }).code !== AUTH_REQUIRED) {
        throw error;
      }
      if (deps.probe) {
        child.kill();
        throw new Error(SIGN_IN_REQUIRED);
      }
      if (!(await signedIn())) {
        throw error;
      }
      return newSession();
    });

  const loaded = async (id: string) => {
    replaying = true;
    try {
      const response = await connection.agent.request(methods.agent.session.load, { sessionId: id, cwd: deps.cwd, mcpServers: mcpOf(deps.mcp, takesMcp), ...directoriesOf(), ...limits });
      return { sessionId: id, modes: response.modes, configOptions: response.configOptions, models: (response as { models?: SessionModels }).models };
    } catch {
      return null;
    } finally {
      replaying = false;
    }
  };

  const forked = async (id: string) => {
    replaying = true;
    try {
      const rawRequest = connection.agent.request as unknown as (method: string, params: object) => Promise<ForkReply>;
      const response = await rawRequest.call(connection.agent, FORK_METHOD, { sessionId: id, cwd: deps.cwd, mcpServers: mcpOf(deps.mcp, takesMcp), ...directoriesOf() });

      return { sessionId: response.sessionId, modes: response.modes, configOptions: response.configOptions, models: response.models };
    } catch {
      return null;
    } finally {
      replaying = false;
    }
  };

  const copied = deps.fork && takesFork ? await alive(forked(deps.fork)) : null;
  const resumed = copied ?? (deps.resume !== null && hello.agentCapabilities?.loadSession === true ? await alive(loaded(deps.resume)) : null);
  const created = resumed ?? (await alive(fresh()));
  sessionId = created.sessionId;
  carried = resumed !== null;
  if (created.modes?.availableModes.length) {
    available = created.modes.availableModes.map((m) => ({ id: m.id, name: m.name, description: m.description ?? '' }));
    modeChanged(created.modes.currentModeId);
    if (RULES_OFF_MODES.has(created.modes.currentModeId) && available.some((m) => m.id === ASKING_MODE)) {
      await alive(connection.agent.request(methods.agent.session.setMode, { sessionId, modeId: ASKING_MODE }));
      modeChanged(ASKING_MODE);
      deps.leftRulesOff?.();
    }
  }
  models = modelsOf((created as { models?: SessionModels }).models);
  configChanged(created.configOptions, true);

  const setOption = async (id: string, value: string) => {
    const response = await connection.agent.request(methods.agent.session.setConfigOption, { sessionId, configId: id, value });
    configChanged(response.configOptions);
  };

  const setModel = async (_id: string, value: string) => {
    const rawRequest = connection.agent.request as unknown as (method: string, params: object) => Promise<unknown>;
    await rawRequest.call(connection.agent, SET_MODEL_METHOD, { sessionId, modelId: value });
    models = models && { ...models, current: value };
    announceConfig();
  };

  const setters: Record<ConfigSource, (id: string, value: string) => Promise<void>> = { [ConfigSource.Option]: setOption, [ConfigSource.Model]: setModel };

  const sourceOf = (id: string) => (models && shown().includes(models) && models.id === id ? ConfigSource.Model : ConfigSource.Option);

  const setConfig = (id: string, value: string) => setters[sourceOf(id)](id, value);

  for (const { id } of [...shown()]) {
    const wanted = deps.preferred[id];
    const option = shown().find((c) => c.id === id);
    if (wanted !== undefined && option && option.current !== wanted && option.values.some((v) => v.id === wanted)) {
      await setConfig(id, wanted).catch(() => undefined);
    }
  }

  const answer = (id: string, optionId: string | null) => {
    asking.get(id)?.(optionId);
    asking.delete(id);
  };

  opened = true;

  const reportFailure = async (error: unknown) => {
    if (!CONNECTION_CLOSED.test(messageOf(error))) {
      deps.emit({ kind: AgentEventKind.Failed, reason: messageOf(error) });
      return;
    }
    if ((await afterClose()) === null) {
      deps.emit({ kind: AgentEventKind.Failed, reason: messageOf(error) });
    }
  };

  const steer = async (prompt: string, images: Picture[] = []): Promise<boolean> => {
        tainted(taintOfPrompt(prompt));
    const rawRequest = connection.agent.request as unknown as (method: string, params: object) => Promise<{ outcome?: string }>;
    const params = { sessionId, prompt: promptBlocks(prompt, images, takesImages), _meta: STEER_ONLY_WHILE_RUNNING };

    return rawRequest.call(connection.agent, STEER_METHOD, params).then((reply) => reply.outcome === STEER_INJECTED, () => false);
  };

  const session: AgentSession = {
    id: sessionId,
    resumed: resumed !== null,
    images: takesImages,
    directories: takesDirectories,
    working: false,
    flush: emitter.flush,
    seen: () => 0,
    send: async (prompt, images = []) => {
      seal.reset();
        tainted(taintOfPrompt(prompt));
      try {
        const done = await connection.agent.request(methods.agent.session.prompt, { sessionId, prompt: promptBlocks(prompt, images, takesImages) });
        used(done);
        deps.emit({ kind: AgentEventKind.Done, reason: done.stopReason });
      } catch (error) {
        await reportFailure(error);
      }
    },
    cancel: async () => {
      [...asking.keys()].forEach((id) => answer(id, null));
      await connection.agent.notify(methods.agent.session.cancel, { sessionId });
    },
    ...(takesSteering && { steer }),
    answer,
    ...(takesQuota && { quota: readQuota }),
    setMode: async (id) => {
      await connection.agent.request(methods.agent.session.setMode, { sessionId, modeId: id });
      modeChanged(id);
    },
    setConfig,
    close: () => {
      closing = true;
      watch?.stop();
      connection.close();
      child.kill();
    },
    stop: () => session.close()
  };

  return session;
};
