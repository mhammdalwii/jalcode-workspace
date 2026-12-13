import { useMemo, useState } from "react";
import { BarChart3 } from "lucide-react";
import { Avatar, EmptyState, cn, table } from "@/components/ui/kit";
import type { Task, TeamMember } from "@/types";
import { dueKey, isTaskOverdue, taskStatus } from "@/utils/tasks";

type Period = "this_month" | "last_month" | "30d" | "all";

const PERIODS: { id: Period; label: string }[] = [
  { id: "this_month", label: "Bulan ini" },
  { id: "last_month", label: "Bulan lalu" },
  { id: "30d", label: "30 hari" },
  { id: "all", label: "Semua" },
];

/** Rentang [from, to) dalam waktu lokal. */
function periodRange(period: Period, now = new Date()): [Date | null, Date | null] {
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (period) {
    case "this_month":
      return [new Date(y, m, 1), null];
    case "last_month":
      return [new Date(y, m - 1, 1), new Date(y, m, 1)];
    case "30d":
      return [new Date(now.getTime() - 30 * 86_400_000), null];
    default:
      return [null, null];
  }
}

const localKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export interface MemberRecap {
  member: TeamMember;
  active: number;
  review: number;
  done: number;
  onTime: number;
  late: number;
  /** Selesai yang punya tenggat (dasar persentase tepat waktu). */
  withDue: number;
  overdueNow: number;
}

/**
 * Hitung rekap per anggota.
 * - Selesai / tepat waktu / terlambat dihitung dari tugas yang selesai di dalam periode.
 * - Aktif, perlu dicek, dan terlambat sekarang adalah kondisi saat ini (tidak ikut periode).
 */
export function buildRecap(tasks: Task[], teams: TeamMember[], period: Period, now = new Date()): MemberRecap[] {
  const [from, to] = periodRange(period, now);
  const rows = new Map<number, MemberRecap>(teams.map((m) => [m.id, { member: m, active: 0, review: 0, done: 0, onTime: 0, late: 0, withDue: 0, overdueNow: 0 }]));

  for (const t of tasks) {
    if (t.assignee_id == null) continue;
    const r = rows.get(t.assignee_id);
    if (!r) continue;
    const status = taskStatus(t);

    if (status === "done") {
      const completed = t.completed_at ? new Date(t.completed_at) : null;
      if (!completed) continue;
      if (from && completed < from) continue;
      if (to && completed >= to) continue;
      r.done++;
      const due = dueKey(t.due_date);
      if (due) {
        r.withDue++;
        if (localKey(completed) <= due) r.onTime++;
        else r.late++;
      }
    } else {
      if (status === "review") r.review++;
      else r.active++;
      if (isTaskOverdue(t)) r.overdueNow++;
    }
  }

  return [...rows.values()]
    .filter((r) => r.active + r.review + r.done + r.overdueNow > 0)
    .sort((a, b) => b.done - a.done || b.active + b.review - (a.active + a.review) || a.member.name.localeCompare(b.member.name));
}

/** Rekap kinerja tim berdasarkan tugas: siapa sedang mengerjakan apa dan seberapa tepat waktu. */
export default function TaskRecap({ tasks, teams, currentUserId }: { tasks: Task[]; teams: TeamMember[]; currentUserId: number | null }) {
  const [period, setPeriod] = useState<Period>("this_month");
  const rows = useMemo(() => buildRecap(tasks, teams, period), [tasks, teams, period]);

  const totals = rows.reduce(
    (acc, r) => ({ done: acc.done + r.done, onTime: acc.onTime + r.onTime, withDue: acc.withDue + r.withDue, active: acc.active + r.active + r.review, overdue: acc.overdue + r.overdueNow }),
    { done: 0, onTime: 0, withDue: 0, active: 0, overdue: 0 },
  );
  const pct = (n: number, d: number) => (d === 0 ? null : Math.round((n / d) * 100));
  const teamOnTime = pct(totals.onTime, totals.withDue);

  return (
    <>
      <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div role="tablist" aria-label="Periode rekap" className="inline-flex w-full rounded-xl bg-slate-100 p-1 sm:w-auto">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              role="tab"
              aria-selected={period === p.id}
              onClick={() => setPeriod(p.id)}
              className={cn("flex-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:flex-none", period === p.id ? "bg-surface text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700")}
            >
              {p.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-500">Selesai & ketepatan waktu mengikuti periode; aktif & terlambat adalah kondisi saat ini.</p>
      </div>

      {/* Ringkasan tim */}
      <div className="grid grid-cols-2 gap-3 px-4 py-4 sm:grid-cols-4 sm:px-5">
        <RecapStat label="Tugas selesai" value={totals.done} />
        <RecapStat label="Tepat waktu" value={teamOnTime == null ? "—" : `${teamOnTime}%`} hint={totals.withDue > 0 ? `${totals.onTime} dari ${totals.withDue} bertenggat` : "belum ada tenggat"} tone={teamOnTime == null ? undefined : teamOnTime >= 80 ? "good" : teamOnTime >= 60 ? "warn" : "bad"} />
        <RecapStat label="Sedang berjalan" value={totals.active} />
        <RecapStat label="Terlambat sekarang" value={totals.overdue} tone={totals.overdue > 0 ? "bad" : undefined} />
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={BarChart3} title="Belum ada data" description="Rekap muncul setelah tugas diberikan ke anggota tim." />
      ) : (
        <div className={table.wrap}>
          <table className={table.root}>
            <thead className={table.thead}>
              <tr>
                <th className={table.th}>Anggota</th>
                <th className={cn(table.th, "text-right")}>Aktif</th>
                <th className={cn(table.th, "text-right")}>Perlu dicek</th>
                <th className={cn(table.th, "text-right")}>Selesai</th>
                <th className={table.th}>Tepat waktu</th>
                <th className={cn(table.th, "text-right")}>Terlambat sekarang</th>
              </tr>
            </thead>
            <tbody className={table.tbody}>
              {rows.map((r) => {
                const p = pct(r.onTime, r.withDue);
                return (
                  <tr key={r.member.id} className={table.tr}>
                    <td className={table.td}>
                      <span className="inline-flex items-center gap-2.5">
                        <Avatar name={r.member.name} size="sm" />
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-slate-900">{r.member.id === currentUserId ? `${r.member.name} (kamu)` : r.member.name}</span>
                          <span className="block truncate text-xs text-slate-400">{r.member.role}</span>
                        </span>
                      </span>
                    </td>
                    <td data-label="Aktif" className={cn(table.td, "text-right tabular-nums")}>{r.active}</td>
                    <td data-label="Perlu dicek" className={cn(table.td, "text-right tabular-nums", r.review > 0 && "font-semibold text-amber-600")}>{r.review}</td>
                    <td data-label="Selesai" className={cn(table.td, "text-right font-semibold tabular-nums text-slate-900")}>{r.done}</td>
                    <td data-label="Tepat waktu" className={table.td}>
                      {p == null ? (
                        <span className="text-sm text-slate-400">—</span>
                      ) : (
                        <div className="flex items-center gap-2" title={`${r.onTime} tepat waktu, ${r.late} terlambat`}>
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                            <div className={cn("h-full rounded-full", p >= 80 ? "bg-emerald-500" : p >= 60 ? "bg-amber-500" : "bg-red-500")} style={{ width: `${p}%` }} />
                          </div>
                          <span className="text-sm tabular-nums text-slate-700">{p}%</span>
                          <span className="text-xs text-slate-400">
                            ({r.onTime}/{r.withDue})
                          </span>
                        </div>
                      )}
                    </td>
                    <td data-label="Terlambat sekarang" className={cn(table.td, "text-right tabular-nums", r.overdueNow > 0 ? "font-semibold text-red-600" : "text-slate-400")}>{r.overdueNow}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function RecapStat({ label, value, hint, tone }: { label: string; value: number | string; hint?: string; tone?: "good" | "warn" | "bad" }) {
  return (
    <div className="rounded-xl border border-slate-200/70 bg-slate-50/50 px-3.5 py-3">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={cn("mt-1 text-xl font-bold tabular-nums", tone === "good" ? "text-emerald-600" : tone === "warn" ? "text-amber-600" : tone === "bad" ? "text-red-600" : "text-slate-900")}>{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-slate-400">{hint}</p>}
    </div>
  );
}
