import { Briefcase } from "lucide-react";
import { EmptyState, cn, rupiah, table } from "@/components/ui/kit";
import { useFinanceProjects } from "@/utils/finance";

/** Untung per proyek dari uang yang benar-benar tercatat di kas (semua waktu). */
export default function ProjectProfitPanel({ onOpenProject }: { onOpenProject?: (projectId: number) => void }) {
  const { data, isLoading } = useFinanceProjects();
  const rows = data ?? [];

  if (isLoading && !data) {
    return (
      <div className="space-y-2 p-5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
        ))}
      </div>
    );
  }
  if (rows.length === 0) {
    return <EmptyState icon={Briefcase} title="Belum ada data proyek" description="Proyek muncul di sini setelah punya invoice atau transaksi kas." />;
  }

  return (
    <div>
      <p className="border-b border-slate-100 px-5 py-3 text-xs leading-relaxed text-slate-500">
        Untung = uang diterima − komisi tim − biaya yang dikaitkan ke proyek. Pembayaran sebelum pencatatan kas dimulai tidak ikut terhitung.
      </p>
      <div className={table.wrap}>
        <table className={table.root}>
          <thead className={table.thead}>
            <tr>
              <th className={table.th}>Proyek</th>
              <th className={`${table.th} text-right`}>Nilai invoice</th>
              <th className={`${table.th} text-right`}>Diterima</th>
              <th className={`${table.th} text-right`}>Komisi & biaya</th>
              <th className={`${table.th} text-right`}>Untung</th>
              <th className={table.th}>Catatan</th>
            </tr>
          </thead>
          <tbody className={table.tbody}>
            {rows.map((r) => (
              <tr key={r.project_id} className={cn(table.tr, onOpenProject && "cursor-pointer")} onClick={() => onOpenProject?.(r.project_id)}>
                <td className={table.td}>
                  <p className="font-medium text-slate-900">{r.title}</p>
                  {r.client && <p className="text-xs text-slate-500">{r.client}</p>}
                </td>
                <td data-label="Nilai invoice" className={cn(table.td, "whitespace-nowrap tabular-nums text-slate-600 sm:text-right")}>
                  {rupiah(r.invoiced)}
                </td>
                <td data-label="Diterima" className={cn(table.td, "whitespace-nowrap tabular-nums text-emerald-700 sm:text-right")}>
                  {rupiah(r.received)}
                </td>
                <td data-label="Komisi & biaya" className={cn(table.td, "whitespace-nowrap tabular-nums text-red-700 sm:text-right")}>
                  {rupiah(r.commission_paid + r.other_cost)}
                </td>
                <td data-label="Untung" className={cn(table.td, "whitespace-nowrap font-semibold tabular-nums sm:text-right", r.profit < 0 ? "text-red-700" : "text-slate-900")}>
                  {rupiah(r.profit)}
                </td>
                <td data-label="Catatan" className={cn(table.td, "text-xs text-slate-500")}>
                  {[r.receivable > 0 && `Belum dibayar klien ${rupiah(r.receivable)}`, r.commission_unpaid > 0 && `Komisi terutang ${rupiah(r.commission_unpaid)}`].filter(Boolean).join(" · ") || "-"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
