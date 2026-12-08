import { DEFAULT_BRANCH, loadSettings, saveSettings } from './settings';

const field = (id: string) => document.getElementById(id) as HTMLInputElement;
const say = (text: string) => (document.getElementById('status')!.textContent = text);

async function start() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const origin = new URL(tab.url).origin;
  const settings = await loadSettings();
  const repo = field('repo').value.trim();
  if (!repo) {
    say('Enter the repository');
    return;
  }
  settings.target = field('target').value.trim();
  settings.key = field('key').value.trim();
  settings.pairings[origin] = { repo, branch: field('branch').value.trim() || DEFAULT_BRANCH };
  await saveSettings(settings);
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
  window.close();
}

async function fill() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const origin = new URL(tab.url).origin;
  const settings = await loadSettings();
  const pairing = settings.pairings[origin];
  document.getElementById('origin')!.textContent = origin;
  field('target').value = settings.target;
  field('key').value = settings.key;
  field('repo').value = pairing?.repo ?? '';
  field('branch').value = pairing?.branch ?? DEFAULT_BRANCH;
}

document.getElementById('start')!.addEventListener('click', start);
void fill();
