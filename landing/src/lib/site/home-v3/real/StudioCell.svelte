<script lang="ts">
  import Lazy from './Lazy.svelte';
  import Ui from './Ui.svelte';
  import { Input } from '../../../../../../inspect/src/host/content/field-types';
  import type { FieldView } from '../../../../../../inspect/src/host/content/content-state';


  const AREA = { id: 'hero.lead', label: 'Hero text', group: 'Hero', type: 'text', input: Input.Area, value: 'A fragrance picked for you, shipped in two days.', at: 'src/pages/index.astro:13' } as unknown as FieldView;

  const fieldProps = (field: FieldView, active: boolean) => ({ field, draft: field.value, outcome: undefined, active, site: 'https://example.com/', onfocus: () => undefined, ondraft: () => undefined, oncommit: () => undefined });

</script>

<div class="studio">
  <Ui>
  <div class="cms-bar">
    <span class="spacer"></span>
    <span class="chip">Invite client</span>
    <span class="chip">Changes<span class="chip-count">1</span></span>
    <span class="publish">Publish</span>
  </div>
  </Ui>

  <div class="field">
    <Lazy load={() => import('../../../../../../inspect/src/webview/ContentField.svelte')} props={{ ...fieldProps(AREA, true), outcome: { ok: true } }} height={150} pad={14} />
  </div>
</div>

<style>
  .studio {
    display: grid;
    gap: 10px;
  }

  .cms-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 44px;
    padding: 0 14px 0 20px;
  }

  .spacer {
    flex: 1;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 26px;
    padding: 0 12px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
    white-space: nowrap;
  }

  .chip-count {
    min-width: 16px;
    padding: 0 5px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font-size: 10px;
    line-height: 16px;
    text-align: center;
  }

  .publish {
    display: inline-flex;
    align-items: center;
    height: 26px;
    padding: 0 14px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font-size: var(--ui-text-sm);
  }

  .field {
    display: grid;
    gap: 10px;
  }
</style>
