import { useState } from "react";
import { AlertTriangle, Copy, ExternalLink, Megaphone, Pencil, StickyNote, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import type { ContentPlan } from "@/types";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { Avatar, Badge, Drawer, IconButton, cn, formatDate, statusTone } from "@/components/ui/kit";
import { CONTENT_STATUSES, PRIORITY_TONE, contentPermissions, contentStatusLabel, isContentOverdue, platformTone, platformsOf, PILLAR_OPTIONS, type ContentViewer } from "@/utils/contentAccess";
import { mutate as mutateSWR } from "swr";
import ContentStatusActions, { type ContentStatusChange } from "./ContentStatusActions";
import ContentComments, { contentCommentsKey } from "./ContentComments";

interface ContentDetailDrawerProps {
  content: ContentPlan | null;
  viewer: ContentViewer;
  onClose: () => void;
  onEdit: (content: ContentPlan) => void;
  onDelete: (id: number) => void;
  onStatusChange: ContentStatusChange;
  /** Dipanggil setelah komentar berubah (menyegarkan jumlah komentar di papan/daftar). */
  onCommentsChanged: () => void;
}

const LONG_DATE: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short", year: "numeric" };

async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${label} disalin`);
  } catch {
    toast.error("Gagal menyalin, salin manual saja");
  }
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[96px_1fr] items-start gap-3 py-2 text-sm">
      <dt className="pt-0.5 text-xs font-medium text-slate-500">{label}</dt>
      <dd className="min-w-0 text-slate-800">{children}</dd>
    </div>
  );
}

/** Detail lengkap satu konten: brief, caption siap salin, aset, jadwal, dan aksi tahap. */
export default function ContentDetailDrawer({ content, viewer, onClose, onEdit, onDelete, onStatusChange, onCommentsChanged }: ContentDetailDrawerProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (!content) return null;

  // Alasan tolak/revisi ikut tercatat sebagai komentar: segarkan diskusinya setelah aksi
  const changeStatus: ContentStatusChange = async (id, status, reason) => {
    await onStatusChange(id, status, reason);
    if (reason) void mutateSWR(contentCommentsKey(id));
  };

  const perms = contentPermissions(content, viewer);
  const stage = CONTENT_STATUSES.find((s) => s.id === content.status);
  const overdue = isContentOverdue(content);
  const pics = content.pics ?? [];
  const notes = content.notes?.trim() ?? "";
  const notesAlert = notes.startsWith("❌") || notes.startsWith("✏️");
  const pillarLabel = PILLAR_OPTIONS.find((p) => p.value === content.pillar)?.label ?? content.pillar;

  return (
    <>
      <Drawer
        isOpen
        onClose={onClose}
        icon={Megaphone}
        title={content.title}
        description={
          <span className="inline-flex items-center gap-2">
            <Badge tone={statusTone(content.status)} dot>
              {contentStatusLabel(content.status)}
            </Badge>
            {stage && <span className="text-xs">{stage.hint}</span>}
          </span>
        }
        headerActions={
          <div className="flex">
            {perms.canEdit && <IconButton icon={Pencil} label="Edit konten" tone="primary" onClick={() => onEdit(content)} />}
            {perms.canDelete && <IconButton icon={Trash2} label="Hapus konten" tone="danger" onClick={() => setConfirmDelete(true)} />}
          </div>
        }
      >
        <div className="space-y-6">
          <ContentStatusActions content={content} viewer={viewer} onStatusChange={changeStatus} className="rounded-xl border border-slate-200/70 bg-slate-50/60 p-2.5" />

          {overdue && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              Jadwal tayang sudah lewat, tetapi konten belum Published. Perbarui jadwal atau tahapnya.
            </div>
          )}

          <dl className="divide-y divide-slate-100">
            <InfoRow label="Platform">
              <div className="flex flex-wrap gap-1">
                {platformsOf(content).map((p) => (
                  <Badge key={p} tone={platformTone(p)}>
                    {p}
                  </Badge>
                ))}
              </div>
            </InfoRow>
            <InfoRow label="Format">{content.format || <span className="text-slate-400">—</span>}</InfoRow>
            <InfoRow label="Pilar">{pillarLabel || <span className="text-slate-400">—</span>}</InfoRow>
            <InfoRow label="Prioritas">
              {content.priority ? (
                <Badge tone={PRIORITY_TONE[content.priority] ?? "gray"} dot>
                  {content.priority}
                </Badge>
              ) : (
                <span className="text-slate-400">—</span>
              )}
            </InfoRow>
            <InfoRow label="Mulai">{content.start_date ? formatDate(content.start_date, LONG_DATE) : <span className="text-slate-400">—</span>}</InfoRow>
            <InfoRow label="Tayang">
              {content.publish_date ? (
                <span className={cn("font-semibold", overdue ? "text-red-600" : "text-emerald-700")}>{formatDate(content.publish_date, LONG_DATE)}</span>
              ) : (
                <span className="italic text-slate-400">Belum dijadwalkan</span>
              )}
            </InfoRow>
            <InfoRow label="PIC">
              {pics.length === 0 ? (
                <span className="text-slate-400">Belum ada PIC</span>
              ) : (
                <ul className="space-y-1.5">
                  {pics.map((p) => (
                    <li key={p.id} className="flex items-center gap-2">
                      <Avatar name={p.name} size="xs" />
                      <span className="truncate">{p.name}</span>
                      {p.role && <span className="truncate text-xs text-slate-400">{p.role}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </InfoRow>
          </dl>

          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Aset & draft</h3>
            {content.asset_url ? (
              <div className="flex items-center gap-2 rounded-xl border border-slate-200/80 p-2.5">
                <a href={content.asset_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 flex-1 items-center gap-2 text-sm font-medium text-primary hover:underline">
                  <ExternalLink size={15} className="shrink-0" />
                  <span className="truncate">{content.asset_url.replace(/^https?:\/\//, "")}</span>
                </a>
                <IconButton icon={Copy} label="Salin link aset" onClick={() => copyText(content.asset_url!, "Link aset")} />
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-slate-200 px-3 py-3 text-sm text-slate-500">
                Belum ada link aset. {perms.canEdit && "Tambahkan link Figma, Canva, atau Google Drive lewat tombol edit."}
              </p>
            )}
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Caption</h3>
              {content.caption && (
                <button type="button" onClick={() => copyText(content.caption!, "Caption")} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-primary transition hover:bg-primary/5">
                  <Copy size={13} /> Salin caption
                </button>
              )}
            </div>
            {content.caption ? (
              <>
                <p className="whitespace-pre-wrap rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 text-sm leading-relaxed text-slate-700">{content.caption}</p>
                <p className="mt-1 text-right text-[11px] tabular-nums text-slate-400">{content.caption.length} karakter</p>
              </>
            ) : (
              <p className="rounded-xl border border-dashed border-slate-200 px-3 py-3 text-sm text-slate-500">Caption belum ditulis.</p>
            )}
          </section>

          <section>
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <StickyNote size={13} /> Brief & catatan
            </h3>
            {notes ? (
              <p className={cn("whitespace-pre-wrap rounded-xl border p-3 text-sm leading-relaxed", notesAlert ? "border-red-100 bg-red-50/60 text-red-800" : "border-slate-200/80 text-slate-700")}>{notes}</p>
            ) : (
              <p className="rounded-xl border border-dashed border-slate-200 px-3 py-3 text-sm text-slate-500">Belum ada brief.</p>
            )}
          </section>

          <ContentComments contentId={content.id} isAdmin={viewer.isAdmin} currentUserId={viewer.currentUserId} onChanged={onCommentsChanged} />

          <p className="text-[11px] text-slate-400">Dibuat {formatDate(content.created_at)}</p>
        </div>
      </Drawer>

      <ConfirmModal
        isOpen={confirmDelete}
        title="Hapus rencana konten?"
        message={`"${content.title}" akan dihapus permanen.`}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          onDelete(content.id);
          onClose();
        }}
      />
    </>
  );
}
