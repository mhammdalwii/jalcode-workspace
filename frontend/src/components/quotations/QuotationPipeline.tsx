import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import toast from "react-hot-toast";
import { AlarmClock, CheckCircle2, FileText, Hourglass, Plus, Send, Trash2, Trophy, XCircle, type LucideIcon } from "lucide-react";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { Badge, Button, EmptyState, Field, IconButton, Modal, cn, formatDate, rupiah, selectClass, table, textareaClass } from "@/components/ui/kit";
import type { Project } from "@/types";
import { FOLLOW_UP_DAYS, QUOTATION_NEXT, QUOTATION_ORDER, QUOTATION_STATUS, changeQuotationStatus, deleteQuotation, isQuotationOpen, useQuotations, type Quotation, type QuotationStatus } from "@/utils/quotations";

const QuotationModal = dynamic(() => import("@/components/ui/QuotationModal"), { ssr: false });

interface QuotationPipelineProps {
  projects: Project[];
  isFounder: boolean;
  onOpenProject: (projectId: number) => void;
  /** Status proyek bisa berubah (Antrean → Proses) saat penawaran diterima. */
  onProjectsChanged: () => void;
}

type Filter = "open" | QuotationStatus | "all";

const ACTION_LABEL: Record<QuotationStatus, { label: string; icon: LucideIcon }> = {
  draft: { label: "Kembalikan ke draf", icon: FileText },
  sent: { label: "Tandai terkirim", icon: Send },
  negotiation: { label: "Negosiasi", icon: Hourglass },
  accepted: { label: "Diterima", icon: CheckCircle2 },
  rejected: { label: "Ditolak", icon: XCircle },
};

/** Pipeline penawaran harga: dari draf, terkirim, negosiasi, hingga diterima atau ditolak klien. */
export default function QuotationPipeline({ projects, isFounder, onOpenProject, onProjectsChanged }: QuotationPipelineProps) {
  const { quotations, isLoading, error, mutate } = useQuotations();
  const [filter, setFilter] = useState<Filter>("open");
  const [editing, setEditing] = useState<{ project: Project; quotation: Quotation | null } | null>(null);
  const [picking, setPicking] = useState(false);
  const [statusDialog, setStatusDialog] = useState<{ q: Quotation; to: QuotationStatus } | null>(null);
  const [toDelete, setToDelete] = useState<Quotation | null>(null);
  const [busy, setBusy] = useState(false);

  const stats = useMemo(() => {
    const open = quotations.filter((q) => isQuotationOpen(q.status));
    const followUp = open.filter((q) => (q.waiting_days ?? 0) >= FOLLOW_UP_DAYS);
    const since = Date.now() - 90 * 86400000;
    const decided = quotations.filter((q) => (q.status === "accepted" || q.status === "rejected") && q.decided_at && new Date(q.decided_at).getTime() >= since);
    const won = decided.filter((q) => q.status === "accepted");
    return {
      openCount: open.length,
      openValue: open.reduce((s, q) => s + q.total, 0),
      followUp: followUp.length,
      wonCount: won.length,
      wonValue: won.reduce((s, q) => s + q.total, 0),
      winRate: decided.length > 0 ? Math.round((won.length / decided.length) * 100) : null,
      decided: decided.length,
    };
  }, [quotations]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: quotations.length, open: 0 };
    for (const q of quotations) {
      c[q.status] = (c[q.status] ?? 0) + 1;
      if (isQuotationOpen(q.status)) c.open += 1;
    }
    return c;
  }, [quotations]);

  const rows = useMemo(() => {
    const list = filter === "all" ? quotations : filter === "open" ? quotations.filter((q) => isQuotationOpen(q.status)) : quotations.filter((q) => q.status === filter);
    // Yang paling lama menunggu jawaban di atas
    return [...list].sort((a, b) => (b.waiting_days ?? -1) - (a.waiting_days ?? -1) || b.updated_at.localeCompare(a.updated_at));
  }, [quotations, filter]);

  const openQuotation = (q: Quotation) => {
    const project = projects.find((p) => p.id === q.project_id);
    if (!project) {
      toast.error("Proyek penawaran ini tidak ditemukan");
      return;
    }
    setEditing({ project, quotation: q });
  };

  const applyStatus = async (q: Quotation, to: QuotationStatus, note = "") => {
    setBusy(true);
    try {
      const res = await changeQuotationStatus(q.id, to, note);
      toast.success(res.message);
      setStatusDialog(null);
      void mutate();
      if (res.project_moved || to === "accepted") onProjectsChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengubah status");
    } finally {
      setBusy(false);
    }
  };

  const requestStatus = (q: Quotation, to: QuotationStatus) => {
    // Ditolak & diterima & negosiasi lewat dialog (alasan/catatan); sisanya langsung.
    if (to === "rejected" || to === "accepted" || to === "negotiation") setStatusDialog({ q, to });
    else void applyStatus(q, to);
  };

  const remove = async () => {
    if (!toDelete) return;
    setBusy(true);
    try {
      await deleteQuotation(toDelete.id);
      toast.success("Penawaran dihapus");
      setToDelete(null);
      void mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus");
    } finally {
      setBusy(false);
    }
  };

  const filters: { id: Filter; label: string }[] = [
    { id: "open", label: "Menunggu jawaban" },
    ...QUOTATION_ORDER.map((s) => ({ id: s as Filter, label: QUOTATION_STATUS[s].label })),
    { id: "all", label: "Semua" },
  ];

  return (
    <div className="animate-in space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-500">Pantau setiap penawaran dari dikirim sampai klien memutuskan. Penawaran yang {FOLLOW_UP_DAYS} hari belum dijawab otomatis diingatkan.</p>
        <Button icon={Plus} onClick={() => setPicking(true)} disabled={projects.length === 0}>
          Buat penawaran
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={Hourglass} tone="bg-blue-50 text-blue-600" label="Menunggu jawaban" value={rupiah(stats.openValue)} hint={`${stats.openCount} penawaran`} onClick={() => setFilter("open")} />
        <Stat icon={AlarmClock} tone="bg-amber-50 text-amber-600" label="Perlu follow up" value={String(stats.followUp)} hint={`Terkirim ≥ ${FOLLOW_UP_DAYS} hari tanpa jawaban`} onClick={() => setFilter("open")} />
        <Stat icon={Trophy} tone="bg-emerald-50 text-emerald-600" label="Diterima (90 hari)" value={rupiah(stats.wonValue)} hint={`${stats.wonCount} penawaran`} onClick={() => setFilter("accepted")} />
        <Stat icon={CheckCircle2} tone="bg-violet-50 text-violet-600" label="Tingkat diterima (90 hari)" value={stats.winRate === null ? "—" : `${stats.winRate}%`} hint={stats.decided > 0 ? `dari ${stats.decided} yang sudah diputuskan` : "Belum ada keputusan klien"} />
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/70 bg-surface shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div role="tablist" aria-label="Status penawaran" className="flex gap-1 overflow-x-auto border-b border-slate-100 px-3 pt-2">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={cn("-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium transition", filter === f.id ? "border-primary text-primary" : "border-transparent text-slate-500 hover:text-slate-800")}
            >
              {f.label}
              {(counts[f.id] ?? 0) > 0 && <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 text-xs tabular-nums text-slate-600">{counts[f.id]}</span>}
            </button>
          ))}
        </div>

        {error ? (
          <EmptyState icon={FileText} title="Gagal memuat penawaran" description={error.message} />
        ) : isLoading ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={FileText}
            title={quotations.length === 0 ? "Belum ada penawaran tersimpan" : "Tidak ada penawaran di status ini"}
            description={quotations.length === 0 ? "Buat penawaran dari sini atau dari menu Dokumen di detail proyek. Setiap quotation yang disimpan masuk ke pipeline ini." : undefined}
          />
        ) : (
          <div className={table.wrap}>
            <table className={table.root}>
              <thead className={table.thead}>
                <tr>
                  <th className={table.th}>Penawaran</th>
                  <th className={table.th}>Proyek & klien</th>
                  <th className={cn(table.th, "sm:text-right")}>Nilai</th>
                  <th className={table.th}>Status</th>
                  <th className={cn(table.th, "text-right")}>Aksi</th>
                </tr>
              </thead>
              <tbody className={table.tbody}>
                {rows.map((q) => {
                  const meta = QUOTATION_STATUS[q.status];
                  const late = isQuotationOpen(q.status) && (q.waiting_days ?? 0) >= FOLLOW_UP_DAYS;
                  return (
                    <tr key={q.id} className={table.tr}>
                      <td data-label="Penawaran" className={table.td}>
                        <button type="button" onClick={() => openQuotation(q)} className="text-left font-mono text-xs font-semibold text-primary hover:underline">
                          {q.number}
                        </button>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {q.service} · {formatDate(q.issue_date, { day: "numeric", month: "short", year: "numeric" })}
                        </p>
                      </td>
                      <td data-label="Proyek" className={table.td}>
                        <button type="button" onClick={() => onOpenProject(q.project_id)} className="text-left font-medium text-slate-800 hover:text-primary">
                          {q.project_title || "Proyek terhapus"}
                        </button>
                        {q.client_name && <p className="text-xs text-slate-500">{q.client_name}</p>}
                      </td>
                      <td data-label="Nilai" className={cn(table.td, "whitespace-nowrap font-semibold tabular-nums text-slate-900 sm:text-right")}>
                        {rupiah(q.total)}
                      </td>
                      <td data-label="Status" className={table.td}>
                        <Badge tone={meta.tone} dot>
                          {meta.label}
                        </Badge>
                        {isQuotationOpen(q.status) && q.waiting_days !== undefined && (
                          <p className={cn("mt-1 text-xs", late ? "font-semibold text-amber-600" : "text-slate-500")}>{q.waiting_days === 0 ? "Dikirim hari ini" : `${q.waiting_days} hari menunggu${late ? " · follow up" : ""}`}</p>
                        )}
                        {q.note && (q.status === "rejected" || q.status === "negotiation") && <p className="mt-1 line-clamp-2 max-w-56 text-xs text-slate-500">{q.note}</p>}
                      </td>
                      <td className={cn(table.td, table.actionsCell)}>
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {QUOTATION_NEXT[q.status].map((to) => {
                            const a = ACTION_LABEL[to];
                            const primary = (q.status === "draft" && to === "sent") || to === "accepted";
                            const label = (q.status === "accepted" || q.status === "rejected") && to === "negotiation" ? "Buka lagi" : a.label;
                            if (to === "draft" || (q.status === "negotiation" && to === "sent")) return null; // jarang dipakai; tersedia lewat API
                            return (
                              <Button key={to} size="sm" variant={primary ? "primary" : "secondary"} icon={a.icon} onClick={() => requestStatus(q, to)} disabled={busy}>
                                {label}
                              </Button>
                            );
                          })}
                          {isFounder && <IconButton icon={Trash2} label="Hapus penawaran" tone="danger" onClick={() => setToDelete(q)} />}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {picking && (
        <PickProjectModal
          projects={projects}
          onClose={() => setPicking(false)}
          onPick={(project) => {
            setPicking(false);
            setEditing({ project, quotation: null });
          }}
        />
      )}
      {editing && <QuotationModal isOpen project={editing.project} quotation={editing.quotation} isFounder={isFounder} onClose={() => setEditing(null)} onSaved={() => void mutate()} />}
      {statusDialog && <StatusDialog q={statusDialog.q} to={statusDialog.to} busy={busy} onClose={() => setStatusDialog(null)} onConfirm={(note) => void applyStatus(statusDialog.q, statusDialog.to, note)} />}
      <ConfirmModal isOpen={!!toDelete} onClose={() => setToDelete(null)} onConfirm={remove} title="Hapus penawaran?" message={`${toDelete?.number ?? ""} dihapus dari pipeline. Tindakan ini tercatat di Riwayat Tim.`} isLoading={busy} />
    </div>
  );
}

function Stat({ icon: Icon, tone, label, value, hint, onClick }: { icon: LucideIcon; tone: string; label: string; value: string; hint: string; onClick?: () => void }) {
  const body = (
    <>
      <div className="flex items-center gap-2.5">
        <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", tone)}>
          <Icon size={16} />
        </span>
        <span className="text-xs font-medium text-slate-500">{label}</span>
      </div>
      <p className="mt-2.5 text-xl font-bold tabular-nums tracking-tight text-slate-900 sm:text-2xl">{value}</p>
      <p className="mt-0.5 truncate text-xs text-slate-500">{hint}</p>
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

function PickProjectModal({ projects, onClose, onPick }: { projects: Project[]; onClose: () => void; onPick: (p: Project) => void }) {
  const [projectId, setProjectId] = useState(0);
  const project = projects.find((p) => p.id === projectId);
  return (
    <Modal
      isOpen
      onClose={onClose}
      icon={FileText}
      size="sm"
      title="Buat penawaran"
      description="Penawaran dibuat untuk proyek. Untuk calon klien baru, buat proyeknya dulu dengan status Antrean."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button onClick={() => project && onPick(project)} disabled={!project}>
            Lanjut
          </Button>
        </>
      }
    >
      <Field label="Proyek" htmlFor="qt-pick-project">
        <select id="qt-pick-project" className={selectClass()} value={projectId} onChange={(e) => setProjectId(Number(e.target.value))}>
          <option value={0}>Pilih proyek…</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
              {p.client?.company ? ` · ${p.client.company}` : ""} ({p.status})
            </option>
          ))}
        </select>
      </Field>
    </Modal>
  );
}

function StatusDialog({ q, to, busy, onClose, onConfirm }: { q: Quotation; to: QuotationStatus; busy: boolean; onClose: () => void; onConfirm: (note: string) => void }) {
  const [note, setNote] = useState("");
  const reject = to === "rejected";
  const accept = to === "accepted";
  const reopening = to === "negotiation" && (q.status === "accepted" || q.status === "rejected");
  const title = accept ? "Penawaran diterima klien?" : reject ? "Penawaran ditolak klien?" : reopening ? "Buka lagi penawaran ini?" : "Masuk tahap negosiasi";
  return (
    <Modal
      isOpen
      onClose={onClose}
      icon={accept ? CheckCircle2 : reject ? XCircle : Hourglass}
      size="sm"
      title={title}
      description={`${q.number} · ${q.project_title} · ${rupiah(q.total)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button variant={reject ? "danger" : "primary"} onClick={() => onConfirm(note)} loading={busy} disabled={reject && !note.trim()}>
            {accept ? "Ya, diterima" : reject ? "Ya, ditolak" : "Simpan"}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-slate-600">
        {accept && (
          <ul className="list-disc space-y-1 pl-5">
            <li>Penawaran lain yang masih terbuka di proyek ini ditandai ditolak (digantikan).</li>
            <li>Proyek berstatus Antrean dipindah ke Proses.</li>
            <li>Nilai penawaran ini dipakai sebagai nilai kontrak saat membuat SPK.</li>
          </ul>
        )}
        {reopening && <p>Isi penawaran bisa direvisi lagi, lalu kirim ulang ke klien.</p>}
        <Field label={reject ? "Alasan ditolak" : "Catatan (opsional)"} htmlFor="qt-status-note" hint={reject ? "Mis. harga di atas anggaran, memilih vendor lain. Berguna untuk evaluasi penawaran berikutnya." : undefined}>
          <textarea id="qt-status-note" rows={3} maxLength={255} className={textareaClass()} value={note} onChange={(e) => setNote(e.target.value)} placeholder={reject ? "Kenapa klien menolak?" : "Mis. klien minta diskon 10%"} />
        </Field>
      </div>
    </Modal>
  );
}
