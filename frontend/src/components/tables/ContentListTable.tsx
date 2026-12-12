import { useState, useEffect } from "react";
import { contentPermissions } from "@/utils/contentAccess";
import { Pencil, Trash2, CalendarRange, MessageSquare, Globe, AtSign, Check, X, XCircle, AlertTriangle, StickyNote, ExternalLink, Tag, Hourglass } from "lucide-react";
import { ContentPlan } from "@/types";
import ConfirmModal from "@/components/ui/ConfirmModal";
import Pagination from "@/components/ui/Pagination"; // 🚀 IMPOR KOMPONEN PAGINATION BARU
import { AvatarStack, Badge, Button, EmptyState, Field, IconButton, Modal, cn, formatDate, statusTone, table, textareaClass, type BadgeTone } from "@/components/ui/kit";

interface ContentListTableProps {
  contents: ContentPlan[];
  onEdit: (content: ContentPlan) => void;
  onDelete: (id: number) => void;
  onStatusChange: (id: number, newStatus: string, reason?: string) => void;
  isAdmin: boolean;
  currentUserId?: number | null;
  isFounder: boolean;
}

const STATUS_OPTIONS = [
  { id: "Ide", label: "Ideation" },
  { id: "Drafting", label: "Drafting" },
  { id: "Review", label: "Review" },
  { id: "Terjadwal", label: "Terjadwal" },
  { id: "Publish", label: "Published" },
  { id: "Ditolak", label: "Ditolak" },
];

const SHORT_DATE: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };

export default function ContentListTable({ contents, onEdit, onDelete, onStatusChange, isAdmin, isFounder, currentUserId = null }: ContentListTableProps) {
  const [deleteModalId, setDeleteModalId] = useState<number | null>(null);
  const [rejectModalId, setRejectModalId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  // 🚀 STATE PAGINATION
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 5;

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCurrentPage(1);
  }, [contents.length]);

  const totalPages = Math.ceil(contents.length / ITEMS_PER_PAGE);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const endIndex = startIndex + ITEMS_PER_PAGE;
  const currentContents = contents.slice(startIndex, endIndex);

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

  const getStatusBadge = (status: string) => {
    const found = STATUS_OPTIONS.find((s) => s.id === status);
    return (
      <Badge tone={statusTone(status)} dot>
        {found ? found.label : status}
      </Badge>
    );
  };

  const getPriorityBadge = (priority?: string) => {
    switch (priority?.toLowerCase()) {
      case "tinggi":
        return (
          <Badge tone="red" dot className="shrink-0">
            Tinggi
          </Badge>
        );
      case "sedang":
        return (
          <Badge tone="yellow" dot className="shrink-0">
            Sedang
          </Badge>
        );
      case "rendah":
        return (
          <Badge tone="green" dot className="shrink-0">
            Rendah
          </Badge>
        );
      default:
        return null;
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
      <div className={table.wrap}>
        <table className={table.root}>
          <thead className={table.thead}>
            <tr>
              <th className={cn(table.th, "w-[28%]")}>Judul & Aset Konten</th>
              <th className={cn(table.th, "w-44")}>Platform & Pilar</th>
              <th className={cn(table.th, "w-40")}>Status</th>
              <th className={cn(table.th, "w-40")}>Timeline</th>
              <th className={table.th}>PIC Tim</th>
              <th className={cn(table.th, "text-right")}>Aksi</th>
            </tr>
          </thead>
          <tbody className={table.tbody}>
            {contents.length === 0 ? (
              <tr>
                <td colSpan={6}>
                  <EmptyState icon={CalendarRange} title="Belum ada rencana konten" description="Ide dan rencana konten yang dibuat atau cocok dengan filter akan tampil di sini." />
                </td>
              </tr>
            ) : (
              // 🚀 GUNAKAN currentContents DARI SLICE
              currentContents.map((content) => {
                const isWaitingApproval = content.status === "Ide" && !isFounder;
                const isRejected = content.status === "Ditolak";
                const { canEdit, canDelete } = contentPermissions(content, isAdmin, currentUserId);
                const platforms = Array.isArray(content.platform) ? content.platform : [content.platform];
                const pics = content.pics ?? [];

                return (
                  <tr key={content.id} className={table.tr}>
                    <td className={cn(table.td, "align-top")}>
                      <div className="flex items-start gap-2">
                        <p className="font-semibold leading-snug text-slate-900">{content.title}</p>
                        {getPriorityBadge(content.priority)}
                      </div>

                      {content.asset_url && (
                        <a
                          href={content.asset_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1.5 inline-flex w-max items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                          title="Buka file aset/draft konten"
                        >
                          <ExternalLink size={12} /> Buka aset konten
                        </a>
                      )}

                      {content.notes && (
                        <div className={cn("mt-2 rounded-lg border p-2.5 text-xs leading-relaxed", isRejected ? "border-red-100 bg-red-50/70 text-red-700" : "border-slate-200/70 bg-slate-50/70 text-slate-600")}>
                          <div className={cn("mb-1 flex items-center gap-1 text-[11px] font-semibold", isRejected ? "text-red-600" : "text-slate-400")}>
                            {isRejected ? <AlertTriangle size={12} /> : <StickyNote size={12} />}
                            {isRejected ? "Catatan penolakan" : "Catatan"}
                          </div>
                          <div className="max-h-24 overflow-y-auto whitespace-pre-line pr-1">{content.notes}</div>
                        </div>
                      )}
                    </td>

                    <td data-label="Platform & pilar" className={cn(table.td, "align-top")}>
                      <div className="flex flex-col items-start gap-2">
                        <div className="flex flex-wrap items-start gap-1">
                          {platforms.map((plat, idx) => {
                            const pStyle = getPlatformStyle(plat);
                            return (
                              <Badge key={idx} tone={pStyle.tone}>
                                {pStyle.icon} {plat}
                              </Badge>
                            );
                          })}
                        </div>
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                          <Tag size={12} className="text-slate-400" /> {content.pillar || "Umum"}
                        </span>
                      </div>
                    </td>

                    <td data-label="Status" className={cn(table.td, "align-top")}>
                      <div className="flex flex-col items-start gap-2">
                        {isWaitingApproval ? (
                          <Badge tone="yellow">
                            <Hourglass size={11} /> Menunggu Founder
                          </Badge>
                        ) : isAdmin ? (
                          <select
                            value={content.status}
                            onChange={(e) => onStatusChange(content.id, e.target.value)}
                            aria-label="Ubah status konten"
                            className="h-8 cursor-pointer rounded-lg border border-slate-200 bg-surface pl-2.5 pr-7 text-xs font-medium text-slate-700 outline-none transition hover:border-slate-300 focus:border-primary/50 focus:ring-4 focus:ring-primary/10"
                          >
                            {STATUS_OPTIONS.map((opt) => (
                              <option key={opt.id} value={opt.id} disabled={opt.id === "Ide" && content.status !== "Ide"}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          getStatusBadge(content.status)
                        )}

                        {isFounder && content.status === "Ide" && (
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setRejectReason("");
                                setRejectModalId(content.id);
                              }}
                              className="inline-flex h-7 items-center gap-1 rounded-lg border border-red-200 bg-surface px-2 text-xs font-medium text-red-600 transition hover:bg-red-50"
                              title="Tolak ide"
                            >
                              <X size={13} /> Tolak
                            </button>
                            <button
                              type="button"
                              onClick={() => onStatusChange(content.id, "Drafting")}
                              className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-600 px-2 text-xs font-medium text-white transition hover:bg-emerald-500"
                              title="Setujui ide"
                            >
                              <Check size={13} /> Setujui
                            </button>
                          </div>
                        )}
                      </div>
                    </td>

                    <td data-label="Timeline" className={cn(table.td, "align-top")}>
                      {content.start_date || content.publish_date ? (
                        <dl className="space-y-1 text-xs">
                          {content.start_date && (
                            <div className="flex items-center gap-2">
                              <dt className="w-14 text-slate-400">Mulai</dt>
                              <dd className="font-medium tabular-nums text-slate-700">{formatDate(content.start_date, SHORT_DATE)}</dd>
                            </div>
                          )}
                          {content.publish_date && (
                            <div className="flex items-center gap-2">
                              <dt className="w-14 text-slate-400">Deadline</dt>
                              <dd className="font-semibold tabular-nums text-emerald-700">{formatDate(content.publish_date, SHORT_DATE)}</dd>
                            </div>
                          )}
                        </dl>
                      ) : (
                        <span className="text-xs italic text-slate-400">Belum dijadwalkan</span>
                      )}
                    </td>

                    <td data-label="PIC" className={cn(table.td, "align-top", table.wide)}>
                      {pics.length > 0 ? (
                        <div className="flex flex-col gap-1.5">
                          <AvatarStack names={pics.map((p) => p.name)} max={4} />
                          <span className="text-xs text-slate-500">{pics.map((p) => p.name.split(" ")[0]).join(", ")}</span>
                        </div>
                      ) : (
                        <span className="text-sm text-slate-400">—</span>
                      )}
                    </td>

                    <td className={cn(table.td, "align-top", table.actionsCell, !canEdit && !canDelete && "max-sm:hidden")}>
                      <div className={table.actions}>
                        {canEdit && <IconButton icon={Pencil} label="Edit konten" tone="primary" onClick={() => onEdit(content)} />}
                        {canDelete && <IconButton icon={Trash2} label="Hapus konten" tone="danger" onClick={() => setDeleteModalId(content.id)} />}
                        {!canEdit && !canDelete && <span className="text-xs text-slate-300">—</span>}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* 🚀 PANGGIL KOMPONEN PAGINATION */}
      <Pagination currentPage={currentPage} totalPages={totalPages} totalItems={contents.length} startIndex={startIndex} endIndex={endIndex} onPageChange={setCurrentPage} />

      {/* MODAL PENOLAKAN IDE KONTEN */}
      <Modal
        isOpen={rejectModalId !== null}
        onClose={() => setRejectModalId(null)}
        icon={XCircle}
        title="Tolak ide konten"
        description="Berikan alasan agar tim dapat memahami dan memperbaikinya."
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejectModalId(null)}>
              Batal
            </Button>
            <Button variant="danger" onClick={submitReject} disabled={rejectReason.trim() === ""}>
              Kirim penolakan
            </Button>
          </>
        }
      >
        <Field label="Alasan penolakan" htmlFor="content-list-reject-reason" required>
          <textarea
            id="content-list-reject-reason"
            autoFocus
            rows={4}
            className={cn(textareaClass(), "resize-none")}
            placeholder="Alasan penolakan..."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
        </Field>
      </Modal>

      {/* MODAL KONFIRMASI HAPUS KONTEN */}
      <ConfirmModal
        isOpen={deleteModalId !== null}
        title="Hapus Rencana Konten?"
        message="Yakin ingin menghapus secara permanen?"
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
