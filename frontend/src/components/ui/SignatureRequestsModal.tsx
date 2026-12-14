import { useRef, useState } from "react";
import { Ban, CheckCircle2, Copy, Eye, FileSignature, MessageCircle, PenLine, Printer } from "lucide-react";
import toast from "react-hot-toast";
import { useReactToPrint } from "react-to-print";
import ConfirmModal from "@/components/ui/ConfirmModal";
import SignedDocument from "@/components/pdf/SignedDocument";
import { copyText } from "@/components/ui/SignLinkDialog";
import { Badge, Button, EmptyState, Modal, formatDate } from "@/components/ui/kit";
import { fetchWithAuth } from "@/utils/fetchApi";
import { DOC_LABEL, DOC_TITLE, signInviteMessage, signLinkFor, signatureStatusMeta, signedAtLabel, whatsappUrl, type SignatureRequest } from "@/utils/signatures";
import type { Project } from "@/types";

const API = process.env.NEXT_PUBLIC_API_URL;

interface SignatureRequestsModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: Project;
  isAdmin: boolean;
  currentUserId: number | null;
  requests: SignatureRequest[];
  isLoading: boolean;
  onChanged: () => void;
}

/** Daftar SPK/BAST yang dikirim ke klien untuk ditandatangani lewat link, beserta statusnya. */
export default function SignatureRequestsModal({ isOpen, onClose, project, isAdmin, currentUserId, requests, isLoading, onChanged }: SignatureRequestsModalProps) {
  const [viewing, setViewing] = useState<SignatureRequest | null>(null);
  const [toCancel, setToCancel] = useState<SignatureRequest | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [signingId, setSigningId] = useState<number | null>(null);

  if (!isOpen) return null;

  const cancel = async () => {
    if (!toCancel) return;
    setCancelling(true);
    try {
      const res = await fetchWithAuth(`${API}/api/signature-requests/${toCancel.id}/cancel`, { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "Gagal membatalkan link");
      toast.success("Link dibatalkan");
      setToCancel(null);
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal membatalkan link");
    } finally {
      setCancelling(false);
    }
  };

  const issuerSign = async (r: SignatureRequest) => {
    setSigningId(r.id);
    try {
      const res = await fetchWithAuth(`${API}/api/signature-requests/${r.id}/issuer-sign`, { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "Gagal menandatangani");
      toast.success(`${DOC_LABEL[r.doc_type]} ditandatangani`);
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menandatangani");
    } finally {
      setSigningId(null);
    }
  };

  const sendWhatsApp = (r: SignatureRequest) => {
    if (!r.token) return;
    window.open(whatsappUrl(signInviteMessage(r.doc_type, project.title, signLinkFor(r.token)), project.client?.phone), "_blank", "noopener,noreferrer");
  };

  return (
    <>
      <Modal
        isOpen
        onClose={onClose}
        icon={FileSignature}
        size="lg"
        title="Tanda tangan dokumen"
        description={isAdmin ? "SPK & BAST yang dikirim ke klien lewat link." : "Dokumen yang menunggu tanda tangan Anda."}
        locked={!!viewing || !!toCancel}
        confirmDiscard={false}
      >
        {isLoading && requests.length === 0 ? (
          <div className="space-y-3">
            {[0, 1].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : requests.length === 0 ? (
          <EmptyState
            icon={FileSignature}
            title="Belum ada dokumen"
            description={isAdmin ? 'Buka "Cetak SPK" atau "Serah Terima (BAST)", lalu klik "Minta tanda tangan klien".' : "Tidak ada dokumen atas nama Anda di proyek ini."}
          />
        ) : (
          <ul className="space-y-3">
            {requests.map((r) => {
              const meta = signatureStatusMeta(r);
              const isMine = !!currentUserId && r.issuer_id === currentUserId;
              const needsMySign = isMine && !r.issuer_signature && r.status !== "cancelled";
              return (
                <li key={r.id} className="rounded-xl border border-slate-200 bg-surface p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">
                        {DOC_TITLE[r.doc_type]} ({DOC_LABEL[r.doc_type]})
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">Dibuat {formatDate(r.created_at, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</p>
                    </div>
                    <Badge tone={meta.tone} dot>
                      {meta.label}
                    </Badge>
                  </div>

                  <dl className="mt-3 grid gap-1.5 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="text-slate-400">Klien</dt>
                      <dd className="font-medium text-slate-700">
                        {r.signed_at ? (
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 size={13} className="text-emerald-600" /> {r.signer_name} · {signedAtLabel(r.signed_at)}
                          </span>
                        ) : r.status === "pending" ? (
                          `Belum · link berlaku s.d. ${formatDate(r.expires_at)}`
                        ) : (
                          "Belum"
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Jalcode ({r.issuer_name})</dt>
                      <dd className="font-medium text-slate-700">
                        {r.issuer_signed_at ? (
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 size={13} className="text-emerald-600" /> {signedAtLabel(r.issuer_signed_at)}
                          </span>
                        ) : (
                          "Belum"
                        )}
                      </dd>
                    </div>
                    {isAdmin && r.signed_at && (r.signer_ip || r.signer_user_agent) && (
                      <div className="sm:col-span-2">
                        <dt className="text-slate-400">Jejak audit</dt>
                        <dd className="break-all text-slate-500">
                          IP {r.signer_ip || "-"} · {r.signer_user_agent || "perangkat tidak diketahui"}
                        </dd>
                      </div>
                    )}
                  </dl>

                  <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                    {needsMySign && (
                      <Button size="sm" icon={PenLine} loading={signingId === r.id} onClick={() => issuerSign(r)}>
                        Tanda tangani
                      </Button>
                    )}
                    <Button size="sm" variant="secondary" icon={Eye} onClick={() => setViewing(r)}>
                      Lihat dokumen
                    </Button>
                    {isAdmin && r.token && (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={Copy}
                          onClick={async () => {
                            await copyText(signLinkFor(r.token!));
                            toast.success("Link disalin");
                          }}
                        >
                          Salin link
                        </Button>
                        <Button size="sm" variant="secondary" icon={MessageCircle} onClick={() => sendWhatsApp(r)}>
                          WhatsApp
                        </Button>
                      </>
                    )}
                    {isAdmin && (r.status === "pending" || r.status === "expired") && !r.signed_at && (
                      <Button size="sm" variant="ghost" icon={Ban} onClick={() => setToCancel(r)} className="text-red-600 hover:bg-red-50 hover:text-red-700 sm:ml-auto">
                        Batalkan
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Modal>

      {viewing && <SignedDocumentViewer request={viewing} onClose={() => setViewing(null)} />}

      <ConfirmModal
        isOpen={!!toCancel}
        onClose={() => setToCancel(null)}
        onConfirm={cancel}
        title="Batalkan link tanda tangan?"
        message="Link tidak bisa dibuka lagi oleh klien. Buat link baru dari menu SPK/BAST jika perlu."
        confirmText="Ya, batalkan"
        isLoading={cancelling}
      />
    </>
  );
}

function SignedDocumentViewer({ request, onClose }: { request: SignatureRequest; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const print = useReactToPrint({ contentRef: ref, documentTitle: `${DOC_LABEL[request.doc_type]}_Jalcode_${request.payload.project.title.replace(/\s+/g, "_")}` });
  return (
    <Modal
      isOpen
      onClose={onClose}
      icon={Eye}
      size="xl"
      title={`${DOC_TITLE[request.doc_type]} (${DOC_LABEL[request.doc_type]})`}
      description={signatureStatusMeta(request).label}
      confirmDiscard={false}
      bodyClassName="bg-slate-100"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
          <Button icon={Printer} onClick={print}>
            Cetak / Simpan PDF
          </Button>
        </>
      }
    >
      <div className="light-scope mx-auto w-fit overflow-hidden rounded-sm bg-surface shadow-lg ring-1 ring-slate-200 [zoom:0.42] sm:[zoom:0.7] lg:[zoom:0.8]">
        <SignedDocument ref={ref} doc={request} />
      </div>
    </Modal>
  );
}
