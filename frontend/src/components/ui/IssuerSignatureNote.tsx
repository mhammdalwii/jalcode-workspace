import { AlertCircle, CheckCircle2, Clock } from "lucide-react";
import { cn } from "@/components/ui/kit";

interface IssuerSignatureNoteProps {
  /** Pengguna yang login adalah penanda tangan pihak Jalcode di dokumen ini. */
  isIssuer: boolean;
  hasSignature: boolean;
  issuerName: string;
}

/** Keterangan singkat apakah tanda tangan Jalcode akan terpasang otomatis di dokumen. */
export default function IssuerSignatureNote({ isIssuer, hasSignature, issuerName }: IssuerSignatureNoteProps) {
  const [tone, Icon, text] = isIssuer
    ? hasSignature
      ? (["bg-emerald-50 text-emerald-700", CheckCircle2, "Tanda tangan Anda otomatis terpasang di dokumen."] as const)
      : (["bg-amber-50 text-amber-700", AlertCircle, "Simpan tanda tangan di Pengaturan → Tanda tangan agar otomatis terpasang."] as const)
    : (["bg-blue-50 text-blue-700", Clock, `${issuerName} akan diminta menandatangani setelah link dikirim ke klien.`] as const);

  return (
    <div className={cn("flex items-start gap-2 rounded-lg px-3 py-2 text-xs font-medium leading-relaxed", tone)}>
      <Icon size={14} className="mt-px shrink-0" />
      {text}
    </div>
  );
}
