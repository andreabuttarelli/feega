import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PhoneAsk from './PhoneAsk.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

function open(onask = vi.fn()) {
  mounted = mount(PhoneAsk, { target: document.body, props: { about: 'note', onask } });

  return { onask, input: document.querySelector('input')!, form: document.querySelector('form')! };
}

const submit = (form: HTMLFormElement) => {
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  flushSync();
};

describe('PhoneAsk', () => {
  it('asks about the thing by name', () => {
    expect(open().input.placeholder).toBe('ask your agent about this note');
  });

  it('sends what was typed, trimmed, and clears the field', () => {
    const { onask, input, form } = open();
    input.value = '  make it shorter ';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    submit(form);

    expect(onask).toHaveBeenCalledWith('make it shorter');
    expect(input.value).toBe('');
  });

  it('sends nothing when empty', () => {
    const { onask, form } = open();
    submit(form);

    expect(onask).not.toHaveBeenCalled();
  });

  it('has a send button for the orange arrow', () => {
    open();

    expect(document.querySelector('[data-testid="phone-ask-send"]')).not.toBeNull();
  });

  it('takes focus without scrolling the sheet still sliding in', () => {
    const focus = vi.spyOn(HTMLInputElement.prototype, 'focus');
    mounted = mount(PhoneAsk, { target: document.body, props: { about: 'note', onask: vi.fn(), focusTick: 1 } });
    flushSync();

    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    focus.mockRestore();
  });
});
