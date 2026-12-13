import { useEffect, useRef } from "react";
import { Search, X } from "lucide-react";

interface SearchFilterBarProps {
  activeTab: string;
  searchQuery: string;
  setSearchQuery: (val: string) => void;
  filterStatus: string;
  setFilterStatus: (val: string) => void;
  filterRole: string;
  setFilterRole: (val: string) => void;
}

const PLACEHOLDERS: Record<string, string> = {
  projects: "Cari proyek atau nama PIC…",
  tasks: "Cari tugas, proyek, atau penanggung jawab…",
  teams: "Cari nama anggota atau email…",
  clients: "Cari klien atau perusahaan…",
  mentees: "Cari mentee atau mentor…",
  contents: "Cari judul, platform, format, atau PIC…",
  invoices: "Cari no. tagihan, proyek, atau klien…",
  pricelist: "Cari layanan atau kategori…",
  meetings: "Cari judul atau isi rapat…",
};

const STATUS_FILTERS: Record<string, string[]> = {
  projects: ["Antrean", "Proses", "Revisi", "Selesai"],
  mentees: ["Aktif", "Lulus", "Drop Out"],
  // Filter khusus kalender konten (dihitung di halaman dashboard)
  contents: ["Perlu tindakan", "Konten saya", "Lewat jadwal"],
};

const ROLE_FILTERS = ["Web Developer", "Mobile Developer", "UI/UX Designer", "Project Manager", "Admin"];

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`h-8 shrink-0 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition ${
        active ? "border-ink bg-ink text-on-ink" : "border-slate-200 bg-surface text-slate-600 hover:border-slate-300 hover:bg-slate-50"
      }`}
    >
      {children}
    </button>
  );
}

export default function SearchFilterBar({ activeTab, searchQuery, setSearchQuery, filterStatus, setFilterStatus, filterRole, setFilterRole }: SearchFilterBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  // Pintasan keyboard: "/" untuk langsung fokus ke pencarian
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
      // Ctrl/⌘+K kini membuka command palette; "/" tetap untuk fokus ke pencarian tabel
      if (e.key === "/" && !typing) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const statusOptions = STATUS_FILTERS[activeTab];
  const roleOptions = activeTab === "teams" ? ROLE_FILTERS : null;

  return (
    <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:px-5 lg:flex-row lg:items-center">
      <div className="relative w-full lg:max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
        <input
          ref={inputRef}
          type="search"
          aria-label="Cari data"
          placeholder={PLACEHOLDERS[activeTab] ?? "Cari data…"}
          className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-9 pr-16 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary/40 focus:bg-surface focus:ring-4 focus:ring-primary/10 [&::-webkit-search-cancel-button]:hidden"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setSearchQuery("")}
        />
        {searchQuery ? (
          <button type="button" onClick={() => setSearchQuery("")} aria-label="Hapus pencarian" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700">
            <X size={14} />
          </button>
        ) : (
          <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-slate-200 bg-surface px-1.5 font-sans text-[11px] text-slate-400 sm:block">/</kbd>
        )}
      </div>

      {statusOptions && (
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5" role="group" aria-label="Filter status">
          <Chip active={filterStatus === "All"} onClick={() => setFilterStatus("All")}>
            Semua
          </Chip>
          {statusOptions.map((s) => (
            <Chip key={s} active={filterStatus === s} onClick={() => setFilterStatus(s)}>
              {s}
            </Chip>
          ))}
        </div>
      )}

      {roleOptions && (
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5" role="group" aria-label="Filter peran">
          <Chip active={filterRole === "All"} onClick={() => setFilterRole("All")}>
            Semua peran
          </Chip>
          {roleOptions.map((r) => (
            <Chip key={r} active={filterRole === r} onClick={() => setFilterRole(r)}>
              {r}
            </Chip>
          ))}
        </div>
      )}
    </div>
  );
}
