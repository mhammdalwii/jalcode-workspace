import { useMemo, useState } from "react";
import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, Inbox, Plus } from "lucide-react";
import type { ContentPlan } from "@/types";
import { Modal, cn } from "@/components/ui/kit";
import { CONTENT_STATUSES, contentPermissions, dateKey, isContentOverdue, platformsOf, todayKey, type ContentViewer } from "@/utils/contentAccess";

interface ContentCalendarProps {
  contents: ContentPlan[];
  viewer: ContentViewer;
  onOpen: (content: ContentPlan) => void;
  /** Tambah ide dengan tanggal tayang terisi. */
  onCreate: (publishDate: string) => void;
  /** Geser jadwal tayang (drag & drop). */
  onReschedule: (content: ContentPlan, publishDate: string) => void;
}

const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const MAX_PER_DAY = 3;

const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const statusDot = (status: string) => CONTENT_STATUSES.find((s) => s.id === status)?.dot ?? "bg-slate-400";
const monthLabel = (d: Date) => new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(d);
const dayLabel = (key: string) => new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${key}T00:00:00`));

/** Kalender bulanan konten berdasarkan tanggal tayang. Di HP tampil sebagai agenda. */
export default function ContentCalendar({ contents, viewer, onOpen, onCreate, onReschedule }: ContentCalendarProps) {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [dayModal, setDayModal] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const today = todayKey();

  const byDay = useMemo(() => {
    const map = new Map<string, ContentPlan[]>();
    for (const c of contents) {
      const key = dateKey(c.publish_date);
      if (!key) continue;
      map.set(key, [...(map.get(key) ?? []), c]);
    }
    return map;
  }, [contents]);

  const unscheduled = useMemo(() => contents.filter((c) => !dateKey(c.publish_date) && c.status !== "Ditolak"), [contents]);

  // 6 minggu penuh, dimulai Senin
  const days = useMemo(() => {
    const offset = (cursor.getDay() + 6) % 7;
    const start = new Date(cursor.getFullYear(), cursor.getMonth(), 1 - offset);
    return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  }, [cursor]);

  const monthKey = keyOf(cursor).slice(0, 7);
  const monthItems = useMemo(
    () =>
      [...byDay.entries()]
        .filter(([key]) => key.startsWith(monthKey))
        .sort(([a], [b]) => a.localeCompare(b)),
    [byDay, monthKey],
  );
  const monthCount = monthItems.reduce((n, [, list]) => n + list.length, 0);

  const shift = (months: number) => setCursor((d) => new Date(d.getFullYear(), d.getMonth() + months, 1));

  const handleDrop = (e: React.DragEvent, key: string) => {
    e.preventDefault();
    setDragOver(null);
    const id = Number(e.dataTransfer.getData("text/content-id"));
    const content = contents.find((c) => c.id === id);
    if (content && dateKey(content.publish_date) !== key) onReschedule(content, key);
  };

  const chip = (c: ContentPlan, compact = false) => {
    const overdue = isContentOverdue(c);
    const draggable = contentPermissions(c, viewer).canEdit;
    return (
      <button
        key={c.id}
        type="button"
        draggable={draggable}
        onDragStart={(e) => {
          e.dataTransfer.setData("text/content-id", String(c.id));
          e.dataTransfer.effectAllowed = "move";
        }}
        onDragEnd={() => setDragOver(null)}
        onClick={(e) => {
          e.stopPropagation();
          onOpen(c);
        }}
        title={`${c.title} · ${c.status}${overdue ? " · lewat jadwal" : ""}`}
        className={cn(
          "flex w-full items-center gap-1.5 rounded-md border bg-surface px-1.5 text-left text-[11px] font-medium leading-5 text-slate-700 transition hover:border-slate-300 hover:shadow-sm",
          overdue ? "border-red-200 bg-red-50/60 text-red-700" : "border-slate-200/80",
          c.status === "Publish" && "text-slate-400 line-through decoration-slate-300",
          draggable && "cursor-grab active:cursor-grabbing",
          compact ? "py-0" : "py-1.5 text-sm",
        )}
      >
        <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", statusDot(c.status))} />
        <span className="min-w-0 flex-1 truncate">{c.title}</span>
        {!compact && <span className="shrink-0 text-xs font-normal text-slate-400">{platformsOf(c).join(", ")}</span>}
      </button>
    );
  };

  return (
    <div className="p-4">
      {/* Navigasi bulan */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => shift(-1)} aria-label="Bulan sebelumnya" className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800">
            <ChevronLeft size={18} />
          </button>
          <button type="button" onClick={() => shift(1)} aria-label="Bulan berikutnya" className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800">
            <ChevronRight size={18} />
          </button>
        </div>
        <h3 className="text-base font-semibold capitalize text-slate-900">{monthLabel(cursor)}</h3>
        <span className="text-xs text-slate-500">· {monthCount} konten tayang</span>
        <button
          type="button"
          onClick={() => {
            const now = new Date();
            setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
          }}
          className="ml-auto h-8 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          Hari ini
        </button>
      </div>

      {/* Legenda tahap */}
      <div className="mb-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
        {CONTENT_STATUSES.map((s) => (
          <span key={s.id} className="inline-flex items-center gap-1" title={s.hint}>
            <span className={cn("h-1.5 w-1.5 rounded-full", s.dot)} /> {s.label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1 text-red-600">
          <AlertTriangle size={11} /> Lewat jadwal
        </span>
      </div>

      {/* Grid bulan (tablet & desktop) */}
      <div className="hidden overflow-hidden rounded-xl border border-slate-200/80 sm:block">
        <div className="grid grid-cols-7 border-b border-slate-200/80 bg-slate-50/80">
          {WEEKDAYS.map((d) => (
            <div key={d} className="px-2 py-1.5 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((d, i) => {
            const key = keyOf(d);
            const inMonth = d.getMonth() === cursor.getMonth();
            const items = byDay.get(key) ?? [];
            const isToday = key === today;
            return (
              <div
                key={key}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOver !== key) setDragOver(key);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(null);
                }}
                onDrop={(e) => handleDrop(e, key)}
                className={cn(
                  "group relative flex min-h-28 flex-col gap-1 border-slate-100 p-1.5 transition-colors",
                  i % 7 !== 6 && "border-r",
                  i < 35 && "border-b",
                  inMonth ? "bg-surface" : "bg-slate-50/60",
                  dragOver === key && "bg-primary/[0.06] ring-2 ring-inset ring-primary/30",
                )}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      "flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs tabular-nums",
                      isToday ? "bg-primary font-semibold text-white" : inMonth ? "font-medium text-slate-700" : "text-slate-400",
                    )}
                  >
                    {d.getDate()}
                  </span>
                  <button
                    type="button"
                    onClick={() => onCreate(key)}
                    aria-label={`Tambah ide untuk ${dayLabel(key)}`}
                    className="rounded-md p-0.5 text-slate-400 opacity-0 transition hover:bg-primary/10 hover:text-primary focus:opacity-100 group-hover:opacity-100"
                  >
                    <Plus size={14} />
                  </button>
                </div>
                {items.slice(0, MAX_PER_DAY).map((c) => chip(c, true))}
                {items.length > MAX_PER_DAY && (
                  <button type="button" onClick={() => setDayModal(key)} className="rounded px-1 text-left text-[11px] font-semibold text-primary hover:underline">
                    +{items.length - MAX_PER_DAY} lainnya
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Agenda (HP) */}
      <div className="space-y-3 sm:hidden">
        {monthItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
            <CalendarDays size={20} className="mx-auto mb-2 text-slate-400" />
            Belum ada konten yang dijadwalkan bulan ini.
          </div>
        ) : (
          monthItems.map(([key, list]) => (
            <section key={key}>
              <h4 className={cn("mb-1.5 text-xs font-semibold capitalize", key === today ? "text-primary" : "text-slate-500")}>
                {dayLabel(key)}
                {key === today && " · Hari ini"}
              </h4>
              <div className="space-y-1.5">{list.map((c) => chip(c))}</div>
            </section>
          ))
        )}
      </div>

      {/* Belum dijadwalkan */}
      {unscheduled.length > 0 && (
        <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-3">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <Inbox size={13} /> Belum dijadwalkan ({unscheduled.length})
            <span className="hidden font-normal text-slate-400 sm:inline">· seret ke tanggal untuk menjadwalkan</span>
          </p>
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">{unscheduled.map((c) => chip(c))}</div>
        </div>
      )}

      <Modal isOpen={dayModal !== null} onClose={() => setDayModal(null)} icon={CalendarDays} title={dayModal ? dayLabel(dayModal) : ""} description={`${(dayModal && byDay.get(dayModal)?.length) || 0} konten dijadwalkan tayang.`}>
        <div className="space-y-1.5">
          {(dayModal ? (byDay.get(dayModal) ?? []) : []).map((c) => (
            <div key={c.id} onClickCapture={() => setDayModal(null)}>
              {chip(c)}
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
