import { waitQuiet } from './quiet.js';
import { stampSources } from './framework-meta.js';
import { SOURCE_ATTR, GHOST_ATTR, rectOf, deepestAt, clearPreview, clearPreviews, hidePreview, palettePieces, relativeOf, inspectElement, keepPreviews, previewEdit, previewToken, settleToken, settlePreview, styleSeen } from './runtime.js';
import { FOCUSED, focusTab } from './focus.js';
import { inPieces } from './in-pieces.js';
import { missingPieces } from './missing-fonts.js';
import { trackRects } from './track.js';
import { treeMemo } from './tree-memo.js';
import { INPUT, INPUT_EVENT, INPUT_ON, SCROLL_KEY, ScrollPhase, pageInput } from './page-input.js';
import { HEIGHT_ASK, PAGE_HEIGHT, PAINTED, geometryOf, heightMeter, whenPainted } from './paint-signal.js';
import { MARK, pageMarks } from './page-marks.js';
import { motionBridge } from './motion.js';
import { keepScroll } from './reload-restore.js';
import { applyTheme, keepTheme, themeNow, watchScheme } from './theme-switch.js';
import { watchPageMount } from './page-mount.js';
import { watchLinks } from './links.js';
import { watchSignIn } from './sign-in-popup.js';
import { watchErrors } from './site-errors.js';
import { CHECK, CHECKED, CHECK_LINKS, LINKS_CHECKED, checkReport, linkStatuses } from './site-check.js';
import { OUTLINE, OUTLINED, outlineOf } from './outline.js';
import { HEAD, HEAD_RESULT, headOf } from './head-read.js';
import { branchesOf } from './branches.js';
import { installDataStates } from './data-states.js';
import { RECORD, STEP, STEP_QUIET, recorderOf } from './recorder.js';
import { HOLD_RELEASE, holdOpen, releaseHold } from './hold.js';
import { LOGGED_IN, LOGIN, fillLogin } from './login-form.js';
import { OPEN_PATH, PATH_OPENED, REPLAY, REPLAYED, openPath, replayStep } from './replay.js';
import { FREEZE, THAW, freezePage, thawPage } from './freeze.js';
import { REST, restFrame, restable } from './rest.js';
import { HOLD, holdPage } from './page-hold.js';
import { ROOM, makeRoom } from './page-room.js';
import { diffTree } from './tree-patch.js';
import { LinkKind, classifyLink } from './link-guard.js';
import { NAVIGATE, NAVIGATED, PREFETCH, navigateTo, prefetchPath, steered } from './client-route.js';
import { CAPTURE, CAPTURED, captureFull, captureTab, loadRenderer, rememberFiles } from './capture.js';
import { applyPageState } from './page-state.js';
import { FORCED_REBUILD_MS, forceState, forcedNow, keepForced, settleForced, statesOf } from './forced-state.js';

export const INSPECT = 'feega:inspect';
export const INSPECT_RESULT = 'feega:inspect:result';
const HEIGHT_POLL_MS = 500;
const HEIGHT_POLL_COUNT = 120;
const COOKIE_SECONDS = 31536000;
const held = new WeakMap();

export const READY = 'feega:source-map:ready';
export const PREVIEW = 'feega:preview';
export const PREVIEW_CLEAR = 'feega:preview:clear';
export const PREVIEW_CLEAR_ALL = 'feega:preview:clear-all';
export const PREVIEW_SETTLE = 'feega:preview:settle';
export const PREVIEW_SETTLED = 'feega:preview:settled';
export const LOCATION = 'feega:location';
export const SCROLL = 'feega:scroll';
export const SCROLLED = 'feega:scrolled';
export const SCROLL_SYNC = 'feega:scroll-sync';
export const SCROLL_TO = 'feega:scroll-to';
export const SCROLL_AT = 'feega:scroll-at';
export const REVEAL = 'feega:reveal';
export const TREE = 'feega:tree';
export const TREE_RESULT = 'feega:tree:result';
export const TREE_PATCH = 'feega:tree:patch';
export const HIDE = 'feega:hide';
export const FOCUS = 'feega:focus';
export const FOCUS_CANVAS = 'feega:focus-canvas';
export const FOCUS_ZOOM = 'feega:focus-zoom';
export { FOCUSED };
export const PALETTE = 'feega:palette';
export const PALETTE_RESULT = 'feega:palette:result';
export const MODE = 'feega:mode';
export const TEXT_EDIT = 'feega:text:edit';
export const SET_COOKIE = 'feega:cookie:set';
export const PAGE_STATE = 'feega:page-state';
export const BRANCHES = 'feega:branches';
export const BRANCHED = 'feega:branched';
export const TEXT_DONE = 'feega:text:done';
export const TEXT_CANCEL = 'feega:text:cancel';
export const TEXT_RESTORE = 'feega:text:restore';
export const TEXT_END = 'feega:text:end';
export const TEXT_SLASH = 'feega:text:slash';
export const TEXT_REMOVE = 'feega:text:remove';
export const TRACK = 'feega:track';
export const TRACKED = 'feega:tracked';
export const LEAVE = 'feega:leave';
export const FORCE = 'feega:force';
export const THEME = 'feega:theme';
export const TOKEN = 'feega:token';
export const TOKEN_SETTLE = 'feega:token:settle';
export const LINKS = 'feega:links';
export const EXTERNAL_LINK = 'feega:external-link';
export const KEY = 'feega:key';
export { INPUT, INPUT_EVENT, INPUT_ON, SCROLL_KEY };
export { RECORD, STEP, STEP_QUIET, REPLAY, REPLAYED, OPEN_PATH, PATH_OPENED, CHECK, CHECKED, CHECK_LINKS, LINKS_CHECKED };

export const Mode = { Navigate: 'navigate', Design: 'design' };

const INSTALLED = Symbol.for('feega.source-map.bridge');
const EDITABLE = 'plaintext-only';
const TREE_REFRESH_MS = 150;
const TREE_MAX_WAIT_MS = 2000;
const TREE_BUILD_SHARE = 8;
const TREE_PATCH_MAX_OPS = 200;
const TREE_ATTRIBUTES = ['class', 'id', 'style', 'aria-label', 'alt', SOURCE_ATTR];
const THEME_REBUILD_MS = 100;
const SETTLE_RETRY_MS = 250;
const SETTLE_RETRIES = 12;
const LATE_STYLE_LOOKS = 48;
const CHECKED_REFRESH_MS = 500;
const TIED_QUIET_MS = 2000;
const TIED_IDLE_TIMEOUT_MS = 4000;

export function installBridge(win, { nested = false, emit = null, twin = null, render = null } = {}) {
  if (win[INSTALLED]) {
    return;
  }
  const pageHeight = heightMeter(win);
  if (!nested && watchPageMount(win)) {
    return;
  }
  win[INSTALLED] = true;
  installDataStates(win);
  rememberFiles(win);
  watchScheme(win);

  const doc = win.document;
  let mode = Mode.Navigate;
  const unsaved = new Map();
  let treeWanted = false;
  let treeTimer = null;
  let forcedTimer = null;
  let themeTimer = null;
  let lateTimer = null;
  let treeSent = null;
  let treeSeq = 0;
  let treeWait = TREE_REFRESH_MS;
  let resting = false;
  const toParent = (message) => (emit ? emit(message) : win.parent?.postMessage(message, '*'));
  let reply = toParent;
  const scroll = nested ? { restored: false, leave: () => undefined } : keepScroll(win);
  const tab = focusTab(win, { install: (inner) => installBridge(inner, { nested: true, twin: (element) => tab.twin(element), emit: (message) => win.parent?.postMessage({ ...message, focus: true }, '*') }), prepare: () => stampSources(doc), report: (message) => win.parent?.postMessage(message, '*') });
  const refreshLinks = nested ? () => undefined : watchLinks(win, (paths) => toParent({ type: LINKS, paths }));
  if (!nested) {
    watchSignIn(win);
  }
  let checkRules = null;
  let checkedTimer = null;
  const siteErrors = nested ? null : watchErrors(win, () => refreshChecked());
  const recorder = nested ? { start: () => undefined, stop: () => undefined } : recorderOf(win, (message) => toParent(message));
  const motion = nested ? {} : motionBridge(win, (message) => (stampSources(doc), toParent(message)));
  const heldFrames = restable(win);
  const tracker = trackRects(win, (slot, rect) => reply({ type: TRACKED, slot, rect }), () => marks.refresh());
  const marks = pageMarks(win, tracker.find);

  let tiedReady = false;
  let tiedTimer = null;
  const input = pageInput(win, { send: toParent, onscroll: heardScroll });

  let gliding = false;

  function heardScroll(phase) {
    gliding = phase === ScrollPhase.Start;
    if (gliding) {
      tracker.hold();
      return;
    }
    tracker.release();
    toParent({ type: SCROLLED, y: win.scrollY });
    refreshTree();
    resting || refreshLinks();
  }

  function checkedNow(answer) {
    stampSources(doc);
    answer({ type: CHECKED, report: checkReport(win, checkRules, siteErrors.list(), { tied: tiedReady }) });
    tiedReady || settleTied(answer);
  }

  function settleTied(answer) {
    win.clearTimeout(tiedTimer);
    tiedTimer = win.setTimeout(() => {
      if (resting || gliding) {
        settleTied(answer);
        return;
      }
      const run = () => (resting || gliding ? settleTied(answer) : ((tiedReady = true), checkedNow(answer)));
      win.requestIdleCallback ? win.requestIdleCallback(run, { timeout: TIED_IDLE_TIMEOUT_MS }) : run();
    }, TIED_QUIET_MS);
  }

  function refreshChecked() {
    if (!checkRules || checkedTimer) {
      return;
    }
    checkedTimer = win.setTimeout(() => {
      checkedTimer = null;
      checkedNow(toParent);
    }, CHECKED_REFRESH_MS);
  }

  function arrived(id, result) {
    if (result.ok) {
      toParent({ type: READY, path: result.path, restored: false, marks: true, lang: doc.documentElement.lang });
      toParent({ type: PAINTED, geometry: geometryOf(win), documentHeight: pageHeight(), path: win.location.pathname });
    }
    toParent({ type: NAVIGATED, id, ...result });
  }

  const pageTree = treeMemo(win, { bare: nested });

  function sendTree(tree) {
    treeSent = tree;
    treeSeq += 1;
    reply({ type: TREE_RESULT, tree, seq: treeSeq });
  }

  function sendTreeChange(tree) {
    const ops = treeSent ? diffTree(treeSent, tree) : null;
    if (!ops || ops.length > TREE_PATCH_MAX_OPS) {
      sendTree(tree);
      return;
    }
    if (ops.length === 0) {
      return;
    }
    treeSent = tree;
    treeSeq += 1;
    reply({ type: TREE_PATCH, ops, seq: treeSeq });
  }

  function refreshTree() {
    if (!treeWanted || treeTimer || resting || gliding) {
      return;
    }
    treeTimer = win.setTimeout(() => {
      treeTimer = null;
      if (gliding) {
        return;
      }
      const started = win.performance.now();
      stampSources(doc);
      sendTreeChange(pageTree.build());
      treeWait = Math.min(TREE_MAX_WAIT_MS, Math.max(TREE_REFRESH_MS, (win.performance.now() - started) * TREE_BUILD_SHARE));
    }, treeWait);
  }

  function refreshForced() {
    if (!forcedNow(doc) || forcedTimer) {
      return;
    }
    forcedTimer = win.setTimeout(() => {
      forcedTimer = null;
      keepForced(doc);
    }, FORCED_REBUILD_MS);
  }

  function refreshTheme() {
    if (!themeNow(doc) || themeTimer) {
      return;
    }
    themeTimer = win.setTimeout(() => {
      themeTimer = null;
      keepTheme(doc);
    }, THEME_REBUILD_MS);
  }

  function settleWhenStyled(request, retries) {
    const unapplied = settlePreview(doc, request.source, request.state);
    if (!unapplied.length || !retries) {
      reply({ type: PREVIEW_SETTLED, source: request.source, unapplied });
      watchLateStyle(request);
      return;
    }
    win.setTimeout(() => settleWhenStyled(request, retries - 1), SETTLE_RETRY_MS);
  }

  function watchLateStyle(request) {
    let told = styleSeen(doc, request.source);
    let last = told;

    const look = (left) => {
      const now = styleSeen(doc, request.source);
      if (now !== told && now === last) {
        told = now;
        reply({ type: PREVIEW_SETTLED, source: request.source, unapplied: settlePreview(doc, request.source, request.state) });
      }
      last = now;
      lateTimer = left > 0 ? win.setTimeout(() => look(left - 1), SETTLE_RETRY_MS) : null;
    };

    win.clearTimeout(lateTimer);
    lateTimer = win.setTimeout(() => look(LATE_STYLE_LOOKS), SETTLE_RETRY_MS);
  }

  const readPalette = inPieces(
    win,
    function* () {
      return { ...(yield* palettePieces(doc)), missing: yield* missingPieces(doc) };
    },
    (palette) => reply({ type: PALETTE_RESULT, ...palette })
  );

  const handlers = {
    ...motion,
    [PREVIEW]: (request) => previewEdit(doc, request, unsaved),
    [PREVIEW_CLEAR]: (request) => clearPreview(doc, request.source, request.state),
    [PREVIEW_CLEAR_ALL]: () => clearPreviews(doc),
    [PREVIEW_SETTLE]: (request) => settleWhenStyled(request, SETTLE_RETRIES),
    [FORCE]: (request) => forceState(doc, request.source, request.state),
    [THEME]: (request) => applyTheme(doc, request),
    [TOKEN]: (request) => previewToken(doc, request.name, request.value),
    [TOKEN_SETTLE]: (request) => settleToken(win, request),
    [MODE]: (request) => (mode = request.mode),
    [PALETTE]: () => readPalette(),
    [HIDE]: (request) => hidePreview(doc, request.source, request.hidden),
    [FOCUS]: (request) => (request.source === null ? tab.close() : reply({ type: FOCUSED, ...tab.open(request) })),
    [FOCUS_CANVAS]: (request) => tab.canvas(request),
    [FOCUS_ZOOM]: (request) => tab.zoom(request),
    [LEAVE]: () => scroll.leave(),
    [CHECK]: (request) => {
      if (!siteErrors) {
        return;
      }
      checkRules = request.rules;
      request.fresh && (siteErrors.clear(), (tiedReady = false));
      checkedNow(reply);
    },
    [OUTLINE]: (request) => {
      stampSources(doc);
      reply({ type: OUTLINED, outline: outlineOf(win, { cap: request.cap }) });
    },
    [CHECK_LINKS]: (request) => {
      const answer = reply;
      siteErrors && linkStatuses(request.paths, { fetchFn: siteErrors.quietFetch, concurrency: request.concurrency }).then((results) => answer({ type: LINKS_CHECKED, results }));
    },
    [HEAD]: () => reply({ type: HEAD_RESULT, head: headOf(doc) }),
    [HEIGHT_ASK]: () => reply({ type: PAGE_HEIGHT, documentHeight: pageHeight(), path: win.location.pathname }),
    [FREEZE]: () => freezePage(doc),
    [THAW]: () => thawPage(doc),
    [HOLD]: (request) => holdPage(win, request.turn),
    [ROOM]: (request) => makeRoom(doc, request.px),
    [REST]: (request) => {
      resting = request.on === true;
      heldFrames.rest(resting);
      doc.querySelectorAll('iframe').forEach((embedded) => restFrame(embedded, resting));
      resting || (refreshTree(), refreshLinks());
    },
    [NAVIGATE]: (request) => {
      const was = mode;
      mode = Mode.Navigate;
      navigateTo(win, request.path, (result) => arrived(request.id, result));
      mode = was;
    },
    [PREFETCH]: (request) => prefetchPath(win, request.path),
    [CAPTURE]: (request) => {
      const answer = reply;
      captured(win, request, render).then(
        (shot) => answer({ type: CAPTURED, id: request.id, ...shot }),
        (error) => answer({ type: CAPTURED, id: request.id, error: error?.message ?? String(error) })
      );
    },
    [BRANCHES]: (request) => {
      const answer = reply;
      loadedRenderer(render).then((draw) => branchesOf(win, request, draw)).then(
        (branches) => answer({ type: BRANCHED, id: request.id, branches }),
        (error) => answer({ type: BRANCHED, id: request.id, error: error?.message ?? String(error) })
      );
    },
    [REPLAY]: (request) => {
      const answer = reply;
      replayStep(win, request.step, (result) => answer({ type: REPLAYED, id: request.id, ...result }));
    },
    [OPEN_PATH]: (request) => {
      const answer = (result) => reply({ type: PATH_OPENED, id: request.id, ...result });
      const run = request.hold ? held.get(win) : null;
      if (run) {
        run.result ? answer(run.result) : run.waiting.push(answer);
        return;
      }
      const mine = { result: null, waiting: [answer] };
      request.hold && (holdOpen(win), held.set(win, mine));
      waitQuiet(win, () => mine.started || ((mine.started = true), openPath(win, request.steps, (result) => {
        if (mine.result) {
          return;
        }
        result.ok || (releaseHold(win), held.delete(win));
        mine.result = result;
        mine.waiting.forEach((send) => send(result));
      })));
    },
    [HOLD_RELEASE]: () => releaseHold(win),
    [LOGIN]: (request) => {
      const answer = reply;
      fillLogin(win, request.account, (result) => answer({ type: LOGGED_IN, id: request.id, ...result }));
    },
    [RECORD]: (request) => (request.on ? recorder.start({ quiet: true, gestures: request.gestures === true }) : recorder.stop()),
    [TRACK]: (request) => tracker.follow(request.slot, request.source, request.index, request.selector),
    [MARK]: (request) => marks.draw(request),
    [INPUT]: (request) => {
      input.turn(request.on === true);
      request.on && reply({ type: INPUT_ON });
    },
    [SCROLL_KEY]: (request) => input.key(request),
    [TREE]: (request) => {
      treeWanted = treeWanted || request.once !== true;
      stampSources(doc);
      pageTree.forgetAll();
      sendTree(pageTree.build());
    },
    [SCROLL]: (request) => {
      win.scrollBy({ left: request.dx, top: request.dy, behavior: 'instant' });
      reply({ type: SCROLLED, y: win.scrollY });
    },
    [SCROLL_SYNC]: () => followScroll(win),
    [SCROLL_TO]: (request) => scrollToRatio(win, request),
    [REVEAL]: (request) => revealSource(win, request),
    [TEXT_EDIT]: (request) => mode === Mode.Design && editText(win, targetOf(doc, request), request, reply, unsaved),
    [TEXT_RESTORE]: (request) => restoreText(unsaved, request.source),
    [TEXT_END]: () => doc.activeElement?.dispatchEvent(new win.FocusEvent('blur')),
    [PAGE_STATE]: (request) => applyPageState(win, request.state),
    [SET_COOKIE]: (request) => {
      writeCookie(doc, request.name, request.value);
      win.location.reload();
    },
    [INSPECT]: (request) => {
      stampSources(doc);
      const target = targetOf(doc, request);
      settleForced(doc);
      const tagged = target?.closest(`[${SOURCE_ATTR}]`);
      const outside = nested && (!tagged || tagged.hasAttribute(GHOST_ATTR) || tagged === doc.body || tagged === doc.documentElement);
      const inspected = target && !outside ? inspectElement(target, { maxHtml: request.maxHtml, twin }) : null;
      reply({ type: INSPECT_RESULT, id: request.id, lang: doc.documentElement.lang, result: inspected && { ...inspected, states: tagged ? statesOf(tagged) : [] } });
    }
  };

  if (!nested) {
    win.addEventListener('keydown', (e) => forwardKey(win, e, toParent));
  }

  win.addEventListener('message', (event) => {
    if (tab.status(event)) {
      return;
    }
    if (event.data?.focus) {
      tab.forward(event.data);
      return;
    }
    const handle = handlers[event.data?.type];
    if (!handle) {
      return;
    }
    const source = event.source;
    reply = source && !emit ? (message) => source.postMessage(message, { targetOrigin: '*' }) : reply;
    handle(event.data);
  });

  doc.addEventListener('load', (event) => resting && event.target.tagName === 'IFRAME' && restFrame(event.target, true), true);

  new win.MutationObserver(() => (keepPreviews(doc), refreshTree(), refreshForced(), refreshTheme(), resting || gliding || refreshLinks(), tab.changed())).observe(doc.documentElement, { childList: true, subtree: true });
  new win.MutationObserver(() => (refreshTree(), tab.changed())).observe(doc.documentElement, { subtree: true, attributes: true, attributeFilter: TREE_ATTRIBUTES, characterData: true });

  doc.addEventListener('click', (e) => keepOnPage(e, mode, win.location.href, toParent), true);

  if (!nested) {
    reportRoutes(win);
    refreshLinks();
  }
  toParent({ type: READY, path: win.location.pathname + win.location.search, restored: scroll.restored, marks: true, lang: doc.documentElement.lang });
  if (!nested) {
    watchHeight(win, pageHeight, toParent);
  }
  if (!nested) {
    whenPainted(win, () => toParent({ type: PAINTED, geometry: geometryOf(win), documentHeight: pageHeight(), path: win.location.pathname }));
  }
}

function watchHeight(win, pageHeight, toParent) {
  let reported = 0;
  const report = () => {
    const documentHeight = pageHeight();
    if (documentHeight === reported) {
      return;
    }
    reported = documentHeight;
    toParent({ type: PAGE_HEIGHT, documentHeight, path: win.location.pathname });
  };
  const doc = win.document;
  const observer = win.ResizeObserver ? new win.ResizeObserver(report) : null;
  if (observer) {
    if (doc.documentElement) {
      observer.observe(doc.documentElement);
    }
    if (doc.body) {
      observer.observe(doc.body);
    }
  }
  const onLoad = () => {
    if (observer && doc.body) {
      observer.observe(doc.body);
    }
    report();
  };
  let polls = 0;
  const timer = win.setInterval(() => {
    report();
    ++polls >= HEIGHT_POLL_COUNT && win.clearInterval(timer);
  }, HEIGHT_POLL_MS);
  const stop = () => {
    observer?.disconnect();
    win.clearInterval(timer);
  };
  win.addEventListener('load', onLoad, { once: true });
  win.addEventListener('pagehide', stop, { once: true });
}

function keepOnPage(e, mode, baseUrl, send) {
  const link = e.target?.closest?.('a[href]');
  if (!link) {
    return;
  }
  if (mode === Mode.Design) {
    e.preventDefault();
    return;
  }
  const verdict = classifyLink(link.getAttribute('href'), baseUrl);
  if (verdict.kind === LinkKind.External) {
    e.preventDefault();
    send({ type: EXTERNAL_LINK, url: verdict.url });
  }
}

const FIELDS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const EDITABLE_SELECTOR = '[contenteditable]:not([contenteditable=false])';

function forwardKey(win, e, send) {
  const target = e.target;
  const typing = FIELDS.has(target?.tagName) || target?.isContentEditable || target?.closest?.(EDITABLE_SELECTOR);
  const escape = e.key === 'Escape';
  if (typing || (!escape && (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z'))) {
    return;
  }
  escape || e.preventDefault();
  send({ type: KEY, key: e.key, code: e.code, shiftKey: e.shiftKey, metaKey: e.metaKey, ctrlKey: e.ctrlKey });
}

const loadedRenderer = async (render) => render ?? (await loadRenderer());

async function captured(win, request, render) {
  const draw = await loadedRenderer(render);
  if (request.full) {
    return captureFull(win, request, draw);
  }

  return { png: await captureTab(win, request, draw) };
}

const scrollFollowed = new WeakSet();
const scrollApplied = new WeakMap();
const SCROLL_EPSILON_PX = 2;

const scrollRange = (win) => Math.max(0, win.document.documentElement.scrollHeight - win.innerHeight);

function followScroll(win) {
  if (scrollFollowed.has(win)) {
    return;
  }

  scrollFollowed.add(win);
  win.addEventListener('scroll', () => {
    if (Math.abs(win.scrollY - (scrollApplied.get(win) ?? -1)) < SCROLL_EPSILON_PX) {
      return;
    }

    const range = scrollRange(win);
    win.parent?.postMessage({ type: SCROLL_AT, ratio: range > 0 ? win.scrollY / range : 0, y: win.scrollY }, '*');
  }, { passive: true });
}

function scrollToRatio(win, request) {
  const top = typeof request.y === 'number' ? Math.min(request.y, scrollRange(win)) : Math.round(request.ratio * scrollRange(win));
  scrollApplied.set(win, top);
  win.scrollTo({ top, behavior: 'instant' });
}

function reportRoutes(win) {
  const report = () => steered(win) || win.parent?.postMessage({ type: LOCATION, path: win.location.pathname + win.location.search }, '*');
  for (const name of ['pushState', 'replaceState']) {
    const original = win.history[name].bind(win.history);
    win.history[name] = (...args) => {
      original(...args);
      report();
    };
  }
  win.addEventListener('popstate', report);
}

function restoreText(unsaved, source) {
  const kept = unsaved.get(source);
  unsaved.delete(source);
  if (kept) {
    kept.element.innerHTML = kept.html;
  }
}

const BLOCK_KEYS = {
  '/': { type: TEXT_SLASH },
  Backspace: { type: TEXT_REMOVE }
};

const INLINE_MARKS = new Set(['a', 'abbr', 'b', 'bdi', 'bdo', 'br', 'cite', 'code', 'data', 'del', 'dfn', 'em', 'i', 'ins', 'kbd', 'mark', 'q', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'var', 'wbr']);
const NEAREST_TEXT_PX = 24;

function writesText(element) {
  return element.textContent.trim() !== '' && [...element.querySelectorAll('*')].every((child) => INLINE_MARKS.has(child.tagName.toLowerCase()));
}

function distanceTo(element, { x, y }) {
  const r = element.getBoundingClientRect();
  const dx = Math.max(r.x - x, 0, x - (r.x + r.width));
  const dy = Math.max(r.y - y, 0, y - (r.y + r.height));
  return Math.hypot(dx, dy);
}

function nearestText(container, request) {
  if (typeof request.x !== 'number' || typeof request.y !== 'number') {
    return null;
  }
  const near = [...container.querySelectorAll(`[${SOURCE_ATTR}]`)]
    .filter((candidate) => writesText(candidate) && distanceTo(candidate, request) <= NEAREST_TEXT_PX)
    .sort((a, b) => distanceTo(a, request) - distanceTo(b, request));

  return near[0] ?? null;
}

function textHostOf(target, request) {
  const closest = target?.closest(`[${SOURCE_ATTR}]`);
  if (!closest || writesText(closest)) {
    return closest;
  }

  return nearestText(closest, request);
}

function editText(win, target, request, reply, unsaved) {
  const element = textHostOf(target, request);
  if (!element) {
    reply({ type: TEXT_CANCEL });
    return;
  }

  const was = element.textContent;
  const wasHtml = element.innerHTML;
  element.setAttribute('contenteditable', EDITABLE);
  element.focus?.();
  selectAll(win, element);

  const release = () => {
    element.removeEventListener('keydown', onKey);
    element.removeEventListener('blur', onBlur);
    win.removeEventListener('pagehide', onBlur);
    replaced.disconnect();
    element.removeAttribute('contenteditable');
    win.getSelection()?.removeAllRanges();
  };

  const finish = (extra = {}) => {
    release();
    unsaved.set(element.getAttribute(SOURCE_ATTR), { element, html: wasHtml });
    reply({ type: TEXT_DONE, source: element.getAttribute(SOURCE_ATTR), text: element.textContent, was, ...extra });
  };

  const asksBlock = (e) => request.blocks && BLOCK_KEYS[e.key] && !element.textContent;

  const onKey = (e) => {
    if (asksBlock(e)) {
      e.preventDefault();
      release();
      reply({ ...BLOCK_KEYS[e.key], source: element.getAttribute(SOURCE_ATTR) });
      return;
    }
    if (request.blocks && e.key === 'Enter' && e.shiftKey) {
      e.preventDefault();
      return;
    }
    if (request.blocks && e.key === 'Enter') {
      e.preventDefault();
      finish({ next: caretAtEnd(win, element) });
      return;
    }
    if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
      e.preventDefault();
      e.stopPropagation();
      finish();
    }
  };
  const onBlur = () => finish();
  const replaced = new win.MutationObserver(() => element.isConnected || finish());

  element.addEventListener('keydown', onKey);
  element.addEventListener('blur', onBlur);
  win.addEventListener('pagehide', onBlur);
  replaced.observe(win.document, { childList: true, subtree: true });
}

function caretAtEnd(win, element) {
  const selection = win.getSelection();
  if (!selection?.rangeCount || !selection.isCollapsed || !element.contains(selection.focusNode)) {
    return false;
  }
  const after = win.document.createRange();
  after.selectNodeContents(element);
  after.setStart(selection.focusNode, selection.focusOffset);

  return after.toString() === '';
}

function selectAll(win, element) {
  const range = win.document.createRange();
  range.selectNodeContents(element);
  const selection = win.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

function placeCaret(win, element, { x, y }) {
  const range = typeof x === 'number' ? win.document.caretRangeFromPoint?.(x, y) : null;
  if (!range || !element.contains(range.startContainer)) {
    return;
  }
  const selection = win.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

function writeCookie(doc, name, value) {
  const key = encodeURIComponent(name);
  const base = `${key}=${encodeURIComponent(value)}; path=/; max-age=${COOKIE_SECONDS}`;
  doc.cookie = `${base}; SameSite=None; Secure`;
  if (!doc.cookie.includes(`${key}=`)) {
    doc.cookie = `${base}; SameSite=Lax`;
  }
}

function revealSource(win, request) {
  const target = targetOf(win.document, { selector: `[${SOURCE_ATTR}=${JSON.stringify(request.source)}]`, index: request.index });
  if (!target) {
    return;
  }
  const { y, height } = rectOf(target);
  if (y >= 0 && y + height <= win.innerHeight) {
    return;
  }
  target.scrollIntoView({ block: 'center', behavior: 'instant' });
}

export function targetOf(doc, request) {
  if (typeof request.move === 'string') {
    return relativeOf(doc, request.from, request.move);
  }
  if (typeof request.selector === 'string') {
    const found = doc.querySelectorAll(request.selector);
    return found[request.index ?? 0] ?? found[0] ?? null;
  }
  return deepestAt(doc, request.x, request.y);
}

if (typeof window !== 'undefined' && !window[Symbol.for('feega.nested-host')]) {
  installBridge(window);
}
