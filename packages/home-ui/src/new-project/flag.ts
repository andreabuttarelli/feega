export const NEW_PROJECT_FLAG_KEY = 'feega.newProjectFlow';

const ON = '1';

export const newProjectFlowOn = (storage: Pick<Storage, 'getItem'> | null = safeStorage()) => {
  try {
    return storage?.getItem(NEW_PROJECT_FLAG_KEY) === ON;
  } catch {
    return false;
  }
};

function safeStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export const NEW_PROJECT_AGENTS_KEY = 'feega.newProjectAgents';

const DEFAULT_AGENTS = ['claude'];

export const scriptedAgentIds = (): string[] => {
  try {
    const raw = globalThis.localStorage?.getItem(NEW_PROJECT_AGENTS_KEY);

    return raw === null || raw === undefined ? DEFAULT_AGENTS : raw.split(',').filter(Boolean);
  } catch {
    return DEFAULT_AGENTS;
  }
};

export const FRAMEWORK_KEY = 'feega.newProjectFramework';

export const rememberedFramework = (): string | null => {
  try {
    return globalThis.localStorage?.getItem(FRAMEWORK_KEY) ?? null;
  } catch {
    return null;
  }
};

export const rememberFramework = (choice: string) => {
  try {
    globalThis.localStorage?.setItem(FRAMEWORK_KEY, choice);
  } catch {
    return;
  }
};

export const NEW_PROJECT_FAULTS_KEY = 'feega.newProjectFaults';
export const NEW_PROJECT_SLOW_KEY = 'feega.newProjectSlowMs';

export const SLOW_MS = 20000;

const stored = (key: string) => {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
};

export const scriptedFaults = (): Record<number, string> =>
  Object.fromEntries((stored(NEW_PROJECT_FAULTS_KEY) ?? '').split(',').filter(Boolean).map((pair) => pair.split(':')).map(([slot, reason]) => [Number(slot), reason]));

export const slowMs = () => Number(stored(NEW_PROJECT_SLOW_KEY)) || SLOW_MS;
