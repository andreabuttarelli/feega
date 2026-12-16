export const KEEP_TEXT_URL = '/_feega/keep-text.js';
export const KEEP_TEXT_FILE = `public${KEEP_TEXT_URL}`;
export const KEEP_TEXT_TAG = `<script is:inline src="${KEEP_TEXT_URL}"></script>`;

const MARKER = 'data-feega-i=';
const RUNTIME_ROOT_ID = 'container';
const APPLY_EVERY_MS = 250;
const WATCH_FOR_MS = 8000;

const SHARED = `
var rootOf = function () { return document.getElementById('${RUNTIME_ROOT_ID}'); };
var hashOf = function (text) { var h = 5381; for (var i = 0; i < text.length; i++) { h = ((h << 5) + h + text.charCodeAt(i)) | 0; } return (h >>> 0).toString(36); };
var cleaned = function (el) { return el.innerHTML.replace(/ data-feega-[ih]="[^"]*"/g, ''); };
var hasOwnText = function (el) { return Array.prototype.some.call(el.childNodes, function (n) { return n.nodeType === 3 && n.textContent.trim(); }); };
var leavesOf = function (root) { return Array.prototype.filter.call(root.querySelectorAll('*'), function (el) { return !/^(script|style|noscript)$/i.test(el.tagName) && !el.closest('svg') && hasOwnText(el); }); };
`;

export const ANNOTATE_SCRIPT = `(function () {
${SHARED}
var root = rootOf();
if (!root) { return 0; }
var leaves = leavesOf(root);
leaves.forEach(function (el, i) { el.setAttribute('data-feega-i', String(i)); el.setAttribute('data-feega-h', hashOf(cleaned(el))); });
return leaves.length;
})()`;

export const KEEP_TEXT_SCRIPT = `(function () {
${SHARED}
var root = rootOf();
if (!root) { return; }
var edits = [];
Array.prototype.forEach.call(root.querySelectorAll('[data-feega-i]'), function (el) {
  if (hashOf(cleaned(el)) !== el.getAttribute('data-feega-h')) { edits.push({ index: Number(el.getAttribute('data-feega-i')), html: cleaned(el) }); }
});
if (!edits.length) { return; }
edits.sort(function (a, b) { return b.index - a.index; });
var started = Date.now();
var observer;
var pending = false;
var apply = function () {
  pending = false;
  observer.disconnect();
  var rendered = leavesOf(rootOf());
  edits.forEach(function (edit) {
    var el = rendered[edit.index];
    if (el && !el.hasAttribute('data-feega-i') && cleaned(el) !== edit.html) { el.innerHTML = edit.html; }
  });
  watch();
};
var watch = function () { if (Date.now() - started < ${WATCH_FOR_MS}) { observer.observe(rootOf(), { childList: true, subtree: true, characterData: true }); } };
observer = new MutationObserver(function () { if (!pending) { pending = true; setTimeout(apply, ${APPLY_EVERY_MS}); } });
pending = true;
setTimeout(apply, ${APPLY_EVERY_MS});
})();`;

export const hasMarkedText = (html: string): boolean => html.includes(MARKER);

export const withKeepText = (html: string): string => (hasMarkedText(html) ? html.replace(/<\/body>/i, `${KEEP_TEXT_TAG}</body>`) : html);
