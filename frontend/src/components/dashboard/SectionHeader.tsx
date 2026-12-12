import { Plus } from "lucide-react";

interface SectionHeaderProps {
  title: string;
  count: number;
  countLabel?: string;
  /** Dipertahankan untuk kompatibilitas; badge kini memakai satu gaya netral. */
  badgeColor?: "green" | "purple" | "blue" | "indigo" | "pink";
  buttonText: string;
  onAdd: () => void;
  isAdmin: boolean;
  children?: React.ReactNode;
}

export default function SectionHeader({ title, count, countLabel = "data", buttonText, onAdd, isAdmin, children }: SectionHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
      <div className="flex min-w-0 items-center gap-2.5">
        <h2 className="truncate text-base font-semibold text-slate-900">{title}</h2>
        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 tabular-nums">
          {count} {countLabel}
        </span>
      </div>

      <div className="flex items-center gap-2">
        {children}
        {isAdmin && (
          <button
            onClick={onAdd}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-white shadow-sm shadow-primary/20 transition hover:bg-primary-dark active:scale-[0.98]"
          >
            <Plus size={16} strokeWidth={2.5} />
            {buttonText}
          </button>
        )}
      </div>
    </div>
  );
}
