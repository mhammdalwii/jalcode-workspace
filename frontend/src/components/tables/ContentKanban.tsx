import { useState } from "react";
import { AlertTriangle, Calendar, Link2, Captions, MessageSquare } from "lucide-react";
import { ContentPlan } from "@/types";
import { AvatarStack, Badge, cn, formatDate } from "@/components/ui/kit";
import ContentStatusActions, { type ContentStatusChange } from "@/components/content/ContentStatusActions";
import { CONTENT_STATUSES, canMoveContent, dateKey, isContentOverdue, platformTone, platformsOf, type ContentViewer } from "@/utils/contentAccess";

const PRIORITY_DOT: Record<string, string> = { Tinggi: "bg-red-500", Sedang: "bg-amber-400", Rendah: "bg-emerald-500" };

interface ContentKanbanProps {
  contents: ContentPlan[];
  viewer: ContentViewer;
  onOpen: (content: ContentPlan) => void;
  onStatusChange: ContentStatusChange;
}

export default function ContentKanban({ contents, viewer, onOpen, onStatusChange }: ContentKanbanProps) {
  const [dragging, setDragging] = useState<ContentPlan | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);

  // Penolakan wajib beralasan, jadi tidak lewat drag & drop
  const canDrop = (col: string) => !!dragging && col !== "Ditolak" && canMoveContent(dragging, col, viewer);

  const handleDrop = (e: React.DragEvent, col: string) => {
    e.preventDefault();
    setDragOverCol(null);
    if (dragging && canDrop(col)) void onStatusChange(dragging.id, col);
    setDragging(null);
  };

  return (
    <>
      <p className="px-4 pt-4 text-xs text-slate-500 sm:hidden">Geser ke samping untuk melihat tahap lain. Ketuk kartu untuk melihat brief & caption.</p>
      <div className="flex snap-x snap-mandatory scroll-px-4 items-start gap-3 overflow-x-auto p-4 sm:snap-none sm:gap-4">
        {CONTENT_STATUSES.map((col) => {
          const columnContents = contents.filter((c) => c.status === col.id);
          const droppable = canDrop(col.id);

          return (
            <section
              key={col.id}
              aria-label={`Tahap ${col.label}`}
              onDragOver={(e) => {
                if (!droppable) return;
                e.preventDefault();
                if (dragOverCol !== col.id) setDragOverCol(col.id);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverCol(null);
              }}
              onDrop={(e) => handleDrop(e, col.id)}
              className={cn(
                "flex w-[85%] min-w-65 shrink-0 snap-start flex-col rounded-2xl border bg-slate-50/70 transition sm:w-72 sm:min-w-72",
                dragOverCol === col.id ? "border-primary/40 bg-primary/[0.04] ring-2 ring-primary/15" : "border-slate-200/70",
                dragging && !droppable && dragging.status !== col.id && "opacity-50",
              )}
            >
              <header className="px-4 pb-2 pt-3.5">
                <div className="flex items-center gap-2">
                  <span className={cn("h-2 w-2 rounded-full", col.dot)} />
                  <h3 className="text-sm font-semibold text-slate-800">{col.label}</h3>
                  <span className="ml-auto rounded-full bg-surface px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-500 ring-1 ring-inset ring-slate-200/70">{columnContents.length}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">{col.hint}</p>
              </header>

              <div className="flex min-h-37.5 flex-col gap-2.5 p-2.5 pt-1.5">
                {columnContents.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-400">Kosong</div>
                ) : (
                  columnContents.map((content) => {
                    const platforms = platformsOf(content);
                    const pics = content.pics ?? [];
                    const overdue = isContentOverdue(content);
                    const isRejected = content.status === "Ditolak";
                    const movable = CONTENT_STATUSES.some((s) => s.id !== "Ditolak" && canMoveContent(content, s.id, viewer));
                    const notesAlert = isRejected || content.notes?.startsWith("✏️");

                    return (
                      <article
                        key={content.id}
                        draggable={movable}
                        onDragStart={(e) => {
                          setDragging(content);
                          e.dataTransfer.effectAllowed = "move";
                          e.dataTransfer.setData("text/plain", String(content.id));
                        }}
                        onDragEnd={() => {
                          setDragging(null);
                          setDragOverCol(null);
                        }}
                        className={cn(
                          "rounded-xl border bg-surface p-3 transition hover:shadow-md hover:shadow-slate-200/60",
                          isRejected ? "border-red-200" : overdue ? "border-red-200/80" : "border-slate-200/70 hover:border-slate-300",
                          movable && "cursor-grab active:cursor-grabbing",
                        )}
                      >
                        <button type="button" onClick={() => onOpen(content)} className="block w-full text-left">
                          <div className="mb-2 flex flex-wrap items-center gap-1">
                            {platforms.map((plat) => (
                              <Badge key={plat} tone={platformTone(plat)}>
                                {plat}
                              </Badge>
                            ))}
                            {content.format && <span className="text-[11px] font-medium text-slate-500">· {content.format}</span>}
                          </div>

                          <h4 className="text-sm font-semibold leading-snug text-slate-900 hover:text-primary">{content.title}</h4>

                          {notesAlert && content.notes && (
                            <p className="mt-2 line-clamp-2 flex gap-1 rounded-lg bg-red-50/70 px-2 py-1.5 text-xs text-red-700">
                              <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                              <span className="min-w-0">{content.notes.replace(/^(❌ ALASAN DITOLAK: |✏️ CATATAN REVISI: )/, "")}</span>
                            </p>
                          )}

                          <div className="mt-3 flex items-center gap-2">
                            {pics.length > 0 ? <AvatarStack names={pics.map((p) => p.name)} max={3} /> : <span className="text-xs text-slate-400">Belum ada PIC</span>}
                            <span className="ml-auto flex items-center gap-1.5 text-slate-400">
                              {content.priority && <span className={cn("h-2 w-2 rounded-full", PRIORITY_DOT[content.priority] ?? "bg-slate-300")} title={`Prioritas ${content.priority}`} />}
                              {content.asset_url && <Link2 size={13} aria-label="Ada link aset" />}
                              {content.caption && <Captions size={13} aria-label="Caption sudah ditulis" />}
                              {!!content.comment_count && (
                                <span className="inline-flex items-center gap-0.5 text-[11px] font-medium tabular-nums text-slate-500" aria-label={`${content.comment_count} komentar`}>
                                  <MessageSquare size={12} />
                                  {content.comment_count}
                                </span>
                              )}
                              {dateKey(content.publish_date) && (
                                <span className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular-nums", overdue ? "bg-red-50 text-red-600" : "bg-slate-100 text-slate-600")}>
                                  <Calendar size={11} />
                                  {formatDate(content.publish_date, { day: "numeric", month: "short" })}
                                </span>
                              )}
                            </span>
                          </div>
                        </button>

                        <ContentStatusActions content={content} viewer={viewer} onStatusChange={onStatusChange} hideStatusBadge className="mt-3 border-t border-slate-100 pt-2.5" />
                      </article>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
