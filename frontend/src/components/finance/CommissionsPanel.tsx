import { useState } from "react";
import { CheckCircle2, HandCoins, Undo2, Users } from "lucide-react";
import toast from "react-hot-toast";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { Avatar, Badge, Button, EmptyState, Field, Modal, cn, formatDate, rupiah, selectClass, inputClass, table } from "@/components/ui/kit";
import { financeRequest, todayISO, useCommissions, type Commission, type FinanceAccount } from "@/utils/finance";

interface CommissionsPanelProps {
  accounts: FinanceAccount[];
  isFounder: boolean;
  onChanged: () => void;
}

/** Komisi tim dari kalkulator bagi hasil: tandai dibayar (otomatis tercatat sebagai pengeluaran kas). */
export default function CommissionsPanel({ accounts, isFounder, onChanged }: CommissionsPanelProps) {
  const [status, setStatus] = useState<"unpaid" | "paid">("unpaid");
  const { data, isLoading } = useCommissions(status);
  const [paying, setPaying] = useState<Commission | null>(null);
  const [toUndo, setToUndo] = useState<Commission | null>(null);
  const [undoing, setUndoing] = useState(false);
  const rows = data ?? [];
  const total = rows.reduce((s, r) => s + r.amount, 0);

  const undo = async () => {
    if (!toUndo) return;
    setUndoing(true);
    try {
      await financeRequest(`/commissions/${toUndo.id}/unpay`, "POST");
      toast.success("Pembayaran komisi dibatalkan");
      setToUndo(null);
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal membatalkan");
    } finally {
      setUndoing(false);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 sm:px-5">
        <div role="tablist" aria-label="Status komisi" className="inline-flex gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              ["unpaid", "Belum dibayar"],
              ["paid", "Sudah dibayar"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={status === id}
              onClick={() => setStatus(id)}
              className={cn("rounded-md px-3 py-1.5 text-xs font-semibold transition", status === id ? "bg-surface text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800")}
            >
              {label}
            </button>
          ))}
        </div>
        {rows.length > 0 && (
          <p className="text-xs text-slate-500">
            Total <span className="font-semibold tabular-nums text-slate-800">{rupiah(total)}</span>
          </p>
        )}
      </div>

      {isLoading && !data ? (
        <div className="space-y-2 p-5">
          {[0, 1].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Users}
          title={status === "unpaid" ? "Tidak ada komisi terutang" : "Belum ada komisi yang dibayar"}
          description={status === "unpaid" ? "Komisi muncul di sini setelah bagi hasil dikunci lewat kalkulator di Data Tagihan." : "Komisi yang sudah ditandai dibayar tampil di sini."}
        />
      ) : (
        <div className={table.wrap}>
          <table className={table.root}>
            <thead className={table.thead}>
              <tr>
                <th className={table.th}>Anggota</th>
                <th className={table.th}>Proyek & invoice</th>
                <th className={`${table.th} text-right`}>Komisi</th>
                <th className={table.th}>Status</th>
                <th className={`${table.th} text-right`}>Aksi</th>
              </tr>
            </thead>
            <tbody className={table.tbody}>
              {rows.map((r) => (
                <tr key={r.id} className={table.tr}>
                  <td className={table.td}>
                    <div className="flex items-center gap-2.5">
                      <Avatar name={r.member_name} size="sm" />
                      <span className="font-medium text-slate-900">{r.member_name || "Anggota dihapus"}</span>
                    </div>
                  </td>
                  <td data-label="Proyek" className={table.td}>
                    <p className="truncate text-slate-700">{r.project_title || "-"}</p>
                    <p className="text-xs tabular-nums text-slate-500">{r.invoice_number}</p>
                  </td>
                  <td data-label="Komisi" className={cn(table.td, "whitespace-nowrap font-semibold tabular-nums text-slate-900 sm:text-right")}>
                    {rupiah(r.amount)}
                  </td>
                  <td data-label="Status" className={table.td}>
                    {r.paid_at ? (
                      <div className="space-y-1">
                        <Badge tone="green" dot>
                          Dibayar {formatDate(r.paid_at)}
                        </Badge>
                        {!r.transaction_id && <p className="text-[11px] text-slate-400">Di luar catatan kas</p>}
                      </div>
                    ) : r.client_paid ? (
                      <Badge tone="blue" dot>
                        Siap dibayar
                      </Badge>
                    ) : (
                      <Badge tone="yellow" dot>
                        Klien belum lunas
                      </Badge>
                    )}
                  </td>
                  <td className={cn(table.td, table.actionsCell)}>
                    <div className={table.actions}>
                      {!r.paid_at ? (
                        <Button size="sm" icon={HandCoins} onClick={() => setPaying(r)} disabled={accounts.length === 0}>
                          Bayar
                        </Button>
                      ) : (
                        isFounder && (
                          <Button size="sm" variant="ghost" icon={Undo2} onClick={() => setToUndo(r)}>
                            Batalkan
                          </Button>
                        )
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {paying && (
        <PayCommissionModal
          commission={paying}
          accounts={accounts}
          onClose={() => setPaying(null)}
          onPaid={() => {
            setPaying(null);
            onChanged();
          }}
        />
      )}
      <ConfirmModal
        isOpen={!!toUndo}
        onClose={() => setToUndo(null)}
        onConfirm={undo}
        title="Batalkan pembayaran komisi?"
        message={toUndo?.transaction_id ? "Pengeluaran kas komisi ini ikut dihapus dan saldo dihitung ulang." : "Komisi kembali berstatus belum dibayar."}
        confirmText="Ya, batalkan"
        isLoading={undoing}
      />
    </div>
  );
}

function PayCommissionModal({ commission, accounts, onClose, onPaid }: { commission: Commission; accounts: FinanceAccount[]; onClose: () => void; onPaid: () => void }) {
  const active = accounts.filter((a) => !a.archived);
  const [record, setRecord] = useState(true);
  const [accountId, setAccountId] = useState(active[0]?.id ?? 0);
  const [date, setDate] = useState(todayISO());
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (record && !accountId) return toast.error("Pilih rekening");
    setSaving(true);
    try {
      await financeRequest(`/commissions/${commission.id}/pay`, "POST", { record, account_id: accountId, date });
      toast.success("Komisi ditandai sudah dibayar");
      onPaid();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      locked={saving}
      icon={HandCoins}
      title={`Bayar komisi ${commission.member_name}`}
      description={`${rupiah(commission.amount)} · ${commission.project_title} (${commission.invoice_number})`}
      confirmDiscard={false}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button icon={CheckCircle2} onClick={submit} loading={saving}>
            Tandai sudah dibayar
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {!commission.client_paid && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">Klien belum melunasi invoice ini. Pastikan memang ingin membayar komisinya sekarang.</p>}
        {record && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Dibayar dari rekening" htmlFor="pay-acc" required>
              <select id="pay-acc" value={accountId} onChange={(e) => setAccountId(Number(e.target.value))} className={selectClass()}>
                {active.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} · {rupiah(a.balance)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Tanggal transfer" htmlFor="pay-date" required>
              <input id="pay-date" type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} className={inputClass()} />
            </Field>
          </div>
        )}
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm text-slate-700 transition hover:bg-slate-50">
          <input type="checkbox" checked={!record} onChange={(e) => setRecord(!e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
          <span>
            Sudah dibayar sebelum pencatatan kas dimulai
            <span className="mt-0.5 block text-xs text-slate-500">Hanya ditandai lunas, tanpa mengurangi saldo (uangnya sudah keluar sebelum saldo awal dicatat).</span>
          </span>
        </label>
      </div>
    </Modal>
  );
}
