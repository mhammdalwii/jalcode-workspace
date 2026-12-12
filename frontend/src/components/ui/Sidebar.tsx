import { useEffect } from "react";
import { ChevronsLeft, ChevronsRight, LogOut, Monitor, Moon, Sun, X } from "lucide-react";
import BrandMark from "@/components/ui/BrandMark";
import { useTheme } from "@/utils/useTheme";
import type { ThemePreference } from "@/utils/theme";
import { NAV_GROUPS, canSeeNavItem, preloadTab, type TabId } from "@/components/dashboard/navigation";

interface SidebarProps {
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  isAdmin: boolean;
  role?: string | null;
  onLogout: () => void;
  isCollapsed: boolean;
  setIsCollapsed: (val: boolean) => void;
  isMobileOpen: boolean;
  setIsMobileOpen: (val: boolean) => void;
  /** Angka notifikasi per menu, mis. tagihan jatuh tempo. */
  badges?: Partial<Record<TabId, { count: number; label: string }>>;
}

const THEME_OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Terang", icon: Sun },
  { value: "dark", label: "Gelap", icon: Moon },
  { value: "system", label: "Ikuti sistem", icon: Monitor },
];

function ThemeToggle({ collapsed }: { collapsed: boolean }) {
  const { theme, setTheme } = useTheme();

  if (collapsed) {
    const index = THEME_OPTIONS.findIndex((o) => o.value === theme);
    const current = THEME_OPTIONS[index] ?? THEME_OPTIONS[2];
    const next = THEME_OPTIONS[(index + 1) % THEME_OPTIONS.length];
    const Icon = current.icon;
    return (
      <button
        onClick={() => setTheme(next.value)}
        aria-label={`Tema: ${current.label}. Ganti ke ${next.label}`}
        title={`Tema: ${current.label}`}
        className="flex h-9 w-full items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
      >
        <Icon size={18} />
      </button>
    );
  }

  return (
    <div className="mb-2 flex rounded-lg bg-slate-100 p-0.5" role="radiogroup" aria-label="Tema tampilan">
      {THEME_OPTIONS.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          role="radio"
          aria-checked={theme === value}
          onClick={() => setTheme(value)}
          title={label}
          className={`flex h-7 flex-1 items-center justify-center gap-1.5 rounded-md text-xs font-medium transition ${theme === value ? "bg-surface text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
        >
          <Icon size={14} />
          <span className="sr-only">{label}</span>
        </button>
      ))}
    </div>
  );
}

export default function Sidebar({ activeTab, setActiveTab, role, isAdmin, onLogout, isCollapsed, setIsCollapsed, isMobileOpen, setIsMobileOpen, badges }: SidebarProps) {
  // Tutup drawer mobile dengan tombol Escape
  useEffect(() => {
    if (!isMobileOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setIsMobileOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isMobileOpen, setIsMobileOpen]);

  // Di mobile, sidebar selalu dalam mode lebar
  const collapsed = isCollapsed && !isMobileOpen;

  return (
    <>
      <div
        aria-hidden="true"
        className={`fixed inset-0 z-40 bg-scrim/40 backdrop-blur-[2px] transition-opacity md:hidden ${isMobileOpen ? "opacity-100" : "pointer-events-none opacity-0"}`}
        onClick={() => setIsMobileOpen(false)}
      />

      <aside
        aria-label="Navigasi utama"
        className={`fixed left-0 top-0 z-50 flex h-dvh flex-col border-r border-slate-200/80 bg-surface transition-[width,transform] duration-300 ease-out
          ${collapsed ? "md:w-[76px]" : "md:w-64"} w-72
          ${isMobileOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full md:translate-x-0"}
        `}
      >
        {/* Brand */}
        <div className={`flex h-16 shrink-0 items-center ${collapsed ? "justify-center" : "justify-between px-5"}`}>
          <div className="flex items-center gap-3 overflow-hidden">
            <BrandMark />
            {!collapsed && (
              <div className="leading-tight">
                <p className="text-[15px] font-bold tracking-tight text-slate-900">Jalcode</p>
                <p className="text-[11px] font-medium text-slate-400">Workspace</p>
              </div>
            )}
          </div>
          <button onClick={() => setIsMobileOpen(false)} aria-label="Tutup menu" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 md:hidden">
            <X size={18} />
          </button>
        </div>

        {/* Menu */}
        <nav className="flex-1 overflow-y-auto overflow-x-hidden px-3 pb-4 pt-2">
          {NAV_GROUPS.map((group) => ({ ...group, items: group.items.filter((item) => canSeeNavItem(item, isAdmin)) }))
            .filter((group) => group.items.length > 0)
            .map((group) => (
            <div key={group.label} className="mb-4 last:mb-0">
              {collapsed ? (
                <div className="mx-auto mb-2 mt-1 h-px w-6 bg-slate-200 first:hidden" />
              ) : (
                <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{group.label}</p>
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  const badge = badges?.[item.id];
                  const hasBadge = !!badge && badge.count > 0;
                  return (
                    <li key={item.id} className="relative">
                      <button
                        onClick={() => {
                          setActiveTab(item.id);
                          setIsMobileOpen(false);
                        }}
                        onMouseEnter={() => preloadTab(item.id)}
                        onFocus={() => preloadTab(item.id)}
                        aria-current={isActive ? "page" : undefined}
                        aria-label={collapsed || hasBadge ? `${item.label}${hasBadge ? `, ${badge.count} ${badge.label}` : ""}` : undefined}
                        className={`group relative flex w-full items-center rounded-lg text-sm font-medium transition-colors
                          ${collapsed ? "h-10 justify-center" : "h-9 gap-3 px-3"}
                          ${isActive ? "bg-primary/[0.07] text-primary" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}
                        `}
                      >
                        {isActive && <span className="absolute -left-3 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-primary" />}
                        <Icon size={18} strokeWidth={isActive ? 2.25 : 1.9} className={`shrink-0 ${isActive ? "text-primary" : "text-slate-400 group-hover:text-slate-600"}`} />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                        {hasBadge &&
                          (collapsed ? (
                            <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-red-500 ring-2 ring-surface" />
                          ) : (
                            <span title={`${badge.count} ${badge.label}`} className="ml-auto min-w-5 rounded-full bg-red-500 px-1.5 py-px text-center text-[11px] font-semibold tabular-nums text-white">
                              {badge.count > 99 ? "99+" : badge.count}
                            </span>
                          ))}
                        {collapsed && (
                          <span className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-xs font-medium text-on-ink opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                            {item.label}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Footer */}
        <div className="shrink-0 border-t border-slate-100 p-3">
          {!collapsed && role && (
            <div className="mb-2 flex items-center gap-3 rounded-lg bg-slate-50 px-3 py-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary/25 text-xs font-bold text-amber-700">{role.charAt(0).toUpperCase()}</div>
              <div className="min-w-0 leading-tight">
                <p className="truncate text-sm font-semibold text-slate-800">{role}</p>
                <p className="text-[11px] text-slate-400">Masuk sebagai</p>
              </div>
            </div>
          )}
          {!collapsed && <ThemeToggle collapsed={false} />}
          <div className={`flex gap-1 ${collapsed ? "flex-col" : ""}`}>
            {collapsed && <ThemeToggle collapsed />}
            <button
              onClick={onLogout}
              aria-label="Keluar"
              title="Keluar"
              className={`flex h-9 items-center rounded-lg text-sm font-medium text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 ${collapsed ? "justify-center" : "flex-1 gap-3 px-3"}`}
            >
              <LogOut size={18} className="shrink-0" />
              {!collapsed && <span>Keluar</span>}
            </button>
            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              aria-label={isCollapsed ? "Perlebar sidebar" : "Perkecil sidebar"}
              title={isCollapsed ? "Perlebar sidebar" : "Perkecil sidebar"}
              className={`hidden h-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 md:flex ${collapsed ? "w-full" : "w-9"}`}
            >
              {isCollapsed ? <ChevronsRight size={18} /> : <ChevronsLeft size={18} />}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
