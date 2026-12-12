import { Activity, Clock } from "lucide-react";
import { ActivityLog } from "@/types";
import { Drawer, Avatar, EmptyState, formatDate } from "@/components/ui/kit";

interface ActivityPanelProps {
  isOpen: boolean;
  onClose: () => void;
  activities: ActivityLog[];
}

const TIME_FORMAT: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" };

export default function ActivityPanel({ isOpen, onClose, activities }: ActivityPanelProps) {
  return (
    <Drawer isOpen={isOpen} onClose={onClose} width="md" icon={Activity} title="Log Aktivitas" description="Rekam jejak operasional tim">
      {activities.length === 0 ? (
        <EmptyState icon={Activity} title="Belum ada aktivitas" description="Belum ada aktivitas yang tercatat." />
      ) : (
        <ol className="relative">
          {activities.map((log, i) => {
            const actor = log.user?.name || "Sistem";
            const isLast = i === activities.length - 1;
            return (
              <li key={log.id} className="relative flex gap-3 pb-6 last:pb-0">
                {/* Garis timeline */}
                {!isLast && <span aria-hidden className="absolute left-[17px] top-10 bottom-1 w-px bg-slate-200" />}

                <Avatar name={actor} />

                <div className="min-w-0 flex-1 pt-0.5">
                  <p className="text-sm leading-6 text-slate-600">
                    <span className="font-semibold text-slate-900">{actor}</span> {log.action}
                  </p>
                  {log.target && <p className="mt-1 rounded-lg border border-slate-200/70 bg-slate-50/70 px-2.5 py-1.5 text-sm font-medium text-slate-800">{log.target}</p>}
                  <p className="mt-1.5 flex items-center gap-1 text-xs text-slate-400">
                    <Clock size={12} />
                    <time dateTime={log.created_at}>{formatDate(log.created_at, TIME_FORMAT)}</time>
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Drawer>
  );
}
