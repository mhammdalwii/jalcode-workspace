import { useState } from "react";
import { Pencil, Trash2, Building2, Inbox, ChevronDown } from "lucide-react";
import { Project } from "@/types";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { AvatarStack, IconButton, cn } from "@/components/ui/kit";

interface ProjectKanbanProps {
  projects: Project[];
  onEdit: (project: Project) => void;
  onDelete: (id: number) => void;
  onStatusChange: (projectId: number, newStatus: string) => void;
  onOpenDetail: (project: Project) => void;
  isAdmin?: boolean;
  /** Hapus proyek: khusus Founder. */
  canDelete?: boolean;
  /** Boleh memindahkan status proyek ini? (Admin: semua; Member: proyek yang ia tangani) */
  canChangeStatus?: (project: Project) => boolean;
}

const COLUMNS = [
  { id: "Antrean", label: "Antrean", dot: "bg-slate-400" },
  { id: "Proses", label: "Proses", dot: "bg-blue-500" },
  { id: "Revisi", label: "Revisi", dot: "bg-amber-500" },
  { id: "Selesai", label: "Selesai", dot: "bg-emerald-500" },
];

export default function ProjectKanban({ projects, onEdit, onDelete, onStatusChange, onOpenDetail, isAdmin, canDelete = false, canChangeStatus = () => !!isAdmin }: ProjectKanbanProps) {
  const [deleteModalId, setDeleteModalId] = useState<number | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);

  // Fungsi saat kartu mulai ditarik
  const handleDragStart = (e: React.DragEvent, projectId: number) => {
    e.dataTransfer.setData("projectId", projectId.toString());
  };

  // Fungsi agar kolom mengizinkan kartu dijatuhkan
  const handleDragOver = (e: React.DragEvent, colId: string) => {
    e.preventDefault();
    if (dragOverCol !== colId) setDragOverCol(colId);
  };

  // Fungsi saat kartu dilepas di kolom baru
  const handleDrop = (e: React.DragEvent, newStatus: string) => {
    e.preventDefault();
    setDragOverCol(null);
    const projectId = Number(e.dataTransfer.getData("projectId"));
    const project = projects.find((p) => p.id === projectId);
    if (project && project.status !== newStatus && canChangeStatus(project)) {
      onStatusChange(projectId, newStatus);
    }
  };

  return (
    <>
      {/* Petunjuk khusus layar sentuh: drag & drop tidak tersedia di HP */}
      <p className="mb-3 text-xs text-slate-500 sm:hidden">Geser ke samping untuk melihat kolom lain. Ketuk status di kartu untuk memindahkan proyek.</p>
      <div className="-mx-4 flex snap-x snap-mandatory items-start gap-3 overflow-x-auto scroll-px-4 px-4 pb-3 sm:mx-0 sm:snap-none sm:gap-4 sm:px-0 xl:grid xl:grid-cols-4 xl:overflow-visible">
        {COLUMNS.map((col) => {
          // Filter proyek berdasarkan status kolom ini
          const columnProjects = projects.filter((p) => p.status === col.id);

          return (
            <section
              key={col.id}
              aria-label={`Kolom ${col.label}`}
              className={cn(
                "flex w-[85%] min-w-[260px] flex-none snap-start flex-col rounded-2xl border bg-slate-50/70 p-3 transition-colors sm:w-[280px] sm:min-w-[280px] xl:w-auto xl:min-w-0",
                dragOverCol === col.id ? "border-primary/40 bg-primary/[0.04] ring-2 ring-primary/15" : "border-slate-200/70",
              )}
              onDragOver={(e) => handleDragOver(e, col.id)}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverCol(null);
              }}
              onDrop={(e) => handleDrop(e, col.id)}
            >
              {/* Header Kolom */}
              <div className="mb-3 flex items-center justify-between px-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                  <span className={cn("h-2 w-2 rounded-full", col.dot)} />
                  {col.label}
                </div>
                <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-500 ring-1 ring-inset ring-slate-200/70">{columnProjects.length}</span>
              </div>

              {/* Daftar Kartu */}
              <div className="flex min-h-37.5 flex-col gap-2.5">
                {columnProjects.map((p) => {
                  const memberNames = p.team_members?.map((member) => member.name) ?? [];
                  const movable = canChangeStatus(p);
                  return (
                    <div
                      key={p.id}
                      draggable={movable}
                      onDragStart={(e) => handleDragStart(e, p.id)}
                      onDragEnd={() => setDragOverCol(null)}
                      onClick={() => onOpenDetail(p)}
                      role="button"
                      tabIndex={0}
                      aria-label={`Buka detail proyek ${p.title}`}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onOpenDetail(p);
                        }
                      }}
                      className="group cursor-grab rounded-xl border border-slate-200/70 bg-surface p-3.5 transition hover:border-slate-300 hover:shadow-md hover:shadow-slate-200/60 active:cursor-grabbing"
                    >
                      {/* Kategori & Tombol Aksi */}
                      <div className="mb-2 flex items-start justify-between gap-2">
                        <span className="truncate rounded-md bg-primary/[0.07] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">{p.category}</span>
                        {isAdmin && (
                          <div className="-mr-1.5 -mt-1 flex shrink-0 gap-0.5 transition sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                            <IconButton
                              icon={Pencil}
                              label="Edit proyek"
                              tone="primary"
                              size={14}
                              className="h-7 w-7"
                              onClick={(e) => {
                                e.stopPropagation();
                                onEdit(p);
                              }}
                            />
                            {canDelete && (
                              <IconButton
                                icon={Trash2}
                                label="Hapus proyek"
                                tone="danger"
                                size={14}
                                className="h-7 w-7"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDeleteModalId(p.id);
                                }}
                              />
                            )}
                          </div>
                        )}
                      </div>

                      {/* Judul Proyek */}
                      <h4 className="text-sm font-semibold leading-snug text-slate-900">{p.title}</h4>

                      {/* Klien */}
                      <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                        <Building2 size={12} className="shrink-0 text-slate-400" />
                        <span className="truncate">{p.client?.company || "Proyek Internal"}</span>
                      </div>

                      {/* PIC & pindah status */}
                      <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3">
                        {memberNames.length > 0 ? (
                          <>
                            <AvatarStack names={memberNames} />
                            <span className="min-w-0 truncate text-xs text-slate-500" title={memberNames.join(", ")}>
                              {memberNames.join(", ")}
                            </span>
                          </>
                        ) : (
                          <span className="text-xs text-slate-400">Belum ada PIC</span>
                        )}

                        {/* Pemilih status: alternatif drag & drop yang bekerja di HP dan keyboard */}
                        <div className="relative ml-auto shrink-0" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                          <label htmlFor={`project-status-${p.id}`} className="sr-only">
                            Pindahkan {p.title} ke kolom
                          </label>
                          <select
                            id={`project-status-${p.id}`}
                            value={p.status}
                            onChange={(e) => onStatusChange(p.id, e.target.value)}
                            disabled={!movable}
                            title={movable ? "Pindah ke kolom lain" : "Hanya tim proyek atau Admin yang dapat memindahkan"}
                            className="h-7 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 appearance-none rounded-full border border-slate-200 bg-surface pl-2.5 pr-6 text-[11px] font-semibold text-slate-600 outline-none transition hover:border-slate-300 focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                          >
                            {COLUMNS.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                          <ChevronDown size={12} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400" />
                        </div>
                      </div>
                    </div>
                  );
                })}

                {columnProjects.length === 0 && (
                  <div className="flex h-24 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-200 text-xs text-slate-400">
                    <Inbox size={16} />
                    Tarik proyek ke sini
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* 🚀 MODAL KONFIRMASI HAPUS PROYEK (KANBAN) */}
      <ConfirmModal
        isOpen={deleteModalId !== null}
        title="Hapus Proyek?"
        message="Apakah kamu yakin ingin menghapus proyek ini? Semua data terkait seperti tugas dan lampiran di dalamnya juga akan ikut terhapus secara permanen."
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
