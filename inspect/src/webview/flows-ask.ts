export const FLOWS_PROMPT = 'Map the main user flows of this app and record them in Flows';

export const FLOWS_EMPTY_TITLE = 'No flows yet';

export const FLOWS_EMPTY_BODY = 'Ask the AI to create every flow needed to analyse this app.';

type HintFacts = { flows: number; pages: number; dismissed: boolean };

export const hintShown = ({ flows, pages, dismissed }: HintFacts): boolean => flows === 0 && pages > 0 && !dismissed;
