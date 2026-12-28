"use client";

import { useState } from "react";
import { ClipboardList, Pencil, Plus, Trash2, X } from "lucide-react";
import toast from "react-hot-toast";

import ConfirmModal from "@/components/ui/ConfirmModal";
import { Button, EmptyState, Field, IconButton, Modal, inputClass, textareaClass } from "@/components/ui/kit";
import { deleteTaskTemplate, saveTaskTemplate, useTaskTemplates, type TaskTemplate, type TaskTemplateItem } from "@/utils/quotations";

const emptyItem = (): TaskTemplateItem => ({ title: "", description: "", due_days: 0 });

/** Daftar template tugas proyek + tambah/ubah/hapus (Admin & Founder). */
export default function TaskTemplateManager() {
  const { templates, isLoading, mutate } = useTaskTemplates();
  const [editing, setEditing] = useState<TaskTemplate | "new" | null>(null);
  const [toDelete, setToDelete] = useState<TaskTemplate | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteTaskTemplate(toDelete.id);
      toast.success("Template dihapus");
      setToDelete(null);
      void mutate();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button size="sm" icon={Plus} onClick={() => setEditing("new")}>
          Template baru
        </Button>
      </div>

      {isLoading ? (
        <p className="py-6 text-center text-sm text-slate-500">Memuat template…</p>
      ) : templates.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Belum ada template"
          description="Buat daftar tugas standar (mis. Website Company Profile) lalu pakai di proyek baru dari panel detail proyek. Bisa juga “Simpan jadi template” dari tugas proyek yang sudah ada."
        />
      ) : (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200/70">
          {templates.map((t) => (
            <li key={t.id} className="flex items-start gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900">{t.name}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {t.items.length} tugas{t.description ? ` · ${t.description}` : ""}
                </p>
              </div>
              <IconButton icon={Pencil} label="Ubah template" tone="primary" onClick={() => setEditing(t)} />
              <IconButton icon={Trash2} label="Hapus template" tone="danger" onClick={() => setToDelete(t)} />
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <TemplateFormModal
          template={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void mutate();
          }}
        />
      )}

      <ConfirmModal
        isOpen={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={handleDelete}
        title="Hapus template?"
        message={`Template "${toDelete?.name ?? ""}" akan dihapus. Tugas di proyek yang sudah memakainya tidak terpengaruh.`}
        isLoading={deleting}
        confirmText="Hapus"
      />
    </div>
  );
}

function TemplateFormModal({ template, onClose, onSaved }: { template: TaskTemplate | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(template?.name ?? "");
  const [description, setDescription] = useState(template?.description ?? "");
  const [items, setItems] = useState<TaskTemplateItem[]>(template?.items.length ? template.items.map((i) => ({ ...i })) : [emptyItem()]);
  const [saving, setSaving] = useState(false);

  const updateItem = (idx: number, patch: Partial<TaskTemplateItem>) => setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = items.map((i) => ({ ...i, title: i.title.trim(), description: i.description.trim() })).filter((i) => i.title);
    if (!name.trim()) return toast.error("Nama template wajib diisi");
    if (clean.length === 0) return toast.error("Isi minimal satu tugas");
    setSaving(true);
    try {
      await saveTaskTemplate({ name: name.trim(), description: description.trim(), items: clean }, template?.id);
      toast.success(template ? "Template diperbarui" : "Template dibuat");
      onSaved();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      locked={saving}
      size="lg"
      icon={ClipboardList}
      title={template ? "Ubah template tugas" : "Template tugas baru"}
      description="Tenggat dihitung dari tanggal mulai yang dipilih saat template dipakai."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" form="task-template-form" loading={saving}>
            Simpan
          </Button>
        </>
      }
    >
      <form id="task-template-form" onSubmit={submit} className="space-y-4">
        <Field label="Nama template" htmlFor="tt-name" required>
          <input id="tt-name" className={inputClass()} value={name} onChange={(e) => setName(e.target.value)} placeholder="mis. Website Company Profile" maxLength={100} />
        </Field>
        <Field label="Keterangan" htmlFor="tt-desc">
          <input id="tt-desc" className={inputClass()} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Opsional" maxLength={255} />
        </Field>

        <div className="space-y-2">
          <p className="text-sm font-semibold text-slate-900">Daftar tugas</p>
          {items.map((it, idx) => (
            <div key={idx} className="rounded-xl border border-slate-200/70 p-3">
              <div className="flex items-start gap-2">
                <span className="mt-2 w-5 shrink-0 text-xs font-semibold text-slate-400">{idx + 1}.</span>
                <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[minmax(0,1fr)_7rem]">
                  <input aria-label={`Judul tugas ${idx + 1}`} className={inputClass()} value={it.title} onChange={(e) => updateItem(idx, { title: e.target.value })} placeholder="Judul tugas" maxLength={200} />
                  <div className="flex items-center gap-1.5">
                    <input
                      aria-label={`Tenggat tugas ${idx + 1} (hari)`}
                      type="number"
                      min={0}
                      max={365}
                      className={inputClass()}
                      value={it.due_days}
                      onChange={(e) => updateItem(idx, { due_days: Math.max(0, Math.min(365, Number(e.target.value) || 0)) })}
                    />
                    <span className="text-xs text-slate-500">hari</span>
                  </div>
                  <textarea aria-label={`Deskripsi tugas ${idx + 1}`} rows={2} className={`${textareaClass()} sm:col-span-2`} value={it.description} onChange={(e) => updateItem(idx, { description: e.target.value })} placeholder="Deskripsi (opsional)" />
                </div>
                <IconButton icon={X} label="Hapus baris" tone="danger" disabled={items.length === 1} onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))} />
              </div>
            </div>
          ))}
          <p className="text-xs text-slate-500">Tenggat 0 hari = tanpa tenggat.</p>
          <Button variant="secondary" size="sm" icon={Plus} onClick={() => setItems((prev) => [...prev, emptyItem()])} disabled={items.length >= 100}>
            Tambah tugas
          </Button>
        </div>
      </form>
    </Modal>
  );
}
