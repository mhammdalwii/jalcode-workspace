import { useState } from "react";
import { Check, Copy, Link2, MessageCircle } from "lucide-react";
import toast from "react-hot-toast";
import { Button, Modal, formatDate, inputClass } from "@/components/ui/kit";
import { DOC_LABEL, signInviteMessage, signLinkFor, whatsappUrl, type SignatureRequest } from "@/utils/signatures";

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Cadangan untuk browser lama / konteks non-HTTPS
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
}

interface SignLinkDialogProps {
  request: SignatureRequest | null;
  projectTitle: string;
  clientPhone?: string | null;
  onClose: () => void;
}

/** Link tanda tangan untuk klien: salin atau kirim langsung lewat WhatsApp. */
export default function SignLinkDialog({ request, projectTitle, clientPhone, onClose }: SignLinkDialogProps) {
  const [copied, setCopied] = useState(false);
  if (!request?.token) return null;

  const link = signLinkFor(request.token);
  const message = signInviteMessage(request.doc_type, projectTitle, link);

  const copy = async () => {
    await copyText(link);
    setCopied(true);
    toast.success("Link disalin");
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      icon={Link2}
      title={`Link tanda tangan ${DOC_LABEL[request.doc_type]}`}
      description={`Berlaku sampai ${formatDate(request.expires_at, { day: "numeric", month: "long", year: "numeric" })} dan hanya bisa dipakai sekali.`}
      confirmDiscard={false}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Selesai
          </Button>
          <Button variant="success" icon={MessageCircle} onClick={() => window.open(whatsappUrl(message, clientPhone), "_blank", "noopener,noreferrer")}>
            Kirim via WhatsApp
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex gap-2">
          <input readOnly value={link} onFocus={(e) => e.target.select()} className={inputClass()} aria-label="Link tanda tangan" />
          <Button variant="secondary" icon={copied ? Check : Copy} onClick={copy} className="shrink-0">
            {copied ? "Disalin" : "Salin"}
          </Button>
        </div>
        <ul className="space-y-1.5 text-xs leading-relaxed text-slate-500">
          <li>• Klien cukup membuka link di HP, membaca dokumen, mengetik nama, lalu tanda tangan. Tidak perlu login.</li>
          <li>• Isi dokumen sudah dikunci. Jika ada yang salah, batalkan link ini di menu &quot;Tanda tangan dokumen&quot; lalu buat ulang.</li>
          <li>• Anda akan mendapat notifikasi begitu klien selesai menandatangani.</li>
        </ul>
      </div>
    </Modal>
  );
}
