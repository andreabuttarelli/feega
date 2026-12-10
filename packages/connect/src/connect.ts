export const MCP_URL = 'https://oh.feega.app/mcp';
export const LLMS_URL = 'https://www.feega.app/llms.txt';

const CLAUDE_CONNECTORS_URL = 'https://claude.ai/customize/connectors';
const CONNECTOR_NAME = 'Feega';
const ADD_CONNECTOR_MODAL = 'add-custom-connector';
const PLUGIN_REPO = 'andreabuttarelli/feega';
const PLUGIN_NAME = 'feega';
const MARKETPLACE_NAME = 'feega';

export const CLAUDE_CODE_COMMAND = `claude mcp add --transport http ${CONNECTOR_NAME.toLowerCase()} ${MCP_URL}`;
export const PLUGIN_MARKETPLACE_COMMAND = `/plugin marketplace add ${PLUGIN_REPO}`;
export const PLUGIN_INSTALL_COMMAND = `/plugin install ${PLUGIN_NAME}@${MARKETPLACE_NAME}`;
export const AGENT_PROMPT = `set up feega — ${LLMS_URL}`;

export const MCP_CLIENT_CONFIG = JSON.stringify({ mcpServers: { feega: { type: 'http', url: MCP_URL } } }, null, 2);

export function claudeConnectorLink(): string {
  const query = new URLSearchParams({ modal: ADD_CONNECTOR_MODAL, connectorName: CONNECTOR_NAME, connectorUrl: MCP_URL });

  return `${CLAUDE_CONNECTORS_URL}?${query}`;
}
