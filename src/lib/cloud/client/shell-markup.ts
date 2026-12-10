export const SHELL_MARKUP = `
<section id="project" hidden>
  <iframe id="editor" title="Feega editor"></iframe>
</section>
<div id="draft-notice" class="draft-notice" role="status" hidden>
  <span id="draft-text"></span>
  <a id="draft-link" target="_blank" rel="noreferrer" hidden></a>
  <button id="draft-save" class="pill primary small" type="button">Save to GitHub</button>
  <button id="draft-patch" class="pill outline small" type="button">Download patch</button>
</div>
<div hidden>
  <span id="phase"></span>
  <pre id="log"></pre>
</div>
<dialog id="connect" class="connect">
  <p>Run in a terminal on your computer, then ask your coding agent:</p>
  <pre id="command"></pre>
  <p id="computer">waiting for your computer…</p>
  <form method="dialog"><button id="copy" class="pill outline small" type="button">copy</button> <button class="pill primary small">close</button></form>
</dialog>
<dialog id="leave" class="connect">
  <p id="leave-text"></p>
  <form method="dialog"><button id="leave-patch" class="pill outline small" type="button">Download patch</button> <button id="leave-pr" class="pill outline small" type="button">Open pull request</button> <button id="leave-go" class="pill outline small" type="button">Leave anyway</button> <button class="pill primary small">Stay</button></form>
</dialog>
`;
