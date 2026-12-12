import { useState, useEffect } from "react";
import { Save, Plus, Trash2, Users, Check, ListTodo } from "lucide-react";
import toast from "react-hot-toast";
import { fetchWithAuth } from "@/utils/fetchApi";
import { Project, TeamMember, MeetingActionItem, MeetingNote } from "@/types";
import { Avatar, Button, Field, FormSection, IconButton, Modal, cn, inputClass, textareaClass } from "@/components/ui/kit";

interface MeetingModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: Project | null;
  teams: TeamMember[];
  onRefresh: () => void;
  editData?: MeetingNote | null; // 🚀 BARU: Prop untuk mode edit
}

export default function MeetingModal({ isOpen, onClose, project, teams, onRefresh, editData }: MeetingModalProps) {
  const [isSaving, setIsSaving] = useState(false);

  const [formData, setFormData] = useState({
    title: "",
    date: new Date().toISOString().split("T")[0],
    notes: "",
  });

  const [actionItems, setActionItems] = useState<MeetingActionItem[]>([]);

  // 🚀 BARU: Isi form otomatis jika mode Edit
  useEffect(() => {
    if (editData && isOpen) {
      setFormData({
        title: editData.title,
        date: editData.date.split("T")[0],
        notes: editData.notes || "",
      });
      setActionItems(
        (editData.action_items || []).map((item) => ({
          task: item.task,
          pic_ids: item.pics?.map((p) => p.id) || [],
          is_done: item.is_done,
        })),
      );
    } else if (isOpen) {
      setFormData({ title: "", date: new Date().toISOString().split("T")[0], notes: "" });
      setActionItems([]);
    }
  }, [editData, isOpen]);

  const handleAddActionItem = () => {
    setActionItems([...actionItems, { task: "", pic_ids: [] }]); // Inisialisasi array kosong
  };

  const handleRemoveActionItem = (index: number) => {
    setActionItems(actionItems.filter((_, i) => i !== index));
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleActionItemChange = (index: number, field: keyof MeetingActionItem, value: any) => {
    const newItems = [...actionItems];
    newItems[index] = { ...newItems[index], [field]: value };
    setActionItems(newItems);
  };

  // 🚀 BARU: Fungsi untuk Toggle / Klik Banyak PIC
  const togglePic = (index: number, teamId: number) => {
    const newItems = [...actionItems];
    const currentPicIds = newItems[index].pic_ids || [];

    const nextPicIds = currentPicIds.includes(teamId)
      ? currentPicIds.filter((id) => id !== teamId) // Hapus jika sudah ada
      : [...currentPicIds, teamId]; // Tambah jika belum ada
    newItems[index] = { ...newItems[index], pic_ids: nextPicIds };
    setActionItems(newItems);
  };

  const handleSave = async () => {
    if (!formData.title || !formData.date) {
      toast.error("Judul dan tanggal rapat wajib diisi!");
      return;
    }

    const validItems = actionItems.filter((item) => item.task.trim() !== "");
    const invalidPic = validItems.find((item) => !item.pic_ids || item.pic_ids.length === 0);

    if (invalidPic) {
      toast.error("Setiap tugas minimal harus menugaskan 1 PIC!");
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        project_id: project?.id || null,
        title: formData.title,
        date: formData.date,
        notes: formData.notes,
        action_items: validItems.map((item) => ({
          task: item.task,
          pic_ids: item.pic_ids, // 🚀 Kirim array ID ke backend
        })),
      };

      // 🚀 BARU: Tentukan URL dan Method berdasarkan mode (Edit / Create)
      const url = editData ? `${process.env.NEXT_PUBLIC_API_URL}/api/meetings/${editData.id}` : `${process.env.NEXT_PUBLIC_API_URL}/api/meetings/`;
      const method = editData ? "PUT" : "POST";

      const res = await fetchWithAuth(url, {
        method: method,
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error("Gagal menyimpan jurnal rapat");

      toast.success(editData ? "Jurnal rapat berhasil diperbarui!" : "Jurnal rapat berhasil dikunci!");
      onRefresh();
      onClose();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      locked={isSaving}
      size="xl"
      icon={Users}
      title={editData ? "Edit jurnal rapat" : "Buat jurnal rapat"}
      description={project ? `Proyek: ${project.title}` : "Rapat internal Jalcode"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSaving}>
            Batal
          </Button>
          <Button icon={Save} onClick={handleSave} loading={isSaving}>
            {editData ? "Perbarui jurnal" : "Simpan & bagikan"}
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        <FormSection title="Informasi rapat">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Topik rapat" htmlFor="meeting-title" required>
              <input id="meeting-title" type="text" autoFocus value={formData.title} onChange={(e) => setFormData({ ...formData, title: e.target.value })} className={inputClass()} placeholder="Misal: Kickoff sprint 3" />
            </Field>
            <Field label="Tanggal rapat" htmlFor="meeting-date" required>
              <input id="meeting-date" type="date" value={formData.date} onChange={(e) => setFormData({ ...formData, date: e.target.value })} className={cn(inputClass(), "cursor-pointer")} />
            </Field>
          </div>
          <Field label="Hasil diskusi / catatan" htmlFor="meeting-notes">
            <textarea id="meeting-notes" value={formData.notes} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} rows={4} className={textareaClass()} placeholder="Ringkasan poin diskusi dan keputusan rapat…" />
          </Field>
        </FormSection>

        {/* ACTION ITEMS */}
        <FormSection title={`Action items${actionItems.length > 0 ? ` (${actionItems.length})` : ""}`} description="Tugas hasil rapat. Setiap tugas wajib punya minimal 1 PIC.">
          <div className="space-y-2.5">
            {actionItems.map((item, index) => (
              <div key={index} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface text-xs font-semibold text-slate-500 ring-1 ring-slate-200">{index + 1}</span>
                  <input
                    type="text"
                    aria-label={`Tugas ${index + 1}`}
                    value={item.task}
                    onChange={(e) => handleActionItemChange(index, "task", e.target.value)}
                    placeholder="Tulis deskripsi tugas…"
                    className={cn(inputClass(), "flex-1")}
                  />
                  <IconButton icon={Trash2} label="Hapus tugas" tone="danger" onClick={() => handleRemoveActionItem(index)} />
                </div>

                {/* 🚀 BARU: UI Multi-Select Tags untuk PIC */}
                <div className="pl-8">
                  <p className="mb-1.5 text-xs font-medium text-slate-500">Tugaskan kepada</p>
                  <div className="flex flex-wrap gap-1.5">
                    {teams.map((team) => {
                      const isSelected = !!item.pic_ids?.includes(team.id);
                      return (
                        <button
                          key={team.id}
                          type="button"
                          aria-pressed={isSelected}
                          title={team.role}
                          onClick={() => togglePic(index, team.id)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-2.5 text-xs font-medium transition",
                            isSelected ? "border-primary bg-primary/[0.07] text-primary" : "border-slate-200 bg-surface text-slate-600 hover:border-slate-300 hover:bg-slate-50",
                          )}
                        >
                          <Avatar name={team.name} size="xs" />
                          <span className="max-w-[140px] truncate">{team.name}</span>
                          {isSelected && <Check size={12} className="-mr-0.5" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}

            {actionItems.length === 0 && (
              <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center">
                <ListTodo size={20} className="mb-1.5 text-slate-400" />
                <p className="text-sm text-slate-500">Belum ada tugas. Klik &ldquo;Tambah tugas&rdquo; untuk menambahkan.</p>
              </div>
            )}

            <Button variant="secondary" size="sm" icon={Plus} onClick={handleAddActionItem}>
              Tambah tugas
            </Button>
          </div>
        </FormSection>
      </div>
    </Modal>
  );
}
