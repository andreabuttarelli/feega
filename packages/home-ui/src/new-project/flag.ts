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
