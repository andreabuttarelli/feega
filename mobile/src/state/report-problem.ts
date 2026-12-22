import { LEGAL } from '../legal';

const SUBJECT = 'Problem in a Feega chat';

export const reportLink = (chat: string): string => {
  const body = `Chat: ${chat}\n\nAdd what went wrong here. Nothing from the chat is sent unless you write it.`;

  return `${LEGAL.support}?subject=${encodeURIComponent(SUBJECT)}&body=${encodeURIComponent(body)}`;
};
