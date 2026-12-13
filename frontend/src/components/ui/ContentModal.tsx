import { useState } from "react";
import { Check, Link, Megaphone } from "lucide-react";
import toast from "react-hot-toast";
import { ContentPlan, TeamMember } from "@/types";
import { Avatar, Button, Field, FormSection, Modal, cn, inputClass, selectClass, textareaClass } from "@/components/ui/kit";
import { fetchWithAuth } from "@/utils/fetchApi";
import { FORMAT_OPTIONS, PILLAR_OPTIONS, PLATFORM_OPTIONS, dateKey } from "@/utils/contentAccess";

interface ContentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  editData: ContentPlan | null;
  teams: TeamMember[];
  /** Tanggal tayang awal saat ditambah dari kalender (YYYY-MM-DD). */
  initialPublishDate?: string;
  /** Pembuat otomatis menjadi PIC pada konten baru. */
  currentUserId?: number | null;
}

const CAPTION_LIMIT = 2200; // batas caption Instagram/TikTok

const chipClass = (active: boolean) =>
  cn(
    "inline-flex items-center gap-1.5 rounded-full border text-sm font-medium transition",
    active ? "border-primary bg-primary/[0.07] text-primary" : "border-slate-200 bg-surface text-slate-700 hover:border-slate-300 hover:bg-slate-50",
  );

const emptyForm = (publishDate = "", picId?: number | null) => ({
  title: "",
  platform: ["Instagram"] as string[],
  status: "Ide",
  pillar: "Edukasi",
  format: "Carousel",
  priority: "Sedang",
  asset_url: "",
  caption: "",
  start_date: "",
  publish_date: publishDate,
  pic_ids: (picId ? [picId] : []) as number[],
  notes: "",
});

export default function ContentModal({ isOpen, onClose, onSuccess, editData, teams, initialPublishDate, currentUserId }: ContentModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Modal dipasang ulang setiap dibuka, jadi isi awal cukup dihitung sekali. Sengaja tanpa efek
  // sinkronisasi: data tim yang diperbarui di latar belakang tidak boleh menghapus isian yang sedang diketik.
  const [formData, setFormData] = useState(() =>
    editData
      ? {
          title: editData.title,
          platform: Array.isArray(editData.platform) ? editData.platform : [],
          status: editData.status,
          pillar: editData.pillar || "Edukasi",
          format: editData.format || "",
          priority: editData.priority || "Sedang",
          asset_url: editData.asset_url || "",
          caption: editData.caption || "",
          start_date: dateKey(editData.start_date),
          publish_date: dateKey(editData.publish_date),
          pic_ids: editData.pics ? editData.pics.map((p) => p.id) : [],
          notes: editData.notes || "",
        }
      : emptyForm(initialPublishDate, teams.some((t) => t.id === currentUserId) ? currentUserId : null),
  );

  const set = <K extends keyof typeof formData>(key: K, value: (typeof formData)[K]) => setFormData((prev) => ({ ...prev, [key]: value }));

  const toggle = (key: "pic_ids" | "platform", value: never) =>
    setFormData((prev) => {
      const list = prev[key] as unknown[];
      return { ...prev, [key]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value] };
    });

  const dateInvalid = !!(formData.start_date && formData.publish_date && formData.start_date > formData.publish_date);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.platform.length === 0) return toast.error("Pilih minimal 1 platform");
    if (formData.pic_ids.length === 0) return toast.error("Pilih minimal 1 PIC");
    if (dateInvalid) return toast.error("Tanggal mulai tidak boleh setelah tanggal tayang");

    setIsSubmitting(true);
    try {
      const url = editData ? `${process.env.NEXT_PUBLIC_API_URL}/api/contents/${editData.id}` : `${process.env.NEXT_PUBLIC_API_URL}/api/contents/`;
      const res = await fetchWithAuth(url, {
        method: editData ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Gagal menyimpan konten");
      }

      toast.success(editData ? "Konten diperbarui" : "Ide konten diajukan");
      onSuccess();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan konten");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      locked={isSubmitting}
      size="lg"
      icon={Megaphone}
      title={editData ? "Edit konten" : "Ajukan ide konten"}
      description={editData ? "Perbarui brief, aset, caption, atau jadwal." : "Ide baru menunggu persetujuan Founder sebelum masuk tahap produksi."}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Batal
          </Button>
          <Button type="submit" form="content-form" loading={isSubmitting}>
            {editData ? "Simpan perubahan" : "Ajukan ide"}
          </Button>
        </>
      }
    >
      <form id="content-form" onSubmit={handleSubmit} className="space-y-6">
        <FormSection title="Ide konten">
          <Field label="Judul / topik" htmlFor="content-title" required>
            <input
              id="content-title"
              required
              autoFocus
              type="text"
              value={formData.title}
              onChange={(e) => set("title", e.target.value)}
              className={inputClass()}
              placeholder="Misal: 5 Tips Optimasi SEO Next.js"
            />
          </Field>

          <Field label="Platform" required hint="Bisa pilih lebih dari satu.">
            <div className="flex flex-wrap gap-2">
              {PLATFORM_OPTIONS.map((plat) => {
                const isSelected = formData.platform.includes(plat);
                return (
                  <button key={plat} type="button" aria-pressed={isSelected} onClick={() => toggle("platform", plat as never)} className={cn(chipClass(isSelected), "px-3 py-1.5")}>
                    {isSelected && <Check size={14} />}
                    {plat}
                  </button>
                );
              })}
            </div>
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Format" htmlFor="content-format">
              <select id="content-format" value={formData.format} onChange={(e) => set("format", e.target.value)} className={selectClass()}>
                <option value="">Belum ditentukan</option>
                {FORMAT_OPTIONS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Pilar konten" htmlFor="content-pillar">
              <select id="content-pillar" value={formData.pillar} onChange={(e) => set("pillar", e.target.value)} className={selectClass()}>
                {PILLAR_OPTIONS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Prioritas" htmlFor="content-priority">
              <select id="content-priority" value={formData.priority} onChange={(e) => set("priority", e.target.value)} className={selectClass()}>
                <option value="Tinggi">Tinggi</option>
                <option value="Sedang">Sedang</option>
                <option value="Rendah">Rendah</option>
              </select>
            </Field>
          </div>
        </FormSection>

        <FormSection title="Produksi" description="Bekal untuk desainer & penulis. Bisa dilengkapi setelah ide disetujui.">
          <Field label="Brief" htmlFor="content-notes" hint="Tujuan, target audiens, poin utama, referensi visual, ukuran (mis. 1080×1350).">
            <textarea id="content-notes" value={formData.notes} onChange={(e) => set("notes", e.target.value)} rows={4} className={textareaClass()} placeholder="Tujuan: edukasi calon klien UMKM…" />
          </Field>

          <Field
            label={
              <span className="inline-flex items-center gap-1.5">
                <Link size={13} className="text-slate-400" /> Link desain / draft
              </span>
            }
            htmlFor="content-asset"
            hint="Figma, Canva, Google Drive, atau Google Docs."
          >
            <input id="content-asset" type="url" value={formData.asset_url} onChange={(e) => set("asset_url", e.target.value)} className={inputClass()} placeholder="https://…" />
          </Field>

          <Field
            label="Caption"
            htmlFor="content-caption"
            hint={
              <span className={cn("tabular-nums", formData.caption.length > CAPTION_LIMIT && "font-semibold text-red-600")}>
                {formData.caption.length}/{CAPTION_LIMIT} karakter
              </span>
            }
          >
            <textarea id="content-caption" value={formData.caption} onChange={(e) => set("caption", e.target.value)} rows={5} className={textareaClass(formData.caption.length > CAPTION_LIMIT)} placeholder="Tulis caption final beserta hashtag & CTA…" />
          </Field>
        </FormSection>

        <FormSection title="Jadwal">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Mulai dikerjakan" htmlFor="content-start">
              <input id="content-start" type="date" value={formData.start_date} onChange={(e) => set("start_date", e.target.value)} className={inputClass(dateInvalid)} />
            </Field>
            <Field label="Tanggal tayang" htmlFor="content-publish" error={dateInvalid ? "Tanggal tayang harus setelah tanggal mulai." : undefined}>
              <input id="content-publish" type="date" value={formData.publish_date} onChange={(e) => set("publish_date", e.target.value)} className={inputClass(dateInvalid)} />
            </Field>
          </div>
        </FormSection>

        <FormSection title="Tim">
          <Field label={`PIC${formData.pic_ids.length > 0 ? ` (${formData.pic_ids.length} dipilih)` : ""}`} required hint="PIC bisa mengedit konten & mengajukan review.">
            {teams.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-sm text-slate-500">Belum ada anggota tim.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {teams.map((t) => {
                  const isSelected = formData.pic_ids.includes(t.id);
                  return (
                    <button key={t.id} type="button" aria-pressed={isSelected} title={t.role} onClick={() => toggle("pic_ids", t.id as never)} className={cn(chipClass(isSelected), "py-1 pl-1 pr-3")}>
                      <Avatar name={t.name} size="xs" />
                      <span className="max-w-[160px] truncate">{t.name}</span>
                      {isSelected && <Check size={14} className="-mr-1" />}
                    </button>
                  );
                })}
              </div>
            )}
          </Field>
        </FormSection>
      </form>
    </Modal>
  );
}
