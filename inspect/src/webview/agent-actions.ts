export type QuickAction = { label: string; prompt: string };

export const QUICK_ACTIONS: QuickAction[] = [
  { label: 'Review this page', prompt: 'Review this page and list what to improve, most important first.' },
  { label: 'Run flows', prompt: 'Run the flows in .feega/flows and report every step that breaks or confuses.' }
];
