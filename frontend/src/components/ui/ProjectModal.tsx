import { useEffect } from "react";
import toast from "react-hot-toast";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, FolderKanban } from "lucide-react";
import { Client, Project, TeamMember, Category } from "@/types";
import { projectSchema, ProjectFormValues } from "@/validations";
import { Avatar, Button, Field, FormSection, Modal, cn, inputClass, selectClass } from "@/components/ui/kit";
import { fetchWithAuth } from "@/utils/fetchApi";

interface ProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  teams: TeamMember[];
  clients: Client[];
  categories: Category[];
  editData?: Project | null;
}

export default function ProjectModal({ isOpen, onClose, onSuccess, teams, clients, categories, editData }: ProjectModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ProjectFormValues>({
    resolver: zodResolver(projectSchema),
    defaultValues: {
      title: "",
      client_id: "",
      category: categories.length > 0 ? categories[0].name : "", // Default dinamis
      status: "Antrean",
      team_member_ids: [],
    },
  });

  const selectedPICs = watch("team_member_ids") || [];

  useEffect(() => {
    register("team_member_ids");
    if (editData) {
      const picIds = editData.team_members?.map((pic) => pic.id) || [];
      reset({
        title: editData.title,
        category: editData.category,
        status: editData.status,
        client_id: editData.client_id ? String(editData.client_id) : "",
        team_member_ids: picIds,
      });
      setValue("team_member_ids", picIds);
    } else {
      reset({
        title: "",
        client_id: "",
        category: categories.length > 0 ? categories[0].name : "", // Reset dinamis
        status: "Antrean",
        team_member_ids: [],
      });
      setValue("team_member_ids", []);
    }
  }, [editData, isOpen, reset, setValue, register, categories]);

  const handleTogglePIC = (id: number) => {
    if (selectedPICs.includes(id)) {
      setValue(
        "team_member_ids",
        selectedPICs.filter((picId) => picId !== id),
      );
    } else {
      setValue("team_member_ids", [...selectedPICs, id]);
    }
  };

  const onSubmit = async (data: ProjectFormValues) => {
    try {
      const url = editData ? `${process.env.NEXT_PUBLIC_API_URL}/api/projects/${editData.id}` : `${process.env.NEXT_PUBLIC_API_URL}/api/projects/`;
      const method = editData ? "PUT" : "POST";
      const payload = { ...data, client_id: data.client_id ? Number(data.client_id) : null };

      const res = await fetchWithAuth(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error(`Gagal ${editData ? "memperbarui" : "menambahkan"} proyek`);
      toast.success(`Proyek berhasil ${editData ? "diperbarui" : "ditambahkan"}!`);
      onSuccess();
      onClose();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      locked={isSubmitting}
      size="lg"
      icon={FolderKanban}
      title={editData ? "Edit proyek" : "Tambah proyek baru"}
      description="Detail proyek, klien, dan anggota tim yang bertanggung jawab."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Batal
          </Button>
          <Button type="submit" form="project-form" loading={isSubmitting}>
            {editData ? "Simpan perubahan" : "Tambah proyek"}
          </Button>
        </>
      }
    >
      <form id="project-form" onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <FormSection title="Informasi proyek">
          <Field label="Nama proyek" htmlFor="project-title" required error={errors.title?.message}>
            <input id="project-title" type="text" autoFocus {...register("title")} className={inputClass(!!errors.title)} placeholder="Misal: Website Company Profile PT Contoh" />
          </Field>

          <Field label="Perusahaan / klien" htmlFor="project-client" hint="Kosongkan untuk proyek internal.">
            <select id="project-client" {...register("client_id")} className={selectClass()}>
              <option value="">Proyek internal (tanpa klien)</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.company} - {c.name}
                </option>
              ))}
            </select>
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Kategori" htmlFor="project-category" required error={errors.category?.message}>
              {/* 🚀 SELECT KATEGORI DINAMIS */}
              <select id="project-category" {...register("category")} className={selectClass(!!errors.category)}>
                {categories.length === 0 && <option value="">Belum ada kategori</option>}
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Status" htmlFor="project-status">
              <select id="project-status" {...register("status")} className={selectClass()}>
                <option value="Antrean">Antrean</option>
                <option value="Proses">Proses</option>
                <option value="Revisi">Revisi</option>
                <option value="Selesai">Selesai</option>
              </select>
            </Field>
          </div>
        </FormSection>

        <FormSection title="Tim proyek" description="Pilih satu atau lebih anggota tim sebagai PIC.">
          <Field label={`Anggota tim${selectedPICs.length > 0 ? ` (${selectedPICs.length} dipilih)` : ""}`} required error={errors.team_member_ids?.message}>
            {teams.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-sm text-slate-500">Belum ada anggota tim.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {teams.map((t) => {
                  const active = selectedPICs.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleTogglePIC(t.id)}
                      title={t.role}
                      className={cn(
                        "inline-flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm font-medium transition",
                        active ? "border-primary bg-primary/[0.07] text-primary" : "border-slate-200 bg-surface text-slate-700 hover:border-slate-300 hover:bg-slate-50",
                      )}
                    >
                      <Avatar name={t.name} size="xs" />
                      <span className="max-w-[160px] truncate">{t.name}</span>
                      {active && <Check size={14} className="-mr-1" />}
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
