import { AGENT_PROMPT, CLAUDE_CODE_COMMAND, PLUGIN_INSTALL_COMMAND, PLUGIN_MARKETPLACE_COMMAND } from '../../../../packages/connect/src/connect';

export enum ConnectTab {
  ClaudeAi = 'claudeAi',
  ClaudeCode = 'claudeCode',
  Agents = 'agents'
}

export const CONNECT_TABS = [
  { id: ConnectTab.ClaudeAi, label: 'app.connect.tabClaudeAi' },
  { id: ConnectTab.ClaudeCode, label: 'app.connect.tabClaudeCode' },
  { id: ConnectTab.Agents, label: 'app.connect.tabAgents' }
];

export const COPY_BOXES = {
  [ConnectTab.ClaudeCode]: [
    { id: 'claudeCode', lines: [CLAUDE_CODE_COMMAND] },
    { id: 'plugin', lines: [PLUGIN_MARKETPLACE_COMMAND, PLUGIN_INSTALL_COMMAND] }
  ],
  [ConnectTab.Agents]: [{ id: 'prompt', lines: [AGENT_PROMPT] }]
};

export const COPY_TABS = [ConnectTab.ClaudeCode, ConnectTab.Agents] as const;
