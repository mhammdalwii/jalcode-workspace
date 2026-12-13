import { useState } from "react";
import { Check, Hourglass, PenLine, RotateCcw, Send, Undo2, X, XCircle, CalendarCheck } from "lucide-react";
import type { ContentPlan } from "@/types";
import { Badge, Button, Field, Modal, cn, statusTone, textareaClass } from "@/components/ui/kit";
import { CONTENT_STATUSES, contentPermissions, contentStatusLabel, type ContentViewer } from "@/utils/contentAccess";

export type ContentStatusChange = (id: number, status: string, reason?: string) => void | Promise<void>;

interface ContentStatusActionsProps {
  content: ContentPlan;
  viewer: ContentViewer;
  onStatusChange: ContentStatusChange;
  /** Tampilkan pemilih tahap untuk Admin (di kartu papan sudah ada drag & drop). */
  showMoveSelect?: boolean;
  /** Jangan tampilkan apa pun bila tidak ada aksi (mis. di kolom papan yang sudah menunjukkan tahapnya). */
  hideStatusBadge?: boolean;
  className?: string;
}

type ReasonMode = { status: "Ditolak" | "Drafting"; title: string; description: string; label: string; confirm: string; placeholder: string };

const REJECT: ReasonMode = {
  status: "Ditolak",
  title: "Tolak ide konten",
  description: "Tulis alasannya agar pembuat ide tahu apa yang perlu diperbaiki sebelum mengajukan ulang.",
  label: "Alasan penolakan",
  confirm: "Tolak ide",
  placeholder: "Contoh: Topiknya sudah dibahas bulan lalu, coba angkat studi kasus proyek terbaru.",
};

const REVISION: ReasonMode = {
  status: "Drafting",
  title: "Minta revisi",
  description: "Konten dikembalikan ke tahap produksi. Catatan revisi akan muncul paling atas di brief.",
  label: "Yang perlu direvisi",
  confirm: "Kembalikan untuk revisi",
  placeholder: "Contoh: Logo terlalu kecil di slide 1, CTA di slide terakhir belum ada.",
};

/**
 * Tombol aksi status konten sesuai peran: setujui/tolak ide (Founder), ajukan review (PIC),
 * minta revisi / jadwalkan (Admin), ajukan ulang ide yang ditolak.
 */
export default function ContentStatusActions({ content, viewer, onStatusChange, showMoveSelect = true, hideStatusBadge = false, className }: ContentStatusActionsProps) {
  const [reasonMode, setReasonMode] = useState<ReasonMode | null>(null);
  const [reason, setReason] = useState("");
  const p = contentPermissions(content, viewer);
  const s = content.status;
  const move = (status: string, why?: string) => void onStatusChange(content.id, status, why);

  const openReason = (mode: ReasonMode) => {
    setReason("");
    setReasonMode(mode);
  };
  const submitReason = () => {
    if (!reasonMode || !reason.trim()) return;
    move(reasonMode.status, reason.trim());
    setReasonMode(null);
  };

  const buttons: React.ReactNode[] = [];
  if (p.canDecideIdea) {
    buttons.push(
      <Button key="reject" size="sm" variant="secondary" icon={X} className="text-red-600" onClick={() => openReason(REJECT)}>
        Tolak
      </Button>,
      <Button key="approve" size="sm" variant="success" icon={Check} onClick={() => move("Drafting")}>
        Setujui
      </Button>,
    );
  } else if (s === "Ide") {
    buttons.push(
      <Badge key="waiting" tone="yellow">
        <Hourglass size={11} /> Menunggu Founder
      </Badge>,
    );
  }
  if (p.canResubmit) {
    buttons.push(
      <Button key="resubmit" size="sm" variant="secondary" icon={RotateCcw} onClick={() => move("Ide")}>
        Ajukan ulang
      </Button>,
    );
  }
  if (p.canSubmitReview) {
    buttons.push(
      <Button key="submit" size="sm" icon={Send} onClick={() => move("Review")}>
        Ajukan review
      </Button>,
    );
  }
  if (p.canWithdrawReview) {
    buttons.push(
      <Button key="withdraw" size="sm" variant="secondary" icon={Undo2} onClick={() => move("Drafting")}>
        Tarik kembali
      </Button>,
    );
  }
  if (viewer.isAdmin && s === "Review") {
    buttons.push(
      <Button key="revise" size="sm" variant="secondary" icon={PenLine} onClick={() => openReason(REVISION)}>
        Minta revisi
      </Button>,
      <Button key="schedule" size="sm" variant="success" icon={CalendarCheck} onClick={() => move("Terjadwal")}>
        Jadwalkan
      </Button>,
    );
  }

  const showSelect = showMoveSelect && p.canMove;
  if (buttons.length === 0 && !showSelect) {
    if (hideStatusBadge) return null;
    return (
      <div className={className}>
        <Badge tone={statusTone(s)} dot>
          {contentStatusLabel(s)}
        </Badge>
      </div>
    );
  }

  return (
    <>
      <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
        {showSelect && (
          <select
            value={s}
            onChange={(e) => move(e.target.value)}
            aria-label="Pindahkan tahap konten"
            className="h-8 min-w-0 flex-1 cursor-pointer rounded-lg border border-slate-200 bg-surface pl-2.5 pr-7 text-xs font-medium text-slate-700 outline-none transition hover:border-slate-300 focus:border-primary/50 focus:ring-4 focus:ring-primary/10"
          >
            {CONTENT_STATUSES.filter((o) => o.id !== "Ide" || s === "Ide").map((o) => (
              <option key={o.id} value={o.id}>
                {o.id === s ? `Tahap: ${o.label}` : `Pindah ke ${o.label}`}
              </option>
            ))}
          </select>
        )}
        {buttons}
      </div>

      <Modal
        isOpen={reasonMode !== null}
        onClose={() => setReasonMode(null)}
        icon={reasonMode?.status === "Ditolak" ? XCircle : PenLine}
        title={reasonMode?.title}
        description={reasonMode?.description}
        footer={
          <>
            <Button variant="secondary" onClick={() => setReasonMode(null)}>
              Batal
            </Button>
            <Button variant={reasonMode?.status === "Ditolak" ? "danger" : "primary"} onClick={submitReason} disabled={!reason.trim()}>
              {reasonMode?.confirm}
            </Button>
          </>
        }
      >
        <Field label={reasonMode?.label} htmlFor={`content-reason-${content.id}`} required>
          <textarea
            id={`content-reason-${content.id}`}
            autoFocus
            rows={4}
            className={cn(textareaClass(), "resize-none")}
            placeholder={reasonMode?.placeholder}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
        <p className="mt-2 text-xs text-slate-500">Konten: {content.title}</p>
      </Modal>
    </>
  );
}
