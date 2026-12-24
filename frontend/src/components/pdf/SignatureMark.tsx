interface SignatureMarkProps {
  image?: string | null;
  alt: string;
}

/** Slot gambar tanda tangan di dokumen cetak, tinggi tetap agar tata letak stabil walau belum ditandatangani. */
export default function SignatureMark({ image, alt }: SignatureMarkProps) {
  return (
    <div className="mb-1 flex h-16 items-center justify-center">
      {/* eslint-disable-next-line @next/next/no-img-element -- tanda tangan berupa data URL untuk dokumen cetak */}
      {image ? <img src={image} alt={alt} className="mx-auto h-16 max-w-[180px] object-contain mix-blend-multiply" /> : null}
    </div>
  );
}
