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
      <span class="doc"><i class="dot" aria-hidden="true"></i>Home / Hero</span>
      <span class="spacer"></span>
      <span class="chip">Invite client</span>
      <span class="chip">Changes<span class="chip-count">1</span></span>
      <span class="publish">Publish</span>
    </div>
  </Ui>

  <div class="field">
    <Lazy load={() => import('../../../../../../inspect/src/webview/ContentField.svelte')} props={{ ...fieldProps(AREA, true), outcome: { ok: true } }} height={154} pad={16} />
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
    height: 46px;
    padding: 0 14px 0 16px;
  }

  .doc {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--ui-text-sm);
    color: var(--ui-text-2);
  }

  .dot {
    width: 6px;
    height: 6px;
    flex: none;
    border-radius: 50%;
    background: #30d158;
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
