const AUTO_PORT = 0;

const node = (tag, props = {}, ...children) => {
  const made = Object.assign(document.createElement(tag), props);
  made.append(...children);
  return made;
};

const row = (title, hint, control) => node('label', {}, node('div', {}, node('div', { textContent: title }), node('div', { className: 'hint', textContent: hint })), control);

const group = (name, rows) => node('section', {}, node('h2', { textContent: name }), node('div', {}, ...rows));

const CONTROLS = {
  switch: (value, change) => node('input', { type: 'checkbox', checked: Boolean(value), onchange: (event) => change(event.target.checked) }),
  select: (value, change, choices) => {
    const select = node('select', { onchange: (event) => change(event.target.value) });
    select.append(...choices.map((choice) => new Option(choice.label, choice.value, false, choice.value === String(value))));
    return select;
  },
  text: (value, change) => node('input', { type: 'text', value: String(value), placeholder: 'auto', onchange: (event) => change(event.target.value) })
};

const app = ({ preferences, customPort }) => {
  const prefer = (change) => window.feegaPane.tell({ say: 'prefer', change });
  const toggle = (key) => CONTROLS.switch(preferences[key], (next) => prefer({ [key]: next }));
  const custom = preferences.editorPort !== AUTO_PORT;
  const port = node('input', { type: 'number', value: custom ? preferences.editorPort : '', placeholder: 'auto', onchange: (event) => prefer({ editorPort: event.target.value ? Number(event.target.value) : AUTO_PORT }) });
  port.min = 1024;
  port.max = 65535;
  port.title = `for example ${customPort}`;

  return group('App', [
    row('editor port', 'port of the first editor. more tabs take the next free one.', port),
    row('open last projects on launch', 'reopen the folders that were open when you quit.', toggle('reopenOnLaunch')),
    row('automatic updates', 'check for a new version on launch and every few hours.', toggle('automaticUpdates')),
    row('Feega Cloud (beta)', 'share and comment through Feega Cloud. applies to editors opened from now on.', toggle('cloud'))
  ]);
};

const editor = ({ group: name, rows }) =>
  group(
    name,
    rows.map((one) => row(one.label, one.hint, CONTROLS[one.control](one.value, (value) => window.feegaPane.tell({ say: 'editor-setting', key: one.key, value }), one.choices)))
  );

window.feegaPane.onView((view) => {
  const at = window.scrollY;
  document.getElementById('groups').replaceChildren(app(view), ...view.groups.map(editor));
  window.scrollTo(0, at);
});
window.feegaPane.tell({ say: 'pane', pane: 'settings' });
