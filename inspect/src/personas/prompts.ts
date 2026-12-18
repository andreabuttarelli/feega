import type { ReviewNote } from './reviews';

export const reviewPagePrompt = (route: string): string => `Review ${route} with your own AI testers: call feega_swarm start with a few testers you choose for this page, then leave notes with feega_review note.`;

export function fixNotePrompt(note: ReviewNote, file: string | null): string {
  const device = note.device ?? 'desktop';

  return [
    `Fix a problem on the page ${note.route}${file ? ` (${file})` : ''}${note.source ? `, at ${note.source}` : ''}.`,
    `Problem, from the persona ${note.persona} (${note.severity}): ${note.text}`,
    'Find the cause in the code and fix it.',
    `Then check it again: call feega_review screen with route ${note.route}, persona ${note.persona} and device ${device}. If the problem is gone, call feega_review note with id ${note.id} and status resolved. If it is still there, call it with id ${note.id} and the updated text.`
  ].join('\n');
}
