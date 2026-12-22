export const FLOWS_PROMPT = 'Map the main user flows of this app and record them in Flows';

export const AGENT_FLOWS_PROMPT = "Map the main UI, MCP (tool), and API (api) flows for AI agents in this app, save each flow in Flows with audience: 'agent', and report any friction or findings";

export const FLOWS_EMPTY_TITLE = 'No flows yet';

export const FLOWS_EMPTY_LINE = 'The steps a person takes in your app, such as sign up or checkout';

export const FLOWS_ASK_LABEL = 'Find my flows';

type HintFacts = { flows: number; pages: number; dismissed: boolean };

export const hintShown = ({ flows, pages, dismissed }: HintFacts): boolean => flows === 0 && pages > 0 && !dismissed;
