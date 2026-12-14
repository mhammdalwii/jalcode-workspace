import { signedAtLabel } from "@/utils/signatures";

interface SignatureMarkProps {
  image?: string | null;
  alt: string;
  /** Keterangan tanda tangan elektronik (nama yang diketik penanda tangan & waktunya). */
  signedBy?: string | null;
  signedAt?: string | null;
}

/** Slot tanda tangan di dokumen cetak: gambar (jika ada) + keterangan elektronik, tinggi tetap agar tata letak stabil. */
export default function SignatureMark({ image, alt, signedBy, signedAt }: SignatureMarkProps) {
  return (
    <div className="mb-1">
      <div className="flex h-16 items-center justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- tanda tangan berupa data URL untuk dokumen cetak */}
        {image ? <img src={image} alt={alt} className="mx-auto h-16 max-w-[180px] object-contain mix-blend-multiply" /> : null}
      </div>
      {image && (signedBy || signedAt) && (
        <p className="font-sans text-[9px] leading-tight text-gray-500">
          Ditandatangani elektronik{signedBy ? ` oleh ${signedBy}` : ""}
          {signedAt ? ` · ${signedAtLabel(signedAt)}` : ""}
        </p>
      )}
    </div>
  );
}
