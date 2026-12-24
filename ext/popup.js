const UNITS = { vol: '%', music: '%', glass: '%', blur: ' px', px: ' px', fps: ' fps' };

chrome.storage.sync.get(DEEPSKY_DEFAULTS).then(cfg => {
  for (const key of Object.keys(DEEPSKY_DEFAULTS)) {
    const el = document.getElementById(key);
    if (!el) continue;
    const out = document.querySelector(`output[for="${key}"]`);
    const show = () => { if (out) out.textContent = el.value + (UNITS[key] || ''); };
    if (el.type === 'checkbox') {
      el.checked = cfg[key];
      el.addEventListener('change', () => chrome.storage.sync.set({ [key]: el.checked }));
    } else if (el.type === 'text') {
      el.value = cfg[key];
      el.addEventListener('change', () => chrome.storage.sync.set({ [key]: el.value.trim().replace(/^@/, '') }));
    } else {
      el.value = cfg[key];
      show();
      el.addEventListener('input', show);
      // Sliders that reload the sea save on release; the rest save live.
      const ev = DEEPSKY_RELOAD.includes(key) ? 'change' : 'input';
      el.addEventListener(ev, () => chrome.storage.sync.set({ [key]: +el.value }));
    }
  }
});

// Dive: ask the content script in this tab to bring the sea to the front.
document.getElementById('dive').addEventListener('click', async () => {
  const note = document.getElementById('dive-note');
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const ok = await chrome.tabs.sendMessage(tab.id, 'deepsky:dive');
    if (ok) window.close();
    else note.textContent = 'Turn on “Sea behind Bluesky” first.';
  } catch {
    note.textContent = 'Open bsky.app in this tab first.';
  }
});

// The example: the whole dive in its own tab, with made-up demo posts.
document.getElementById('example').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('deep/index.html?demo=1&dive=1') });
  window.close();
});
