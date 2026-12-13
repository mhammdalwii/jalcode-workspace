import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import toast from "react-hot-toast";
import { Briefcase, CalendarClock, Check, ListChecks, MessageSquare, Pencil, RotateCcw, Send, Trash2, UserRound } from "lucide-react";
import { Avatar, Button, Drawer, EmptyState, IconButton, cn, formatDate, textareaClass } from "@/components/ui/kit";
import TaskStatusSelect from "@/components/ui/TaskStatusSelect";
import { fetchWithAuth } from "@/utils/fetchApi";
import { isTaskDueToday, isTaskOverdue, taskPermissions, taskStatus } from "@/utils/tasks";
import { relativeTime } from "@/utils/time";
import type { Task, TaskComment, TaskStatus } from "@/types";

const API = process.env.NEXT_PUBLIC_API_URL;

const fetcher = async (url: string) => {
  const res = await fetchWithAuth(url);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Gagal memuat komentar");
  return data;
};

interface TaskDetailDrawerProps {
  task: Task;
  onClose: () => void;
  isAdmin: boolean;
  currentUserId: number | null;
  isProjectMember: boolean;
  /** Buka langsung form "kembalikan dengan alasan". */
  startReturn?: boolean;
  onChangeStatus: (task: Task, status: TaskStatus, note?: string) => Promise<void> | void;
  onEdit: (task: Task) => void;
  onOpenProject: (projectId: number) => void;
  /** Dipanggil setelah komentar ditambah/dihapus (untuk menyegarkan jumlah komentar). */
  onCommentsChanged: () => void;
}

/** Detail satu tugas beserta percakapannya. */
export default function TaskDetailDrawer({ task, onClose, isAdmin, currentUserId, isProjectMember, startReturn, onChangeStatus, onEdit, onOpenProject, onCommentsChanged }: TaskDetailDrawerProps) {
  const status = taskStatus(task);
  const perms = taskPermissions(task, { isAdmin, currentUserId, isProjectMember });
  const overdue = isTaskOverdue(task);
  const dueToday = isTaskDueToday(task);

  const commentsKey = `${API}/api/tasks/${task.id}/comments`;
  const { data, error, isLoading, mutate } = useSWR<{ data: TaskComment[] }>(commentsKey, fetcher, { revalidateOnFocus: true });
  const comments = data?.data ?? [];

  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [returnMode, setReturnMode] = useState(!!startReturn && status === "review" && perms.canConfirm);
  const [returnNote, setReturnNote] = useState("");
  const [busy, setBusy] = useState(false);
  const listEndRef = useRef<HTMLDivElement>(null);

  // Gulir ke komentar terbaru saat daftar berubah
  useEffect(() => {
    listEndRef.current?.scrollIntoView({ block: "end" });
  }, [comments.length]);

  const sendComment = async () => {
    const text = body.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      const res = await fetchWithAuth(commentsKey, { method: "POST", body: JSON.stringify({ body: text }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Gagal mengirim komentar");
      setBody("");
      await mutate((cur) => ({ data: [...(cur?.data ?? []), json.data] }), { revalidate: false });
      onCommentsChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengirim komentar");
    } finally {
      setSending(false);
    }
  };

  const deleteComment = async (comment: TaskComment) => {
    await mutate((cur) => ({ data: (cur?.data ?? []).filter((c) => c.id !== comment.id) }), { revalidate: false });
    try {
      const res = await fetchWithAuth(`${commentsKey}/${comment.id}`, { method: "DELETE" });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || "Gagal menghapus komentar");
      }
      onCommentsChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus komentar");
    } finally {
      void mutate();
    }
  };

  const runStatus = async (next: TaskStatus, note?: string) => {
    setBusy(true);
    try {
      await onChangeStatus(task, next, note);
      if (note) void mutate();
      setReturnMode(false);
      setReturnNote("");
    } finally {
      setBusy(false);
    }
  };

  const footer =
    status === "review" && perms.canConfirm ? (
      returnMode ? (
        <div className="w-full space-y-2">
          <label htmlFor="return-note" className="text-xs font-semibold text-slate-600">
            Apa yang perlu diperbaiki? <span className="font-normal text-slate-400">(opsional, dikirim sebagai komentar)</span>
          </label>
          <textarea id="return-note" autoFocus value={returnNote} onChange={(e) => setReturnNote(e.target.value)} maxLength={2000} rows={3} className={textareaClass()} placeholder="Mis. ukuran logo belum sesuai brief" />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setReturnMode(false)} disabled={busy}>
              Batal
            </Button>
            <Button variant="dark" size="sm" icon={RotateCcw} loading={busy} onClick={() => runStatus("in_progress", returnNote.trim() || undefined)}>
              Kembalikan
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs font-semibold text-amber-700">Menunggu konfirmasimu</p>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" icon={RotateCcw} onClick={() => setReturnMode(true)} disabled={busy} className="flex-1 sm:flex-none">
              Kembalikan
            </Button>
            <Button variant="success" size="sm" icon={Check} loading={busy} onClick={() => runStatus("done")} className="flex-1 sm:flex-none">
              Terima, selesai
            </Button>
          </div>
        </div>
      )
    ) : undefined;

  return (
    <Drawer
      isOpen
      onClose={onClose}
      width="md"
      icon={ListChecks}
      title={task.title}
      description={
        <button onClick={() => onOpenProject(task.project_id)} className="inline-flex max-w-full items-center gap-1 truncate hover:text-primary hover:underline">
          <Briefcase size={12} className="shrink-0" /> {task.project?.title ?? "Buka proyek"}
        </button>
      }
      headerActions={perms.canManage ? <IconButton icon={Pencil} label="Edit tugas" tone="primary" onClick={() => onEdit(task)} /> : undefined}
      footer={footer}
      bodyClassName="flex flex-col p-0"
    >
      {/* Ringkasan tugas */}
      <div className="space-y-4 border-b border-slate-100 px-5 py-4">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <div>
            <dt className="mb-1 text-xs font-medium text-slate-400">Status</dt>
            <dd>
              <TaskStatusSelect id={`drawer-task-${task.id}`} value={status} taskTitle={task.title} canUpdate={perms.canUpdateStatus && !busy} canConfirm={perms.canConfirm} onChange={(next) => runStatus(next)} />
            </dd>
          </div>
          <div>
            <dt className="mb-1 text-xs font-medium text-slate-400">Tenggat</dt>
            <dd className={cn("inline-flex items-center gap-1.5", overdue ? "font-semibold text-red-600" : dueToday ? "font-semibold text-amber-600" : "text-slate-700")}>
              <CalendarClock size={14} />
              {task.due_date ? formatDate(task.due_date, { day: "numeric", month: "short", year: "numeric" }) : "Tanpa tenggat"}
              {overdue && <span className="text-xs font-medium">· terlambat</span>}
              {dueToday && <span className="text-xs font-medium">· hari ini</span>}
            </dd>
          </div>
          <div>
            <dt className="mb-1 text-xs font-medium text-slate-400">Penanggung jawab</dt>
            <dd className="flex items-center gap-2 text-slate-700">
              {task.assignee ? (
                <>
                  <Avatar name={task.assignee.name} size="xs" /> <span className="truncate">{task.assignee_id === currentUserId ? "Kamu" : task.assignee.name}</span>
                </>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-slate-400">
                  <UserRound size={14} /> Belum ada
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="mb-1 text-xs font-medium text-slate-400">Pemberi tugas</dt>
            <dd className="truncate text-slate-700">{task.created_by ? (task.created_by_id === currentUserId ? "Kamu" : task.created_by.name) : "—"}</dd>
          </div>
        </dl>
        {task.description && <p className="whitespace-pre-line rounded-xl bg-slate-50 px-3.5 py-3 text-sm leading-relaxed text-slate-700">{task.description}</p>}
        {status === "done" && task.completed_at && <p className="text-xs font-medium text-emerald-600">Selesai {formatDate(task.completed_at, { day: "numeric", month: "long", year: "numeric" })}</p>}
      </div>

      {/* Percakapan */}
      <div className="flex min-h-0 flex-1 flex-col">
        <h3 className="flex items-center gap-2 px-5 pb-2 pt-4 text-sm font-semibold text-slate-900">
          <MessageSquare size={15} className="text-slate-400" /> Komentar {comments.length > 0 && <span className="font-normal text-slate-400">{comments.length}</span>}
        </h3>

        <div className="flex-1 space-y-4 px-5 pb-4" aria-live="polite">
          {isLoading ? (
            <p className="py-6 text-center text-sm text-slate-400">Memuat komentar…</p>
          ) : error ? (
            <p className="py-6 text-center text-sm text-red-500">{error.message}</p>
          ) : comments.length === 0 ? (
            <EmptyState icon={MessageSquare} title="Belum ada komentar" description="Tanyakan detail, laporkan progres, atau beri masukan di sini." className="py-8" />
          ) : (
            comments.map((c) => {
              const mine = c.author_id != null && c.author_id === currentUserId;
              const name = c.author?.name ?? "Anggota dihapus";
              return (
                <div key={c.id} className="group flex gap-3">
                  <Avatar name={name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="truncate text-sm font-semibold text-slate-900">{mine ? "Kamu" : name}</span>
                      <time dateTime={c.created_at} title={formatDate(c.created_at, { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })} className="shrink-0 text-xs text-slate-400">
                        {relativeTime(c.created_at)}
                      </time>
                      {(mine || isAdmin) && (
                        <button onClick={() => deleteComment(c)} aria-label="Hapus komentar" className="ml-auto rounded p-1 text-slate-300 opacity-100 transition hover:bg-red-50 hover:text-red-600 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100">
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                    <p className="mt-0.5 whitespace-pre-line break-words text-sm leading-relaxed text-slate-700">{c.body}</p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={listEndRef} />
        </div>

        {perms.canUpdateStatus ? (
          <form
            className="sticky bottom-0 border-t border-slate-100 bg-surface px-5 py-3"
            onSubmit={(e) => {
              e.preventDefault();
              void sendComment();
            }}
          >
            <div className="flex items-end gap-2">
              <textarea
                aria-label="Tulis komentar"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    void sendComment();
                  }
                }}
                maxLength={2000}
                rows={2}
                placeholder="Tulis komentar…"
                className={cn(textareaClass(), "min-h-0 flex-1 resize-none")}
              />
              <Button type="submit" icon={Send} loading={sending} disabled={!body.trim()} aria-label="Kirim komentar" className="h-10 shrink-0">
                <span className="hidden sm:inline">Kirim</span>
              </Button>
            </div>
            <p className="mt-1 hidden text-[11px] text-slate-400 sm:block">Ctrl + Enter untuk mengirim</p>
          </form>
        ) : (
          <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">Hanya tim proyek dan Admin yang dapat berkomentar.</p>
        )}
      </div>
    </Drawer>
  );
}
