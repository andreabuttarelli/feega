import { beforeEach, describe, expect, it } from 'vitest';
import { Blocker, blockersOf } from './rest-blockers';

beforeEach(() => {
  document.body.innerHTML = '<textarea data-testid="ai-input"></textarea>';
});

describe('what keeps a project from resting', () => {
  it('lets an untouched editor rest', () => {
    expect(blockersOf(document)).toEqual([]);
  });

  it('holds back an agent that is working', () => {
    document.body.insertAdjacentHTML('beforeend', '<button data-testid="ai-cancel"></button>');

    expect(blockersOf(document)).toEqual([Blocker.Working]);
  });

  it('holds back text that was typed and not sent', () => {
    document.querySelector<HTMLTextAreaElement>('[data-testid="ai-input"]')!.value = 'make it blue';

    expect(blockersOf(document)).toEqual([Blocker.Unsent]);
  });

  it('holds back a message waiting in the queue', () => {
    document.body.insertAdjacentHTML('beforeend', '<div data-testid="ai-queued"></div>');

    expect(blockersOf(document)).toEqual([Blocker.Unsent]);
  });

  it('holds back a check or publish in progress', () => {
    document.body.insertAdjacentHTML('beforeend', '<button aria-busy="true"></button>');

    expect(blockersOf(document)).toEqual([Blocker.Pending]);
  });
});
