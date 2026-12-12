import { ArrowUpRight, Briefcase, Building2, GraduationCap, Users, type LucideIcon } from "lucide-react";
import type { TabId } from "@/components/dashboard/navigation";

interface StatCardsProps {
  totalProjects: number;
  activeProjects: number;
  totalClients: number;
  totalTeams: number;
  totalMentees: number;
  graduatedMentees: number;
  onNavigate?: (tab: TabId) => void;
}

interface Stat {
  tab: TabId;
  label: string;
  value: number;
  hint: string;
  icon: LucideIcon;
  tone: string;
}

export default function StatCards({ totalProjects, activeProjects, totalClients, totalTeams, totalMentees, graduatedMentees, onNavigate }: StatCardsProps) {
  const stats: Stat[] = [
    { tab: "projects", label: "Total Proyek", value: totalProjects, hint: `${activeProjects} sedang berjalan`, icon: Briefcase, tone: "bg-blue-50 text-blue-600" },
    { tab: "clients", label: "Mitra & Klien", value: totalClients, hint: "Perusahaan terdaftar", icon: Building2, tone: "bg-violet-50 text-violet-600" },
    { tab: "teams", label: "Anggota Tim", value: totalTeams, hint: "Developer & desainer", icon: Users, tone: "bg-amber-50 text-amber-600" },
    { tab: "mentees", label: "Mentorship", value: totalMentees, hint: `${graduatedMentees} sudah lulus`, icon: GraduationCap, tone: "bg-emerald-50 text-emerald-600" },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {stats.map(({ tab, label, value, hint, icon: Icon, tone }) => (
        <button
          key={tab}
          type="button"
          onClick={() => onNavigate?.(tab)}
          className="group flex flex-col rounded-2xl border border-slate-200/70 bg-surface p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md sm:p-5"
        >
          <div className="flex w-full items-center justify-between">
            <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tone}`}>
              <Icon size={18} />
            </span>
            <ArrowUpRight size={16} className="text-slate-300 transition group-hover:text-slate-500" />
          </div>
          <p className="mt-4 text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-3xl">{value}</p>
          <p className="mt-1 text-xs text-slate-400">{hint}</p>
        </button>
      ))}
    </div>
  );
}
