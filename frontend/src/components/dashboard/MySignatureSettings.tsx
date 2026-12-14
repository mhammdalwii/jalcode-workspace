import { useRef, useState } from "react";
import { Check, ImageUp, PenLine, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import ConfirmModal from "@/components/ui/ConfirmModal";
import SignaturePad, { imageFileToSignature } from "@/components/ui/SignaturePad";
import { Badge, Button, cn } from "@/components/ui/kit";
import { fetchWithAuth } from "@/utils/fetchApi";
import { MY_SIGNATURE_KEY, useMySignature } from "@/utils/signatures";

type Mode = "draw" | "upload";

/** Pengaturan → Tanda tangan saya: disimpan sekali, otomatis dipakai di SPK/BAST/Quotation yang Anda terbitkan. */
export default function MySignatureSettings() {
  const { signature, isLoading, mutate } = useMySignature();
  const [editing, setEditing] = useState(false);
  const [mode, setMode] = useState<Mode>("draw");
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const showForm = editing || (!isLoading && !signature);

  const startEdit = () => {
    setDraft(null);
    setMode("draw");
    setEditing(true);
  };

  const onPickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      setDraft(await imageFileToSignature(file));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gambar tidak bisa dipakai");
    }
  };

  const save = async () => {
    if (!draft) return toast.error("Tanda tangan masih kosong");
    setSaving(true);
    try {
      const res = await fetchWithAuth(MY_SIGNATURE_KEY, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ image: draft }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "Gagal menyimpan tanda tangan");
      await mutate(json?.data?.image ?? draft, { revalidate: false });
      setEditing(false);
      setDraft(null);
      toast.success("Tanda tangan disimpan");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan tanda tangan");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      const res = await fetchWithAuth(MY_SIGNATURE_KEY, { method: "DELETE" });
      if (!res.ok) throw new Error();
      await mutate("", { revalidate: false });
      setConfirmDelete(false);
      toast.success("Tanda tangan dihapus");
    } catch {
      toast.error("Gagal menghapus tanda tangan");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <section className="overflow-hidden rounded-2xl border border-slate-200/70 bg-surface shadow-sm">
        <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-10">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Tanda tangan saya</h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-500">Simpan sekali, lalu otomatis terpasang di SPK, BAST, dan Quotation yang Anda terbitkan sendiri.</p>
            <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-slate-500">
              <li>• Dokumen yang dibuat orang lain atas nama Anda tetap menunggu persetujuan Anda (tombol &quot;Tanda tangani&quot;).</li>
              <li>• Gambar hanya bisa dilihat Anda dan muncul di dokumen yang Anda tandatangani.</li>
            </ul>
            {signature && !editing && (
              <Badge tone="green" className="mt-3">
                Tersimpan
              </Badge>
            )}
          </div>

          <div className="min-w-0">
            {isLoading ? (
              <div className="h-40 animate-pulse rounded-xl bg-slate-100" />
            ) : !showForm ? (
              <div className="max-w-md">
                <div className="light-scope flex h-40 items-center justify-center rounded-xl border border-slate-200 bg-white p-4">
                  {/* eslint-disable-next-line @next/next/no-img-element -- data URL tanda tangan */}
                  <img src={signature} alt="Tanda tangan tersimpan" className="max-h-full max-w-full object-contain" />
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="secondary" icon={PenLine} onClick={startEdit}>
                    Ganti tanda tangan
                  </Button>
                  <Button variant="ghost" icon={Trash2} onClick={() => setConfirmDelete(true)} className="text-red-600 hover:bg-red-50 hover:text-red-700">
                    Hapus
                  </Button>
                </div>
              </div>
            ) : (
              <div className="max-w-md space-y-3">
                <div role="tablist" aria-label="Cara membuat tanda tangan" className="inline-flex gap-1 rounded-lg bg-slate-100 p-1">
                  {(
                    [
                      ["draw", "Gambar", PenLine],
                      ["upload", "Unggah foto", ImageUp],
                    ] as const
                  ).map(([id, label, Icon]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={mode === id}
                      onClick={() => {
                        setMode(id);
                        setDraft(null);
                      }}
                      className={cn("inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition", mode === id ? "bg-surface text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800")}
                    >
                      <Icon size={14} /> {label}
                    </button>
                  ))}
                </div>

                {mode === "draw" ? (
                  <SignaturePad key="draw" onChange={setDraft} className="light-scope" />
                ) : (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="light-scope flex h-48 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-white p-4 text-sm text-slate-500 transition hover:border-primary/40"
                    >
                      {draft ? (
                        // eslint-disable-next-line @next/next/no-img-element -- pratinjau data URL
                        <img src={draft} alt="Pratinjau tanda tangan" className="max-h-full max-w-full object-contain" />
                      ) : (
                        <>
                          <ImageUp size={22} className="text-slate-400" />
                          Pilih foto tanda tangan
                          <span className="text-xs text-slate-400">Tanda tangan di kertas putih, difoto terang. Latar putih dihapus otomatis.</span>
                        </>
                      )}
                    </button>
                    <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={onPickFile} />
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <Button icon={Check} onClick={save} loading={saving} disabled={!draft}>
                    Simpan tanda tangan
                  </Button>
                  {signature && (
                    <Button variant="secondary" onClick={() => setEditing(false)}>
                      Batal
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <ConfirmModal
        isOpen={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={remove}
        title="Hapus tanda tangan?"
        message="Dokumen yang sudah ditandatangani tidak berubah. Dokumen baru tidak akan memakai tanda tangan otomatis sampai Anda menyimpannya lagi."
        confirmText="Ya, hapus"
        isLoading={deleting}
      />
    </>
  );
}
