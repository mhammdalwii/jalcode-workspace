import { useMemo } from "react";
import { AlertCircle, ArrowRight, CheckCircle2, Clock, Wallet } from "lucide-react";
import type { Project, Invoice } from "@/types";
import type { TabId } from "@/components/dashboard/navigation";

interface DashboardOverviewProps {
  projects: Project[];
  invoices: Invoice[];
  onNavigate?: (tab: TabId) => void;
  onOpenProject?: (project: Project) => void;
  /** Tampilkan kartu keuangan (hanya Admin/Founder). */
  showFinance?: boolean;
  /** Untuk Member: kartu proyek berjalan hanya berisi proyek yang ia tangani. */
  currentUserId?: number | null;
}

const rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
const compactRupiah = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 });
const shortDate = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" });

const formatCompact = (value: number) => `Rp ${compactRupiah.format(value)}`;

const PROJECT_STATUS = [
  { key: "Antrean", label: "Antrean", color: "#f59e0b", match: ["Antrean", "Ide"] },
  { key: "Proses", label: "Proses", color: "#004ed6", match: ["Proses", "Drafting"] },
  { key: "Revisi", label: "Revisi", color: "#ef4444", match: ["Revisi", "Review"] },
  { key: "Selesai", label: "Selesai", color: "#10b981", match: ["Selesai", "Publish"] },
];

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-slate-200/70 bg-surface p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${className}`}>{children}</section>;
}

function CardHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div>
        <h3 className="text-[15px] font-semibold text-slate-900">{title}</h3>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

function LinkButton({ onClick, children }: { onClick?: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-primary transition hover:bg-primary/5">
      {children} <ArrowRight size={13} />
    </button>
  );
}

/** Donut ringan berbasis SVG (menggantikan recharts agar bundle jauh lebih kecil). */
function Donut({ data, total }: { data: { label: string; value: number; color: string }[]; total: number }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <svg viewBox="0 0 140 140" className="h-40 w-40 shrink-0 -rotate-90" role="img" aria-label="Distribusi status proyek">
      <circle cx="70" cy="70" r={radius} fill="none" className="stroke-slate-100" strokeWidth="16" />
      {total > 0 &&
        data.map((d) => {
          if (d.value === 0) return null;
          const length = (d.value / total) * circumference;
          const gap = data.filter((x) => x.value > 0).length > 1 ? 3 : 0;
          const el = (
            <circle
              key={d.label}
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke={d.color}
              strokeWidth="16"
              strokeLinecap="butt"
              strokeDasharray={`${Math.max(length - gap, 0)} ${circumference}`}
              strokeDashoffset={-offset}
            >
              <title>{`${d.label}: ${d.value}`}</title>
            </circle>
          );
          offset += length;
          return el;
        })}
    </svg>
  );
}

export default function DashboardOverview({ projects, invoices, onNavigate, onOpenProject, showFinance = true, currentUserId = null }: DashboardOverviewProps) {
  const projectStats = useMemo(() => PROJECT_STATUS.map((s) => ({ ...s, value: projects.filter((p) => s.match.includes(p.status)).length })), [projects]);
  const totalProjects = projectStats.reduce((sum, s) => sum + s.value, 0);
  const doneRate = totalProjects ? Math.round(((projectStats.find((s) => s.key === "Selesai")?.value ?? 0) / totalProjects) * 100) : 0;

  const finance = useMemo(() => {
    const sum = (status: string) => invoices.filter((i) => i.status === status).reduce((acc, i) => acc + (Number(i.amount) || 0), 0);
    const paid = sum("Paid");
    const unpaid = sum("Unpaid");
    const overdue = sum("Overdue");
    return { paid, unpaid, overdue, total: paid + unpaid + overdue };
  }, [invoices]);

  const pendingInvoices = useMemo(
    () =>
      invoices
        .filter((i) => i.status !== "Paid")
        .sort((a, b) => (a.status === "Overdue" ? -1 : 0) - (b.status === "Overdue" ? -1 : 0) || new Date(a.due_date).getTime() - new Date(b.due_date).getTime())
        .slice(0, 5),
    [invoices],
  );

  const activeProjects = useMemo(() => {
    const pool = showFinance ? projects : projects.filter((p) => p.team_members?.some((m) => m.id === currentUserId));
    return pool.filter((p) => p.status === "Proses" || p.status === "Revisi").slice(0, 5);
  }, [projects, showFinance, currentUserId]);

  const financeRows = [
    { label: "Lunas", value: finance.paid, color: "bg-emerald-500", text: "text-emerald-600", icon: CheckCircle2 },
    { label: "Belum dibayar", value: finance.unpaid, color: "bg-amber-400", text: "text-amber-600", icon: Clock },
    { label: "Jatuh tempo", value: finance.overdue, color: "bg-red-500", text: "text-red-600", icon: AlertCircle },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      {/* ARUS KAS */}
      {showFinance && (
      <Card className="lg:col-span-3">
        <CardHeader title="Arus Kas & Penagihan" subtitle="Status pembayaran seluruh tagihan klien" action={<LinkButton onClick={() => onNavigate?.("invoices")}>Lihat tagihan</LinkButton>} />

        <div className="flex items-end gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/[0.07] text-primary">
            <Wallet size={20} />
          </span>
          <div>
            <p className="text-xs font-medium text-slate-500">Total nilai tagihan</p>
            <p className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">{rupiah.format(finance.total)}</p>
          </div>
        </div>

        {/* Bar bertumpuk */}
        <div className="mt-5 flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
          {finance.total > 0 &&
            financeRows.map((row) => (row.value > 0 ? <div key={row.label} className={`${row.color} h-full transition-[width] duration-500`} style={{ width: `${(row.value / finance.total) * 100}%` }} title={`${row.label}: ${rupiah.format(row.value)}`} /> : null))}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {financeRows.map(({ label, value, color, text, icon: Icon }) => (
            <div key={label} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <span className={`h-2 w-2 rounded-full ${color}`} />
                {label}
              </div>
              <p className="mt-1.5 text-lg font-bold text-slate-900 tabular-nums" title={rupiah.format(value)}>
                {formatCompact(value)}
              </p>
              <p className={`mt-0.5 flex items-center gap-1 text-xs ${text}`}>
                <Icon size={12} />
                {finance.total ? Math.round((value / finance.total) * 100) : 0}% dari total
              </p>
            </div>
          ))}
        </div>
      </Card>
      )}

      {/* STATUS PROYEK */}
      <Card className="lg:col-span-2">
        <CardHeader title="Status Proyek" subtitle={`${doneRate}% proyek telah selesai`} action={<LinkButton onClick={() => onNavigate?.("projects")}>Buka</LinkButton>} />
        {totalProjects === 0 ? (
          <div className="flex h-40 items-center justify-center text-sm text-slate-400">Belum ada data proyek</div>
        ) : (
          <div className="flex flex-col items-center gap-5 sm:flex-row lg:flex-col xl:flex-row">
            <div className="relative">
              <Donut data={projectStats} total={totalProjects} />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-bold text-slate-900 tabular-nums">{totalProjects}</span>
                <span className="text-xs text-slate-500">proyek</span>
              </div>
            </div>
            <ul className="w-full space-y-2">
              {projectStats.map((s) => (
                <li key={s.key} className="flex items-center justify-between rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50">
                  <span className="flex items-center gap-2 text-slate-600">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
                    {s.label}
                  </span>
                  <span className="font-semibold text-slate-900 tabular-nums">{s.value}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      {/* TAGIHAN PERLU DITINDAKLANJUTI */}
      {showFinance && (
      <Card className="lg:col-span-3">
        <CardHeader title="Tagihan perlu ditindaklanjuti" subtitle="Belum dibayar & jatuh tempo, terdekat lebih dulu" />
        {pendingInvoices.length === 0 ? (
          <EmptyHint icon={<CheckCircle2 size={18} />} text="Semua tagihan sudah lunas. Mantap!" />
        ) : (
          <ul className="-mx-2 divide-y divide-slate-100">
            {pendingInvoices.map((inv) => (
              <li key={inv.id}>
                <button onClick={() => onNavigate?.("invoices")} className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left transition hover:bg-slate-50">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${inv.status === "Overdue" ? "bg-red-500" : "bg-amber-400"}`} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">{inv.client_name || inv.project_title}</p>
                    <p className="truncate text-xs text-slate-500">
                      {inv.invoice_number}
                      {inv.due_date && !Number.isNaN(new Date(inv.due_date).getTime()) && <> · jatuh tempo {shortDate.format(new Date(inv.due_date))}</>}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold text-slate-900 tabular-nums">{formatCompact(Number(inv.amount) || 0)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      )}

      {/* PROYEK BERJALAN */}
      <Card className={showFinance ? "lg:col-span-2" : "lg:col-span-3"}>
        <CardHeader title={showFinance ? "Sedang dikerjakan" : "Proyek saya"} subtitle={showFinance ? "Proyek dalam proses & revisi" : "Proyek yang kamu tangani, sedang proses & revisi"} />
        {activeProjects.length === 0 ? (
          <EmptyHint icon={<Clock size={18} />} text="Tidak ada proyek yang sedang berjalan." />
        ) : (
          <ul className="-mx-2 space-y-0.5">
            {activeProjects.map((p) => (
              <li key={p.id}>
                <button onClick={() => (onOpenProject ? onOpenProject(p) : onNavigate?.("projects"))} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition hover:bg-slate-50">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-600">{p.title.charAt(0).toUpperCase()}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">{p.title}</p>
                    <p className="truncate text-xs text-slate-500">{p.client?.company || p.category}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${p.status === "Revisi" ? "bg-red-50 text-red-600" : "bg-primary/[0.07] text-primary"}`}>{p.status}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function EmptyHint({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-200 px-4 py-6 text-sm text-slate-500">
      <span className="text-slate-400">{icon}</span>
      {text}
    </div>
  );
}
