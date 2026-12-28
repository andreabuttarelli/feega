const FILES_NOTE = 'When you create an image, screenshot, video, HTML page or Markdown file, write its absolute path in your message: Feega shows it inline in the chat. Save it inside the project (.feega/ or another project folder), not in /tmp, so it survives. A Markdown file also opens as a tab: call feega_show with kind document and its path in target.';

const DIAGRAM_NOTE = 'A diagram helps when you explain a new flow, data or several files that connect, not for a small edit: write a ```mermaid block in your message or in a Markdown file, with few nodes. Give each node a class that says its state: exists, todo, change or missing (flowchart: class A todo). Name a real project file in a node label, for example src/login.ts, and a click opens it; board:<id> opens a board. When Feega tells you a diagram does not draw, correct its text.';

export const ARTIFACT_NOTE = `${FILES_NOTE} ${DIAGRAM_NOTE}`;
