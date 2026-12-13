import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import toast from "react-hot-toast";
import { MessageSquare, Send, Trash2 } from "lucide-react";
import { Avatar, Button, EmptyState, cn, formatDate, textareaClass } from "@/components/ui/kit";
import { fetchWithAuth } from "@/utils/fetchApi";
import { relativeTime } from "@/utils/time";
import type { ContentComment } from "@/types";

const API = process.env.NEXT_PUBLIC_API_URL;

export const contentCommentsKey = (contentId: number) => `${API}/api/contents/${contentId}/comments`;

const fetcher = async (url: string) => {
  const res = await fetchWithAuth(url);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Gagal memuat komentar");
  return data;
};

// Komentar otomatis dari aksi tolak/revisi diberi penanda agar mudah dibedakan
const SYSTEM_PREFIXES = ["Ide ditolak: ", "Minta revisi: "];

interface ContentCommentsProps {
  contentId: number;
  isAdmin: boolean;
  currentUserId: number | null;
  /** Dipanggil setelah komentar ditambah/dihapus (untuk menyegarkan jumlah komentar). */
  onChanged: () => void;
}

/** Diskusi satu konten: masukan desain, pertanyaan brief, dan riwayat alasan tolak/revisi. */
export default function ContentComments({ contentId, isAdmin, currentUserId, onChanged }: ContentCommentsProps) {
  const key = contentCommentsKey(contentId);
  const { data, error, isLoading, mutate } = useSWR<{ data: ContentComment[] }>(key, fetcher, { revalidateOnFocus: true });
  const comments = data?.data ?? [];

  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const listEndRef = useRef<HTMLDivElement>(null);
  const firstLoad = useRef(true);

  // Gulir ke komentar terbaru saat ada komentar baru (bukan saat pertama dibuka, agar detail di atas tetap terlihat)
  useEffect(() => {
    if (!data) return;
    if (firstLoad.current) {
      firstLoad.current = false;
      return;
    }
    listEndRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [comments.length, data]);

  const send = async () => {
    const text = body.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      const res = await fetchWithAuth(key, { method: "POST", body: JSON.stringify({ body: text }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Gagal mengirim komentar");
      setBody("");
      await mutate((cur) => ({ data: [...(cur?.data ?? []), json.data] }), { revalidate: false });
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengirim komentar");
    } finally {
      setSending(false);
    }
  };

  const remove = async (comment: ContentComment) => {
    await mutate((cur) => ({ data: (cur?.data ?? []).filter((c) => c.id !== comment.id) }), { revalidate: false });
    try {
      const res = await fetchWithAuth(`${key}/${comment.id}`, { method: "DELETE" });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || "Gagal menghapus komentar");
      }
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus komentar");
    } finally {
      void mutate();
    }
  };

  return (
    <section>
      <h3 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
        <MessageSquare size={13} /> Diskusi {comments.length > 0 && <span className="font-normal normal-case text-slate-400">{comments.length}</span>}
      </h3>

      <div className="space-y-4" aria-live="polite">
        {isLoading ? (
          <p className="py-4 text-center text-sm text-slate-400">Memuat komentar…</p>
        ) : error ? (
          <p className="py-4 text-center text-sm text-red-500">{error.message}</p>
        ) : comments.length === 0 ? (
          <EmptyState icon={MessageSquare} title="Belum ada diskusi" description="Beri masukan desain, tanyakan brief, atau kabari progres di sini." className="py-6" />
        ) : (
          comments.map((c) => {
            const mine = c.author_id != null && c.author_id === currentUserId;
            const name = c.author?.name ?? "Anggota dihapus";
            const system = SYSTEM_PREFIXES.find((p) => c.body.startsWith(p));
            return (
              <div key={c.id} className="group flex gap-3">
                <Avatar name={name} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="truncate text-sm font-semibold text-slate-900">{mine ? "Kamu" : name}</span>
                    <time dateTime={c.created_at} title={formatDate(c.created_at, { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })} className="shrink-0 text-xs text-slate-400">
                      {relativeTime(c.created_at)}
                    </time>
                    {(mine || isAdmin) && (
                      <button
                        type="button"
                        onClick={() => remove(c)}
                        aria-label="Hapus komentar"
                        className="ml-auto rounded p-1 text-slate-300 transition hover:bg-red-50 hover:text-red-600 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                  {system ? (
                    <p className={cn("mt-1 whitespace-pre-line break-words rounded-lg px-2.5 py-1.5 text-sm leading-relaxed", system.startsWith("Ide") ? "bg-red-50 text-red-800" : "bg-orange-50 text-orange-800")}>
                      <span className="font-semibold">{system.trim()}</span> {c.body.slice(system.length)}
                    </p>
                  ) : (
                    <p className="mt-0.5 whitespace-pre-line break-words text-sm leading-relaxed text-slate-700">{c.body}</p>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      <form
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <div className="flex items-end gap-2">
          <textarea
            aria-label="Tulis komentar"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                void send();
              }
            }}
            maxLength={2000}
            rows={2}
            placeholder="Tulis masukan atau pertanyaan…"
            className={cn(textareaClass(), "min-h-0 flex-1 resize-none")}
          />
          <Button type="submit" icon={Send} loading={sending} disabled={!body.trim()} aria-label="Kirim komentar" className="h-10 shrink-0">
            <span className="hidden sm:inline">Kirim</span>
          </Button>
        </div>
        <p className="mt-1 hidden text-[11px] text-slate-400 sm:block">Ctrl + Enter untuk mengirim</p>
      </form>
    </section>
  );
}
