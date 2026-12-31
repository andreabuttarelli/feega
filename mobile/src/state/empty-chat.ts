export const SUGGESTIONS = ['Make this more spacious', 'Match the button styles', 'Explain this component'];

export const emptyLine = (name?: string): string => `Ask ${name || 'your agent'} to change your project.`;

export const FREE_LINE = 'What do you want to do?';

export enum Reach {
  Projects = 'projects',
  ChatOnly = 'chat-only'
}

const FREE_IDEAS = ['Give me ideas for a homepage', 'Help me write a headline'];

export const FREE_SUGGESTIONS: Record<Reach, string[]> = {
  [Reach.Projects]: [...FREE_IDEAS, 'Look through my projects'],
  [Reach.ChatOnly]: [...FREE_IDEAS, 'Pick colors for my brand']
};
