import { useEffect, useSyncExternalStore } from "react";
import { applyTheme, getThemePreference, setThemePreference, THEME_STORAGE_KEY, type ThemePreference } from "@/utils/theme";

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => e.key === THEME_STORAGE_KEY && onChange();
  window.addEventListener("jalcode:theme", onChange);
  window.addEventListener("storage", onStorage); // sinkron antar-tab
  return () => {
    window.removeEventListener("jalcode:theme", onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** Preferensi tema saat ini + pengubahnya. Ikut berubah bila tema OS berganti (mode "system"). */
export function useTheme() {
  const theme = useSyncExternalStore<ThemePreference>(subscribe, getThemePreference, () => "system");

  // Terapkan ulang bila preferensi berubah di tab lain, atau tema OS berganti saat mode "system"
  useEffect(() => {
    applyTheme(theme);
    if (theme !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemChange = () => applyTheme("system");
    media.addEventListener("change", onSystemChange);
    return () => media.removeEventListener("change", onSystemChange);
  }, [theme]);

  return { theme, setTheme: setThemePreference };
}
