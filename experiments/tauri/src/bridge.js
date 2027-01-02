(() => {
  const internals = window.__TAURI_INTERNALS__;
  if (window !== window.top || !internals) {
    return;
  }
  const invoke = (command, args) => internals.invoke(command, args);
  const label = internals.metadata.currentWebview.label;
  const listen = (event, handle) => {
    let active = true;
    const id = invoke('plugin:event|listen', { event, target: { kind: 'Webview', label }, handler: internals.transformCallback((heard) => active && handle(heard.payload)) });

    return () => {
      active = false;
      void Promise.resolve(id).then((eventId) => invoke('plugin:event|unlisten', { event, eventId }));
    };
  };
  const call = (method, ...args) => invoke('home_call', { method, args });
  const placeCall = (method, ...args) => invoke('place_call', { method, args });
  const send = (method, ...args) => void call(method, ...args);
  const on = (event) => (handle) => void listen(`home:${event}`, handle);
  const SAME_MOMENT_MS = 1000;
  let dropped = [];
  window.feegaDropped = (files) => (dropped = files);
  const came = (file) => (one) => one.name.normalize() === file.name.normalize() && (one.size < 0 || one.size === file.size) && Math.abs(one.modified - file.lastModified) < SAME_MOMENT_MS;
  const takeDrop = (event) => {
    if (event.dataTransfer?.types.includes('Files')) {
      event.preventDefault();
    }
  };
  window.addEventListener('dragover', takeDrop);
  window.addEventListener('drop', takeDrop);
  const shell = (window.feegaDesktop = Object.assign(window.feegaDesktop ?? {}, {
    pathOf: (file) => dropped.find(came(file))?.path,
    opensFolder: (file) => dropped.find(came(file))?.folder === true,
    immersive: (on) => void invoke('immersive', { on }),
    views: (state) => void call('views', state.tabs, state.active, state.branch ?? null, state.mainBranch ?? null),
    desk: {
      shell: 'tauri',
      state: () => invoke('desk_state'),
      onState: (handle) => void listen('desk:state', handle),
      act: (act, key = '', chat = '', tab = '') => void invoke('desk_act', { act, key, chat, tab }),
      summary: ({ working, waiting, editing = false, publishMark, publishDisabled, canPublish, hasGit, chats = [], workingChats = [], waitingChats = [], unsaved = [], inbox = [] }) => void invoke('desk_summary', { working, waiting, editing, publishMark, publishDisabled, canPublish, hasGit, chats, workingChats, waitingChats, unsaved, inbox }),
      takeAsks: () => call('takeAsks'),
      takeChat: () => call('takeChat'),
      takeTab: () => call('takeTab'),
      onAsk: on('ask'),
      onChat: on('open-chat'),
      onShowTab: on('show-tab'),
      onCloseTab: on('close-tab'),
      onProjectMenu: on('project-menu'),
      onInbox: on('inbox'),
      onAddChat: on('add-chat')
    },
    place: {
      toHome: (draft) => placeCall('placeHome', draft),
      toProject: (key, draft) => placeCall('placeProject', key, draft),
      toFolder: (draft) => placeCall('placeFolder', draft),
      take: () => placeCall('placeTake'),
      on: (handle) => listen('desk:place', handle),
      url: (url) => void placeCall('placeUrl', url),
      computers: () => placeCall('placeComputers'),
      send: (ask) => placeCall('placeSend', ask)
    }
  }));
  const ARRIVED = 'feega-arrived';
  const project = label.startsWith('project-');
  const ignore = () => undefined;
  let productAsked = false;
  let startProduct = null;
  let showState = null;
  const offerProduct = () => {
    const start = startProduct;
    productAsked = !start;
    start &&
      call('state').then((view) => {
        showState?.(view);
        start();
      });
  };
  on('product')(offerProduct);
  let heldArrival = null;
  let land = null;
  on('arrival')((arrival) => {
    sessionStorage.setItem(ARRIVED, 'yes');
    heldArrival = land ? null : arrival;
    land?.(arrival);
  });
  let heldNotice = null;
  let showNotice = null;
  on('notice')((text) => {
    heldNotice = showNotice ? null : text;
    showNotice?.(text);
  });
  shell.onNotice = (handle) => {
    showNotice = handle;
    heldNotice && handle(heldNotice);
    heldNotice = null;
  };
  let openSettings = null;
  on('settings')(() => (openSettings ? openSettings() : send('settingsWindow')));
  shell.onSettings = (handle) => (openSettings = handle);
  shell.preferences = {
    read: () => call('preferences'),
    write: (change) => call('prefer', change),
    relayout: (layout) => call('relayout', layout)
  };
  shell.home = {
    landing: () => ({ coming: project || sessionStorage.getItem(ARRIVED) !== null, arrival: null }),
    onArrival: (handle) => {
      land = handle;
      heldArrival && handle(heldArrival);
      heldArrival = null;
    },
    arrived: ignore,
    state: () => call('state'),
    onState: (handle) => {
      showState = handle;
      on('state')(handle);
    },
    open: (dir, lines, follow) => call('open', dir, lines, follow),
    openComputer: (id, project) => call('openComputer', id, ...(project === undefined ? [] : [project])),
    pickFolder: (lines) => call('pickFolder', lines),
    switchTo: (key, follow) => send('switchTo', key, follow),
    forget: (dir) => send('forget', dir),
    ask: (text, brief) => call('ask', brief, text),
    chooseAgent: (id) => send('chooseAgent', id),
    voice: (ask) => send('voice', ask),
    onVoice: on('voice'),
    signInAgent: () => call('signInAgent'),
    signIn: () => send('signIn'),
    cloud: () => send('cloud'),
    settings: () => send('settings'),
    checkUpdates: () => send('checkUpdates'),
    threadNow: (lines) => send('threadNow', lines),
    onProduct: (handle) => {
      startProduct = handle;
      productAsked && offerProduct();
    },
    product: {
      agents: () => call('agents'),
      make: (id, request, round, slots) => call('make', id, request, round, slots),
      change: (id, look, words, slot) => call('change', id, look, words, slot),
      build: (id, plan) => call('build', id, plan),
      cancel: (id) => call('cancel', id),
      onEvent: on('new-project'),
      designRead: (file) => call('designRead', file),
      designConnect: () => call('designConnect'),
      pickParent: () => call('pickParent'),
      holdNewAsk: (text) => send('holdNewAsk', text)
    },
    onFlush: on('flush'),
    flushed: () => send('flushed'),
    keepStage: ignore
  };
})();
