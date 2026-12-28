import { initAppearance } from '../design/appearance.js';
import { loadSettings, saveSettings } from '../lib/settings.js';

void initAppearance(document.getElementById('appearance'));

const form = document.getElementById('form');
const saved = document.getElementById('saved');
let timer = null;

function showOutputs() {
  for (const input of form.querySelectorAll('input[type=range]')) {
    const percent = (Number(input.value) - Number(input.min)) / (Number(input.max) - Number(input.min)) * 100;
    input.style.setProperty('--nds-fill', percent + '%');
  }
  document.getElementById('quality-out').textContent = `${Math.round(form.quality.value * 100)}%`;
  document.getElementById('delay-out').textContent = `${form.frameDelay.value} ms`;
}

async function init() {
  const s = await loadSettings();
  form.format.value = s.format;
  form.quality.value = s.quality;
  form.saveAs.checked = s.saveAs;
  form.hideFixed.checked = s.hideFixed;
  form.frameDelay.value = s.frameDelay;
  showOutputs();

  const list = document.getElementById('shortcuts');
  for (const c of await chrome.commands.getAll()) {
    if (!c.description) continue;
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = c.description;
    const key = document.createElement('kbd');
    key.className = 'nds-kbd';
    key.textContent = c.shortcut || 'Not set';
    li.append(name, key);
    list.append(li);
  }
  if (navigator.userAgent.includes('Edg/')) {
    document.getElementById('shortcut-page').textContent = 'edge://extensions/shortcuts';
  }
}

form.addEventListener('input', async () => {
  showOutputs();
  await saveSettings({
    format: form.format.value,
    quality: Number(form.quality.value),
    saveAs: form.saveAs.checked,
    hideFixed: form.hideFixed.checked,
    frameDelay: Number(form.frameDelay.value),
  });
  saved.textContent = 'Saved.';
  clearTimeout(timer);
  timer = setTimeout(() => (saved.textContent = ''), 1600);
});

init();
