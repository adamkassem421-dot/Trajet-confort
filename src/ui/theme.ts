/**
 * Light, dark or automatic theme. The visual theme is independent of the light conditions the
 * router uses: someone can read in dark mode at noon, or plan a night walk in light mode.
 */
export type ThemeChoice = 'light' | 'dark' | 'auto';

const dark = () => window.matchMedia('(prefers-color-scheme: dark)');

export function resolvedTheme(choice: ThemeChoice): 'light' | 'dark' {
  return choice === 'auto' ? (dark().matches ? 'dark' : 'light') : choice;
}

/** Sets data-theme on <html> and follows the system while the choice is "auto". */
export function applyTheme(choice: ThemeChoice): () => void {
  const set = () => {
    const t = resolvedTheme(choice);
    document.documentElement.dataset.theme = t;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#121a15' : '#fff9ef');
    window.dispatchEvent(new CustomEvent('ttc-theme', { detail: t }));
  };
  set();
  const mq = dark();
  if (choice !== 'auto') return () => undefined;
  mq.addEventListener('change', set);
  return () => mq.removeEventListener('change', set);
}
