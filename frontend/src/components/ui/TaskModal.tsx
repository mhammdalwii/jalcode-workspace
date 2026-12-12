import { useMemo, useState } from "react";
import { ListChecks } from "lucide-react";
import toast from "react-hot-toast";
import { Button, Field, Modal, inputClass, selectClass, textareaClass } from "@/components/ui/kit";
import { fetchWithAuth } from "@/utils/fetchApi";
import { dueKey } from "@/utils/tasks";
import type { Project, Task, TeamMember } from "@/types";

interface TaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (task: Task) => void;
  /** Tugas yang diedit; kosong = tugas baru. */
  task?: Task | null;
  /** Proyek tetap (dibuka dari panel proyek). Jika kosong, pengguna memilih proyek. */
  fixedProject?: Project | null;
  /** Pilihan proyek saat tidak ada fixedProject (hanya proyek yang boleh diubah pengguna). */
  projects?: Project[];
  teams: TeamMember[];
}

export default function TaskModal({ isOpen, onClose, onSaved, task, fixedProject, projects = [], teams }: TaskModalProps) {
  const isEdit = !!task;
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [projectId, setProjectId] = useState<number | "">(task?.project_id ?? fixedProject?.id ?? "");
  const [assigneeId, setAssigneeId] = useState<number | "">(task?.assignee_id ?? "");
  const [dueDate, setDueDate] = useState(dueKey(task?.due_date) ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const project = fixedProject ?? projects.find((p) => p.id === projectId) ?? null;

  // Tim proyek ditaruh paling atas agar penugasan lebih cepat
  const { projectTeam, others } = useMemo(() => {
    const ids = new Set(project?.team_members?.map((m) => m.id) ?? []);
    return { projectTeam: teams.filter((t) => ids.has(t.id)), others: teams.filter((t) => !ids.has(t.id)) };
  }, [project, teams]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError("Judul tugas wajib diisi");
    if (!projectId) return setError("Pilih proyek terlebih dahulu");
    setError(null);
    setIsSaving(true);
    try {
      const res = await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/tasks/${isEdit ? task!.id : ""}`, {
        method: isEdit ? "PUT" : "POST",
        body: JSON.stringify({
          project_id: projectId,
          title: title.trim(),
          description: description.trim(),
          assignee_id: assigneeId === "" ? null : assigneeId,
          due_date: dueDate,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan tugas");
      toast.success(isEdit ? "Tugas diperbarui" : "Tugas ditambahkan");
      onSaved(data.data);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan tugas");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      locked={isSaving}
      title={isEdit ? "Edit tugas" : "Tugas baru"}
      description={project ? project.title : "Tugaskan pekerjaan ke anggota tim dan pantau progresnya."}
      icon={ListChecks}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSaving}>
            Batal
          </Button>
          <Button type="submit" form="task-form" loading={isSaving}>
            {isEdit ? "Simpan" : "Tambah tugas"}
          </Button>
        </>
      }
    >
      <form id="task-form" onSubmit={submit} className="space-y-4">
        <Field label="Apa yang harus dikerjakan?" htmlFor="task-title" required error={error && !title.trim() ? error : undefined}>
          <input id="task-title" autoFocus maxLength={200} className={inputClass(!!error && !title.trim())} placeholder="Mis. Desain ulang halaman checkout" value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>

        {!fixedProject && !isEdit && (
          <Field label="Proyek" htmlFor="task-project" required error={error && !projectId ? error : undefined}>
            <select id="task-project" className={selectClass(!!error && !projectId)} value={projectId} onChange={(e) => setProjectId(e.target.value ? Number(e.target.value) : "")}>
              <option value="">Pilih proyek…</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                  {p.client?.company ? ` — ${p.client.company}` : ""}
                </option>
              ))}
            </select>
          </Field>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Ditugaskan ke" htmlFor="task-assignee" hint={!project?.team_members?.length ? undefined : "Tim proyek ditampilkan paling atas."}>
            <select id="task-assignee" className={selectClass()} value={assigneeId} onChange={(e) => setAssigneeId(e.target.value ? Number(e.target.value) : "")}>
              <option value="">Belum ditugaskan</option>
              {projectTeam.length > 0 && (
                <optgroup label="Tim proyek">
                  {projectTeam.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </optgroup>
              )}
              {others.length > 0 && (
                <optgroup label={projectTeam.length > 0 ? "Anggota lain" : "Anggota tim"}>
                  {others.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </Field>

          <Field label="Tenggat" htmlFor="task-due">
            <input id="task-due" type="date" className={inputClass()} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
        </div>

        <Field label="Catatan / detail" htmlFor="task-desc" hint="Opsional: kriteria selesai, link referensi, dll.">
          <textarea id="task-desc" rows={3} className={textareaClass()} placeholder="Jelaskan hasil yang diharapkan…" value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}
