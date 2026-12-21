document.addEventListener('DOMContentLoaded', () => {
  const body = document.body;
  const themeToggleBtn = document.getElementById('btn-toggle-theme');
  const versionBadge = document.getElementById('ext-version');
  const closeTabBtn = document.getElementById('btn-close-tab');

  if (versionBadge && typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getManifest) {
    const manifest = chrome.runtime.getManifest();
    if (manifest && manifest.version) {
      versionBadge.textContent = `Versão ${manifest.version}`;
    }
  }

  function updateThemeButton(isDark) {
    if (!themeToggleBtn) return;
    themeToggleBtn.textContent = isDark ? 'Tema Claro' : 'Tema Escuro';
  }

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(['theme'], (result) => {
      const isDark = result && result.theme === 'dark';
      body.classList.toggle('dark-mode', isDark);
      updateThemeButton(isDark);
    });
  } else {
    updateThemeButton(false);
  }

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
      const nextDark = !body.classList.contains('dark-mode');
      body.classList.toggle('dark-mode', nextDark);
      updateThemeButton(nextDark);
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ theme: nextDark ? 'dark' : 'light' });
      }
    });
  }

  if (closeTabBtn) {
    closeTabBtn.addEventListener('click', () => {
      window.close();
    });
  }
});
