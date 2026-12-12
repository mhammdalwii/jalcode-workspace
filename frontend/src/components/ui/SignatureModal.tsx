import { useRef } from "react";
import { Eraser, Check, PenLine } from "lucide-react";
import SignatureCanvas from "react-signature-canvas";
import { Button, Modal } from "@/components/ui/kit";

interface SignatureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (signatureBase64: string) => void;
  clientName?: string;
}

export default function SignatureModal({ isOpen, onClose, onSave, clientName }: SignatureModalProps) {
  const sigCanvas = useRef<SignatureCanvas>(null);

  if (!isOpen) return null;

  const handleClear = () => {
    sigCanvas.current?.clear();
  };

  const handleSave = () => {
    if (sigCanvas.current?.isEmpty()) {
      alert("Tanda tangan masih kosong!");
      return;
    }
    // Mengambil gambar tanda tangan dalam format Base64 (PNG transparan)
    const dataURL = sigCanvas.current?.getTrimmedCanvas().toDataURL("image/png");
    if (dataURL) {
      onSave(dataURL);
      onClose();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      icon={PenLine}
      title="Tanda tangan digital"
      description={`Klien: ${clientName || "PIHAK PERTAMA"}`}
      footer={
        <>
          <Button variant="ghost" icon={Eraser} onClick={handleClear} className="text-red-600 hover:bg-red-50 hover:text-red-700 sm:mr-auto">
            Ulangi
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button icon={Check} onClick={handleSave}>
            Simpan tanda tangan
          </Button>
        </>
      }
    >
      {/* KANVAS TANDA TANGAN */}
      <div className="relative h-64 w-full cursor-crosshair rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 transition hover:border-primary/40">
        <span className="pointer-events-none absolute inset-x-0 bottom-10 mx-auto h-px w-3/4 bg-slate-200" aria-hidden="true" />
        <span className="pointer-events-none absolute inset-x-0 bottom-4 select-none text-center text-xs text-slate-400">Tanda tangan di sini</span>
        <SignatureCanvas ref={sigCanvas} penColor="black" canvasProps={{ className: "relative h-full w-full rounded-xl" }} />
      </div>
      <p className="mt-3 text-xs text-slate-500">Gunakan mouse, trackpad, atau jari (layar sentuh) untuk membubuhkan tanda tangan.</p>
    </Modal>
  );
}
