import { useEffect } from "react";
import toast from "react-hot-toast";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { GraduationCap } from "lucide-react";
import { Mentee, TeamMember } from "@/types";
import { menteeSchema } from "@/validations";
import * as z from "zod";
import { Button, Field, Modal, inputClass, selectClass } from "@/components/ui/kit";
import { fetchWithAuth } from "@/utils/fetchApi";
type MenteeFormValues = z.infer<typeof menteeSchema>;

interface MenteeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  teams: TeamMember[];
  editData?: Mentee | null;
}

export default function MenteeModal({ isOpen, onClose, onSuccess, teams, editData }: MenteeModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<MenteeFormValues>({
    resolver: zodResolver(menteeSchema),
    defaultValues: { name: "", email: "", program: "Full Stack Web", status: "Aktif", mentor_id: "" },
  });

  useEffect(() => {
    if (isOpen) {
      if (editData) {
        const validMentorId = editData.mentor_id;

        reset({
          name: editData.name,
          email: editData.email || "",
          program: editData.program,
          status: editData.status,
          // Paksa menjadi murni String agar 100% cocok dengan Zod Schema
          mentor_id: validMentorId ? String(validMentorId) : "",
        });
      } else {
        reset({ name: "", email: "", program: "Full Stack Web", status: "Aktif", mentor_id: "" });
      }
    }
  }, [editData, isOpen, reset]);

  const onSubmit = async (data: MenteeFormValues) => {
    try {
      const url = editData ? `${process.env.NEXT_PUBLIC_API_URL}/api/mentees/${editData.id}` : `${process.env.NEXT_PUBLIC_API_URL}/api/mentees/`;
      const method = editData ? "PUT" : "POST";

      const res = await fetchWithAuth(url, {
        method,
        headers: { "Content-Type": "application/json" },
        // Konversi String kembali ke Number agar Golang tidak marah
        body: JSON.stringify({ ...data, mentor_id: Number(data.mentor_id) }),
      });

      if (!res.ok) throw new Error(`Gagal ${editData ? "memperbarui" : "menambahkan"} peserta`);

      toast.success(`Peserta berhasil ${editData ? "diperbarui" : "didaftarkan"}!`);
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
      icon={GraduationCap}
      title={editData ? "Edit data peserta" : "Daftar peserta baru"}
      description="Data peserta program mentoring dan mentor pembimbingnya."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Batal
          </Button>
          <Button type="submit" form="mentee-form" loading={isSubmitting}>
            {editData ? "Simpan perubahan" : "Daftarkan peserta"}
          </Button>
        </>
      }
    >
      <form id="mentee-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Field label="Nama peserta" htmlFor="mentee-name" required error={errors.name?.message}>
          <input id="mentee-name" type="text" autoFocus {...register("name")} className={inputClass(!!errors.name)} placeholder="Nama lengkap" />
        </Field>

        <Field label="Email" htmlFor="mentee-email" error={errors.email?.message}>
          <input id="mentee-email" type="email" {...register("email")} className={inputClass(!!errors.email)} placeholder="email@contoh.com" />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Program" htmlFor="mentee-program">
            <select id="mentee-program" {...register("program")} className={selectClass()}>
              <option value="Full Stack Web">Full Stack Web</option>
              <option value="Mobile App Dev">Mobile App Dev</option>
              <option value="UI/UX Design">UI/UX Design</option>
              <option value="IoT Engineering">IoT Engineering</option>
            </select>
          </Field>
          <Field label="Status" htmlFor="mentee-status">
            <select id="mentee-status" {...register("status")} className={selectClass()}>
              <option value="Aktif">Aktif</option>
              <option value="Lulus">Lulus</option>
              <option value="Drop Out">Drop Out</option>
            </select>
          </Field>
        </div>

        <Field label="Mentor pembimbing" htmlFor="mentee-mentor" required error={errors.mentor_id?.message}>
          <select id="mentee-mentor" {...register("mentor_id")} className={selectClass(!!errors.mentor_id)}>
            <option value="">Pilih mentor…</option>
            {teams.map((t) => (
              <option key={t.id} value={String(t.id)}>
                {t.name} ({t.role})
              </option>
            ))}
          </select>
        </Field>
      </form>
    </Modal>
  );
}
