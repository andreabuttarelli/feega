import { RUN_HEADER } from '../ai/credits-relay';
import type { Launch } from '../ai/agent-session';

export const markedLaunch = (launch: Launch, runId: string | undefined): Launch => (runId ? { ...launch, env: { ...launch.env, ANTHROPIC_CUSTOM_HEADERS: `${RUN_HEADER}: ${runId}` } } : launch);
