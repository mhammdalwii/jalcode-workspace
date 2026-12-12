import { ChevronDown } from "lucide-react";
import { cn } from "@/components/ui/kit";
import type { TaskStatus } from "@/types";
import { TASK_STATUSES, TASK_STATUS_BY_ID } from "@/utils/tasks";

const PILL_TONE: Record<TaskStatus, string> = {
  todo: "border-slate-200 bg-slate-50 text-slate-600",
  in_progress: "border-blue-200 bg-blue-50 text-blue-700",
  review: "border-amber-200 bg-amber-50 text-amber-700",
  done: "border-emerald-200 bg-emerald-50 text-emerald-700",
};

interface TaskStatusSelectProps {
  id: string;
  value: TaskStatus;
  onChange: (status: TaskStatus) => void;
  /** Boleh mengubah status sama sekali. */
  canUpdate: boolean;
  /** Boleh menetapkan / membatalkan "Selesai" (pemberi tugas & Admin). */
  canConfirm: boolean;
  taskTitle: string;
  className?: string;
}

/** Status tugas sebagai pill berwarna; tetap <select> asli agar nyaman di HP & keyboard. */
export default function TaskStatusSelect({ id, value, onChange, canUpdate, canConfirm, taskTitle, className }: TaskStatusSelectProps) {
  const meta = TASK_STATUS_BY_ID[value];
  // Tugas yang sudah Selesai hanya bisa dibuka lagi oleh pemberi tugas / Admin
  const locked = !canUpdate || (value === "done" && !canConfirm);

  return (
    <div className={cn("relative inline-flex shrink-0", className)}>
      <label htmlFor={id} className="sr-only">
        Status tugas {taskTitle}
      </label>
      <span className={cn("pointer-events-none absolute left-2.5 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full", meta.dot)} />
      <select
        id={id}
        value={value}
        disabled={locked}
        onChange={(e) => onChange(e.target.value as TaskStatus)}
        title={locked ? (canUpdate ? "Hanya pemberi tugas atau Admin yang dapat membuka kembali tugas Selesai" : "Hanya tim proyek atau Admin yang dapat mengubah status") : "Ubah status"}
        className={cn(
          "h-7 appearance-none rounded-full border pl-6 pr-7 text-xs font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-primary/30",
          PILL_TONE[value],
          locked ? "cursor-default pr-3" : "cursor-pointer hover:brightness-[0.97]",
        )}
      >
        {TASK_STATUSES.map((s) => (
          <option key={s.id} value={s.id} disabled={s.id === "done" && !canConfirm && value !== "done"}>
            {s.label}
            {s.id === "done" && !canConfirm ? " (dikonfirmasi pemberi tugas)" : ""}
          </option>
        ))}
      </select>
      {!locked && <ChevronDown size={13} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 opacity-60" />}
    </div>
  );
}
