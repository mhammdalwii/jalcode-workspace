import { useState } from "react";
import { contentPermissions } from "@/utils/contentAccess";
import { Pencil, Trash2, Calendar, MessageSquare, Globe, AtSign, Check, X, XCircle, AlertTriangle, StickyNote, Hourglass } from "lucide-react";
import { ContentPlan } from "@/types";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { AvatarStack, Badge, Button, Field, IconButton, Modal, cn, formatDate, textareaClass, type BadgeTone } from "@/components/ui/kit";

interface ContentKanbanProps {
  contents: ContentPlan[];
  onEdit: (content: ContentPlan) => void;
  onDelete: (id: number) => void;
  onStatusChange: (id: number, newStatus: string, reason?: string) => void;
  isAdmin: boolean;
  currentUserId?: number | null;
  isFounder: boolean;
}

const COLUMNS = [
  { id: "Ide", title: "Ideation", dot: "bg-violet-500" },
  { id: "Drafting", title: "Drafting", dot: "bg-amber-500" },
  { id: "Review", title: "Review", dot: "bg-blue-500" },
  { id: "Terjadwal", title: "Terjadwal", dot: "bg-indigo-500" },
  { id: "Publish", title: "Published", dot: "bg-emerald-500" },
  { id: "Ditolak", title: "Ditolak", dot: "bg-red-500" },
];

export default function ContentKanban({ contents, onEdit, onDelete, onStatusChange, isAdmin, isFounder, currentUserId = null }: ContentKanbanProps) {
  const [deleteModalId, setDeleteModalId] = useState<number | null>(null);
  const [rejectModalId, setRejectModalId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const getPlatformStyle = (platform: string): { icon: React.ReactNode; tone: BadgeTone } => {
    switch (platform.toLowerCase()) {
      case "instagram":
        return { icon: <AtSign size={11} />, tone: "pink" };
      case "blog seo":
        return { icon: <Globe size={11} />, tone: "green" };
      default:
        return { icon: <MessageSquare size={11} />, tone: "blue" };
    }
  };

  const submitReject = () => {
    if (rejectModalId !== null && rejectReason.trim() !== "") {
      onStatusChange(rejectModalId, "Ditolak", rejectReason);
      setRejectModalId(null);
    }
  };

  return (
    <>
      {/* Petunjuk khusus HP */}
      <p className="px-4 pt-4 text-xs text-slate-500 sm:hidden">Geser ke samping untuk melihat kolom lain. Ubah status lewat pilihan di setiap kartu.</p>
      <div className="flex snap-x snap-mandatory scroll-px-4 items-start gap-3 overflow-x-auto p-4 sm:snap-none sm:gap-4">
        {COLUMNS.map((col) => {
          const columnContents = contents.filter((c) => c.status === col.id);

          return (
            <section key={col.id} aria-label={`Kolom ${col.title}`} className="flex w-[85%] min-w-[260px] shrink-0 snap-start flex-col rounded-2xl border border-slate-200/70 bg-slate-50/70 sm:w-75 sm:min-w-75">
              <header className="flex items-center gap-2 px-4 pb-2 pt-3.5">
                <span className={cn("h-2 w-2 rounded-full", col.dot)} />
                <h3 className="text-sm font-semibold text-slate-800">{col.title}</h3>
                <span className="ml-auto rounded-full bg-surface px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-500 ring-1 ring-inset ring-slate-200/70">{columnContents.length}</span>
              </header>

              <div className="flex min-h-37.5 flex-col gap-2.5 p-2.5 pt-1.5">
                {columnContents.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-400">Belum ada konten</div>
                ) : (
                  columnContents.map((content) => {
                    const isWaitingApproval = content.status === "Ide" && !isFounder;
                    const isRejected = content.status === "Ditolak";
                    const { canEdit, canDelete } = contentPermissions(content, isAdmin, currentUserId);

                    // 🚀 PERBAIKAN: Pastikan platform adalah Array
                    const platforms = Array.isArray(content.platform) ? content.platform : [content.platform];
                    const pics = content.pics ?? [];

                    return (
                      <article
                        key={content.id}
                        className={cn("group rounded-xl border bg-surface p-3.5 transition hover:shadow-md hover:shadow-slate-200/60", isRejected ? "border-red-200" : "border-slate-200/70 hover:border-slate-300")}
                      >
                        <div className="mb-2 flex items-start justify-between gap-2">
                          {/* 🚀 PERBAIKAN: Mapping Platform Array */}
                          <div className="flex flex-wrap gap-1">
                            {platforms.map((plat, idx) => {
                              const platformStyle = getPlatformStyle(plat);
                              return (
                                <Badge key={idx} tone={platformStyle.tone}>
                                  {platformStyle.icon} {plat}
                                </Badge>
                              );
                            })}
                          </div>

                          {(canEdit || canDelete) && (
                            <div className="-mr-1.5 -mt-1 flex shrink-0 transition-opacity focus-within:opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                              {canEdit && <IconButton icon={Pencil} label="Edit konten" tone="primary" size={14} onClick={() => onEdit(content)} />}
                              {canDelete && <IconButton icon={Trash2} label="Hapus konten" tone="danger" size={14} onClick={() => setDeleteModalId(content.id)} />}
                            </div>
                          )}
                        </div>

                        <h4 className="mb-2 text-sm font-semibold leading-snug text-slate-900">{content.title}</h4>

                        {content.notes && (
                          <div className={cn("mb-3 rounded-lg border p-2.5 text-xs", isRejected ? "border-red-100 bg-red-50/70 text-red-700" : "border-slate-200/70 bg-slate-50/70 text-slate-600")}>
                            <div className={cn("mb-1 flex items-center gap-1 text-[11px] font-semibold", isRejected ? "text-red-600" : "text-slate-400")}>
                              {isRejected ? <AlertTriangle size={12} /> : <StickyNote size={12} />}
                              {isRejected ? "Catatan penolakan" : "Catatan"}
                            </div>
                            <p className="line-clamp-4 whitespace-pre-line leading-relaxed" title={content.notes}>
                              {content.notes}
                            </p>
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                          <div className="flex min-w-0 items-center gap-2">
                            {pics.length > 0 ? (
                              <>
                                <AvatarStack names={pics.map((p) => p.name)} max={3} />
                                <span className="truncate text-xs text-slate-500" title={pics.map((p) => p.name).join(", ")}>
                                  {pics.map((p) => p.name.split(" ")[0]).join(", ")}
                                </span>
                              </>
                            ) : (
                              <span className="text-xs text-slate-400">Belum ada PIC</span>
                            )}
                          </div>

                          {content.publish_date && content.publish_date !== "0001-01-01T00:00:00Z" && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-slate-600">
                              <Calendar size={12} className="text-slate-400" />
                              {formatDate(content.publish_date, { day: "numeric", month: "short" })}
                            </span>
                          )}
                        </div>

                        <div className="mt-3 border-t border-slate-100 pt-3">
                          {isWaitingApproval ? (
                            <div className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-50 px-2 py-1.5 text-xs font-medium text-amber-700 ring-1 ring-inset ring-amber-200/60">
                              <Hourglass size={12} /> Menunggu Founder
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <select
                                value={content.status}
                                onChange={(e) => onStatusChange(content.id, e.target.value)}
                                aria-label="Pindahkan status konten"
                                className={cn(
                                  "h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-surface pl-2.5 pr-7 text-xs font-medium text-slate-700 outline-none transition hover:border-slate-300 focus:border-primary/50 focus:ring-4 focus:ring-primary/10 disabled:bg-slate-50",
                                  !isAdmin ? "cursor-not-allowed opacity-70" : "cursor-pointer",
                                )}
                                disabled={!isAdmin}
                              >
                                {COLUMNS.map((c) => (
                                  <option key={c.id} value={c.id} disabled={c.id === "Ide" && content.status !== "Ide"}>
                                    Pindah ke: {c.title}
                                  </option>
                                ))}
                              </select>

                              {isFounder && content.status === "Ide" && (
                                <div className="flex shrink-0 gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRejectReason("");
                                      setRejectModalId(content.id);
                                    }}
                                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-surface text-red-600 transition hover:bg-red-50"
                                    title="Tolak ide ini"
                                    aria-label="Tolak ide ini"
                                  >
                                    <X size={15} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onStatusChange(content.id, "Drafting")}
                                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white transition hover:bg-emerald-500"
                                    title="Setujui ide ini"
                                    aria-label="Setujui ide ini"
                                  >
                                    <Check size={15} />
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>

      <Modal
        isOpen={rejectModalId !== null}
        onClose={() => setRejectModalId(null)}
        icon={XCircle}
        title="Tolak ide konten"
        description="Berikan alasan mengapa ide konten ini ditolak agar tim dapat mengerti dan memperbaikinya."
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejectModalId(null)}>
              Batal
            </Button>
            <Button variant="danger" onClick={submitReject} disabled={rejectReason.trim() === ""}>
              Tolak ide ini
            </Button>
          </>
        }
      >
        <Field label="Alasan penolakan" htmlFor="content-kanban-reject-reason" required>
          <textarea
            id="content-kanban-reject-reason"
            autoFocus
            rows={4}
            className={cn(textareaClass(), "resize-none")}
            placeholder="Contoh: Kurang relevan..."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
        </Field>
      </Modal>

      <ConfirmModal
        isOpen={deleteModalId !== null}
        title="Hapus Rencana Konten?"
        message="Apakah kamu yakin ingin menghapus rencana konten ini secara permanen?"
        onClose={() => setDeleteModalId(null)}
        onConfirm={() => {
          if (deleteModalId !== null) {
            onDelete(deleteModalId);
            setDeleteModalId(null);
          }
        }}
      />
    </>
  );
}
