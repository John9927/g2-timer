const THEME_STORAGE_KEY = 'g2-timer:theme';
type Theme = 'system' | 'light' | 'dark';

function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-theme-choice]')) {
    button.setAttribute('aria-pressed', String(button.dataset.themeChoice === theme));
  }
}

export function setupTheme(): void {
  let theme: Theme = 'system';
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') theme = saved;
  } catch {}
  applyTheme(theme);

  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-theme-choice]')) {
    button.addEventListener('click', () => {
      const choice = button.dataset.themeChoice as Theme;
      applyTheme(choice);
      try { localStorage.setItem(THEME_STORAGE_KEY, choice); } catch {}
    });
  }
}
