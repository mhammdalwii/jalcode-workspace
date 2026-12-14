import { useRef } from "react";
import { Eraser } from "lucide-react";
import SignatureCanvas from "react-signature-canvas";
import { cn } from "@/components/ui/kit";

interface SignaturePadProps {
  /** Dipanggil setiap selesai menggores: data URL PNG (latar transparan), atau null bila dikosongkan. */
  onChange: (dataUrl: string | null) => void;
  className?: string;
  label?: string;
}

/** Kanvas tanda tangan yang nyaman di HP maupun laptop (mouse, trackpad, jari, stylus). */
export default function SignaturePad({ onChange, className, label = "Tanda tangan di sini" }: SignaturePadProps) {
  const sigRef = useRef<SignatureCanvas>(null);

  const emit = () => {
    const pad = sigRef.current;
    if (!pad || pad.isEmpty()) return onChange(null);
    onChange(pad.getTrimmedCanvas().toDataURL("image/png"));
  };

  const clear = () => {
    sigRef.current?.clear();
    onChange(null);
  };

  return (
    <div className={className}>
      <div className="relative h-48 w-full touch-none overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-white transition hover:border-primary/40 sm:h-56">
        <span className="pointer-events-none absolute inset-x-0 bottom-10 mx-auto h-px w-3/4 bg-slate-200" aria-hidden="true" />
        <span className="pointer-events-none absolute inset-x-0 bottom-4 select-none text-center text-xs text-slate-400">{label}</span>
        <SignatureCanvas ref={sigRef} penColor="#0f172a" minWidth={1} maxWidth={2.6} onEnd={emit} canvasProps={{ className: "relative h-full w-full cursor-crosshair", "aria-label": label }} />
      </div>
      <button type="button" onClick={clear} className={cn("mt-2 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold text-red-600 transition hover:bg-red-50")}>
        <Eraser size={13} /> Ulangi
      </button>
    </div>
  );
}

const MAX_W = 600;
const MAX_H = 240;

/**
 * Foto/scan tanda tangan → PNG kecil berlatar transparan.
 * Piksel terang (kertas) dibuat transparan agar menyatu dengan dokumen.
 */
export function imageFileToSignature(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) return reject(new Error("Pilih file gambar (PNG/JPG)"));
    if (file.size > 5 * 1024 * 1024) return reject(new Error("Ukuran gambar maksimal 5 MB"));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, MAX_W / img.width, MAX_H / img.height);
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Browser tidak mendukung pengolahan gambar"));
      ctx.drawImage(img, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h);
      const px = data.data;
      for (let i = 0; i < px.length; i += 4) {
        const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
        if (lum > 200) px[i + 3] = 0;
        else if (lum > 150) px[i + 3] = Math.round(px[i + 3] * ((200 - lum) / 50));
      }
      ctx.putImageData(data, 0, 0);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Gambar tidak bisa dibaca"));
    };
    img.src = url;
  });
}
