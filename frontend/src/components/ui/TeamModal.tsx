import { UserPlus, UserCog } from "lucide-react";
import { Button, Field, Modal, inputClass, selectClass } from "@/components/ui/kit";

interface TeamModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  isSubmitting: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  formData: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  setFormData: (data: any) => void;
  isEditMode: boolean;
}

export default function TeamModal({ isOpen, onClose, onSubmit, isSubmitting, formData, setFormData, isEditMode }: TeamModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      locked={isSubmitting}
      icon={isEditMode ? UserCog : UserPlus}
      title={isEditMode ? "Edit anggota tim" : "Tambah anggota baru"}
      description="Data akun dan divisi anggota tim."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Batal
          </Button>
          <Button type="submit" form="team-form" loading={isSubmitting}>
            {isEditMode ? "Simpan perubahan" : "Tambah anggota"}
          </Button>
        </>
      }
    >
      <form id="team-form" onSubmit={onSubmit} className="space-y-4">
        <Field label="Nama lengkap" htmlFor="team-name" required>
          <input id="team-name" type="text" required autoFocus className={inputClass()} placeholder="Nama lengkap anggota" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} />
        </Field>

        <Field label="Divisi / role" htmlFor="team-role">
          <select id="team-role" className={selectClass()} value={formData.role} onChange={(e) => setFormData({ ...formData, role: e.target.value })}>
            <option value="Founder">Founder</option>
            <option value="Admin">Admin & Social Media Manager</option>
            <option value="Mobile Application Engineer">Mobile Application Engineer</option>
            <option value="Visual Designer">Visual Designer</option>
            <option value="Product Designer">Product Designer</option>
            <option value="Web Engineer Backend">Backend</option>
            <option value="Web Engineer Frontend">Frontend</option>
          </select>
        </Field>

        <Field label="Email" htmlFor="team-email" required>
          <input id="team-email" type="email" required className={inputClass()} placeholder="nama@jalcode.id" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} />
        </Field>

        <Field label="Password" htmlFor="team-password" required={!isEditMode} hint={isEditMode ? "Kosongkan jika tidak ingin mengganti password." : "Minimal 8 karakter."}>
          <input
            id="team-password"
            type="password"
            required={!isEditMode}
            minLength={8}
            autoComplete="new-password"
            className={inputClass()}
            placeholder={isEditMode ? "••••••" : "Minimal 8 karakter"}
            value={formData.password}
            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
          />
        </Field>
      </form>
    </Modal>
  );
}
