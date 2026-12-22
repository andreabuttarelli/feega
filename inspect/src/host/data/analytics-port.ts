import { BlockSourceKind } from './spec-kit';
import { PROVIDER_NAMES, type AnalyticsPort } from './source-adapters';
import type { RemoteReader } from './remote-reader';

const TOOL_SLUG = /^[A-Z][A-Z0-9_]+$/;

export const analyticsPort =
  (remote: Pick<RemoteReader, 'read'>): AnalyticsPort =>
  ({ provider, report, params }) => {
    if (!TOOL_SLUG.test(report)) {
      const example = `${provider.toUpperCase()}_RUN_QUERY`;

      return Promise.reject(new Error(`${PROVIDER_NAMES[provider]} reports are read with a composio source. Name the tool slug as the report, such as ${example}`));
    }

    return remote.read({ kind: BlockSourceKind.Composio, tool: report, ...(params && { args: params }) });
  };
