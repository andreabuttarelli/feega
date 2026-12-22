export enum DataEmptyKind {
  Fresh = 'fresh',
  NoRows = 'no-rows'
}

const CONTRACT = `Use the feega_view tool of the Feega MCP: its instructions are the contract for a view file, a functions file and what Feega runs. Start read-only: sources and a functions file with list functions only, no create, update or remove. I approve the functions file myself in Data mode, you cannot.`;

const PROMPTS: Record<DataEmptyKind, (title: string) => string> = {
  [DataEmptyKind.Fresh]: () =>
    `Data mode in Feega is empty. Inspect this project's data layer: database and ORM, API routes, auth, third-party services and content folders of Markdown files, which a markdown source can list and edit. Then create the collections and views I would use, one per useful table or feed, each with a functions file when no built-in source reaches the data. ${CONTRACT} Show me what you made and tell me what to approve.`,
  [DataEmptyKind.NoRows]: (title) =>
    `The Data mode view "${title}" shows no rows. Inspect its source and its functions file, find out why it is empty (wrong table, a filter, a missing variable, no data yet) and fix the view if the cause is in the view. ${CONTRACT} Tell me what you found.`
};

export const dataAgentPrompt = (kind: DataEmptyKind, title = ''): string => PROMPTS[kind](title);
