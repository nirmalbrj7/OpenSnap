import { initAppearance } from '../design/appearance.js';

void initAppearance();

const status = document.getElementById('status');
const buttons = [...document.querySelectorAll('.mode')];

function say(text, isError = false) {
  status.textContent = text;
  status.classList.toggle('error', isError);
  status.classList.toggle('nds-banner', !!text);
  status.classList.toggle('nds-banner--danger', isError);
  status.classList.toggle('nds-banner--info', !!text && !isError);
}

async function showShortcuts() {
  const commands = await chrome.commands.getAll();
  for (const c of commands) {
    const el = document.querySelector(`kbd[data-command="${c.name}"]`);
    if (el) el.textContent = c.shortcut || '';
  }
}

for (const btn of buttons) {
  btn.addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return;
    const mode = btn.dataset.mode;
    buttons.forEach((b) => (b.disabled = true));
    if (mode === 'full') say('Scrolling and capturing the page…');
    const res = await chrome.runtime.sendMessage({ type: 'opensnap:capture', mode, tabId: tab.id });
    if (res?.ok) {
      window.close();
      return;
    }
    buttons.forEach((b) => (b.disabled = false));
    say(res?.error || 'Capture failed.', true);
  });
}

document.getElementById('open-editor').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.tabs.create({ url: chrome.runtime.getURL('editor/editor.html') });
  window.close();
});

document.getElementById('open-settings').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
  window.close();
});

showShortcuts();
