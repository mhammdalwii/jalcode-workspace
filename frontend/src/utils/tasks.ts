import type { BadgeTone } from "@/components/ui/kit";
import type { Task, TaskStatus } from "@/types";

export const TASK_STATUSES: { id: TaskStatus; label: string; short: string; tone: BadgeTone; dot: string }[] = [
  { id: "todo", label: "Belum dikerjakan", short: "Belum", tone: "gray", dot: "bg-slate-400" },
  { id: "in_progress", label: "Dikerjakan", short: "Dikerjakan", tone: "blue", dot: "bg-blue-500" },
  { id: "review", label: "Perlu dicek", short: "Perlu dicek", tone: "yellow", dot: "bg-amber-500" },
  { id: "done", label: "Selesai", short: "Selesai", tone: "green", dot: "bg-emerald-500" },
];

export const TASK_STATUS_BY_ID = Object.fromEntries(TASK_STATUSES.map((s) => [s.id, s])) as Record<TaskStatus, (typeof TASK_STATUSES)[number]>;

/** Data lama mungkin belum punya status: turunkan dari is_done. */
export const taskStatus = (task: Pick<Task, "status" | "is_done">): TaskStatus => task.status || (task.is_done ? "done" : "todo");

/** Tanggal lokal hari ini dalam format YYYY-MM-DD. */
export const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Bagian tanggal dari tenggat (backend menyimpan tanggal tanpa jam). */
export const dueKey = (due?: string | null) => (due ? due.slice(0, 10) : null);

export const isTaskOverdue = (task: Task) => {
  const due = dueKey(task.due_date);
  return !!due && taskStatus(task) !== "done" && due < todayKey();
};

export const isTaskDueToday = (task: Task) => dueKey(task.due_date) === todayKey() && taskStatus(task) !== "done";

/**
 * Izin tugas (cermin backend controllers/task_controller.go):
 * - manage (edit/hapus, konfirmasi Selesai): Admin, pemberi tugas, atau tim proyek untuk tugas lama tanpa pemberi
 * - updateStatus: manage, penanggung jawab, atau anggota tim proyek
 */
export function taskPermissions(task: Task, opts: { isAdmin: boolean; currentUserId: number | null; isProjectMember: boolean }) {
  const { isAdmin, currentUserId, isProjectMember } = opts;
  const isCreator = currentUserId != null && task.created_by_id === currentUserId;
  const canManage = isAdmin || isCreator || (task.created_by_id == null && isProjectMember);
  const isAssignee = currentUserId != null && task.assignee_id === currentUserId;
  return {
    canManage,
    canConfirm: canManage,
    canUpdateStatus: canManage || isAssignee || isProjectMember,
  };
}

/** Urutan tampilan: terlambat dulu, lalu tenggat terdekat, lalu yang tanpa tenggat; Selesai paling bawah. */
export function sortTasks(tasks: Task[]) {
  const rank = (t: Task) => (taskStatus(t) === "done" ? 2 : isTaskOverdue(t) ? 0 : 1);
  return [...tasks].sort((a, b) => {
    const r = rank(a) - rank(b);
    if (r !== 0) return r;
    const da = dueKey(a.due_date) ?? "9999";
    const db = dueKey(b.due_date) ?? "9999";
    if (da !== db) return da < db ? -1 : 1;
    return (b.created_at ?? "").localeCompare(a.created_at ?? "");
  });
}

/** Kunci SWR daftar tugas lintas proyek (dipakai bersama menu Tugas, badge, dan panel proyek). */
export const tasksKey = () => `${process.env.NEXT_PUBLIC_API_URL}/api/tasks/`;
