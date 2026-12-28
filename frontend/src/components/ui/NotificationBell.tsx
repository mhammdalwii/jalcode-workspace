import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { AlarmClock, AlertTriangle, Bell, CalendarClock, CheckCheck, CheckCircle2, ClipboardCheck, FileCheck2, FileSignature, Handshake, Landmark, Lightbulb, ListPlus, MessageSquare, PenLine, ReceiptText, RotateCcw, ThumbsUp, UserPlus, XCircle, type LucideIcon } from "lucide-react";
import { cn } from "@/components/ui/kit";
import { fetchWithAuth } from "@/utils/fetchApi";
import { relativeTime } from "@/utils/time";
import type { AppNotification, NotificationType } from "@/types";

const API = process.env.NEXT_PUBLIC_API_URL;
const KEY = `${API}/api/notifications/`;

type NotificationsResponse = { data: AppNotification[]; unread_count: number };

const fetcher = async (url: string): Promise<NotificationsResponse> => {
  const res = await fetchWithAuth(url);
  if (!res.ok) throw new Error("Gagal memuat notifikasi");
  return res.json();
};

const TYPE_STYLE: Record<NotificationType, { icon: LucideIcon; tone: string }> = {
  task_assigned: { icon: ListPlus, tone: "bg-primary/[0.08] text-primary" },
  task_review: { icon: ClipboardCheck, tone: "bg-amber-50 text-amber-600" },
  task_done: { icon: CheckCircle2, tone: "bg-emerald-50 text-emerald-600" },
  task_returned: { icon: RotateCcw, tone: "bg-orange-50 text-orange-600" },
  task_comment: { icon: MessageSquare, tone: "bg-blue-50 text-blue-600" },
  task_due_soon: { icon: CalendarClock, tone: "bg-amber-50 text-amber-600" },
  task_overdue: { icon: AlertTriangle, tone: "bg-red-50 text-red-600" },
  content_idea: { icon: Lightbulb, tone: "bg-violet-50 text-violet-600" },
  content_approved: { icon: ThumbsUp, tone: "bg-emerald-50 text-emerald-600" },
  content_rejected: { icon: XCircle, tone: "bg-red-50 text-red-600" },
  content_review: { icon: ClipboardCheck, tone: "bg-blue-50 text-blue-600" },
  content_revision: { icon: PenLine, tone: "bg-orange-50 text-orange-600" },
  content_assigned: { icon: UserPlus, tone: "bg-primary/[0.08] text-primary" },
  content_comment: { icon: MessageSquare, tone: "bg-blue-50 text-blue-600" },
  content_due_soon: { icon: CalendarClock, tone: "bg-amber-50 text-amber-600" },
  content_overdue: { icon: AlertTriangle, tone: "bg-red-50 text-red-600" },
  document_sign_needed: { icon: FileSignature, tone: "bg-amber-50 text-amber-600" },
  document_signed: { icon: FileCheck2, tone: "bg-emerald-50 text-emerald-600" },
  invoice_due_soon: { icon: ReceiptText, tone: "bg-amber-50 text-amber-600" },
  invoice_overdue: { icon: ReceiptText, tone: "bg-red-50 text-red-600" },
  quotation_followup: { icon: AlarmClock, tone: "bg-amber-50 text-amber-600" },
  quotation_accepted: { icon: Handshake, tone: "bg-emerald-50 text-emerald-600" },
  quotation_rejected: { icon: XCircle, tone: "bg-red-50 text-red-600" },
  tax_reminder: { icon: Landmark, tone: "bg-violet-50 text-violet-600" },
};

interface NotificationBellProps {
  /** Buka tugas yang dirujuk notifikasi. */
  onOpenTask: (taskId: number) => void;
  /** Buka konten (kalender konten) yang dirujuk notifikasi. */
  onOpenContent?: (contentId: number) => void;
  /** Buka detail proyek (mis. notifikasi tanda tangan dokumen). */
  onOpenProject?: (projectId: number) => void;
  /** Buka Data Tagihan (notifikasi pengingat tagihan). */
  onOpenInvoices?: () => void;
  /** Notifikasi penawaran membuka menu Penawaran. */
  onOpenQuotations?: () => void;
  /** Pengingat pajak membuka Kas & Laba. */
  onOpenFinance?: () => void;
  /** Dipanggil saat ada notifikasi baru masuk (mis. untuk menyegarkan daftar tugas). */
  onNewNotifications?: () => void;
  className?: string;
}

/** Lonceng notifikasi: diperbarui otomatis tiap menit dan saat tab kembali aktif. */
export default function NotificationBell({ onOpenTask, onOpenContent, onOpenProject, onOpenInvoices, onOpenQuotations, onOpenFinance, onNewNotifications, className }: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const { data, mutate } = useSWR(KEY, fetcher, { refreshInterval: 60_000, revalidateOnFocus: true, keepPreviousData: true });
  const items = data?.data ?? [];
  const unread = data?.unread_count ?? 0;

  // Notifikasi baru masuk → beri tahu induk (data tugas mungkin ikut berubah)
  const lastUnread = useRef<number | null>(null);
  useEffect(() => {
    if (lastUnread.current !== null && unread > lastUnread.current) onNewNotifications?.();
    lastUnread.current = unread;
  }, [unread, onNewNotifications]);

  // Tutup saat klik di luar / Esc
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const markRead = (n: AppNotification) => {
    if (n.read_at) return;
    void mutate((cur) => (cur ? { data: cur.data.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)), unread_count: Math.max(0, cur.unread_count - 1) } : cur), { revalidate: false });
    void fetchWithAuth(`${API}/api/notifications/${n.id}/read`, { method: "PATCH" }).catch(() => undefined);
  };

  const markAllRead = async () => {
    const now = new Date().toISOString();
    await mutate((cur) => (cur ? { data: cur.data.map((x) => ({ ...x, read_at: x.read_at ?? now })), unread_count: 0 } : cur), { revalidate: false });
    await fetchWithAuth(`${API}/api/notifications/read-all`, { method: "POST" }).catch(() => undefined);
    void mutate();
  };

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        onClick={() => {
          setOpen((v) => !v);
          if (!open) void mutate();
        }}
        aria-label={unread > 0 ? `Notifikasi, ${unread} belum dibaca` : "Notifikasi"}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 md:border md:border-slate-200 md:bg-surface md:shadow-sm md:hover:border-slate-300"
      >
        <Bell size={18} />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-surface">{unread > 99 ? "99+" : unread}</span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifikasi"
          className="fixed inset-x-3 top-16 z-50 flex max-h-[70dvh] animate-in flex-col overflow-hidden rounded-2xl border border-slate-200 bg-surface shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-semibold text-slate-900">Notifikasi</p>
            {unread > 0 && (
              <button onClick={markAllRead} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-primary transition hover:bg-primary/5">
                <CheckCheck size={14} /> Tandai semua dibaca
              </button>
            )}
          </div>

          {items.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                <Bell size={20} />
              </span>
              <p className="text-sm font-semibold text-slate-800">Belum ada notifikasi</p>
              <p className="mt-1 text-xs text-slate-500">Tugas, komentar, pengingat tenggat, kabar konten, dan tanda tangan dokumen akan muncul di sini.</p>
            </div>
          ) : (
            <ul className="overflow-y-auto">
              {items.map((n) => {
                const style = TYPE_STYLE[n.type] ?? TYPE_STYLE.task_assigned;
                const Icon = style.icon;
                return (
                  <li key={n.id}>
                    <button
                      onClick={() => {
                        markRead(n);
                        setOpen(false);
                        if (n.task_id) onOpenTask(n.task_id);
                        else if (n.content_id) onOpenContent?.(n.content_id);
                        else if (n.invoice_id && onOpenInvoices) onOpenInvoices();
                        else if (n.quotation_id && onOpenQuotations) onOpenQuotations();
                        else if (n.type === "tax_reminder" && onOpenFinance) onOpenFinance();
                        else if (n.project_id) onOpenProject?.(n.project_id);
                      }}
                      className={cn("flex w-full gap-3 border-b border-slate-100 px-4 py-3 text-left transition last:border-0 hover:bg-slate-50", !n.read_at && "bg-primary/[0.03]")}
                    >
                      <span className={cn("mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full", style.tone)}>
                        <Icon size={15} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={cn("block text-sm leading-snug", n.read_at ? "text-slate-600" : "font-semibold text-slate-900")}>{n.title}</span>
                        {n.body && <span className="mt-0.5 line-clamp-2 block whitespace-pre-line text-xs text-slate-500">{n.body}</span>}
                        <span className="mt-1 block text-[11px] text-slate-400">{relativeTime(n.created_at)}</span>
                      </span>
                      {!n.read_at && <span aria-label="Belum dibaca" className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
