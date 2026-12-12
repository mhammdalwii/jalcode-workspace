import { useState } from "react";
import { Pencil, Trash2, GraduationCap, BookOpen } from "lucide-react";
import { Mentee } from "@/types";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { Avatar, Badge, EmptyState, IconButton, statusTone, table, cn } from "@/components/ui/kit";

interface MenteeTableProps {
  mentees: Mentee[];
  onEdit: (mentee: Mentee) => void;
  onDelete: (id: number) => void;
  isAdmin?: boolean;
}

export default function MenteeTable({ mentees, onEdit, onDelete, isAdmin }: MenteeTableProps) {
  // 🚀 STATE UNTUK KONTROL MODAL HAPUS
  const [deleteModalId, setDeleteModalId] = useState<number | null>(null);

  if (!mentees || mentees.length === 0) {
    return <EmptyState icon={GraduationCap} title="Belum ada peserta" description="Belum ada data peserta didik." />;
  }

  return (
    <>
      <div className={table.wrap}>
        <table className={table.root}>
          <thead className={table.thead}>
            <tr>
              <th className={table.th}>Nama Peserta</th>
              <th className={table.th}>Program Studi</th>
              <th className={table.th}>Status</th>
              <th className={table.th}>Mentor</th>
              {isAdmin && <th className={`${table.th} text-right`}>Aksi</th>}
            </tr>
          </thead>
          <tbody className={table.tbody}>
            {mentees.map((m) => (
              <tr key={m.id} className={table.tr}>
                <td className={table.td}>
                  <div className="flex items-center gap-3">
                    <Avatar name={m.name} />
                    <span className="font-medium text-slate-900">{m.name}</span>
                  </div>
                </td>
                <td data-label="Program" className={table.td}>
                  <div className="flex items-center gap-2">
                    <BookOpen size={15} className="shrink-0 text-indigo-400" />
                    <span className="text-slate-700">{m.program}</span>
                  </div>
                </td>
                <td data-label="Status" className={table.td}>
                  <Badge tone={statusTone(m.status)} dot>
                    {m.status}
                  </Badge>
                </td>
                <td data-label="Mentor" className={table.td}>
                  {m.mentor?.name ? (
                    <div className="flex items-center gap-2.5">
                      <Avatar name={m.mentor.name} size="sm" />
                      <span className="text-slate-700">{m.mentor.name}</span>
                    </div>
                  ) : (
                    <span className="text-slate-400">-</span>
                  )}
                </td>
                {isAdmin && (
                  <td className={cn(table.td, table.actionsCell)}>
                    <div className={table.actions}>
                      <IconButton icon={Pencil} label="Edit peserta" tone="primary" onClick={() => onEdit(m)} />
                      <IconButton icon={Trash2} label="Hapus peserta" tone="danger" onClick={() => setDeleteModalId(m.id)} />
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ConfirmModal
        isOpen={deleteModalId !== null}
        title="Hapus Peserta Didik?"
        message="Apakah kamu yakin ingin menghapus data peserta ini?"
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
