import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CornerDownLeft, Search, type LucideIcon } from "lucide-react";
import { cn } from "@/components/ui/kit";

export interface CommandItem {
  id: string;
  group: string;
  label: string;
  /** Teks kecil di bawah/samping label, mis. nama klien. */
  hint?: string;
  icon: LucideIcon;
  /** Kata tambahan yang ikut dicocokkan saat mencari. */
  keywords?: string;
  run: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  /** Item yang selalu tersedia (menu & aksi cepat). */
  items: CommandItem[];
  /** Data (proyek, klien, dll.) yang baru ditampilkan setelah pengguna mengetik. */
  records: CommandItem[];
}

const MAX_RECORDS_PER_GROUP = 5;

function normalize(text: string) {
  return text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Command palette (Ctrl/⌘+K): lompat ke menu, jalankan aksi, atau cari data dari mana saja. */
export default function CommandPalette({ isOpen, onClose, items, records }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      setQuery("");
      setActiveIndex(0);
    }
  }

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  const results = useMemo(() => {
    const q = normalize(query.trim());
    const matches = (item: CommandItem) => !q || normalize(`${item.label} ${item.hint ?? ""} ${item.keywords ?? ""}`).includes(q);

    const base = items.filter(matches);
    if (!q) return base;

    // Batasi jumlah hasil per kelompok data agar daftar tetap ringkas
    const perGroup = new Map<string, number>();
    const recordMatches = records.filter((r) => {
      if (!matches(r)) return false;
      const n = perGroup.get(r.group) ?? 0;
      if (n >= MAX_RECORDS_PER_GROUP) return false;
      perGroup.set(r.group, n + 1);
      return true;
    });
    return [...base, ...recordMatches];
  }, [items, records, query]);

  const safeIndex = Math.min(activeIndex, Math.max(results.length - 1, 0));

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${safeIndex}"]`)?.scrollIntoView({ block: "nearest" });
  }, [safeIndex]);

  if (!isOpen) return null;

  const runItem = (item?: CommandItem) => {
    if (!item) return;
    onClose();
    item.run();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (results.length ? (Math.min(i, results.length - 1) + 1) % results.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (results.length ? (Math.min(i, results.length - 1) - 1 + results.length) % results.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      runItem(results[safeIndex]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  // Kelompokkan hasil, sambil mempertahankan indeks global untuk navigasi keyboard
  const groups: { name: string; entries: { item: CommandItem; index: number }[] }[] = [];
  results.forEach((item, index) => {
    const g = groups.find((x) => x.name === item.group);
    if (g) g.entries.push({ item, index });
    else groups.push({ name: item.group, entries: [{ item, index }] });
  });

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center bg-scrim/40 p-3 pt-[12vh] backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Command palette" className="w-full max-w-xl animate-in overflow-hidden rounded-2xl bg-surface shadow-2xl ring-1 ring-slate-900/5">
        <div className="flex items-center gap-3 border-b border-slate-100 px-4">
          <Search size={18} className="shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Cari menu, aksi, proyek, klien, tagihan…"
            aria-label="Cari perintah"
            aria-activedescendant={results[safeIndex] ? `cmd-${results[safeIndex].id}` : undefined}
            aria-controls="command-results"
            role="combobox"
            aria-expanded="true"
            className="h-13 w-full bg-transparent text-[15px] text-slate-900 outline-none placeholder:text-slate-400"
          />
          <kbd className="hidden shrink-0 rounded border border-slate-200 px-1.5 py-0.5 font-sans text-[11px] text-slate-400 sm:block">Esc</kbd>
        </div>

        <div ref={listRef} id="command-results" role="listbox" className="max-h-[min(60vh,420px)] overflow-y-auto p-2">
          {results.length === 0 ? (
            <p className="px-3 py-10 text-center text-sm text-slate-500">Tidak ada hasil untuk “{query}”.</p>
          ) : (
            groups.map((group) => (
              <div key={group.name} className="mb-1 last:mb-0">
                <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{group.name}</p>
                {group.entries.map(({ item, index }) => {
                  const Icon = item.icon;
                  const active = index === safeIndex;
                  return (
                    <div
                      key={item.id}
                      id={`cmd-${item.id}`}
                      role="option"
                      aria-selected={active}
                      data-index={index}
                      onMouseMove={() => activeIndex !== index && setActiveIndex(index)}
                      onClick={() => runItem(item)}
                      className={cn("flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm", active ? "bg-primary/[0.07] text-slate-900" : "text-slate-700")}
                    >
                      <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-md", active ? "bg-primary text-white" : "bg-slate-100 text-slate-500")}>
                        <Icon size={15} />
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        <span className="font-medium">{item.label}</span>
                        {item.hint && <span className="ml-2 text-xs text-slate-400">{item.hint}</span>}
                      </span>
                      {active && <ArrowRight size={14} className="shrink-0 text-primary" />}
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="hidden items-center gap-4 border-t border-slate-100 bg-slate-50/70 px-4 py-2 text-[11px] text-slate-500 sm:flex">
          <span className="flex items-center gap-1">
            <kbd className="rounded border border-slate-200 bg-surface px-1 font-sans">↑</kbd>
            <kbd className="rounded border border-slate-200 bg-surface px-1 font-sans">↓</kbd> pilih
          </span>
          <span className="flex items-center gap-1">
            <kbd className="flex items-center rounded border border-slate-200 bg-surface px-1 font-sans">
              <CornerDownLeft size={10} />
            </kbd>{" "}
            buka
          </span>
          <span className="ml-auto">Ctrl / ⌘ + K kapan saja</span>
        </div>
      </div>
    </div>
  );
}
