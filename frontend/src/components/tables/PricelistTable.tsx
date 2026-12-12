import { useState } from "react";
import { Pencil, Trash2, Tag } from "lucide-react";
import { Pricelist } from "@/types";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { Badge, EmptyState, IconButton, rupiah, table, cn } from "@/components/ui/kit";

interface PricelistTableProps {
  pricelists: Pricelist[];
  isAdmin: boolean;
  onEdit: (item: Pricelist) => void;
  onDelete: (id: number) => void;
  /** Offset nomor urut saat tabel dipaginasi. */
  startIndex?: number;
}

export default function PricelistTable({ pricelists, isAdmin, onEdit, onDelete, startIndex = 0 }: PricelistTableProps) {
  const [deleteId, setDeleteId] = useState<number | null>(null);

  if (pricelists.length === 0) {
    return <EmptyState icon={Tag} title="Belum ada katalog harga" description="Belum ada data katalog harga. Item yang ditambahkan akan tampil di sini." />;
  }

  return (
    <>
      <div className={table.wrap}>
        <table className={table.root.replace("min-w-[640px]", "min-w-[760px]")}>
          <thead className={table.thead}>
            <tr>
              <th className={`${table.th} w-12 text-center`}>No</th>
              <th className={table.th}>Nama Layanan / Paket</th>
              <th className={`${table.th} w-40`}>Kategori</th>
              <th className={table.th}>Deskripsi / Spesifikasi</th>
              <th className={`${table.th} w-44 text-right`}>Harga Standar</th>
              {isAdmin && <th className={`${table.th} w-28 text-right`}>Aksi</th>}
            </tr>
          </thead>
          <tbody className={table.tbody}>
            {pricelists.map((item, idx) => (
              <tr key={item.id} className={table.tr}>
                <td className={`${table.td} text-center tabular-nums text-slate-400 max-sm:hidden`}>{startIndex + idx + 1}</td>
                <td className={cn(table.td, table.wide)}>
                  <span className="font-medium text-slate-900">{item.service_name}</span>
                </td>
                <td data-label="Kategori" className={table.td}>
                  <Badge tone="blue">{item.category}</Badge>
                </td>
                <td data-label="Deskripsi" className={cn(`${table.td} max-w-xs truncate`, table.wide)} title={item.description}>
                  {item.description || <span className="text-slate-400">-</span>}
                </td>
                <td data-label="Harga" className={`${table.td} whitespace-nowrap font-semibold tabular-nums sm:text-right text-slate-900`}>{rupiah(item.price)}</td>
                {isAdmin && (
                  <td className={cn(table.td, table.actionsCell)}>
                    <div className={table.actions}>
                      <IconButton icon={Pencil} label="Edit harga" tone="primary" onClick={() => onEdit(item)} />
                      <IconButton icon={Trash2} label="Hapus item" tone="danger" onClick={() => setDeleteId(item.id)} />
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ConfirmModal
        isOpen={deleteId !== null}
        title="Hapus item harga?"
        message="Item ini akan dihapus dari katalog dan tidak bisa dipakai lagi sebagai acuan penawaran."
        onClose={() => setDeleteId(null)}
        onConfirm={() => {
          if (deleteId !== null) onDelete(deleteId);
          setDeleteId(null);
        }}
      />
    </>
  );
}
