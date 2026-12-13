import { useState, useEffect } from "react";
import { AlertTriangle, CalendarRange, Captions, Link2, MessageSquare, Pencil, Trash2 } from "lucide-react";
import { ContentPlan } from "@/types";
import ConfirmModal from "@/components/ui/ConfirmModal";
import Pagination from "@/components/ui/Pagination";
import { AvatarStack, Badge, EmptyState, IconButton, cn, formatDate, table } from "@/components/ui/kit";
import ContentStatusActions, { type ContentStatusChange } from "@/components/content/ContentStatusActions";
import { PILLAR_OPTIONS, PRIORITY_TONE, contentPermissions, dateKey, isContentOverdue, platformTone, platformsOf, type ContentViewer } from "@/utils/contentAccess";

interface ContentListTableProps {
  contents: ContentPlan[];
  viewer: ContentViewer;
  onOpen: (content: ContentPlan) => void;
  onEdit: (content: ContentPlan) => void;
  onDelete: (id: number) => void;
  onStatusChange: ContentStatusChange;
}

const SHORT_DATE: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
const ITEMS_PER_PAGE = 8;

export default function ContentListTable({ contents, viewer, onOpen, onEdit, onDelete, onStatusChange }: ContentListTableProps) {
  const [deleteModalId, setDeleteModalId] = useState<number | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCurrentPage(1);
  }, [contents.length]);

  const totalPages = Math.ceil(contents.length / ITEMS_PER_PAGE);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const endIndex = startIndex + ITEMS_PER_PAGE;
  const currentContents = contents.slice(startIndex, endIndex);

  return (
    <>
      <div className={table.wrap}>
        <table className={table.root}>
          <thead className={table.thead}>
            <tr>
              <th className={cn(table.th, "w-[34%]")}>Konten</th>
              <th className={cn(table.th, "w-40")}>Platform</th>
              <th className={cn(table.th, "w-52")}>Tahap</th>
              <th className={cn(table.th, "w-32")}>Jadwal</th>
              <th className={table.th}>PIC</th>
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
              currentContents.map((content) => {
                const { canEdit, canDelete } = contentPermissions(content, viewer);
                const pics = content.pics ?? [];
                const overdue = isContentOverdue(content);
                const pillar = PILLAR_OPTIONS.find((p) => p.value === content.pillar)?.label ?? content.pillar;
                const alertNote = content.status === "Ditolak" || content.notes?.startsWith("✏️");

                return (
                  <tr key={content.id} className={table.tr}>
                    <td className={cn(table.td, "align-top")}>
                      <button type="button" onClick={() => onOpen(content)} className="text-left font-semibold leading-snug text-slate-900 hover:text-primary hover:underline">
                        {content.title}
                      </button>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        {content.priority && (
                          <Badge tone={PRIORITY_TONE[content.priority] ?? "gray"} dot>
                            {content.priority}
                          </Badge>
                        )}
                        {content.format && <span>{content.format}</span>}
                        {pillar && <span>· {pillar}</span>}
                        {content.asset_url && <Link2 size={13} className="text-slate-400" aria-label="Ada link aset" />}
                        {content.caption && <Captions size={13} className="text-slate-400" aria-label="Caption sudah ditulis" />}
                        {!!content.comment_count && (
                          <button type="button" onClick={() => onOpen(content)} className="inline-flex items-center gap-0.5 font-medium tabular-nums text-slate-500 hover:text-primary" aria-label={`Lihat ${content.comment_count} komentar`}>
                            <MessageSquare size={12} />
                            {content.comment_count}
                          </button>
                        )}
                      </div>
                      {alertNote && content.notes && (
                        <p className="mt-2 line-clamp-2 flex gap-1 rounded-lg bg-red-50/70 px-2 py-1.5 text-xs text-red-700">
                          <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                          <span className="min-w-0">{content.notes.replace(/^(❌ ALASAN DITOLAK: |✏️ CATATAN REVISI: )/, "")}</span>
                        </p>
                      )}
                    </td>

                    <td data-label="Platform" className={cn(table.td, "align-top")}>
                      <div className="flex flex-wrap gap-1">
                        {platformsOf(content).map((plat) => (
                          <Badge key={plat} tone={platformTone(plat)}>
                            {plat}
                          </Badge>
                        ))}
                      </div>
                    </td>

                    <td data-label="Tahap" className={cn(table.td, "align-top")}>
                      <ContentStatusActions content={content} viewer={viewer} onStatusChange={onStatusChange} />
                    </td>

                    <td data-label="Jadwal" className={cn(table.td, "align-top")}>
                      {dateKey(content.publish_date) ? (
                        <div className="text-xs">
                          <p className={cn("font-semibold tabular-nums", overdue ? "text-red-600" : "text-slate-800")}>Tayang {formatDate(content.publish_date, SHORT_DATE)}</p>
                          {content.start_date && <p className="mt-0.5 tabular-nums text-slate-400">Mulai {formatDate(content.start_date, SHORT_DATE)}</p>}
                          {overdue && <p className="mt-0.5 font-medium text-red-600">Lewat jadwal</p>}
                        </div>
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

      <Pagination currentPage={currentPage} totalPages={totalPages} totalItems={contents.length} startIndex={startIndex} endIndex={endIndex} onPageChange={setCurrentPage} />

      <ConfirmModal
        isOpen={deleteModalId !== null}
        title="Hapus rencana konten?"
        message="Konten ini akan dihapus permanen."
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
