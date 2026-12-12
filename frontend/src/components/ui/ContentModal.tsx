import { useState, useEffect } from "react";
import { Check, Link, Megaphone } from "lucide-react";
import toast from "react-hot-toast";
import { ContentPlan, TeamMember } from "@/types";
import { Avatar, Button, Field, FormSection, Modal, cn, inputClass, selectClass, textareaClass } from "@/components/ui/kit";
import { fetchWithAuth } from "@/utils/fetchApi";

interface ContentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  editData: ContentPlan | null;
  teams: TeamMember[];
}

const PLATFORM_OPTIONS = ["Instagram", "TikTok", "LinkedIn", "Blog SEO", "YouTube", "Twitter", "Facebook"];

const chipClass = (active: boolean) =>
  cn(
    "inline-flex items-center gap-1.5 rounded-full border text-sm font-medium transition",
    active ? "border-primary bg-primary/[0.07] text-primary" : "border-slate-200 bg-surface text-slate-700 hover:border-slate-300 hover:bg-slate-50",
  );

export default function ContentModal({ isOpen, onClose, onSuccess, editData, teams }: ContentModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    title: "",
    platform: ["Instagram"] as string[],
    status: "Ide",
    pillar: "Edukasi",
    priority: "Sedang",
    asset_url: "",
    start_date: "",
    publish_date: "",
    pic_ids: [] as number[],
    notes: "",
  });

  useEffect(() => {
    if (isOpen) {
      if (editData) {
        setFormData({
          title: editData.title,
          platform: Array.isArray(editData.platform) ? editData.platform : [],
          status: editData.status,
          pillar: editData.pillar || "Edukasi",
          priority: editData.priority || "Sedang",
          asset_url: editData.asset_url || "",
          start_date: editData.start_date ? editData.start_date.split("T")[0] : "",
          publish_date: editData.publish_date ? editData.publish_date.split("T")[0] : "",
          pic_ids: editData.pics ? editData.pics.map((p) => p.id) : [],
          notes: editData.notes || "",
        });
      } else {
        setFormData({
          title: "",
          platform: ["Instagram"],
          status: "Ide",
          pillar: "Edukasi",
          priority: "Sedang",
          asset_url: "",
          start_date: "",
          publish_date: "",
          pic_ids: [],
          notes: "",
        });
      }
    }
  }, [isOpen, editData]);

  const togglePic = (id: number) => {
    setFormData((prev) => ({
      ...prev,
      pic_ids: prev.pic_ids.includes(id) ? prev.pic_ids.filter((p) => p !== id) : [...prev.pic_ids, id],
    }));
  };

  const togglePlatform = (plat: string) => {
    setFormData((prev) => ({
      ...prev,
      platform: prev.platform.includes(plat) ? prev.platform.filter((p) => p !== plat) : [...prev.platform, plat],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.platform.length === 0) return toast.error("Pilih minimal 1 Platform!");
    if (formData.pic_ids.length === 0) return toast.error("Pilih minimal 1 orang PIC!");

    // Validasi Tanggal
    if (formData.start_date && formData.publish_date && new Date(formData.start_date) > new Date(formData.publish_date)) {
      return toast.error("Tgl Mulai tidak boleh lebih besar dari Deadline!");
    }

    setIsSubmitting(true);
    try {
      const url = editData ? `${process.env.NEXT_PUBLIC_API_URL}/api/contents/${editData.id}` : `${process.env.NEXT_PUBLIC_API_URL}/api/contents/`;
      const method = editData ? "PUT" : "POST";

      const res = await fetchWithAuth(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      if (!res.ok) throw new Error("Gagal menyimpan konten");

      toast.success(`Konten berhasil ${editData ? "diperbarui" : "ditambahkan"}!`);
      onSuccess();
      onClose();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const dateInvalid = !!(formData.start_date && formData.publish_date && new Date(formData.start_date) > new Date(formData.publish_date));

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      locked={isSubmitting}
      size="lg"
      icon={Megaphone}
      title={editData ? "Edit rencana konten" : "Tambah ide konten"}
      description="Rencanakan topik, platform, jadwal, dan PIC konten."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Batal
          </Button>
          <Button type="submit" form="content-form" loading={isSubmitting}>
            {editData ? "Simpan perubahan" : "Simpan konten"}
          </Button>
        </>
      }
    >
      <form id="content-form" onSubmit={handleSubmit} className="space-y-6">
        <FormSection title="Konten">
          <Field label="Judul / topik konten" htmlFor="content-title" required>
            <input
              id="content-title"
              required
              autoFocus
              type="text"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              className={inputClass()}
              placeholder="Misal: 5 Tips Optimasi SEO Next.js"
            />
          </Field>

          {/* 🚀 PLATFORM BISA PILIH BANYAK */}
          <Field label="Platform distribusi" required hint="Bisa pilih lebih dari satu.">
            <div className="flex flex-wrap gap-2">
              {PLATFORM_OPTIONS.map((plat) => {
                const isSelected = formData.platform.includes(plat);
                return (
                  <button key={plat} type="button" aria-pressed={isSelected} onClick={() => togglePlatform(plat)} className={cn(chipClass(isSelected), "px-3 py-1.5")}>
                    {isSelected && <Check size={14} />}
                    {plat}
                  </button>
                );
              })}
            </div>
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Pilar konten" htmlFor="content-pillar">
              <select id="content-pillar" value={formData.pillar} onChange={(e) => setFormData({ ...formData, pillar: e.target.value })} className={selectClass()}>
                <option value="Edukasi">Edukasi & Tips</option>
                <option value="Portofolio Proyek">Portofolio Proyek</option>
                <option value="Hard Selling">Hard Selling</option>
                <option value="Behind the Scene">Behind the Scene</option>
                <option value="Artikel SEO">Artikel SEO</option>
              </select>
            </Field>
            <Field label="Prioritas" htmlFor="content-priority">
              <select id="content-priority" value={formData.priority} onChange={(e) => setFormData({ ...formData, priority: e.target.value })} className={selectClass()}>
                <option value="Tinggi">Tinggi</option>
                <option value="Sedang">Sedang</option>
                <option value="Rendah">Rendah</option>
              </select>
            </Field>
          </div>

          <Field
            label={
              <span className="inline-flex items-center gap-1.5">
                <Link size={13} className="text-slate-400" /> Tautan aset / draft
              </span>
            }
            htmlFor="content-asset"
            hint="Opsional. Link Google Docs, Figma, atau Canva."
          >
            <input id="content-asset" type="url" value={formData.asset_url} onChange={(e) => setFormData({ ...formData, asset_url: e.target.value })} className={inputClass()} placeholder="https://…" />
          </Field>
        </FormSection>

        {/* 🚀 RENTANG WAKTU (START - DEADLINE) */}
        <FormSection title="Jadwal">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Mulai dikerjakan" htmlFor="content-start">
              <input id="content-start" type="date" value={formData.start_date} onChange={(e) => setFormData({ ...formData, start_date: e.target.value })} className={inputClass(dateInvalid)} />
            </Field>
            <Field label="Deadline / publish" htmlFor="content-publish" error={dateInvalid ? "Deadline harus setelah tanggal mulai." : undefined}>
              <input id="content-publish" type="date" value={formData.publish_date} onChange={(e) => setFormData({ ...formData, publish_date: e.target.value })} className={inputClass(dateInvalid)} />
            </Field>
          </div>
        </FormSection>

        <FormSection title="Tim & catatan">
          <Field label={`PIC tim${formData.pic_ids.length > 0 ? ` (${formData.pic_ids.length} dipilih)` : ""}`} required>
            {teams.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-sm text-slate-500">Belum ada anggota tim.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {teams.map((t) => {
                  const isSelected = formData.pic_ids.includes(t.id);
                  return (
                    <button key={t.id} type="button" aria-pressed={isSelected} title={t.role} onClick={() => togglePic(t.id)} className={cn(chipClass(isSelected), "py-1 pl-1 pr-3")}>
                      <Avatar name={t.name} size="xs" />
                      <span className="max-w-[160px] truncate">{t.name}</span>
                      {isSelected && <Check size={14} className="-mr-1" />}
                    </button>
                  );
                })}
              </div>
            )}
          </Field>

          <Field label="Catatan tambahan" htmlFor="content-notes">
            <textarea id="content-notes" value={formData.notes} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} rows={3} className={textareaClass()} placeholder="Referensi link, hashtag, caption, dll…" />
          </Field>
        </FormSection>
      </form>
    </Modal>
  );
}
