"use client";

import { useState } from "react";
import { ClipboardList, Save } from "lucide-react";
import toast from "react-hot-toast";

import type { Project, TeamMember } from "@/types";
import { Button, Field, Modal, inputClass, selectClass } from "@/components/ui/kit";
import { todayISO } from "@/utils/finance";
import { applyTaskTemplate, saveTaskTemplate, useTaskTemplates } from "@/utils/quotations";

/** Pakai template: buat semua tugas template di proyek, tenggat dihitung dari tanggal mulai. */
export function ApplyTaskTemplateModal({ project, members, onClose, onApplied }: { project: Project; members: TeamMember[]; onClose: () => void; onApplied: () => void }) {
  const { templates, isLoading } = useTaskTemplates();
  const [templateId, setTemplateId] = useState<number | "">("");
  const [startDate, setStartDate] = useState(todayISO());
  const [assigneeId, setAssigneeId] = useState<number | "">("");
  const [skipExisting, setSkipExisting] = useState(true);
  const [saving, setSaving] = useState(false);

  const selected = templates.find((t) => t.id === templateId);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!templateId) return toast.error("Pilih template dulu");
    if (!startDate) return toast.error("Tanggal mulai wajib diisi");
    setSaving(true);
    try {
      const res = await applyTaskTemplate(templateId, { project_id: project.id, start_date: startDate, assignee_id: assigneeId || null, skip_existing: skipExisting });
      toast.success(res.skipped > 0 ? `${res.created} tugas dibuat, ${res.skipped} dilewati (sudah ada)` : `${res.created} tugas dibuat`);
      onApplied();
      onClose();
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
      icon={ClipboardList}
      title="Pakai template tugas"
      description={`Tugas dari template dibuat di proyek ${project.title}.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" form="apply-template-form" loading={saving} disabled={!templateId}>
            Buat tugas
          </Button>
        </>
      }
    >
      <form id="apply-template-form" onSubmit={submit} className="space-y-4">
        <Field label="Template" htmlFor="at-template" required hint={!isLoading && templates.length === 0 ? "Belum ada template. Buat di Pengaturan → Template tugas, atau simpan tugas proyek lain sebagai template." : undefined}>
          <select id="at-template" className={selectClass()} value={templateId} onChange={(e) => setTemplateId(e.target.value ? Number(e.target.value) : "")}>
            <option value="">{isLoading ? "Memuat…" : "Pilih template"}</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.items.length} tugas)
              </option>
            ))}
          </select>
        </Field>

        {selected && (
          <ul className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-slate-200/70 bg-slate-50/60 p-3 text-sm">
            {selected.items.map((it, i) => (
              <li key={i} className="flex justify-between gap-3">
                <span className="min-w-0 truncate text-slate-700">{it.title}</span>
                <span className="shrink-0 text-xs text-slate-500">{it.due_days > 0 ? `H+${it.due_days}` : "tanpa tenggat"}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tanggal mulai" htmlFor="at-start" required hint="Tenggat = tanggal mulai + H.">
            <input id="at-start" type="date" className={inputClass()} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </Field>
          <Field label="Tugaskan ke" htmlFor="at-assignee">
            <select id="at-assignee" className={selectClass()} value={assigneeId} onChange={(e) => setAssigneeId(e.target.value ? Number(e.target.value) : "")}>
              <option value="">Belum ditugaskan</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" className="mt-0.5" checked={skipExisting} onChange={(e) => setSkipExisting(e.target.checked)} />
          <span>Lewati tugas yang judulnya sudah ada di proyek ini</span>
        </label>
      </form>
    </Modal>
  );
}

/** Simpan tugas proyek ini (judul, deskripsi, jarak tenggat) sebagai template baru. */
export function SaveAsTemplateModal({ project, onClose }: { project: Project; onClose: () => void }) {
  const [name, setName] = useState(project.category ? `${project.category} - ${project.title}` : project.title);
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return toast.error("Nama template wajib diisi");
    setSaving(true);
    try {
      const t = await saveTaskTemplate({ name: name.trim().slice(0, 100), description: `Dari proyek ${project.title}`.slice(0, 255), from_project_id: project.id });
      toast.success(`Template "${t.name}" disimpan (${t.items.length} tugas)`);
      onClose();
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
      size="sm"
      icon={Save}
      title="Simpan jadi template"
      description="Judul, deskripsi, dan jarak tenggat semua tugas proyek ini disalin ke template baru. Penugasan dan status tidak ikut."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" form="save-template-form" loading={saving}>
            Simpan
          </Button>
        </>
      }
    >
      <form id="save-template-form" onSubmit={submit}>
        <Field label="Nama template" htmlFor="st-name" required>
          <input id="st-name" className={inputClass()} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
        </Field>
      </form>
    </Modal>
  );
}
