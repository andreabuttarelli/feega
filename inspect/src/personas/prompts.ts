import type { ReviewNote } from './reviews';

export const reviewAsPrompt = (route: string, persona: string, device: string): string => `Review ${route} as the persona ${persona} on ${device}: call feega_review screen with route ${route}, persona ${persona} and device ${device}, then leave notes with feega_review note.`;

export function fixNotePrompt(note: ReviewNote, file: string | null): string {
  const device = note.device ?? 'desktop';

  return [
    `Fix a problem on the page ${note.route}${file ? ` (${file})` : ''}${note.source ? `, at ${note.source}` : ''}.`,
    `Problem, from the persona ${note.persona} (${note.severity}): ${note.text}`,
    'Find the cause in the code and fix it.',
    `Then check it again: call feega_review screen with route ${note.route}, persona ${note.persona} and device ${device}. If the problem is gone, call feega_review note with id ${note.id} and status resolved. If it is still there, call it with id ${note.id} and the updated text.`
  ].join('\n');
}
