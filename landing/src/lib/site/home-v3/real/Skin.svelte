<script lang="ts">
  import type { Snippet } from 'svelte';
  import '../../../../../../inspect/src/webview/shell-tokens.css';
  import '../../../../../../inspect/src/webview/chat-layout.css';
  import '../../../../../../inspect/src/webview/desk-frame.css';
  import '../../../../../../inspect/src/webview/panels-chat.css';
  import { EDITOR_CLASS, EDITOR_CSS } from '../hero/editor-theme';

  let { children }: { children: Snippet } = $props();
</script>

<svelte:head>{@html `<style data-feega-editor-css>${EDITOR_CSS}</style>`}</svelte:head>

<div class="{EDITOR_CLASS} skin shell chat-layout rail-on" data-skin="chat">
  {@render children()}
</div>

<style>
  .skin {
    --topbar-control-h: 28px;
    display: flex;
    width: 100%;
    height: 100%;
    overflow: hidden;
    user-select: none;
  }
</style>
