<script lang="ts">
  import { tick } from 'svelte';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Lock from '@lucide/svelte/icons/lock';
  import { BlockKind, blocksOf, joinBlocks, textOf, withKind, withText, type Block } from '@feega/md-collections/blocks';
  import { htmlOf, listHtmlOf, listMarkdownOf, markdownOf } from '@feega/md-collections/inline';

  type Row = { id: number; block: Block };

  type Props = { body: string; base?: string; onbody: (body: string) => void; upload?: (file: File) => Promise<string | null> };

  let { body, base = '', onbody, upload }: Props = $props();

  const PARAGRAPH_GAP = '\n\n';
  const IMAGE_SOURCE = /^!\[([^\]]*)\]\(([^)]*)\)/;
  const EDITABLE_TAG: Partial<Record<BlockKind, string>> = { [BlockKind.Paragraph]: 'p', [BlockKind.Heading]: 'div', [BlockKind.Quote]: 'blockquote', [BlockKind.List]: 'div' };
  const ADDABLE: { kind: BlockKind; label: string; source: string; level?: number }[] = [
    { kind: BlockKind.Paragraph, label: 'Text', source: '' },
    { kind: BlockKind.Heading, label: 'Heading', source: '## ', level: 2 },
    { kind: BlockKind.List, label: 'List', source: '- ' },
    { kind: BlockKind.Quote, label: 'Quote', source: '> ' },
    { kind: BlockKind.Code, label: 'Code', source: '```\n\n```' }
  ];

  let next = 0;
  let lead = '';
  let rows = $state<Row[]>([]);
  let active = $state<number | null>(null);
  let linking = $state(false);
  let link = $state('');
  let saved: Range | null = null;
  let root: HTMLElement;
  let picker = $state<HTMLInputElement | null>(null);

  const doc = blocksOf(body);
  lead = doc.lead;
  rows = doc.blocks.map((block) => ({ id: next++, block }));

  const activeRow = $derived(rows.find((row) => row.id === active));
  const headingLevel = $derived(activeRow?.block.kind === BlockKind.Heading ? (activeRow.block.level ?? 2) : 0);

  function emit() {
    onbody(joinBlocks({ lead, blocks: rows.map((row) => row.block) }));
  }

  function rich(node: HTMLElement, html: string) {
    node.innerHTML = html;
  }

  function change(row: Row, block: Block) {
    row.block = block;
    emit();
  }

  function typed(row: Row, element: HTMLElement) {
    const markdown = row.block.kind === BlockKind.List ? listMarkdownOf(element) : markdownOf(element);
    change(row, withText(row.block, markdown));
  }

  async function focusRow(id: number) {
    await tick();
    root.querySelector<HTMLElement>(`[data-row="${id}"] [contenteditable], [data-row="${id}"] input, [data-row="${id}"] textarea`)?.focus();
  }

  function put(at: number, block: Block): Row {
    const row = { id: next++, block };
    const before = rows[at - 1];
    const last = at === rows.length;
    if (before && last) {
      row.block = { ...block, gap: before.block.gap };
      before.block = { ...before.block, gap: PARAGRAPH_GAP };
    } else if (before) {
      before.block = { ...before.block, gap: before.block.gap.split('\n').length > 2 ? before.block.gap : PARAGRAPH_GAP };
    }
    rows.splice(at, 0, row);
    emit();

    return row;
  }

  function addBlock(kind: BlockKind, source: string, level?: number) {
    const at = activeRow ? rows.indexOf(activeRow) + 1 : rows.length;
    const row = put(at, { kind, source, gap: PARAGRAPH_GAP, level });
    active = row.id;
    void focusRow(row.id);
  }

  function remove(row: Row) {
    const at = rows.indexOf(row);
    if (at === rows.length - 1 && at > 0) {
      rows[at - 1].block = { ...rows[at - 1].block, gap: row.block.gap };
    }
    rows.splice(at, 1);
    emit();
  }

  function move(row: Row, step: number) {
    const at = rows.indexOf(row);
    const to = at + step;
    if (to < 0 || to >= rows.length) {
      return;
    }
    const a = rows[at].block;
    const b = rows[to].block;
    rows[at].block = { ...b, gap: a.gap };
    rows[to].block = { ...a, gap: b.gap };
    [rows[at], rows[to]] = [rows[to], rows[at]];
    emit();
  }

  function keys(event: KeyboardEvent, row: Row) {
    const element = event.currentTarget as HTMLElement;
    const flat = row.block.kind === BlockKind.Paragraph || row.block.kind === BlockKind.Heading;
    if (event.key === 'Enter' && !event.shiftKey && flat) {
      event.preventDefault();
      const made = put(rows.indexOf(row) + 1, { kind: BlockKind.Paragraph, source: '', gap: PARAGRAPH_GAP });
      active = made.id;
      void focusRow(made.id);
      return;
    }
    if (event.key === 'Backspace' && flat && element.textContent === '' && rows.length > 1) {
      event.preventDefault();
      const before = rows[rows.indexOf(row) - 1] ?? rows[1];
      remove(row);
      active = before.id;
      void focusRow(before.id);
    }
  }

  function remember() {
    const selection = window.getSelection();
    saved = selection && selection.rangeCount > 0 ? selection.getRangeAt(0).cloneRange() : null;
  }

  function restore() {
    const selection = window.getSelection();
    if (saved && selection) {
      selection.removeAllRanges();
      selection.addRange(saved);
    }
  }

  function wrap(command: 'bold' | 'italic' | 'code') {
    if (command === 'code') {
      const text = window.getSelection()?.toString() ?? '';
      text && document.execCommand('insertHTML', false, `<code>${text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)}</code>`);
      return;
    }
    document.execCommand(command);
  }

  function startLink() {
    remember();
    linking = true;
    link = '';
  }

  function applyLink() {
    restore();
    link && document.execCommand('createLink', false, link);
    linking = false;
  }

  function convert(kind: BlockKind, level?: number) {
    activeRow && change(activeRow, withKind(activeRow.block, kind, level));
    activeRow && void reload(activeRow);
  }

  async function reload(row: Row) {
    const at = rows.indexOf(row);
    rows[at] = { id: next++, block: row.block };
    active = rows[at].id;
    await focusRow(rows[at].id);
  }

  function code(row: Row): { open: string; text: string; close: string } {
    const lines = row.block.source.split('\n');
    const closed = lines.length > 1 && /^[ \t]*(```|~~~)/.test(lines[lines.length - 1]);

    return { open: lines[0], text: lines.slice(1, closed ? -1 : undefined).join('\n'), close: closed ? lines[lines.length - 1] : '' };
  }

  function codeTyped(row: Row, text: string) {
    const parts = code(row);
    change(row, { ...row.block, source: [parts.open, text, ...(parts.close ? [parts.close] : [])].join('\n') });
  }

  const imageOf = (row: Row) => IMAGE_SOURCE.exec(row.block.source) ?? ['', '', ''];

  function imageTyped(row: Row, alt: string, src: string) {
    change(row, { ...row.block, source: `![${alt}](${src})` });
  }

  const shownSrc = (src: string) => (src.startsWith('/') ? `${base.replace(/\/$/, '')}${src}` : src);

  async function picked(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const url = file && upload ? await upload(file) : null;
    if (url) {
      const alt = file!.name.replace(/\.\w+$/, '');
      const row = put(activeRow ? rows.indexOf(activeRow) + 1 : rows.length, { kind: BlockKind.Image, source: `![${alt}](${url})`, gap: PARAGRAPH_GAP });
      active = row.id;
    }
  }

  function addImageByUrl() {
    const row = put(activeRow ? rows.indexOf(activeRow) + 1 : rows.length, { kind: BlockKind.Image, source: '![](https://)', gap: PARAGRAPH_GAP });
    active = row.id;
    void focusRow(row.id);
  }
</script>

<div class="body" bind:this={root} data-testid="body-editor">
  <div class="tools" role="toolbar" aria-label="Formatting">
    <button type="button" title="Bold" aria-label="Bold" data-testid="fmt-bold" onmousedown={(e) => (e.preventDefault(), wrap('bold'))}><b>B</b></button>
    <button type="button" title="Italic" aria-label="Italic" data-testid="fmt-italic" onmousedown={(e) => (e.preventDefault(), wrap('italic'))}><i>I</i></button>
    <button type="button" title="Code" aria-label="Inline code" data-testid="fmt-code" onmousedown={(e) => (e.preventDefault(), wrap('code'))}>{'</>'}</button>
    <button type="button" title="Link" aria-label="Link" data-testid="fmt-link" onmousedown={(e) => (e.preventDefault(), startLink())}>Link</button>
    {#if linking}
      <input class="url" placeholder="https://" bind:value={link} data-testid="link-url" onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), applyLink())} />
      <button type="button" data-testid="link-apply" onclick={applyLink}>Apply</button>
    {/if}
    <span class="sep"></span>
    <button type="button" class:on={activeRow?.block.kind === BlockKind.Paragraph} data-testid="fmt-text" onmousedown={(e) => (e.preventDefault(), convert(BlockKind.Paragraph))}>Text</button>
    <button type="button" class:on={headingLevel === 2} data-testid="fmt-h2" onmousedown={(e) => (e.preventDefault(), convert(BlockKind.Heading, 2))}>H2</button>
    <button type="button" class:on={headingLevel === 3} data-testid="fmt-h3" onmousedown={(e) => (e.preventDefault(), convert(BlockKind.Heading, 3))}>H3</button>
    <button type="button" class:on={activeRow?.block.kind === BlockKind.List} data-testid="fmt-list" onmousedown={(e) => (e.preventDefault(), convert(BlockKind.List))}>List</button>
    <button type="button" class:on={activeRow?.block.kind === BlockKind.Quote} data-testid="fmt-quote" onmousedown={(e) => (e.preventDefault(), convert(BlockKind.Quote))}>Quote</button>
  </div>

  <div class="blocks">
    {#each rows as row (row.id)}
      {@const block = row.block}
      <div class="row" data-row={row.id} data-kind={block.kind} data-active={active === row.id} onfocusin={() => (active = row.id)}>
        <div class="handles">
          <button type="button" aria-label="Move up" title="Move up" onclick={() => move(row, -1)}><ArrowUp size={12} /></button>
          <button type="button" aria-label="Move down" title="Move down" onclick={() => move(row, 1)}><ArrowDown size={12} /></button>
          <button type="button" aria-label="Delete block" title="Delete block" data-testid="block-delete" onclick={() => remove(row)}><Trash2 size={12} /></button>
        </div>

        {#if block.kind === BlockKind.Heading}
          <div class="edit h{block.level ?? 2}" contenteditable="true" role="textbox" tabindex="0" data-placeholder="Heading" use:rich={htmlOf(textOf(block))} oninput={(e) => typed(row, e.currentTarget)} onkeydown={(e) => keys(e, row)}></div>
        {:else if block.kind === BlockKind.Paragraph}
          <div class="edit p" contenteditable="true" role="textbox" tabindex="0" data-placeholder="Write something" use:rich={htmlOf(block.source)} oninput={(e) => typed(row, e.currentTarget)} onkeydown={(e) => keys(e, row)}></div>
        {:else if block.kind === BlockKind.Quote}
          <div class="edit quote" contenteditable="true" role="textbox" tabindex="0" data-placeholder="Quote" use:rich={htmlOf(textOf(block))} oninput={(e) => typed(row, e.currentTarget)}></div>
        {:else if block.kind === BlockKind.List}
          <div class="edit list" contenteditable="true" role="textbox" tabindex="0" use:rich={listHtmlOf(block.source)} oninput={(e) => typed(row, e.currentTarget)}></div>
        {:else if block.kind === BlockKind.Code}
          <div class="code">
            <span class="fence">{code(row).open}</span>
            <textarea spellcheck="false" rows={Math.max(2, code(row).text.split('\n').length)} value={code(row).text} oninput={(e) => codeTyped(row, e.currentTarget.value)}></textarea>
          </div>
        {:else if block.kind === BlockKind.Image}
          {@const [, alt, src] = imageOf(row)}
          <div class="image" data-testid="image-block">
            {#if src}<img src={shownSrc(src)} alt={alt} />{/if}
            <input placeholder="Description" value={alt} oninput={(e) => imageTyped(row, e.currentTarget.value, src)} />
            <input placeholder="Image address" value={src} oninput={(e) => imageTyped(row, alt, e.currentTarget.value)} />
          </div>
        {:else if block.kind === BlockKind.Rule}
          <hr />
        {:else}
          <div class="locked" data-testid="locked-block" title="Kept exactly as written"><Lock size={11} /><pre>{block.source}</pre></div>
        {/if}
      </div>
    {:else}
      <p class="empty">Nothing here yet. Add a block below.</p>
    {/each}
  </div>

  <div class="add" data-testid="add-block">
    <span>Add</span>
    {#each ADDABLE as one (one.label)}
      <button type="button" data-testid="add-{one.kind}" onclick={() => addBlock(one.kind, one.source, one.level)}>{one.label}</button>
    {/each}
    {#if upload}
      <button type="button" data-testid="add-image" onclick={() => picker?.click()}>Image</button>
      <input bind:this={picker} type="file" accept="image/*" hidden onchange={picked} />
    {:else}
      <button type="button" data-testid="add-image" onclick={addImageByUrl}>Image</button>
    {/if}
  </div>
</div>

<style>
  .body {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .tools,
  .add {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
    font-size: var(--ui-text-sm);
    color: var(--ui-text-2);
  }

  .tools {
    position: sticky;
    top: 0;
    z-index: 2;
    padding: 6px 0;
    background: var(--ui-panel);
  }

  .tools button,
  .add button {
    height: 24px;
    min-width: 28px;
    padding: 0 9px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    cursor: pointer;
  }

  .tools button:hover,
  .add button:hover {
    color: var(--ui-text);
    background: var(--ui-input-hover);
  }

  .tools button.on {
    background: color-mix(in srgb, var(--ui-accent) 16%, transparent);
    color: var(--ui-accent);
  }

  .sep {
    width: 1px;
    height: 16px;
    margin: 0 4px;
    background: var(--ui-divider);
  }

  .url {
    height: 24px;
    padding: 0 10px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  .blocks {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .row {
    position: relative;
    padding: 2px 0 2px 0;
    border-radius: var(--ui-radius-sm);
  }

  .handles {
    position: absolute;
    left: -30px;
    top: 4px;
    display: none;
    flex-direction: column;
    gap: 2px;
  }

  .row:hover .handles,
  .row:focus-within .handles {
    display: flex;
  }

  .handles button {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-3);
    cursor: pointer;
  }

  .handles button:hover {
    color: var(--ui-text);
    background: var(--ui-input);
  }

  .edit {
    min-height: 1.4em;
    outline: 0;
    line-height: 1.6;
    color: var(--ui-text);
    word-break: break-word;
  }

  .edit:empty::before {
    content: attr(data-placeholder);
    color: var(--ui-text-3);
  }

  .edit.p {
    font-size: 15px;
  }

  .edit.h1 {
    font-size: 28px;
    font-weight: 700;
  }

  .edit.h2 {
    font-size: 22px;
    font-weight: 650;
  }

  .edit.h3 {
    font-size: 18px;
    font-weight: 600;
  }

  .edit.h4,
  .edit.h5,
  .edit.h6 {
    font-size: 15px;
    font-weight: 600;
  }

  .edit.quote {
    padding-left: 14px;
    border-left: 3px solid var(--ui-line-strong);
    color: var(--ui-text-2);
    font-size: 15px;
  }

  .edit.list {
    font-size: 15px;
  }

  .edit :global(code) {
    padding: 1px 5px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.9em;
  }

  .edit :global(a) {
    color: var(--ui-accent);
    text-decoration: underline;
  }

  .edit :global(img) {
    max-width: 100%;
  }

  .code {
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    overflow: hidden;
  }

  .fence {
    display: block;
    padding: 4px 10px 0;
    color: var(--ui-text-3);
    font: 11px ui-monospace, SFMono-Regular, Menlo, monospace;
  }

  .code textarea {
    display: block;
    width: 100%;
    box-sizing: border-box;
    padding: 6px 10px 10px;
    border: 0;
    outline: 0;
    resize: vertical;
    background: none;
    color: var(--ui-text);
    font: 12.5px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace;
  }

  .image {
    display: grid;
    gap: 6px;
    padding: 8px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-md);
  }

  .image img {
    max-width: 100%;
    max-height: 240px;
    justify-self: start;
    border-radius: var(--ui-radius-sm);
  }

  .image input {
    height: 26px;
    padding: 0 10px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  .locked {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    padding: 8px 10px;
    border: 1px dashed var(--ui-line-strong);
    border-radius: var(--ui-radius-md);
    color: var(--ui-text-3);
  }

  .locked pre {
    margin: 0;
    font: 12px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace;
    white-space: pre-wrap;
    word-break: break-word;
  }

  .empty {
    color: var(--ui-text-3);
    font-size: var(--ui-text-sm);
  }

  hr {
    border: 0;
    border-top: 1px solid var(--ui-line-strong);
  }
</style>
