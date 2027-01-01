type Agent = { name: string; company: string };

const AGENTS: Record<string, Agent> = {
  claude: { name: 'Claude Code', company: 'Anthropic' },
  codex: { name: 'Codex', company: 'OpenAI' },
  gemini: { name: 'Gemini CLI', company: 'Google' },
  antigravity: { name: 'Antigravity', company: 'Google' },
  copilot: { name: 'GitHub Copilot', company: 'GitHub and Microsoft' },
  cursor: { name: 'Cursor', company: 'Anysphere' },
  kimi: { name: 'Kimi', company: 'Moonshot AI' },
  grok: { name: 'Grok', company: 'xAI' }
};

const CLOUD = 'feega';

export const CONSENT_KEY = 'ai-consent';

type Need = { provider: string; granted: string[] };

export type ConsentCopy = { title: string; body: string };

export const consentNeeded = ({ provider, granted }: Need): boolean => !granted.includes(provider);

export const agentNameOf = (provider: string): string => AGENTS[provider]?.name ?? provider;

export enum RunsOn {
  Computer = 'computer',
  Cloud = 'cloud'
}

export function consentCopy(provider: string, runsOn: RunsOn = RunsOn.Computer): ConsentCopy {
  if (provider === CLOUD) {
    return {
      title: 'Send your messages to Feega Cloud?',
      body: 'Feega Cloud keeps this chat with your project and sends your messages and pictures to the AI model that answers.'
    };
  }

  const agent = AGENTS[provider];
  if (!agent) {
    return {
      title: 'Send your messages to this agent?',
      body: 'This agent runs on your computer. We do not know which company receives your messages and pictures from it: they go wherever the agent sends them.'
    };
  }

  const title = `Send your messages to ${agent.name}?`;
  if (runsOn === RunsOn.Cloud) {
    return { title, body: `Feega Cloud keeps this chat and sends your messages and pictures to ${agent.company} with your own ${agent.name} account.` };
  }

  return {
    title,
    body: `${agent.name} on your computer sends your messages and pictures to ${agent.company}. If it runs on Feega credits, they pass through Feega's servers first.`
  };
}

export const granting = (granted: string[], provider: string): string[] => (granted.includes(provider) ? granted : [...granted, provider]);

export const withdrawing = (granted: string[], provider: string): string[] => granted.filter((one) => one !== provider);

export function parseGranted(raw: string | null): string[] {
  try {
    const value: unknown = JSON.parse(raw ?? '[]');

    return Array.isArray(value) ? value.filter((one): one is string => typeof one === 'string') : [];
  } catch {
    return [];
  }
}
