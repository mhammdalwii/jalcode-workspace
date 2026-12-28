import { forwardRef, type ReactNode } from "react";
import DocumentShell, { DocLabel, DocSection, InfoBox, formatRupiah } from "./DocumentShell";
import { cn } from "@/components/ui/kit";
import { DEFAULT_COMPANY, type CompanyInfo } from "@/utils/company";
import type { MonthlyReport } from "@/utils/finance";

interface MonthlyReportProps {
  report: MonthlyReport;
  company?: CompanyInfo;
}

const longDate = (ymd: string) => {
  const d = new Date(`${ymd.slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? ymd : d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
};
const shortDate = (ymd: string) => {
  const d = new Date(`${ymd.slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? ymd : d.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
};
const monthName = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("id-ID", { month: "long", year: "numeric" });
};

/** Perubahan terhadap bulan lalu, mis. "+12% dari Nov" atau "naik dari Rp 0". */
function change(now: number, before: number, prevLabel: string) {
  if (before === 0) return now === 0 ? `sama dengan ${prevLabel}` : `${prevLabel}: ${formatRupiah(0)}`;
  const pct = Math.round(((now - before) / Math.abs(before)) * 100);
  return `${pct > 0 ? "+" : ""}${pct}% dari ${prevLabel}`;
}

const TH = "px-2 py-1 font-semibold";
const TD = "px-2 py-[3px]";

function Table({ head, children, className }: { head: ReactNode; children: ReactNode; className?: string }) {
  return (
    <table className={cn("w-full border-collapse text-[10.5px] leading-snug", className)}>
      <thead>
        <tr className="border-b-[1.5px] border-doc-blue bg-doc-mist text-left text-doc-navy">{head}</tr>
      </thead>
      <tbody className="text-doc-navy">{children}</tbody>
    </table>
  );
}

function Kpi({ label, value, hint, negative }: { label: string; value: number; hint?: string; negative?: boolean }) {
  return (
    <div className="rounded-md border border-doc-line px-3 py-2.5">
      <DocLabel>{label}</DocLabel>
      <p className={cn("mt-1 text-[14px] font-semibold tabular-nums", negative ? "text-red-700" : "text-doc-navy")}>{formatRupiah(value)}</p>
      {hint && <p className="mt-0.5 text-[9px] text-doc-muted">{hint}</p>}
    </div>
  );
}

const TYPE_LABEL: Record<string, string> = { income: "Masuk", expense: "Keluar", transfer: "Pindah" };

/** Laporan keuangan bulanan (A4): ringkasan, laba rugi, arus kas, proyek, piutang, estimasi pajak, dan rincian transaksi. */
const MonthlyReportDocument = forwardRef<HTMLDivElement, MonthlyReportProps>(({ report, company = DEFAULT_COMPANY }, ref) => {
  const t = report.totals;
  const prev = report.previous;
  const prevLabel = monthName(prev.month).split(" ")[0].slice(0, 3);
  const [year, mon] = report.month.split("-");
  const number = `LAP/JC/${year}/${mon}`;
  const margin = t.income > 0 ? Math.round((t.profit / t.income) * 100) : null;

  const businessIncome = report.income_by_category.filter((c) => c.business);
  const businessExpense = report.expense_by_category.filter((c) => c.business);
  const nonBusiness = [...report.income_by_category, ...report.expense_by_category].filter((c) => !c.business);

  const acc = report.accounts.reduce((s, a) => ({ opening: s.opening + a.opening, in: s.in + a.in, out: s.out + a.out, closing: s.closing + a.closing }), { opening: 0, in: 0, out: 0, closing: 0 });
  const receivable = report.receivables.reduce((s, r) => s + r.remaining, 0);
  const overdue = report.receivables.filter((r) => r.overdue).reduce((s, r) => s + r.remaining, 0);
  const projectTotal = report.income_by_project.reduce((s, p) => s + p.amount, 0);

  return (
    <DocumentShell
      ref={ref}
      company={company}
      label="laporan bulanan"
      title="Laporan Keuangan"
      docNumber={number}
      meta={[
        { label: "Periode", value: <span className="capitalize">{monthName(report.month)}</span> },
        { label: "Tanggal", value: `${shortDate(report.start)} – ${longDate(report.end)}` },
        { label: "Disusun", value: longDate(report.generated_at) },
        { label: "Status", value: report.lock ? `Final · tutup buku ${longDate(report.lock.locked_at)}` : "Sementara" },
      ]}
    >
      <DocSection number="01" title="Ringkasan">
        <div className="grid grid-cols-4 gap-2.5">
          <Kpi label="Pendapatan usaha" value={t.income} hint={change(t.income, prev.income, prevLabel)} />
          <Kpi label="Biaya usaha" value={t.expense} hint={change(t.expense, prev.expense, prevLabel)} />
          <Kpi label="Laba bersih" value={t.profit} negative={t.profit < 0} hint={margin === null ? "Belum ada pendapatan" : `Margin ${margin}%`} />
          <Kpi label="Saldo kas akhir" value={acc.closing} negative={acc.closing < 0} hint={`Awal bulan ${formatRupiah(acc.opening)}`} />
        </div>
        <p className="mt-2.5 text-[10.5px] text-doc-muted">
          {report.invoiced.count > 0 ? `${report.invoiced.count} invoice diterbitkan senilai ${formatRupiah(report.invoiced.amount)}. ` : "Tidak ada invoice baru yang diterbitkan. "}
          {receivable > 0 ? `Piutang per akhir bulan ${formatRupiah(receivable)}${overdue > 0 ? `, ${formatRupiah(overdue)} di antaranya lewat jatuh tempo` : ""}.` : "Tidak ada piutang per akhir bulan."}
          {report.commissions.paid_count > 0 && ` Komisi tim dibayar ${formatRupiah(report.commissions.paid_amount)} (${report.commissions.paid_count} komisi).`}
        </p>
      </DocSection>

      <DocSection number="02" title="Laba Rugi">
        <Table
          head={
            <>
              <th className={TH}>Pos</th>
              <th className={cn(TH, "w-36 text-right")}>Bulan ini</th>
            </>
          }
        >
          <tr className="border-b border-doc-line">
            <td colSpan={2} className={cn(TD, "doc-mono pt-2 text-[8.5px] uppercase tracking-[0.12em] text-doc-muted")}>
              Pendapatan usaha
            </td>
          </tr>
          {businessIncome.length === 0 && (
            <tr className="border-b border-doc-line">
              <td className={cn(TD, "pl-4 text-doc-muted")}>Belum ada pendapatan</td>
              <td className={cn(TD, "text-right tabular-nums")}>{formatRupiah(0)}</td>
            </tr>
          )}
          {businessIncome.map((c) => (
            <tr key={c.category} className="border-b border-doc-line">
              <td className={cn(TD, "pl-4")}>{c.label}</td>
              <td className={cn(TD, "text-right tabular-nums")}>{formatRupiah(c.amount)}</td>
            </tr>
          ))}
          <tr className="border-b border-doc-line font-semibold">
            <td className={TD}>Total pendapatan</td>
            <td className={cn(TD, "text-right tabular-nums")}>{formatRupiah(t.income)}</td>
          </tr>
          <tr className="border-b border-doc-line">
            <td colSpan={2} className={cn(TD, "doc-mono pt-3 text-[8.5px] uppercase tracking-[0.12em] text-doc-muted")}>
              Biaya usaha
            </td>
          </tr>
          {businessExpense.length === 0 && (
            <tr className="border-b border-doc-line">
              <td className={cn(TD, "pl-4 text-doc-muted")}>Belum ada biaya</td>
              <td className={cn(TD, "text-right tabular-nums")}>{formatRupiah(0)}</td>
            </tr>
          )}
          {businessExpense.map((c) => (
            <tr key={c.category} className="border-b border-doc-line">
              <td className={cn(TD, "pl-4")}>{c.label}</td>
              <td className={cn(TD, "text-right tabular-nums")}>({formatRupiah(c.amount)})</td>
            </tr>
          ))}
          <tr className="border-b border-doc-line font-semibold">
            <td className={TD}>Total biaya</td>
            <td className={cn(TD, "text-right tabular-nums")}>({formatRupiah(t.expense)})</td>
          </tr>
          <tr className="border-b-[1.5px] border-doc-navy text-[11.5px] font-bold">
            <td className={cn(TD, "py-1.5")}>Laba bersih</td>
            <td className={cn(TD, "py-1.5 text-right tabular-nums", t.profit < 0 && "text-red-700")}>{formatRupiah(t.profit)}</td>
          </tr>
        </Table>
        {nonBusiness.length > 0 && (
          <p className="mt-2 text-[10px] text-doc-muted">
            Di luar laba rugi (uang pemilik, memengaruhi saldo):{" "}
            {nonBusiness.map((c, i) => (
              <span key={c.category}>
                {i > 0 && " · "}
                {c.label} {formatRupiah(c.amount)}
              </span>
            ))}
            .
          </p>
        )}
      </DocSection>

      <DocSection number="03" title="Estimasi Pajak" className="break-inside-avoid">
        <InfoBox>
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 text-[11px]">
            <dt className="text-doc-muted">Omzet bruto (pendapatan usaha diterima)</dt>
            <dd className="text-right tabular-nums">{formatRupiah(report.tax.omzet)}</dd>
            <dt className="text-doc-muted">Tarif PPh Final UMKM (PP 55/2022)</dt>
            <dd className="text-right tabular-nums">{(report.tax.rate * 100).toLocaleString("id-ID")}%</dd>
            <dt className="font-semibold text-doc-navy">Estimasi PPh Final</dt>
            <dd className="text-right font-semibold tabular-nums text-doc-navy">{formatRupiah(report.tax.pph_final)}</dd>
          </dl>
          <p className="mt-2 text-[9.5px] text-doc-muted">Disetor paling lambat {longDate(report.tax.due_date)}. Angka ini estimasi dari uang yang diterima; pastikan dengan konsultan pajak sebelum menyetor.</p>
        </InfoBox>
      </DocSection>

      <DocSection number="04" title="Arus Kas per Rekening" className="break-inside-avoid">
        <Table
          head={
            <>
              <th className={TH}>Rekening</th>
              <th className={cn(TH, "text-right")}>Saldo awal</th>
              <th className={cn(TH, "text-right")}>Masuk</th>
              <th className={cn(TH, "text-right")}>Keluar</th>
              <th className={cn(TH, "text-right")}>Saldo akhir</th>
            </>
          }
        >
          {report.accounts.map((a) => (
            <tr key={a.id} className="border-b border-doc-line">
              <td className={TD}>{a.name}</td>
              <td className={cn(TD, "text-right tabular-nums")}>{formatRupiah(a.opening)}</td>
              <td className={cn(TD, "text-right tabular-nums")}>{formatRupiah(a.in)}</td>
              <td className={cn(TD, "text-right tabular-nums")}>{formatRupiah(a.out)}</td>
              <td className={cn(TD, "text-right font-semibold tabular-nums", a.closing < 0 && "text-red-700")}>{formatRupiah(a.closing)}</td>
            </tr>
          ))}
          <tr className="border-b-[1.5px] border-doc-navy font-bold">
            <td className={TD}>Total</td>
            <td className={cn(TD, "text-right tabular-nums")}>{formatRupiah(acc.opening)}</td>
            <td className={cn(TD, "text-right tabular-nums")}>{formatRupiah(acc.in)}</td>
            <td className={cn(TD, "text-right tabular-nums")}>{formatRupiah(acc.out)}</td>
            <td className={cn(TD, "text-right tabular-nums")}>{formatRupiah(acc.closing)}</td>
          </tr>
        </Table>
        <p className="mt-1.5 text-[9.5px] text-doc-muted">Masuk dan keluar termasuk pindah saldo antar rekening.</p>
      </DocSection>

      {report.income_by_project.length > 0 && (
        <DocSection number="05" title="Pendapatan per Proyek" className="break-inside-avoid">
          <Table
            head={
              <>
                <th className={TH}>Proyek</th>
                <th className={TH}>Klien</th>
                <th className={cn(TH, "w-32 text-right")}>Diterima</th>
                <th className={cn(TH, "w-14 text-right")}>Porsi</th>
              </>
            }
          >
            {report.income_by_project.map((p) => (
              <tr key={p.project_id ?? "none"} className="border-b border-doc-line">
                <td className={cn(TD, !p.project_id && "text-doc-muted")}>{p.title}</td>
                <td className={cn(TD, "text-doc-muted")}>{p.client || "—"}</td>
                <td className={cn(TD, "text-right tabular-nums")}>{formatRupiah(p.amount)}</td>
                <td className={cn(TD, "text-right tabular-nums text-doc-muted")}>{projectTotal > 0 ? `${Math.round((p.amount / projectTotal) * 100)}%` : "—"}</td>
              </tr>
            ))}
          </Table>
        </DocSection>
      )}

      <DocSection number={report.income_by_project.length > 0 ? "06" : "05"} title="Piutang per Akhir Bulan" className="break-inside-avoid">
        {report.receivables.length === 0 ? (
          <p className="text-[10.5px] text-doc-muted">Semua invoice yang sudah diterbitkan telah dibayar.</p>
        ) : (
          <Table
            head={
              <>
                <th className={TH}>Invoice</th>
                <th className={TH}>Klien / proyek</th>
                <th className={cn(TH, "w-24")}>Jatuh tempo</th>
                <th className={cn(TH, "w-28 text-right")}>Nilai</th>
                <th className={cn(TH, "w-28 text-right")}>Sisa</th>
              </>
            }
          >
            {report.receivables.map((r) => (
              <tr key={r.invoice_id} className="border-b border-doc-line">
                <td className={cn(TD, "doc-mono text-[9.5px]")}>{r.invoice_number}</td>
                <td className={TD}>
                  {r.client && <span className="font-medium">{r.client} · </span>}
                  <span className="text-doc-muted">{r.project_title}</span>
                </td>
                <td className={cn(TD, r.overdue && "font-semibold")}>
                  {shortDate(r.due_date)}
                  {r.overdue && <span className="text-doc-muted"> · lewat</span>}
                </td>
                <td className={cn(TD, "text-right tabular-nums text-doc-muted")}>{formatRupiah(r.amount)}</td>
                <td className={cn(TD, "text-right font-semibold tabular-nums")}>{formatRupiah(r.remaining)}</td>
              </tr>
            ))}
            <tr className="border-b-[1.5px] border-doc-navy font-bold">
              <td colSpan={4} className={TD}>
                Total piutang
              </td>
              <td className={cn(TD, "text-right tabular-nums")}>{formatRupiah(receivable)}</td>
            </tr>
          </Table>
        )}
      </DocSection>


      <section className="pt-1">
        <h2 className="mb-2.5 flex break-after-avoid items-baseline gap-2.5 border-b border-doc-line pb-1.5 text-[12.5px] font-semibold text-doc-navy">
          <span className="doc-mono text-[10px] text-doc-muted">Lampiran</span>
          Rincian Transaksi ({report.transactions.length})
        </h2>
        {report.transactions.length === 0 ? (
          <p className="text-[10.5px] text-doc-muted">Tidak ada transaksi pada bulan ini.</p>
        ) : (
          <Table
            className="text-[9.5px]"
            head={
              <>
                <th className={cn(TH, "w-14")}>Tgl</th>
                <th className={TH}>Keterangan</th>
                <th className={cn(TH, "w-28")}>Rekening</th>
                <th className={cn(TH, "w-24 text-right")}>Masuk</th>
                <th className={cn(TH, "w-24 text-right")}>Keluar</th>
              </>
            }
          >
            {report.transactions.map((x) => {
              const detail = [x.project, x.invoice, x.member].filter(Boolean).join(" · ");
              return (
                <tr key={x.id} className="break-inside-avoid border-b border-doc-line align-top">
                  <td className={cn(TD, "tabular-nums")}>{shortDate(x.date)}</td>
                  <td className={TD}>
                    <span className="font-medium">{x.category_label}</span>
                    {x.description && <span className="text-doc-muted"> · {x.description}</span>}
                    {detail && <span className="block text-[8.5px] text-doc-muted">{detail}</span>}
                  </td>
                  <td className={cn(TD, "text-doc-muted")}>
                    {x.account}
                    {x.to_account && ` → ${x.to_account}`}
                  </td>
                  <td className={cn(TD, "text-right tabular-nums")}>{x.type === "income" ? formatRupiah(x.amount) : x.type === "transfer" ? <span className="text-doc-muted">{TYPE_LABEL.transfer}</span> : ""}</td>
                  <td className={cn(TD, "text-right tabular-nums")}>{x.type === "expense" ? formatRupiah(x.amount) : x.type === "transfer" ? <span className="text-doc-muted">{formatRupiah(x.amount)}</span> : ""}</td>
                </tr>
              );
            })}
          </Table>
        )}
      </section>
    </DocumentShell>
  );
});

MonthlyReportDocument.displayName = "MonthlyReportDocument";
export default MonthlyReportDocument;
