export const ASK_TIMEOUT_MS = 20_000;

export const askPrompt = (brief: unknown, text: string) =>
  [
    'You route one request typed in the Feega app start screen. You have no tools and no files. Do not run commands.',
    'Reply with one JSON object and nothing else.',
    'To act: {"action": <one of brief.actions>, "arg": <project key, path, link or idea>, "follow": <the part of the request to send to the project chat after opening, or "">}.',
    'To answer: {"say": <two short lines at most>}.',
    'open-project needs arg to be exactly one project key from brief.projects. Never delete or remove anything.',
    `Brief: ${JSON.stringify(brief)}`,
    `Request: ${text}`
  ].join('\n');
