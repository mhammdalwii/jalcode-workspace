import { useEffect } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title?: string;
  message?: string;
  isLoading?: boolean;
  confirmText?: string;
}

export default function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title = "Konfirmasi Hapus",
  message = "Apakah Anda yakin ingin menghapus data ini? Tindakan ini tidak dapat dibatalkan.",
  isLoading = false,
  confirmText = "Ya, hapus",
}: ConfirmModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isLoading) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, isLoading, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-100 flex items-center justify-center bg-scrim/50 p-4 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && !isLoading && onClose()}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-message" className="w-full max-w-sm animate-in overflow-hidden rounded-2xl bg-surface text-slate-900 shadow-2xl">
        <div className="p-6">
          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-red-50 ring-8 ring-red-50/50">
            <AlertTriangle size={20} className="text-red-600" />
          </div>
          <h3 id="confirm-title" className="text-base font-semibold text-slate-900">
            {title}
          </h3>
          <p id="confirm-message" className="mt-1.5 text-sm leading-relaxed text-slate-500">
            {message}
          </p>
        </div>
        <div className="flex gap-2 border-t border-slate-100 bg-slate-50/70 px-6 py-4">
          <button onClick={onClose} disabled={isLoading} className="h-10 flex-1 rounded-lg border border-slate-200 bg-surface text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50">
            Batal
          </button>
          <button
            onClick={onConfirm}
            disabled={isLoading}
            autoFocus
            className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 text-sm font-semibold text-white shadow-sm transition hover:bg-red-500 disabled:opacity-60"
          >
            {isLoading && <Loader2 size={16} className="animate-spin" />}
            {isLoading ? "Menghapus…" : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
