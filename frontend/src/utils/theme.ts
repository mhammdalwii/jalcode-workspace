export type ThemePreference = "light" | "dark" | "system";

export const THEME_STORAGE_KEY = "jalcode:theme";

/**
 * Skrip kecil yang dijalankan di <head> sebelum halaman tampil, agar tema gelap
 * langsung terpasang tanpa "kedipan" putih. Harus tetap sinkron dengan applyTheme().
 */
export const themeInitScript = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}")||"system";var d=t==="dark"||(t==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);}catch(e){}})();`;

export function getThemePreference(): ThemePreference {
  if (typeof window === "undefined") return "system";
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  return saved === "light" || saved === "dark" ? saved : "system";
}

export function resolveTheme(pref: ThemePreference): "light" | "dark" {
  if (pref !== "system") return pref;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function applyTheme(pref: ThemePreference) {
  const root = document.documentElement;
  // Matikan transisi sesaat agar pergantian tema tidak "beranimasi" di semua elemen
  root.classList.add("theme-switching");
  root.classList.toggle("dark", resolveTheme(pref) === "dark");
  window.setTimeout(() => root.classList.remove("theme-switching"), 0);
}

export function setThemePreference(pref: ThemePreference) {
  if (pref === "system") localStorage.removeItem(THEME_STORAGE_KEY);
  else localStorage.setItem(THEME_STORAGE_KEY, pref);
  applyTheme(pref);
  window.dispatchEvent(new CustomEvent("jalcode:theme", { detail: pref }));
}
