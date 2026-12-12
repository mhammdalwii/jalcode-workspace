import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/components/ui/kit";

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
  onPageChange: (page: number) => void;
}

/** Daftar nomor halaman yang ditampilkan; "…" untuk rentang yang dilewati. */
function getPageItems(current: number, total: number): (number | "ellipsis-start" | "ellipsis-end")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const items: (number | "ellipsis-start" | "ellipsis-end")[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) items.push("ellipsis-start");
  for (let i = start; i <= end; i++) items.push(i);
  if (end < total - 1) items.push("ellipsis-end");
  items.push(total);
  return items;
}

const navButton =
  "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-surface text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";

export default function Pagination({ currentPage, totalPages, totalItems, startIndex, endIndex, onPageChange }: PaginationProps) {
  // Jika tidak ada data, sembunyikan pagination
  if (totalItems === 0) return null;

  return (
    <nav aria-label="Navigasi halaman" className="flex flex-col gap-3 border-t border-slate-100 bg-surface px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-slate-500">
        Menampilkan <span className="font-semibold tabular-nums text-slate-900">{startIndex + 1}</span>–<span className="font-semibold tabular-nums text-slate-900">{Math.min(endIndex, totalItems)}</span> dari{" "}
        <span className="font-semibold tabular-nums text-slate-900">{totalItems}</span> data
      </p>

      <div className="flex items-center gap-1">
        <button type="button" onClick={() => onPageChange(Math.max(currentPage - 1, 1))} disabled={currentPage === 1} aria-label="Halaman sebelumnya" title="Halaman sebelumnya" className={navButton}>
          <ChevronLeft size={16} />
        </button>

        {/* Indikator Angka Halaman Dinamis */}
        <div className="flex items-center gap-1 px-1">
          {getPageItems(currentPage, totalPages).map((item) =>
            typeof item === "number" ? (
              <button
                key={item}
                type="button"
                onClick={() => onPageChange(item)}
                aria-label={`Halaman ${item}`}
                aria-current={currentPage === item ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-sm font-semibold tabular-nums transition",
                  currentPage === item ? "bg-primary text-white shadow-sm shadow-primary/20" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                )}
              >
                {item}
              </button>
            ) : (
              <span key={item} className="inline-flex h-8 w-6 items-center justify-center text-sm text-slate-400" aria-hidden="true">
                …
              </span>
            ),
          )}
        </div>

        <button type="button" onClick={() => onPageChange(Math.min(currentPage + 1, totalPages))} disabled={currentPage === totalPages} aria-label="Halaman berikutnya" title="Halaman berikutnya" className={navButton}>
          <ChevronRight size={16} />
        </button>
      </div>
    </nav>
  );
}
