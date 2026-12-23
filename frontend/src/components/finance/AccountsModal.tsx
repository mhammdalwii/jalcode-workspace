import { useState } from "react";
import { Archive, ArchiveRestore, Banknote, Landmark, Pencil, Plus, Save, Smartphone, Trash2, Wallet } from "lucide-react";
import toast from "react-hot-toast";
import CurrencyInput from "@/components/ui/CurrencyInput";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { Badge, Button, EmptyState, Field, IconButton, Modal, cn, inputClass, rupiah, selectClass } from "@/components/ui/kit";
import { financeRequest, type AccountType, type FinanceAccount } from "@/utils/finance";

export const ACCOUNT_ICON: Record<AccountType, typeof Landmark> = { bank: Landmark, ewallet: Smartphone, cash: Banknote };
const TYPE_LABEL: Record<AccountType, string> = { bank: "Bank", ewallet: "E-wallet", cash: "Tunai" };

interface Draft {
  id?: number;
  name: string;
  type: AccountType;
  opening_balance: number;
  archived: boolean;
}

/** Founder: tambah, ubah saldo awal, arsipkan, atau hapus rekening kas. */
export default function AccountsModal({ accounts, onClose, onChanged }: { accounts: FinanceAccount[]; onClose: () => void; onChanged: () => void }) {
  const [draft, setDraft] = useState<Draft | null>(accounts.length === 0 ? { name: "", type: "bank", opening_balance: 0, archived: false } : null);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<FinanceAccount | null>(null);
  const [deleting, setDeleting] = useState(false);

  const save = async (d: Draft) => {
    if (!d.name.trim()) return toast.error("Isi nama rekening");
    setSaving(true);
    try {
      await financeRequest(d.id ? `/accounts/${d.id}` : "/accounts", d.id ? "PUT" : "POST", d);
      toast.success(d.id ? "Rekening diperbarui" : "Rekening ditambahkan");
      setDraft(null);
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan rekening");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await financeRequest(`/accounts/${toDelete.id}`, "DELETE");
      toast.success("Rekening dihapus");
      setToDelete(null);
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus rekening");
      setToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Modal isOpen onClose={onClose} locked={saving || !!toDelete} icon={Wallet} size="lg" title="Rekening kas" description="Tempat uang agensi disimpan. Saldo awal = saldo saat mulai dicatat di sini." confirmDiscard={false}>
        <div className="space-y-4">
          {accounts.length === 0 && !draft && <EmptyState icon={Wallet} title="Belum ada rekening" description="Tambahkan rekening bank, e-wallet, atau kas tunai beserta saldonya hari ini." />}

          {accounts.length > 0 && (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {accounts.map((a) => {
                const Icon = ACCOUNT_ICON[a.type] ?? Wallet;
                return (
                  <li key={a.id} className={cn("flex items-center gap-3 px-3 py-3", a.archived && "opacity-60")}>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                      <Icon size={17} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 truncate text-sm font-semibold text-slate-900">
                        {a.name} {a.archived && <Badge tone="gray">Diarsipkan</Badge>}
                      </p>
                      <p className="text-xs text-slate-500">
                        {TYPE_LABEL[a.type]} · saldo awal {rupiah(a.opening_balance)} · saldo kini <span className="font-semibold tabular-nums text-slate-700">{rupiah(a.balance)}</span>
                      </p>
                    </div>
                    <IconButton icon={Pencil} label={`Ubah ${a.name}`} tone="primary" onClick={() => setDraft({ id: a.id, name: a.name, type: a.type, opening_balance: a.opening_balance, archived: a.archived })} />
                    <IconButton
                      icon={a.archived ? ArchiveRestore : Archive}
                      label={a.archived ? `Aktifkan ${a.name}` : `Arsipkan ${a.name}`}
                      onClick={() => save({ id: a.id, name: a.name, type: a.type, opening_balance: a.opening_balance, archived: !a.archived })}
                    />
                    <IconButton icon={Trash2} label={`Hapus ${a.name}`} tone="danger" onClick={() => setToDelete(a)} />
                  </li>
                );
              })}
            </ul>
          )}

          {draft ? (
            <div className="space-y-4 rounded-xl border border-primary/20 bg-primary/[0.03] p-4">
              <p className="text-sm font-semibold text-slate-900">{draft.id ? "Ubah rekening" : "Rekening baru"}</p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Nama" htmlFor="acc-name" required>
                  <input id="acc-name" value={draft.name} maxLength={80} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Contoh: BCA Jalcode" className={inputClass()} />
                </Field>
                <Field label="Jenis" htmlFor="acc-type">
                  <select id="acc-type" value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value as AccountType })} className={selectClass()}>
                    {(Object.keys(TYPE_LABEL) as AccountType[]).map((t) => (
                      <option key={t} value={t}>
                        {TYPE_LABEL[t]}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label="Saldo awal (Rp)" hint={draft.id ? "Mengubah saldo awal menggeser saldo kini dengan selisih yang sama. Tercatat di Riwayat Tim." : "Saldo rekening ini hari ini, sebelum transaksi pertama dicatat."}>
                <CurrencyInput value={draft.opening_balance} onChange={(v) => setDraft({ ...draft, opening_balance: v })} placeholder="0" className={cn(inputClass(), "tabular-nums")} />
              </Field>
              <div className="flex justify-end gap-2">
                {(accounts.length > 0 || draft.id) && (
                  <Button variant="secondary" onClick={() => setDraft(null)} disabled={saving}>
                    Batal
                  </Button>
                )}
                <Button icon={Save} onClick={() => save(draft)} loading={saving}>
                  Simpan rekening
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="secondary" icon={Plus} onClick={() => setDraft({ name: "", type: "bank", opening_balance: 0, archived: false })}>
              Tambah rekening
            </Button>
          )}
        </div>
      </Modal>

      <ConfirmModal
        isOpen={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={remove}
        title="Hapus rekening?"
        message="Rekening yang sudah punya transaksi tidak bisa dihapus; arsipkan saja agar riwayatnya tetap utuh."
        confirmText="Ya, hapus"
        isLoading={deleting}
      />
    </>
  );
}
