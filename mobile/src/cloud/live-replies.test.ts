import { expect, it } from 'vitest';
import { dropReply, keepReplies, liveReplies, showReply, watchReplies } from './live-replies';

it('keeps a reply that is still arriving for whoever comes back to the chat', () => {
  const leave = watchReplies(() => undefined);
  showReply('m1', 'Ci');
  leave();
  showReply('m1', 'Ciao');

  expect(liveReplies()).toEqual({ m1: 'Ciao' });

  showReply('m2', 'x');
  dropReply('m1');
  expect(liveReplies()).toEqual({ m2: 'x' });

  keepReplies([]);
  expect(liveReplies()).toEqual({});
});

it('keeps only the replies of messages still waiting', () => {
  showReply('m1', 'done');
  showReply('m2', 'half');

  keepReplies(['m2']);

  expect(liveReplies()).toEqual({ m2: 'half' });
});
