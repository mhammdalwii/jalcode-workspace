import { useMemo, useRef, useState } from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Info, Paperclip, Save, Wallet } from "lucide-react";
import toast from "react-hot-toast";
import CurrencyInput from "@/components/ui/CurrencyInput";
import { Button, Field, Modal, cn, inputClass, rupiah, selectClass } from "@/components/ui/kit";
import type { Invoice, Project, TeamMember } from "@/types";
import { financeRequest, todayISO, uploadReceipt, type FinanceAccount, type FinanceCategory, type FinanceTransaction, type TxType } from "@/utils/finance";

export interface TransactionPreset {
  type?: TxType;
  category?: string;
  invoiceId?: number;
}

interface TransactionModalProps {
  onClose: () => void;
  onSaved: () => void;
  /** Transaksi yang diubah (Founder); kosong = catat baru. */
  editing?: FinanceTransaction | null;
  preset?: TransactionPreset;
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  projects: Pick<Project, "id" | "title">[];
  invoices: Invoice[];
  teams: TeamMember[];
}

const TYPES: { id: TxType; label: string; icon: typeof ArrowDownLeft; tone: string }[] = [
  { id: "income", label: "Pemasukan", icon: ArrowDownLeft, tone: "text-emerald-700 bg-emerald-50 ring-emerald-200" },
  { id: "expense", label: "Pengeluaran", icon: ArrowUpRight, tone: "text-red-700 bg-red-50 ring-red-200" },
  { id: "transfer", label: "Pindah saldo", icon: ArrowLeftRight, tone: "text-blue-700 bg-blue-50 ring-blue-200" },
];

const DEFAULT_CATEGORY: Record<TxType, string> = { income: "client_payment", expense: "operational", transfer: "transfer" };

/** Catat atau ubah satu transaksi kas. */
/** Invoice lama yang ditandai Lunas tanpa pembayaran tercatat di kas. */
const isLegacyPaid = (i: Invoice) => i.status?.toLowerCase() === "paid" && !i.paid_amount;
/** Nominal maksimal yang boleh dicatat: sisa tagihan, atau nilai penuh untuk invoice lunas lama. */
const recordable = (i: Invoice) => (isLegacyPaid(i) ? i.amount : (i.remaining_amount ?? i.amount));

export default function TransactionModal({ onClose, onSaved, editing, preset, accounts, categories, projects, invoices, teams }: TransactionModalProps) {
  const isCommissionPayment = editing?.category === "commission" && !!editing.invoice_id;
  const activeAccounts = accounts.filter((a) => !a.archived || a.id === editing?.account_id || a.id === editing?.to_account_id);

  const [type, setType] = useState<TxType>(editing?.type ?? preset?.type ?? "income");
  const [category, setCategory] = useState(editing?.category ?? preset?.category ?? DEFAULT_CATEGORY[editing?.type ?? preset?.type ?? "income"]);
  const [date, setDate] = useState(editing?.date ?? todayISO());
  const [amount, setAmount] = useState(editing?.amount ?? 0);
  const [accountId, setAccountId] = useState(editing?.account_id ?? activeAccounts[0]?.id ?? 0);
  const [toAccountId, setToAccountId] = useState(editing?.to_account_id ?? 0);
  const [invoiceId, setInvoiceId] = useState(editing?.invoice_id ?? preset?.invoiceId ?? 0);
  const [projectId, setProjectId] = useState(editing?.project_id ?? 0);
  const [memberId, setMemberId] = useState(editing?.member_id ?? 0);
  const [description, setDescription] = useState(editing?.description ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Dua kelompok pilihan: invoice yang masih punya sisa tagihan, dan invoice lama yang ditandai Lunas
  // sebelum Kas & Laba dipakai (belum ada pembayaran tercatat) — pembayarannya masih boleh dicatat.
  const { openInvoices, legacyPaidInvoices } = useMemo(() => {
    const keep = (i: Invoice) => i.id === editing?.invoice_id || i.id === preset?.invoiceId;
    const legacy = invoices.filter((i) => isLegacyPaid(i) && !keep(i));
    const open = invoices.filter((i) => !isLegacyPaid(i) && ((i.remaining_amount ?? i.amount) > 0 || keep(i)));
    // Invoice transaksi yang sedang diubah selalu ada di daftar (walau sudah lunas)
    for (const i of invoices) if (keep(i) && isLegacyPaid(i)) open.push(i);
    return { openInvoices: open, legacyPaidInvoices: legacy };
  }, [invoices, editing?.invoice_id, preset?.invoiceId]);
  const selectedInvoice = invoices.find((i) => i.id === invoiceId);
  const selectedIsLegacy = !!selectedInvoice && isLegacyPaid(selectedInvoice);
  const invoiceRemaining = selectedInvoice
    ? recordable(selectedInvoice) + (editing?.invoice_id === invoiceId && editing?.category === "client_payment" ? editing.amount : 0)
    : 0;

  const typeCategories = categories.filter((c) => c.type === type);
  const currentCategory = categories.find((c) => c.key === category);
  const isClientPayment = type === "income" && category === "client_payment";
  const allowsMember = type === "expense" && (category === "commission" || category === "salary");

  const changeType = (t: TxType) => {
    setType(t);
    setCategory(DEFAULT_CATEGORY[t]);
    if (t !== "income") setInvoiceId(0);
  };

  const pickInvoice = (id: number) => {
    setInvoiceId(id);
    const inv = invoices.find((i) => i.id === id);
    if (inv && !amount) setAmount(recordable(inv));
  };

  const submit = async () => {
    if (!accountId) return toast.error("Pilih rekening");
    if (!amount) return toast.error("Isi nominal");
    if (type === "transfer" && (!toAccountId || toAccountId === accountId)) return toast.error("Pilih rekening tujuan yang berbeda");
    if (isClientPayment && !invoiceId) return toast.error("Pilih invoice yang dibayar");
    if (isClientPayment && amount > invoiceRemaining) return toast.error(`Nominal melebihi sisa tagihan (${rupiah(invoiceRemaining)})`);

    const body = {
      type,
      category: type === "transfer" ? "transfer" : category,
      date,
      amount,
      account_id: accountId,
      to_account_id: type === "transfer" ? toAccountId : null,
      invoice_id: isClientPayment || isCommissionPayment ? invoiceId || null : null,
      project_id: !isClientPayment && type !== "transfer" ? projectId || null : null,
      member_id: allowsMember ? memberId || null : null,
      description,
    };
    setSaving(true);
    try {
      const saved = await financeRequest<FinanceTransaction>(editing ? `/transactions/${editing.id}` : "/transactions", editing ? "PUT" : "POST", body);
      if (file) {
        try {
          await uploadReceipt(saved.id, file);
        } catch (err) {
          toast.error(`Transaksi tersimpan, tapi bukti gagal diunggah: ${err instanceof Error ? err.message : ""}`);
        }
      }
      toast.success(editing ? "Transaksi diperbarui" : "Transaksi dicatat");
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan transaksi");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      locked={saving}
      icon={Wallet}
      size="lg"
      title={editing ? "Ubah transaksi" : "Catat transaksi"}
      description={editing ? "Perubahan tercatat di Riwayat Tim." : "Uang masuk, uang keluar, atau pindah saldo antar rekening."}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button icon={Save} onClick={submit} loading={saving}>
            Simpan
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {!editing && !preset?.invoiceId && (
          <div role="radiogroup" aria-label="Jenis transaksi" className="grid grid-cols-3 gap-2">
            {TYPES.map(({ id, label, icon: Icon, tone }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={type === id}
                onClick={() => changeType(id)}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl px-2 py-3 text-xs font-semibold ring-1 transition sm:flex-row sm:justify-center sm:text-sm",
                  type === id ? tone : "bg-surface text-slate-500 ring-slate-200 hover:bg-slate-50",
                )}
              >
                <Icon size={16} /> {label}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Nominal (Rp)" required>
            <CurrencyInput value={amount} onChange={setAmount} placeholder="0" className={cn(inputClass(), "text-base font-semibold tabular-nums")} />
          </Field>
          <Field label="Tanggal" htmlFor="tx-date" required>
            <input id="tx-date" type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} className={inputClass()} />
          </Field>
        </div>

        {type !== "transfer" && !isCommissionPayment && (
          <Field label="Kategori" htmlFor="tx-category" required>
            <select id="tx-category" value={category} onChange={(e) => setCategory(e.target.value)} className={selectClass()} disabled={!!preset?.invoiceId}>
              {typeCategories.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </Field>
        )}
        {currentCategory && !currentCategory.business && type !== "transfer" && (
          <p className="flex items-start gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-700">
            <Info size={14} className="mt-px shrink-0" />
            {type === "income" ? "Setoran modal menambah saldo, tapi tidak dihitung sebagai pendapatan." : "Ambil pribadi mengurangi saldo, tapi tidak dihitung sebagai biaya usaha."}
          </p>
        )}

        {isClientPayment && (
          <Field label="Invoice yang dibayar" htmlFor="tx-invoice" required hint={selectedInvoice ? `Sisa tagihan ${rupiah(invoiceRemaining)} dari ${rupiah(selectedInvoice.amount)}` : undefined}>
            <div className="flex gap-2">
              <select id="tx-invoice" value={invoiceId} onChange={(e) => pickInvoice(Number(e.target.value))} className={selectClass()} disabled={!!preset?.invoiceId}>
                <option value={0}>{openInvoices.length || legacyPaidInvoices.length ? "Pilih invoice…" : "Belum ada invoice"}</option>
                {openInvoices.length > 0 && (
                  <optgroup label="Belum lunas">
                    {openInvoices.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.invoice_number} · {i.client_name || i.project_title} · sisa {rupiah(recordable(i))}
                      </option>
                    ))}
                  </optgroup>
                )}
                {legacyPaidInvoices.length > 0 && (
                  <optgroup label="Sudah lunas, belum tercatat di kas">
                    {legacyPaidInvoices.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.invoice_number} · {i.client_name || i.project_title} · {rupiah(i.amount)}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              {selectedInvoice && amount !== invoiceRemaining && (
                <Button variant="secondary" onClick={() => setAmount(invoiceRemaining)} className="h-10 shrink-0">
                  Lunasi
                </Button>
              )}
            </div>
          </Field>
        )}
        {isClientPayment && !openInvoices.length && !legacyPaidInvoices.length && (
          <p className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            <Info size={14} className="mt-px shrink-0" />
            Belum ada invoice. Buat invoice di menu Data Tagihan terlebih dahulu, lalu catat pembayarannya di sini.
          </p>
        )}
        {isClientPayment && selectedIsLegacy && (
          <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <Info size={14} className="mt-px shrink-0" />
            Invoice ini sudah ditandai lunas sebelum Kas & Laba dipakai. Catat hanya bila uangnya belum termasuk saldo awal rekening, agar tidak terhitung dua kali. Catat nilai penuh supaya statusnya tetap Lunas.
          </p>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={type === "transfer" ? "Dari rekening" : type === "income" ? "Masuk ke rekening" : "Dibayar dari rekening"} htmlFor="tx-account" required>
            <select id="tx-account" value={accountId} onChange={(e) => setAccountId(Number(e.target.value))} className={selectClass()}>
              <option value={0}>Pilih rekening…</option>
              {activeAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} · {rupiah(a.balance)}
                </option>
              ))}
            </select>
          </Field>
          {type === "transfer" ? (
            <Field label="Ke rekening" htmlFor="tx-to" required>
              <select id="tx-to" value={toAccountId} onChange={(e) => setToAccountId(Number(e.target.value))} className={selectClass()}>
                <option value={0}>Pilih rekening…</option>
                {activeAccounts
                  .filter((a) => a.id !== accountId)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </Field>
          ) : !isClientPayment && !isCommissionPayment ? (
            <Field label="Proyek terkait" htmlFor="tx-project" hint="Opsional. Dipakai untuk menghitung untung per proyek.">
              <select id="tx-project" value={projectId} onChange={(e) => setProjectId(Number(e.target.value))} className={selectClass()}>
                <option value={0}>Tidak terkait proyek</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
        </div>

        {allowsMember && !isCommissionPayment && (
          <Field label="Anggota" htmlFor="tx-member" hint="Opsional.">
            <select id="tx-member" value={memberId} onChange={(e) => setMemberId(Number(e.target.value))} className={selectClass()}>
              <option value={0}>Tidak dipilih</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
        )}

        <Field label="Keterangan" htmlFor="tx-desc">
          <input id="tx-desc" value={description} maxLength={255} onChange={(e) => setDescription(e.target.value)} placeholder={type === "expense" ? "Contoh: Perpanjang domain klien A" : "Contoh: DP proyek website"} className={inputClass()} />
        </Field>

        {(!editing || !editing.receipt_url) && (
          <Field label="Bukti transfer / nota" hint="Opsional. Foto atau PDF, maks 5 MB.">
            <button type="button" onClick={() => fileRef.current?.click()} className="flex w-full items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2.5 text-left text-sm text-slate-600 transition hover:border-primary/40 hover:bg-slate-50">
              <Paperclip size={15} className="shrink-0 text-slate-400" />
              <span className="truncate">{file ? file.name : "Pilih file…"}</span>
            </button>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,application/pdf" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </Field>
        )}
      </div>
    </Modal>
  );
}
