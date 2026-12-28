// Appearance is local-only and independent of screenshot settings.
const modes = ['day', 'night', 'evening', 'bright'];
const key = 'opensnapAppearance';
const valid = (mode) => modes.includes(mode) ? mode : 'day';

export async function initAppearance(select) {
  function apply(mode) {
    const next = valid(mode);
    document.documentElement.dataset.theme = next;
    if (select) select.value = next;
  }
  if (select) select.disabled = true;
  try {
    const stored = await chrome.storage.local.get(key);
    apply(stored[key]);
  } catch {
    apply('day');
  }
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && key in changes) apply(changes[key].newValue);
  });
  if (select) {
    select.disabled = false;
    select.addEventListener('change', async () => {
      apply(select.value);
      try {
        await chrome.storage.local.set({ [key]: valid(select.value) });
      } catch {
        const status = document.getElementById('appearance-status');
        if (status) status.textContent = 'Appearance could not be saved. It applies to this page only.';
      }
    });
  }
}
