import { useState } from "react";
import { Pencil, Trash2, Building2, Phone, Mail, KeyRound } from "lucide-react";
import { Client } from "@/types";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { Avatar, EmptyState, IconButton, table, cn } from "@/components/ui/kit";

interface ClientTableProps {
  clients: Client[];
  onEdit: (client: Client) => void;
  onDelete: (id: number) => void;
  isAdmin?: boolean;
  /** Hapus klien: khusus Founder. */
  canDelete?: boolean;
  onOpenVault: (client: Client) => void;
}

export default function ClientTable({ clients, onEdit, onDelete, isAdmin, canDelete = false, onOpenVault }: ClientTableProps) {
  const [deleteModalId, setDeleteModalId] = useState<number | null>(null);

  if (!clients || clients.length === 0) {
    return <EmptyState icon={Building2} title="Belum ada klien" description="Belum ada data klien yang tersimpan." />;
  }

  return (
    <>
      <div className={table.wrap}>
        <table className={table.root}>
          <thead className={table.thead}>
            <tr>
              <th className={table.th}>Perusahaan</th>
              <th className={table.th}>PIC (Kontak)</th>
              <th className={table.th}>Email & Telepon</th>
              {isAdmin && <th className={`${table.th} text-right`}>Aksi</th>}
            </tr>
          </thead>
          <tbody className={table.tbody}>
            {clients.map((c) => (
              <tr key={c.id} className={table.tr}>
                <td className={table.td}>
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/[0.07] text-primary">
                      <Building2 size={16} />
                    </span>
                    <span className="font-medium text-slate-900">{c.company}</span>
                  </div>
                </td>
                <td data-label="PIC" className={table.td}>
                  <div className="flex items-center gap-2.5">
                    <Avatar name={c.name} size="sm" />
                    <span className="text-slate-700">{c.name}</span>
                  </div>
                </td>
                <td data-label="Kontak" className={cn(table.td, table.wide)}>
                  <div className="space-y-1 text-[13px]">
                    <div className="flex items-center gap-2">
                      <Mail size={13} className="shrink-0 text-slate-400" />
                      {c.email ? (
                        <a href={`mailto:${c.email}`} className="truncate hover:text-primary hover:underline">
                          {c.email}
                        </a>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Phone size={13} className="shrink-0 text-slate-400" />
                      {c.phone ? <span className="tabular-nums">{c.phone}</span> : <span className="text-slate-400">-</span>}
                    </div>
                  </div>
                </td>
                {isAdmin && (
                  <td className={cn(table.td, table.actionsCell)}>
                    <div className={table.actions}>
                      <IconButton icon={KeyRound} label="Buka Brankas Kredensial" tone="success" onClick={() => onOpenVault(c)} />
                      <IconButton icon={Pencil} label="Edit klien" tone="primary" onClick={() => onEdit(c)} />
                      {canDelete && <IconButton icon={Trash2} label="Hapus klien" tone="danger" onClick={() => setDeleteModalId(c.id)} />}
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
        title="Hapus Data Klien?"
        message="Apakah kamu yakin ingin menghapus data klien ini?"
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
