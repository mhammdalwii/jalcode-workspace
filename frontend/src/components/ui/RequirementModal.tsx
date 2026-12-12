import { useState, useEffect } from "react";
import { Save, Plus, Trash2, Loader2, ClipboardList, ListChecks } from "lucide-react";
import { Project, RequirementFeature } from "@/types";
import toast from "react-hot-toast";
import { fetchWithAuth } from "@/utils/fetchApi";
import { Button, EmptyState, Field, FormSection, IconButton, Modal, cn, inputClass, textareaClass } from "@/components/ui/kit";

interface RequirementModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: Project | null;
  onRefresh: () => void;
}

export default function RequirementModal({ isOpen, onClose, project, onRefresh }: RequirementModalProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [formData, setFormData] = useState({
    business_goal: "",
    target_audience: "",
    design_preferences: "",
    tech_stack: "",
    notes: "",
  });

  const [features, setFeatures] = useState<RequirementFeature[]>([]);

  const projectId = project?.id;

  // Bergantung pada ID (bukan objek project) agar sinkronisasi dashboard di latar belakang
  // tidak memuat ulang data dan menimpa isian yang belum disimpan.
  useEffect(() => {
    if (!isOpen || !projectId) return;
    let cancelled = false;

    const fetchRequirement = async () => {
      setIsLoading(true);
      try {
        const res = await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/projects/${projectId}/requirement`);
        const json = await res.json();
        if (cancelled) return;

        if (res.ok && json.data) {
          setFormData({
            business_goal: json.data.business_goal || "",
            target_audience: json.data.target_audience || "",
            design_preferences: json.data.design_preferences || "",
            tech_stack: json.data.tech_stack || "",
            notes: json.data.notes || "",
          });
          setFeatures(json.data.features || []);
        } else {
          // Reset jika belum ada data
          setFormData({ business_goal: "", target_audience: "", design_preferences: "", tech_stack: "", notes: "" });
          setFeatures([{ title: "", description: "" }]);
        }
      } catch (error) {
        console.error("Gagal menarik data analisis", error);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void fetchRequirement();
    return () => {
      cancelled = true;
    };
  }, [isOpen, projectId]);

  const handleAddFeature = () => {
    setFeatures([...features, { title: "", description: "" }]);
  };

  const handleRemoveFeature = (index: number) => {
    setFeatures(features.filter((_, i) => i !== index));
  };

  const handleFeatureChange = (index: number, field: keyof RequirementFeature, value: string) => {
    const newFeatures = [...features];
    newFeatures[index] = { ...newFeatures[index], [field]: value };
    setFeatures(newFeatures);
  };

  const handleSave = async () => {
    // Validasi fitur kosong
    const validFeatures = features.filter((f) => f.title.trim() !== "");

    setIsSaving(true);
    try {
      const payload = {
        project_id: project?.id,
        ...formData,
        features: validFeatures,
      };

      const res = await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/projects/${project?.id}/requirement`, {
        method: "POST",
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error("Gagal menyimpan analisis kebutuhan");

      toast.success("Dokumen Analisis Kebutuhan terkunci!");
      onRefresh();
      onClose();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen || !project) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      locked={isSaving}
      icon={ClipboardList}
      size="xl"
      title="Analisis kebutuhan klien"
      description={`Brief proyek ${project.title}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSaving}>
            Batal
          </Button>
          <Button icon={Save} onClick={handleSave} loading={isSaving} disabled={isLoading}>
            {isSaving ? "Menyimpan..." : "Kunci analisis"}
          </Button>
        </>
      }
    >
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20">
          <Loader2 className="mb-3 animate-spin text-primary" size={28} />
          <p className="text-sm text-slate-500">Menyelaraskan dokumen...</p>
        </div>
      ) : (
        <div className="space-y-8">
          {/* BAGIAN 1: INFORMASI UMUM */}
          <FormSection title="Identifikasi dasar" description="Tujuan, target pengguna, dan preferensi teknis proyek.">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Tujuan bisnis aplikasi" htmlFor="req-business-goal">
                <textarea
                  id="req-business-goal"
                  value={formData.business_goal}
                  onChange={(e) => setFormData({ ...formData, business_goal: e.target.value })}
                  rows={3}
                  placeholder="Contoh: Meningkatkan konversi penjualan secara online..."
                  className={textareaClass()}
                />
              </Field>
              <Field label="Target pengguna (audience)" htmlFor="req-target-audience">
                <textarea
                  id="req-target-audience"
                  value={formData.target_audience}
                  onChange={(e) => setFormData({ ...formData, target_audience: e.target.value })}
                  rows={3}
                  placeholder="Contoh: Mahasiswa umur 18-24 tahun, suka diskon..."
                  className={textareaClass()}
                />
              </Field>
              <Field label="Tech stack & platform" htmlFor="req-tech-stack">
                <input
                  id="req-tech-stack"
                  type="text"
                  value={formData.tech_stack}
                  onChange={(e) => setFormData({ ...formData, tech_stack: e.target.value })}
                  placeholder="Contoh: Next.js + Tailwind, Flutter Mobile..."
                  className={inputClass()}
                />
              </Field>
              <Field label="Preferensi desain / referensi" htmlFor="req-design-pref">
                <input
                  id="req-design-pref"
                  type="text"
                  value={formData.design_preferences}
                  onChange={(e) => setFormData({ ...formData, design_preferences: e.target.value })}
                  placeholder="Contoh: Warna biru BCA, referensi: tokped.com"
                  className={inputClass()}
                />
              </Field>
            </div>
          </FormSection>

          {/* BAGIAN 2: DAFTAR FITUR DINAMIS */}
          <FormSection title="Rincian fitur utama" description="Scope of work: daftar fitur beserta penjelasan cara kerjanya.">
            {features.length === 0 ? (
              <EmptyState icon={ListChecks} title="Belum ada rincian fitur" description="Tambahkan fitur pertama untuk mulai menyusun scope." className="rounded-xl border border-dashed border-slate-200 py-8" />
            ) : (
              <div className="space-y-3">
                {features.map((feat, index) => (
                  <div key={index} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                    <span className="mt-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface text-xs font-semibold tabular-nums text-slate-500 ring-1 ring-slate-200">{index + 1}</span>
                    <div className="min-w-0 flex-1 space-y-2">
                      <input
                        type="text"
                        aria-label={`Nama fitur ${index + 1}`}
                        value={feat.title}
                        onChange={(e) => handleFeatureChange(index, "title", e.target.value)}
                        placeholder="Nama fitur (misal: Login OTP WhatsApp)"
                        className={cn(inputClass(), "font-medium")}
                      />
                      <textarea
                        aria-label={`Deskripsi fitur ${index + 1}`}
                        value={feat.description}
                        onChange={(e) => handleFeatureChange(index, "description", e.target.value)}
                        placeholder="Penjelasan detail cara kerja fitur ini..."
                        rows={2}
                        className={cn(textareaClass(), "min-h-[64px]")}
                      />
                    </div>
                    <IconButton icon={Trash2} label="Hapus fitur" tone="danger" onClick={() => handleRemoveFeature(index)} className="mt-1" />
                  </div>
                ))}
              </div>
            )}
            <Button variant="secondary" size="sm" icon={Plus} onClick={handleAddFeature}>
              Tambah fitur
            </Button>
          </FormSection>

          {/* BAGIAN 3: CATATAN TAMBAHAN */}
          <FormSection title="Catatan tambahan">
            <Field label="Timeline / lainnya" htmlFor="req-notes">
              <textarea id="req-notes" value={formData.notes} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} rows={2} placeholder="Catatan tambahan hasil meeting..." className={textareaClass()} />
            </Field>
          </FormSection>
        </div>
      )}
    </Modal>
  );
}
