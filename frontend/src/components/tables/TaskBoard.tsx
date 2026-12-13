import { useMemo, useState } from "react";
import { AlertTriangle, CalendarClock, ListChecks, MessageSquare, Pencil, Trash2, UserRound } from "lucide-react";
import { Avatar, EmptyState, IconButton, cn, formatDate, selectClass, table } from "@/components/ui/kit";
import Pagination from "@/components/ui/Pagination";
import ConfirmModal from "@/components/ui/ConfirmModal";
import TaskStatusSelect from "@/components/ui/TaskStatusSelect";
import { usePagination } from "@/components/ui/usePagination";
import type { Project, Task, TaskStatus, TeamMember } from "@/types";
import { TASK_STATUSES, isTaskDueToday, isTaskOverdue, sortTasks, taskPermissions, taskStatus } from "@/utils/tasks";

type Scope = "mine" | "given" | "all";
type StatusFilter = TaskStatus | "all" | "overdue";

interface TaskBoardProps {
  tasks: Task[];
  projects: Project[];
  teams: TeamMember[];
  isAdmin: boolean;
  currentUserId: number | null;
  /** Kata kunci dari kolom pencarian halaman. */
  search: string;
  onChangeStatus: (task: Task, status: TaskStatus) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onOpenProject: (projectId: number) => void;
  /** Buka detail tugas (status, komentar). */
  onOpenTask: (task: Task) => void;
}

const SCOPES: { id: Scope; label: string }[] = [
  { id: "given", label: "Yang saya berikan" },
  { id: "mine", label: "Tugas saya" },
  { id: "all", label: "Semua" },
];

/** Pantau tugas lintas proyek: siapa mengerjakan apa, statusnya, dan yang terlambat. */
export default function TaskBoard({ tasks, projects, teams, isAdmin, currentUserId, search, onChangeStatus, onEdit, onDelete, onOpenProject, onOpenTask }: TaskBoardProps) {
  // Admin/Founder biasanya memantau tugas yang ia berikan; anggota melihat tugasnya sendiri
  const [scope, setScope] = useState<Scope>(isAdmin ? "given" : "mine");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [assigneeFilter, setAssigneeFilter] = useState<number | "">("");
  const [projectFilter, setProjectFilter] = useState<number | "">("");
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);

  const projectTeams = useMemo(() => new Map(projects.map((p) => [p.id, new Set(p.team_members?.map((m) => m.id) ?? [])])), [projects]);

  // Tahap 1: cakupan + filter orang/proyek + pencarian (dasar hitungan ringkasan)
  const scoped = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (scope === "mine" && t.assignee_id !== currentUserId) return false;
      if (scope === "given" && t.created_by_id !== currentUserId) return false;
      if (assigneeFilter !== "" && t.assignee_id !== assigneeFilter) return false;
      if (projectFilter !== "" && t.project_id !== projectFilter) return false;
      if (q && !`${t.title} ${t.project?.title ?? ""} ${t.assignee?.name ?? ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tasks, scope, currentUserId, assigneeFilter, projectFilter, search]);

  const counts = useMemo(() => {
    const c: Record<StatusFilter, number> = { all: scoped.length, todo: 0, in_progress: 0, review: 0, done: 0, overdue: 0 };
    for (const t of scoped) {
      c[taskStatus(t)]++;
      if (isTaskOverdue(t)) c.overdue++;
    }
    return c;
  }, [scoped]);

  // Tahap 2: filter status
  const visible = useMemo(() => {
    const list = scoped.filter((t) => (statusFilter === "all" ? true : statusFilter === "overdue" ? isTaskOverdue(t) : taskStatus(t) === statusFilter));
    return sortTasks(list);
  }, [scoped, statusFilter]);

  const page = usePagination(visible, 15, `${scope}|${statusFilter}|${assigneeFilter}|${projectFilter}|${search}`);

  const chips: { id: StatusFilter; label: string; dot?: string; danger?: boolean }[] = [
    { id: "all", label: "Semua" },
    ...TASK_STATUSES.map((s) => ({ id: s.id as StatusFilter, label: s.short, dot: s.dot })),
    { id: "overdue", label: "Terlambat", danger: true },
  ];

  const emptyText =
    scope === "mine" ? "Belum ada tugas yang ditugaskan ke kamu." : scope === "given" ? "Kamu belum memberikan tugas. Buat tugas dari tombol di atas atau dari panel proyek." : "Belum ada tugas di proyek mana pun.";

  return (
    <>
      {/* Cakupan + filter */}
      <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
        <div role="tablist" aria-label="Cakupan tugas" className="inline-flex w-full rounded-xl bg-slate-100 p-1 sm:w-auto">
          {SCOPES.map((s) => (
            <button
              key={s.id}
              role="tab"
              aria-selected={scope === s.id}
              onClick={() => setScope(s.id)}
              className={cn("flex-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:flex-none", scope === s.id ? "bg-surface text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700")}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          {scope !== "mine" && (
            <select aria-label="Filter penanggung jawab" className={cn(selectClass(), "h-9 text-xs sm:w-44")} value={assigneeFilter} onChange={(e) => setAssigneeFilter(e.target.value ? Number(e.target.value) : "")}>
              <option value="">Semua orang</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id === currentUserId ? `${t.name} (kamu)` : t.name}
                </option>
              ))}
            </select>
          )}
          <select aria-label="Filter proyek" className={cn(selectClass(), "h-9 text-xs sm:w-48", scope === "mine" && "col-span-2")} value={projectFilter} onChange={(e) => setProjectFilter(e.target.value ? Number(e.target.value) : "")}>
            <option value="">Semua proyek</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Ringkasan status (sekaligus filter) */}
      <div className="flex gap-2 overflow-x-auto px-4 py-3 sm:px-5" role="group" aria-label="Filter status">
        {chips.map((chip) => {
          const active = statusFilter === chip.id;
          const count = counts[chip.id];
          return (
            <button
              key={chip.id}
              onClick={() => setStatusFilter(chip.id)}
              aria-pressed={active}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                active ? (chip.danger ? "border-red-500 bg-red-500 text-white" : "border-ink bg-ink text-on-ink") : chip.danger && count > 0 ? "border-red-200 bg-red-50 text-red-700 hover:border-red-300" : "border-slate-200 bg-surface text-slate-600 hover:border-slate-300",
              )}
            >
              {chip.danger ? <AlertTriangle size={12} /> : chip.dot ? <span className={cn("h-1.5 w-1.5 rounded-full", chip.dot)} /> : null}
              {chip.label}
              <span className={cn("tabular-nums", active ? "opacity-80" : "text-slate-400", !active && chip.danger && count > 0 && "text-red-600")}>{count}</span>
            </button>
          );
        })}
      </div>

      {visible.length === 0 ? (
        <EmptyState icon={ListChecks} title={statusFilter === "all" ? "Belum ada tugas" : "Tidak ada tugas dengan status ini"} description={statusFilter === "all" ? emptyText : "Coba pilih status lain atau ubah filter."} />
      ) : (
        <div className={table.wrap}>
          <table className={table.root}>
            <thead className={table.thead}>
              <tr>
                <th className={table.th}>Tugas</th>
                <th className={table.th}>Penanggung jawab</th>
                <th className={table.th}>Tenggat</th>
                <th className={table.th}>Status</th>
                <th className={cn(table.th, "text-right")}>Aksi</th>
              </tr>
            </thead>
            <tbody className={table.tbody}>
              {page.pageItems.map((task) => {
                const status = taskStatus(task);
                const perms = taskPermissions(task, { isAdmin, currentUserId, isProjectMember: currentUserId != null && !!projectTeams.get(task.project_id)?.has(currentUserId) });
                const overdue = isTaskOverdue(task);
                const dueToday = isTaskDueToday(task);
                const needsMyReview = status === "review" && perms.canConfirm;
                return (
                  <tr key={task.id} className={cn(table.tr, needsMyReview && "bg-amber-50/40")}>
                    <td className={table.td}>
                      <button onClick={() => onOpenTask(task)} className={cn("block max-w-full text-left font-medium hover:text-primary hover:underline", status === "done" ? "text-slate-400 line-through" : "text-slate-900")}>
                        {task.title}
                      </button>
                      <button onClick={() => onOpenProject(task.project_id)} className="mt-0.5 block max-w-full truncate text-left text-xs text-slate-500 hover:text-primary hover:underline">
                        {task.project?.title ?? "Proyek"}
                      </button>
                      {needsMyReview && <p className="mt-1 text-xs font-semibold text-amber-700">Menunggu konfirmasimu</p>}
                    </td>
                    <td data-label="Penanggung jawab" className={table.td}>
                      {task.assignee ? (
                        <span className="inline-flex items-center gap-2">
                          <Avatar name={task.assignee.name} size="xs" />
                          <span className={cn("truncate text-sm", task.assignee_id === currentUserId && "font-semibold text-slate-800")}>{task.assignee_id === currentUserId ? "Kamu" : task.assignee.name}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-sm text-slate-400">
                          <UserRound size={14} /> Belum ada
                        </span>
                      )}
                      {task.created_by && scope !== "given" && <p className="mt-0.5 text-xs text-slate-400">dari {task.created_by_id === currentUserId ? "kamu" : task.created_by.name}</p>}
                    </td>
                    <td data-label="Tenggat" className={table.td}>
                      {task.due_date ? (
                        <span className={cn("inline-flex items-center gap-1.5 text-sm", overdue ? "font-semibold text-red-600" : dueToday ? "font-semibold text-amber-600" : "text-slate-600")}>
                          <CalendarClock size={14} />
                          {formatDate(task.due_date, { day: "numeric", month: "short" })}
                        </span>
                      ) : (
                        <span className="text-sm text-slate-400">—</span>
                      )}
                      {(overdue || dueToday) && <p className={cn("mt-0.5 text-xs font-medium", overdue ? "text-red-500" : "text-amber-600")}>{overdue ? "Terlambat" : "Hari ini"}</p>}
                      {status === "done" && task.completed_at && <p className="mt-0.5 text-xs text-emerald-600">Selesai {formatDate(task.completed_at, { day: "numeric", month: "short" })}</p>}
                    </td>
                    <td data-label="Status" className={table.td}>
                      <TaskStatusSelect id={`board-task-${task.id}`} value={status} taskTitle={task.title} canUpdate={perms.canUpdateStatus} canConfirm={perms.canConfirm} onChange={(next) => onChangeStatus(task, next)} />
                    </td>
                    <td className={cn(table.td, table.actionsCell)}>
                      <div className={table.actions}>
                        <button
                          onClick={() => onOpenTask(task)}
                          aria-label={task.comment_count ? `Komentar (${task.comment_count})` : "Komentar"}
                          title="Detail & komentar"
                          className={cn("inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold transition hover:bg-slate-100", task.comment_count ? "text-slate-600" : "text-slate-400")}
                        >
                          <MessageSquare size={15} />
                          {task.comment_count ? <span className="tabular-nums">{task.comment_count}</span> : null}
                        </button>
                        {perms.canManage && (
                          <>
                            <IconButton icon={Pencil} label="Edit tugas" tone="primary" onClick={() => onEdit(task)} />
                            <IconButton icon={Trash2} label="Hapus tugas" tone="danger" onClick={() => setTaskToDelete(task)} />
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Pagination currentPage={page.currentPage} totalPages={page.totalPages} totalItems={page.totalItems} startIndex={page.startIndex} endIndex={page.endIndex} onPageChange={page.setPage} />

      <ConfirmModal
        isOpen={taskToDelete !== null}
        title="Hapus tugas?"
        message={taskToDelete ? `Tugas "${taskToDelete.title}" akan dihapus permanen.` : ""}
        onClose={() => setTaskToDelete(null)}
        onConfirm={() => {
          if (taskToDelete) onDelete(taskToDelete);
          setTaskToDelete(null);
        }}
      />
    </>
  );
}
