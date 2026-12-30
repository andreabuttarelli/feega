import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import KeysAsk from './KeysAsk.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

function setValue(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}

describe('KeysAsk', () => {
  it('needs every field, and keeps what was typed while the save is on its way', () => {
    const onsave = vi.fn();
    mounted = mount(KeysAsk, {
      target: document.body,
      props: { names: ['DATABASE_URL', 'STRIPE_SECRET_KEY'], saving: false, problem: '', onsave, onask: vi.fn(), onclose: vi.fn() }
    });
    flushSync();

    const save = document.querySelector<HTMLButtonElement>('[data-testid=keys-ask-save]')!;
    const db = document.querySelector<HTMLInputElement>('[data-testid=keys-ask-field-DATABASE_URL]')!;
    const stripe = document.querySelector<HTMLInputElement>('[data-testid=keys-ask-field-STRIPE_SECRET_KEY]')!;

    expect(save.disabled).toBe(true);
    setValue(db, 'postgres://local');
    expect(save.disabled).toBe(true);
    setValue(stripe, 'sk_test_123');
    expect(save.disabled).toBe(false);

    document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    flushSync();

    expect(onsave).toHaveBeenCalledWith([
      { key: 'DATABASE_URL', value: 'postgres://local' },
      { key: 'STRIPE_SECRET_KEY', value: 'sk_test_123' }
    ]);
    expect(db.value).toBe('postgres://local');
    expect(stripe.value).toBe('sk_test_123');
  });

  it('fills only the asked names from a chosen .env file and reports which are still missing', async () => {
    mounted = mount(KeysAsk, {
      target: document.body,
      props: { names: ['FIRST_KEY', 'SECOND_KEY'], saving: false, problem: '', onsave: vi.fn(), onask: vi.fn(), onclose: vi.fn() }
    });
    flushSync();

    const fileInput = document.querySelector<HTMLInputElement>('[data-testid=keys-ask-file]')!;
    const file = { name: '.env', text: async () => 'FIRST_KEY=one\nIGNORED=two\n' };
    Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
    fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 20));
    flushSync();

    const first = document.querySelector<HTMLInputElement>('[data-testid=keys-ask-field-FIRST_KEY]')!;
    const second = document.querySelector<HTMLInputElement>('[data-testid=keys-ask-field-SECOND_KEY]')!;
    const missing = document.querySelector('[data-testid=keys-ask-missing]');

    expect(first.value).toBe('one');
    expect(second.value).toBe('');
    expect(missing?.textContent).toContain('SECOND_KEY');
    expect(missing?.textContent).not.toContain('FIRST_KEY');
  });
});
