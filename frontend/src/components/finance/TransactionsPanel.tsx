import { useMemo, useRef, useState } from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Paperclip, Pencil, Search, Trash2, Upload, Wallet, FileText } from "lucide-react";
import toast from "react-hot-toast";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { EmptyState, IconButton, cn, inputClass, rupiah, selectClass, table } from "@/components/ui/kit";
import KuitansiModal from "@/components/finance/KuitansiModal";
import { dayLabel, financeRequest, monthRange, uploadReceipt, useFinanceTransactions, type FinanceAccount, type FinanceTransaction, type TxType } from "@/utils/finance";

interface TransactionsPanelProps {
  month: string;
  accounts: FinanceAccount[];
  isFounder: boolean;
  /** Bulan ini sudah tutup buku: transaksi tidak bisa diubah/dihapus. */
  locked?: boolean;
  onEdit: (tx: FinanceTransaction) => void;
  onChanged: () => void;
}

const TYPE_STYLE: Record<TxType, { icon: typeof ArrowDownLeft; tone: string; sign: string; amount: string }> = {
  income: { icon: ArrowDownLeft, tone: "bg-emerald-50 text-emerald-600", sign: "+", amount: "text-emerald-700" },
  expense: { icon: ArrowUpRight, tone: "bg-red-50 text-red-600", sign: "−", amount: "text-red-700" },
  transfer: { icon: ArrowLeftRight, tone: "bg-blue-50 text-blue-600", sign: "", amount: "text-slate-700" },
};

/** Daftar transaksi kas pada bulan terpilih, dengan filter jenis, rekening, dan pencarian keterangan. */
export default function TransactionsPanel({ month, accounts, isFounder, locked, onEdit, onChanged }: TransactionsPanelProps) {
  const [type, setType] = useState<"" | TxType>("");
  const [accountId, setAccountId] = useState(0);
  const [q, setQ] = useState("");
  const [toDelete, setToDelete] = useState<FinanceTransaction | null>(null);
  const [kuitansiTx, setKuitansiTx] = useState<FinanceTransaction | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [uploadingId, setUploadingId] = useState<number | null>(null);
  const uploadTarget = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const { from, to } = monthRange(month);
  const { data, isLoading, error } = useFinanceTransactions({ from, to, type, account_id: accountId || undefined });
  const txs = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const all = data ?? [];
    if (!needle) return all;
    return all.filter((t) => [t.description, t.category_label, t.project_title, t.invoice_number, t.member_name, t.account_name].some((v) => v?.toLowerCase().includes(needle)));
  }, [data, q]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const t of txs) {
      if (t.type === "income") income += t.amount;
      else if (t.type === "expense") expense += t.amount;
    }
    return { income, expense };
  }, [txs]);

  const remove = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await financeRequest(`/transactions/${toDelete.id}`, "DELETE");
      toast.success("Transaksi dihapus");
      setToDelete(null);
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus transaksi");
    } finally {
      setDeleting(false);
    }
  };

  const onPickReceipt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    const id = uploadTarget.current;
    if (!file || !id) return;
    setUploadingId(id);
    try {
      await uploadReceipt(id, file);
      toast.success("Bukti disimpan");
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengunggah bukti");
    } finally {
      setUploadingId(null);
    }
  };

  return (
    <div>
      <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
        <div className="relative flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari keterangan, proyek, invoice…" aria-label="Cari transaksi" className={cn(inputClass(), "pl-9")} />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <select value={type} onChange={(e) => setType(e.target.value as "" | TxType)} aria-label="Jenis transaksi" className={cn(selectClass(), "sm:w-40")}>
            <option value="">Semua jenis</option>
            <option value="income">Pemasukan</option>
            <option value="expense">Pengeluaran</option>
            <option value="transfer">Pindah saldo</option>
          </select>
          <select value={accountId} onChange={(e) => setAccountId(Number(e.target.value))} aria-label="Rekening" className={cn(selectClass(), "sm:w-44")}>
            <option value={0}>Semua rekening</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error ? (
        <EmptyState icon={Wallet} title="Gagal memuat transaksi" description={error.message} />
      ) : isLoading && !data ? (
        <div className="space-y-2 p-5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      ) : txs.length === 0 ? (
        <EmptyState icon={Wallet} title="Belum ada transaksi" description="Transaksi bulan ini yang cocok dengan filter akan tampil di sini." />
      ) : (
        <>
          <div className={table.wrap}>
            <table className={table.root}>
              <thead className={table.thead}>
                <tr>
                  <th className={table.th}>Tanggal</th>
                  <th className={table.th}>Keterangan</th>
                  <th className={table.th}>Rekening</th>
                  <th className={`${table.th} text-right`}>Nominal</th>
                  <th className={`${table.th} text-right`}>Aksi</th>
                </tr>
              </thead>
              <tbody className={table.tbody}>
                {txs.map((t) => {
                  const style = TYPE_STYLE[t.type];
                  const Icon = style.icon;
                  const links = [t.invoice_number, t.project_title, t.member_name].filter(Boolean).join(" · ");
                  return (
                    <tr key={t.id} className={table.tr}>
                      <td data-label="Tanggal" className={cn(table.td, "whitespace-nowrap text-slate-600")}>
                        {dayLabel(t.date)}
                      </td>
                      <td className={table.td}>
                        <div className="flex items-center gap-3">
                          <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", style.tone)}>
                            <Icon size={15} />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-medium text-slate-900">{t.description || t.category_label}</p>
                            <p className="truncate text-xs text-slate-500">
                              {t.category_label}
                              {!t.business && t.type !== "transfer" && " (bukan untung/biaya)"}
                              {links && ` · ${links}`}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td data-label="Rekening" className={cn(table.td, "whitespace-nowrap text-slate-600")}>
                        {t.type === "transfer" ? `${t.account_name} → ${t.to_account_name}` : t.account_name}
                      </td>
                      <td data-label="Nominal" className={cn(table.td, "whitespace-nowrap font-semibold tabular-nums sm:text-right", style.amount)}>
                        {style.sign}
                        {rupiah(t.amount)}
                      </td>
                      <td className={cn(table.td, table.actionsCell)}>
                        <div className={table.actions}>
                          {t.receipt_url ? (
                            <a href={t.receipt_url} target="_blank" rel="noopener noreferrer" aria-label="Lihat bukti" title="Lihat bukti" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-primary">
                              <Paperclip size={16} />
                            </a>
                          ) : (
                            <IconButton
                              icon={Upload}
                              label="Unggah bukti"
                              disabled={uploadingId === t.id}
                              onClick={() => {
                                uploadTarget.current = t.id;
                                fileRef.current?.click();
                              }}
                            />
                          )}
                          {t.category === "client_payment" && !!t.invoice_id && <IconButton icon={FileText} label="Cetak kuitansi" tone="primary" onClick={() => setKuitansiTx(t)} />}
                          {isFounder && !locked && (
                            <>
                              <IconButton icon={Pencil} label="Ubah transaksi" tone="primary" onClick={() => onEdit(t)} />
                              <IconButton icon={Trash2} label="Hapus transaksi" tone="danger" onClick={() => setToDelete(t)} />
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap justify-end gap-x-6 gap-y-1 border-t border-slate-100 px-5 py-3 text-sm">
            <span className="text-slate-500">
              {txs.length} transaksi · Masuk <span className="font-semibold tabular-nums text-emerald-700">{rupiah(totals.income)}</span>
            </span>
            <span className="text-slate-500">
              Keluar <span className="font-semibold tabular-nums text-red-700">{rupiah(totals.expense)}</span>
            </span>
          </div>
        </>
      )}

      {kuitansiTx && <KuitansiModal transaction={kuitansiTx} signAsFounder={isFounder} onClose={() => setKuitansiTx(null)} />}
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,application/pdf" className="hidden" onChange={onPickReceipt} />
      <ConfirmModal
        isOpen={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={remove}
        title="Hapus transaksi?"
        message={
          toDelete?.invoice_id && toDelete.category === "client_payment"
            ? "Saldo dan status invoice terkait akan dihitung ulang."
            : toDelete?.category === "commission"
              ? "Komisi terkait akan kembali berstatus belum dibayar."
              : "Saldo rekening akan dihitung ulang. Tindakan ini tercatat di Riwayat Tim."
        }
        confirmText="Ya, hapus"
        isLoading={deleting}
      />
    </div>
  );
}
