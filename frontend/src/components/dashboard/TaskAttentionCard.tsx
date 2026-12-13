import { useMemo } from "react";
import { AlertTriangle, ArrowRight, Check, ClipboardCheck, ListChecks, RotateCcw, type LucideIcon } from "lucide-react";
import { Avatar, cn, formatDate } from "@/components/ui/kit";
import type { Task } from "@/types";
import { TASK_STATUS_BY_ID, isTaskDueToday, isTaskOverdue, sortTasks, taskStatus } from "@/utils/tasks";

interface TaskAttentionCardProps {
  tasks: Task[];
  isAdmin: boolean;
  currentUserId: number | null;
  /** Konfirmasi tugas "Perlu dicek" menjadi Selesai. */
  onConfirm: (task: Task) => void;
  /** Kembalikan tugas "Perlu dicek" untuk diperbaiki (membuka detail tugas agar alasannya bisa ditulis). */
  onReturn: (task: Task) => void;
  /** Buka detail tugas. */
  onOpen: (task: Task) => void;
  onViewAll: () => void;
}

const MAX_ITEMS = 5;

type Column = { key: string; title: string; icon: LucideIcon; tone: string; items: Task[]; empty: string; reviewActions?: boolean };

/** Kartu ringkasan: tugas yang menunggu konfirmasi & yang terlambat, langsung bisa ditindaklanjuti. */
export default function TaskAttentionCard({ tasks, isAdmin, currentUserId, onConfirm, onReturn, onOpen, onViewAll }: TaskAttentionCardProps) {
  const columns = useMemo<Column[]>(() => {
    const isMine = (t: Task) => t.assignee_id === currentUserId;
    const isGivenByMe = (t: Task) => t.created_by_id === currentUserId || (isAdmin && t.created_by_id == null);

    // Menunggu konfirmasi saya sebagai pemberi tugas
    const review = sortTasks(tasks.filter((t) => taskStatus(t) === "review" && isGivenByMe(t)));
    // Terlambat: yang saya berikan (admin) atau yang ditugaskan ke saya
    const overdue = sortTasks(tasks.filter((t) => isTaskOverdue(t) && (isMine(t) || isGivenByMe(t))));

    const reviewCol: Column = { key: "review", title: "Perlu dicek", icon: ClipboardCheck, tone: "text-amber-600 bg-amber-50", items: review, empty: "Tidak ada tugas yang menunggu konfirmasimu.", reviewActions: true };
    const overdueCol: Column = { key: "overdue", title: "Terlambat", icon: AlertTriangle, tone: "text-red-600 bg-red-50", items: overdue, empty: "Tidak ada tugas yang melewati tenggat." };

    if (isAdmin) return [reviewCol, overdueCol];

    const mine = sortTasks(tasks.filter((t) => isMine(t) && taskStatus(t) !== "done" && !isTaskOverdue(t)));
    const mineCol: Column = { key: "mine", title: "Tugas saya", icon: ListChecks, tone: "text-primary bg-primary/[0.07]", items: mine, empty: "Belum ada tugas aktif untukmu." };
    // Anggota yang juga memberi tugas tetap melihat antrean konfirmasinya
    return review.length > 0 ? [mineCol, reviewCol, overdueCol] : [mineCol, overdueCol];
  }, [tasks, isAdmin, currentUserId]);

  const total = columns.reduce((sum, c) => sum + c.items.length, 0);

  return (
    <section className="rounded-2xl border border-slate-200/70 bg-surface p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold text-slate-900">{isAdmin ? "Tugas perlu perhatian" : "Tugasmu"}</h3>
          <p className="mt-0.5 text-sm text-slate-500">{total === 0 ? "Semua tugas terkendali." : isAdmin ? "Konfirmasi hasil kerja tim dan pantau yang terlambat" : "Yang sedang kamu kerjakan dan yang perlu dikejar"}</p>
        </div>
        <button onClick={onViewAll} className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-primary transition hover:bg-primary/5">
          Lihat semua <ArrowRight size={13} />
        </button>
      </div>

      <div className={cn("grid gap-4", columns.length === 3 ? "lg:grid-cols-3" : "md:grid-cols-2")}>
        {columns.map((col) => (
          <div key={col.key} className="min-w-0 rounded-xl border border-slate-100 bg-slate-50/40 p-3">
            <div className="mb-2 flex items-center gap-2 px-1">
              <span className={cn("flex h-6 w-6 items-center justify-center rounded-md", col.tone)}>
                <col.icon size={13} />
              </span>
              <p className="text-sm font-semibold text-slate-800">{col.title}</p>
              <span className={cn("ml-auto rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums", col.items.length > 0 ? col.tone : "bg-slate-100 text-slate-400")}>{col.items.length}</span>
            </div>

            {col.items.length === 0 ? (
              <p className="px-1 py-4 text-center text-xs text-slate-400">{col.empty}</p>
            ) : (
              <ul className="space-y-1">
                {col.items.slice(0, MAX_ITEMS).map((task) => (
                  <TaskLine key={task.id} task={task} currentUserId={currentUserId} reviewActions={col.reviewActions} onConfirm={onConfirm} onReturn={onReturn} onOpen={onOpen} />
                ))}
                {col.items.length > MAX_ITEMS && (
                  <li>
                    <button onClick={onViewAll} className="w-full rounded-lg px-2 py-1.5 text-left text-xs font-medium text-slate-500 transition hover:bg-surface hover:text-primary">
                      +{col.items.length - MAX_ITEMS} tugas lainnya
                    </button>
                  </li>
                )}
              </ul>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function TaskLine({ task, currentUserId, reviewActions, onConfirm, onReturn, onOpen }: { task: Task; currentUserId: number | null; reviewActions?: boolean } & Pick<TaskAttentionCardProps, "onConfirm" | "onReturn" | "onOpen">) {
  const overdue = isTaskOverdue(task);
  const dueToday = isTaskDueToday(task);
  const status = TASK_STATUS_BY_ID[taskStatus(task)];
  const who = task.assignee ? (task.assignee_id === currentUserId ? "Kamu" : task.assignee.name) : "Belum ditugaskan";

  return (
    <li className="group flex items-center gap-2 rounded-lg px-1 py-1.5 transition hover:bg-surface">
      <button onClick={() => onOpen(task)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
        <Avatar name={task.assignee?.name ?? "?"} size="xs" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-slate-800 group-hover:text-primary">{task.title}</span>
          <span className="block truncate text-xs text-slate-500">
            {who} · {task.project?.title ?? "Proyek"}
            {task.due_date && (
              <span className={cn(overdue ? "font-semibold text-red-600" : dueToday ? "font-semibold text-amber-600" : "")}>
                {" "}
                · {overdue ? "lewat " : dueToday ? "hari ini " : ""}
                {formatDate(task.due_date, { day: "numeric", month: "short" })}
              </span>
            )}
            {!reviewActions && !overdue && <span> · {status.short}</span>}
          </span>
        </span>
      </button>
      {reviewActions && (
        <div className="flex shrink-0 gap-1">
          <button
            onClick={() => onReturn(task)}
            title="Kembalikan untuk diperbaiki"
            aria-label={`Kembalikan ${task.title} untuk diperbaiki`}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-surface text-slate-500 transition hover:border-slate-300 hover:text-slate-700"
          >
            <RotateCcw size={13} />
          </button>
          <button
            onClick={() => onConfirm(task)}
            title="Konfirmasi selesai"
            aria-label={`Konfirmasi ${task.title} selesai`}
            className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-600 px-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
          >
            <Check size={13} strokeWidth={2.5} /> Selesai
          </button>
        </div>
      )}
    </li>
  );
}
