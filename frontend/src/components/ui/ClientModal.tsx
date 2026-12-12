import { useEffect } from "react";
import toast from "react-hot-toast";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { clientSchema, ClientFormValues } from "@/validations";
import { Client } from "@/types";
import { Building2 } from "lucide-react";
import { Button, Field, Modal, inputClass, textareaClass } from "@/components/ui/kit";
import { fetchWithAuth } from "@/utils/fetchApi";

//  SCHEMA VALIDASI ZOD

interface ClientModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  editData: Client | null;
}

export default function ClientModal({ isOpen, onClose, onSuccess, editData }: ClientModalProps) {
  //  INISIALISASI REACT HOOK FORM + ZOD
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ClientFormValues>({
    resolver: zodResolver(clientSchema),
    defaultValues: {
      company: "",
      name: "",
      email: "",
      phone: "",
      address: "",
    },
  });

  //  AUTO-FILL SAAT MODE EDIT
  useEffect(() => {
    if (editData) {
      reset({
        company: editData.company,
        name: editData.name,
        email: editData.email || "",
        phone: editData.phone || "",
        address: editData.address || "",
      });
    } else {
      reset({ company: "", name: "", email: "", phone: "", address: "" });
    }
  }, [editData, isOpen, reset]);

  // 4. FUNGSI SUBMIT YANG SUDAH DIVALIDASI ZOD
  const onSubmit = async (data: ClientFormValues) => {
    try {
      const url = editData ? `${process.env.NEXT_PUBLIC_API_URL}/api/clients/${editData.id}` : `${process.env.NEXT_PUBLIC_API_URL}/api/clients/`;
      const method = editData ? "PUT" : "POST";

      const res = await fetchWithAuth(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!res.ok) throw new Error("Gagal menyimpan data klien");

      toast.success(`Klien berhasil ${editData ? "diperbarui" : "ditambahkan"}!`);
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
      icon={Building2}
      title={editData ? "Edit data klien" : "Tambah klien baru"}
      description="Informasi kontak perusahaan dan PIC utama."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Batal
          </Button>
          <Button type="submit" form="client-form" loading={isSubmitting}>
            {editData ? "Simpan perubahan" : "Tambah klien"}
          </Button>
        </>
      }
    >
      <form id="client-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Field label="Nama perusahaan / instansi" htmlFor="client-company" required error={errors.company?.message}>
          <input id="client-company" type="text" autoFocus {...register("company")} className={inputClass(!!errors.company)} placeholder="PT Contoh Digital" />
        </Field>

        <Field label="Nama PIC (kontak utama)" htmlFor="client-name" required error={errors.name?.message}>
          <input id="client-name" type="text" {...register("name")} className={inputClass(!!errors.name)} placeholder="Nama lengkap" />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Email" htmlFor="client-email" error={errors.email?.message}>
            <input id="client-email" type="text" inputMode="email" {...register("email")} className={inputClass(!!errors.email)} placeholder="nama@perusahaan.com" />
          </Field>
          <Field label="No. WhatsApp" htmlFor="client-phone" error={errors.phone?.message}>
            {/* Tetap type="text" agar tanda + bisa masuk, validasi diurus Zod */}
            <input id="client-phone" type="text" inputMode="tel" {...register("phone")} className={inputClass(!!errors.phone)} placeholder="+6281…" />
          </Field>
        </div>

        <Field label="Alamat" htmlFor="client-address">
          <textarea id="client-address" {...register("address")} className={textareaClass()} placeholder="Alamat kantor (opsional)" />
        </Field>
      </form>
    </Modal>
  );
}
