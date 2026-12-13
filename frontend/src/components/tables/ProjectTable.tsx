import { useState } from "react";
import { FolderKanban, Pencil, Trash2 } from "lucide-react";
import { Project } from "@/types";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { AvatarStack, Badge, EmptyState, IconButton, statusTone, table, cn } from "@/components/ui/kit";

interface ProjectTableProps {
  projects: Project[];
  onEdit: (project: Project) => void;
  onDelete: (id: number) => void;
  isAdmin?: boolean;
  /** Hapus proyek: khusus Founder. */
  canDelete?: boolean;
}

export default function ProjectTable({ projects, onEdit, onDelete, isAdmin, canDelete = false }: ProjectTableProps) {
  const [deleteModalId, setDeleteModalId] = useState<number | null>(null);

  // Jika hasil filter kosong
  if (!projects || projects.length === 0) {
    return <EmptyState icon={FolderKanban} title="Belum ada proyek" description="Belum ada proyek yang sesuai dengan pencarian." />;
  }

  return (
    <>
      <div className={table.wrap}>
        <table className={table.root}>
          <thead className={table.thead}>
            <tr>
              <th className={table.th}>Nama Proyek</th>
              <th className={table.th}>Kategori</th>
              <th className={table.th}>Status</th>
              <th className={table.th}>PIC</th>
              {isAdmin && <th className={`${table.th} text-right`}>Aksi</th>}
            </tr>
          </thead>
          <tbody className={table.tbody}>
            {projects.map((p) => {
              const memberNames = p.team_members?.map((member) => member.name) ?? [];
              return (
                <tr key={p.id} className={table.tr}>
                  <td className={table.td}>
                    <span className="font-medium text-slate-900">{p.title}</span>
                  </td>
                  <td data-label="Kategori" className={table.td}>
                    <Badge tone="indigo">{p.category}</Badge>
                  </td>
                  <td data-label="Status" className={table.td}>
                    <Badge tone={statusTone(p.status)} dot>
                      {p.status}
                    </Badge>
                  </td>
                  <td data-label="PIC" className={cn(table.td, table.wide)}>
                    {memberNames.length > 0 ? (
                      <div className="flex min-w-0 items-center gap-2.5">
                        <AvatarStack names={memberNames} />
                        <span className="max-w-[220px] truncate text-sm text-slate-600" title={memberNames.join(", ")}>
                          {memberNames.join(", ")}
                        </span>
                      </div>
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                  </td>
                  {isAdmin && (
                    <td className={cn(table.td, table.actionsCell)}>
                      <div className={table.actions}>
                        <IconButton icon={Pencil} label="Edit proyek" tone="primary" onClick={() => onEdit(p)} />
                        {canDelete && <IconButton icon={Trash2} label="Hapus proyek" tone="danger" onClick={() => setDeleteModalId(p.id)} />}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* 🚀 MODAL KONFIRMASI HAPUS PROYEK */}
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
