import { useState } from "react";
import { useSWRConfig } from "swr";
import { ChevronLeft, ChevronRight, FileBarChart, HandCoins, Lock, LockOpen, Landmark, Plus, Receipt, Settings2, ShieldCheck, TrendingDown, TrendingUp, Wallet, type LucideIcon } from "lucide-react";
import toast from "react-hot-toast";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { Badge, Button, EmptyState, cn, rupiah } from "@/components/ui/kit";
import type { Invoice, Project, TeamMember } from "@/types";
import { currentMonth, dayLabel, financeRequest, isFinanceKey, monthLabel, shiftMonth, useFinanceAccounts, useFinanceLocks, useFinanceMeta, useFinanceSummary, type FinanceTransaction, type MonthTotals } from "@/utils/finance";
import AccountsModal, { ACCOUNT_ICON } from "./AccountsModal";
import CommissionsPanel from "./CommissionsPanel";
import MonthlyReportModal from "./MonthlyReportModal";
import ProjectProfitPanel from "./ProjectProfitPanel";
import TransactionModal, { type TransactionPreset } from "./TransactionModal";
import TransactionsPanel from "./TransactionsPanel";

interface FinanceViewProps {
  isFounder: boolean;
  projects: Project[];
  invoices: Invoice[];
  teams: TeamMember[];
  /** Status & sisa invoice ikut berubah setelah pembayaran: segarkan data dashboard. */
  onInvoicesChanged: () => void;
  onOpenInvoices: () => void;
  onOpenProject: (projectId: number) => void;
}

type Tab = "transactions" | "commissions" | "projects";

/** Menu Keuangan: saldo, untung bulanan, piutang, komisi terutang, dan catatan kas. */
export default function FinanceView({ isFounder, projects, invoices, teams, onInvoicesChanged, onOpenInvoices, onOpenProject }: FinanceViewProps) {
  const [month, setMonth] = useState(currentMonth());
  const [tab, setTab] = useState<Tab>("transactions");
  const [txModal, setTxModal] = useState<{ editing?: FinanceTransaction | null; preset?: TransactionPreset } | null>(null);
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [lockAction, setLockAction] = useState<"lock" | "unlock" | null>(null);
  const [lockBusy, setLockBusy] = useState(false);
  const { locks } = useFinanceLocks();
  const { mutate } = useSWRConfig();
  const { data: summary, error } = useFinanceSummary(month);
  const { accounts } = useFinanceAccounts();
  const { categories } = useFinanceMeta();

  const refresh = () => {
    void mutate(isFinanceKey);
    onInvoicesChanged();
  };

  const isThisMonth = month === currentMonth();
  const lock = locks.find((l) => l.month === month) ?? null;
  const canLock = month < currentMonth();

  const toggleLock = async () => {
    setLockBusy(true);
    try {
      if (lockAction === "lock") await financeRequest("/locks", "POST", { month });
      else await financeRequest(`/locks/${month}`, "DELETE");
      toast.success(lockAction === "lock" ? `Buku ${monthLabel(month)} ditutup` : `Kunci ${monthLabel(month)} dibuka`);
      setLockAction(null);
      void mutate(isFinanceKey);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengubah status tutup buku");
    } finally {
      setLockBusy(false);
    }
  };
  const m = summary?.month;
  const hasAccounts = accounts.length > 0;
  const unpaid = summary?.commissions_unpaid;

  if (error) {
    return (
      <Card>
        <EmptyState icon={Wallet} title="Gagal memuat keuangan" description={error.message} />
      </Card>
    );
  }

  return (
    <div className="animate-in space-y-5">
      {/* KEPALA: bulan & aksi */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex items-center gap-1 self-start rounded-xl border border-slate-200/70 bg-surface p-1 shadow-sm">
          <IconNav label="Bulan sebelumnya" icon={ChevronLeft} onClick={() => setMonth(shiftMonth(month, -1))} />
          <span className="min-w-36 px-2 text-center text-sm font-semibold capitalize text-slate-800">{monthLabel(month)}</span>
          <IconNav label="Bulan berikutnya" icon={ChevronRight} onClick={() => setMonth(shiftMonth(month, 1))} disabled={isThisMonth} />
        </div>
        {lock && (
          <span className="self-start sm:mr-auto sm:self-center" title={`Ditutup ${dayLabel(lock.locked_at.slice(0, 10))}${lock.locked_by_name ? ` oleh ${lock.locked_by_name}` : ""}`}>
            <Badge tone="gray">
              <Lock size={12} /> Buku ditutup
            </Badge>
          </span>
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon={FileBarChart} onClick={() => setReportOpen(true)} disabled={!hasAccounts}>
            Laporan bulanan
          </Button>
          {isFounder && canLock && hasAccounts && (
            <Button variant="secondary" icon={lock ? LockOpen : Lock} onClick={() => setLockAction(lock ? "unlock" : "lock")}>
              {lock ? "Buka kunci" : "Tutup buku"}
            </Button>
          )}
          {isFounder && (
            <Button variant="secondary" icon={Settings2} onClick={() => setAccountsOpen(true)}>
              Rekening
            </Button>
          )}
          <Button icon={Plus} onClick={() => setTxModal({})} disabled={!hasAccounts}>
            Catat transaksi
          </Button>
        </div>
      </div>

      {summary && !hasAccounts && (
        <Card className="p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/[0.07] text-primary">
              <Landmark size={20} />
            </span>
            <div className="flex-1">
              <p className="font-semibold text-slate-900">Mulai dengan rekening & saldo awal</p>
              <p className="mt-0.5 text-sm text-slate-500">
                Masukkan setiap rekening bank, e-wallet, dan kas tunai beserta saldonya hari ini. Setelah itu, setiap uang masuk dan keluar dicatat di sini, termasuk pembayaran invoice dan komisi tim.
              </p>
            </div>
            {isFounder ? (
              <Button icon={Plus} onClick={() => setAccountsOpen(true)}>
                Tambah rekening
              </Button>
            ) : (
              <p className="text-xs font-medium text-amber-700">Minta Founder menambahkan rekening.</p>
            )}
          </div>
        </Card>
      )}

      {/* ANGKA UTAMA */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={Wallet} tone="bg-primary/[0.07] text-primary" label="Total saldo" value={summary ? rupiah(summary.total_balance) : null} hint={summary && unpaid && unpaid.amount > 0 ? `Aman dipakai ${rupiah(summary.safe_balance)} (setelah komisi tim)` : "Semua rekening"} />
        <Stat
          icon={m && m.profit < 0 ? TrendingDown : TrendingUp}
          tone={m && m.profit < 0 ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-600"}
          label={`Untung ${monthLabel(month, "short")}`}
          value={m ? rupiah(m.profit) : null}
          valueClass={m && m.profit < 0 ? "text-red-700" : undefined}
          hint={m ? `Masuk ${rupiah(m.income)} · Keluar ${rupiah(m.expense)}` : ""}
        />
        <Stat icon={Receipt} tone="bg-amber-50 text-amber-600" label="Belum dibayar klien" value={summary ? rupiah(summary.receivables.amount) : null} hint={summary ? `${summary.receivables.count} invoice` : ""} onClick={onOpenInvoices} />
        <Stat
          icon={HandCoins}
          tone="bg-violet-50 text-violet-600"
          label="Komisi tim belum dibayar"
          value={unpaid ? rupiah(unpaid.amount) : null}
          hint={unpaid ? (unpaid.ready_amount > 0 ? `${rupiah(unpaid.ready_amount)} siap dibayar` : `${unpaid.count} komisi`) : ""}
          onClick={() => setTab("commissions")}
        />
      </div>

      {/* REKENING & REKAP BULAN */}
      {summary && hasAccounts && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <Card className="p-4 lg:col-span-1">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Saldo per rekening</p>
            <ul className="space-y-2.5">
              {summary.accounts.map((a) => {
                const Icon = ACCOUNT_ICON[a.type] ?? Wallet;
                return (
                  <li key={a.id} className="flex items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                      <Icon size={15} />
                    </span>
                    <span className={cn("min-w-0 flex-1 truncate text-sm text-slate-700", a.archived && "text-slate-400")}>{a.name}</span>
                    <span className={cn("text-sm font-semibold tabular-nums", a.balance < 0 ? "text-red-700" : "text-slate-900")}>{rupiah(a.balance)}</span>
                  </li>
                );
              })}
            </ul>
          </Card>
          <Card className="p-4 lg:col-span-2">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">6 bulan terakhir</p>
            <TrendTable trend={summary.trend} current={month} />
            {m && (m.capital_in > 0 || m.owner_draw > 0) && (
              <p className="mt-3 flex items-start gap-2 text-xs text-slate-500">
                <ShieldCheck size={14} className="mt-px shrink-0 text-slate-400" />
                Bulan ini juga ada setoran modal {rupiah(m.capital_in)} dan ambil pribadi {rupiah(m.owner_draw)}; keduanya memengaruhi saldo tapi tidak dihitung ke untung.
              </p>
            )}
          </Card>
        </div>
      )}

      {/* TAB */}
      <Card>
        <div role="tablist" aria-label="Data keuangan" className="flex gap-1 overflow-x-auto border-b border-slate-100 px-3 pt-2">
          {(
            [
              ["transactions", "Transaksi"],
              ["commissions", `Komisi tim${unpaid && unpaid.count > 0 ? ` (${unpaid.count})` : ""}`],
              ["projects", "Untung per proyek"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn("-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium transition", tab === id ? "border-primary text-primary" : "border-transparent text-slate-500 hover:text-slate-800")}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === "transactions" && <TransactionsPanel month={month} accounts={accounts} isFounder={isFounder} locked={!!lock} onEdit={(t) => setTxModal({ editing: t })} onChanged={refresh} />}
        {tab === "commissions" && <CommissionsPanel accounts={accounts} isFounder={isFounder} onChanged={refresh} />}
        {tab === "projects" && <ProjectProfitPanel onOpenProject={onOpenProject} />}
      </Card>

      {txModal && (
        <TransactionModal
          editing={txModal.editing}
          preset={txModal.preset}
          accounts={accounts}
          categories={categories}
          projects={projects}
          invoices={invoices}
          teams={teams}
          onClose={() => setTxModal(null)}
          onSaved={refresh}
        />
      )}
      <ConfirmModal
        isOpen={!!lockAction}
        onClose={() => setLockAction(null)}
        onConfirm={toggleLock}
        title={lockAction === "lock" ? `Tutup buku ${monthLabel(month)}?` : `Buka kunci ${monthLabel(month)}?`}
        message={
          lockAction === "lock"
            ? "Transaksi bulan ini tidak bisa lagi ditambah, diubah, atau dihapus, dan laporan bulanannya ditandai final. Anda bisa membuka kuncinya lagi bila perlu koreksi."
            : "Transaksi bulan ini bisa diubah lagi, dan laporan yang sudah dicetak mungkin tidak sama lagi dengan data. Tindakan ini tercatat di Riwayat Tim."
        }
        confirmText={lockAction === "lock" ? "Ya, tutup buku" : "Ya, buka kunci"}
        isLoading={lockBusy}
      />
      {reportOpen && <MonthlyReportModal month={month} onClose={() => setReportOpen(false)} />}
      {accountsOpen && <AccountsModal accounts={accounts} onClose={() => setAccountsOpen(false)} onChanged={refresh} />}
    </div>
  );
}

function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("overflow-hidden rounded-2xl border border-slate-200/70 bg-surface shadow-[0_1px_2px_rgba(15,23,42,0.04)]", className)}>{children}</div>;
}

function IconNav({ label, icon: Icon, onClick, disabled }: { label: string; icon: LucideIcon; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} disabled={disabled} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:pointer-events-none disabled:opacity-30">
      <Icon size={16} />
    </button>
  );
}

function Stat({ icon: Icon, tone, label, value, hint, valueClass, onClick }: { icon: LucideIcon; tone: string; label: string; value: string | null; hint?: string; valueClass?: string; onClick?: () => void }) {
  const body = (
    <>
      <div className="flex items-center gap-2.5">
        <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", tone)}>
          <Icon size={16} />
        </span>
        <span className="text-xs font-medium text-slate-500">{label}</span>
      </div>
      {value === null ? <div className="mt-3 h-7 w-32 animate-pulse rounded bg-slate-100" /> : <p className={cn("mt-2.5 text-xl font-bold tabular-nums tracking-tight text-slate-900 sm:text-2xl", valueClass)}>{value}</p>}
      {hint && <p className="mt-0.5 truncate text-xs text-slate-500">{hint}</p>}
    </>
  );
  const cls = "rounded-2xl border border-slate-200/70 bg-surface p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)]";
  return onClick ? (
    <button type="button" onClick={onClick} className={cn(cls, "transition hover:border-slate-300 hover:shadow-sm")}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function TrendTable({ trend, current }: { trend: MonthTotals[]; current: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px] text-sm">
        <thead>
          <tr className="text-left text-xs text-slate-400">
            <th className="pb-2 font-medium">Bulan</th>
            <th className="pb-2 text-right font-medium">Masuk</th>
            <th className="pb-2 text-right font-medium">Keluar</th>
            <th className="pb-2 text-right font-medium">Untung</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {trend.map((t) => (
            <tr key={t.month} className={cn(t.month === current && "font-semibold")}>
              <td className="py-1.5 capitalize text-slate-700">{monthLabel(t.month, "short")}</td>
              <td className="py-1.5 text-right tabular-nums text-emerald-700">{rupiah(t.income)}</td>
              <td className="py-1.5 text-right tabular-nums text-red-700">{rupiah(t.expense)}</td>
              <td className={cn("py-1.5 text-right tabular-nums", t.profit < 0 ? "text-red-700" : "text-slate-900")}>{rupiah(t.profit)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
