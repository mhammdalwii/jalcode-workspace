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
  /** Boleh memberi role Admin/Founder (khusus Founder). */
  canAssignPrivileged?: boolean;
  /** Role tidak bisa diubah (Admin mengedit akunnya sendiri). */
  lockRole?: boolean;
}

const MEMBER_ROLES = [
  { value: "Mobile Application Engineer", label: "Mobile Application Engineer" },
  { value: "Visual Designer", label: "Visual Designer" },
  { value: "Product Designer", label: "Product Designer" },
  { value: "Web Engineer Backend", label: "Backend" },
  { value: "Web Engineer Frontend", label: "Frontend" },
];
const PRIVILEGED_ROLES = [
  { value: "Founder", label: "Founder" },
  { value: "Admin", label: "Admin & Social Media Manager" },
];

export default function TeamModal({ isOpen, onClose, onSubmit, isSubmitting, formData, setFormData, isEditMode, canAssignPrivileged = false, lockRole = false }: TeamModalProps) {
  // Admin tidak melihat pilihan Admin/Founder, kecuali role itu sudah terpasang (ditampilkan terkunci)
  const roleOptions = canAssignPrivileged || lockRole ? [...PRIVILEGED_ROLES, ...MEMBER_ROLES] : MEMBER_ROLES;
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

        <Field
          label="Divisi / role"
          htmlFor="team-role"
          hint={lockRole ? "Role akunmu hanya bisa diubah oleh Founder." : !canAssignPrivileged ? "Role Admin dan Founder hanya bisa diberikan oleh Founder." : undefined}
        >
          <select id="team-role" className={selectClass()} value={formData.role} disabled={lockRole} onChange={(e) => setFormData({ ...formData, role: e.target.value })}>
            {roleOptions.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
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
