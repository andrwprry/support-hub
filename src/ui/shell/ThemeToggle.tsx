"use client";

type Theme = "light" | "dark";
const KEY = "atlas-theme";

function effectiveTheme(): Theme {
  const set = document.documentElement.dataset.theme;
  if (set === "light" || set === "dark") return set;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/**
 * Light/dark switch. Follows the system until the person chooses; the choice is remembered per browser.
 * The icon is switched by CSS (.theme-icon-*), so the server render never disagrees with the client.
 */
export function ThemeToggle() {
  function toggle() {
    const next: Theme = effectiveTheme() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Storage can be unavailable (private mode); the switch still works for this page.
    }
  }

  return (
    <button type="button" onClick={toggle} aria-label="Switch between light and dark mode" title="Switch between light and dark mode"
      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-text">
      <svg className="theme-icon-dark" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.33" strokeLinecap="round" aria-hidden="true">
        <circle cx="8" cy="8" r="2.67" />
        <path d="M8 1.33v1.34M8 13.33v1.34M2.67 8H1.33M14.67 8h-1.34M3.29 3.29l.94.94M11.77 11.77l.94.94M3.29 12.71l.94-.94M11.77 4.23l.94-.94" />
      </svg>
      <svg className="theme-icon-light" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.33" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M13.67 9.43A5.67 5.67 0 1 1 6.57 2.33a4.67 4.67 0 0 0 7.1 7.1Z" />
      </svg>
    </button>
  );
}

/** Runs before paint so a saved theme never flashes the wrong colours. */
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem("${KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;
