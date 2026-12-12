import { useEffect } from "react";
import { Tag } from "lucide-react";
import toast from "react-hot-toast";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import CurrencyInput from "@/components/ui/CurrencyInput";
import { pricelistSchema, PricelistFormValues } from "@/validations";
import { Pricelist, Category } from "@/types";
import { Button, Field, Modal, cn, inputClass, selectClass, textareaClass } from "@/components/ui/kit";
import { fetchWithAuth } from "@/utils/fetchApi";

interface PricelistModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  editData: Pricelist | null;
  categories: Category[]; //  TERIMA DATA KATEGORI
}

export default function PricelistModal({ isOpen, onClose, onSuccess, editData, categories }: PricelistModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<PricelistFormValues>({
    resolver: zodResolver(pricelistSchema),
    defaultValues: {
      service_name: "",
      category: categories.length > 0 ? categories[0].name : "",
      price: 0,
      description: "",
    },
  });

  const currentPrice = watch("price");

  useEffect(() => {
    if (isOpen) {
      if (editData) {
        reset({
          service_name: editData.service_name,
          category: editData.category,
          price: editData.price,
          description: editData.description || "",
        });
      } else {
        reset({
          service_name: "",
          category: categories.length > 0 ? categories[0].name : "", // 🚀 Reset Dinamis
          price: 0,
          description: "",
        });
      }
    }
  }, [isOpen, editData, reset, categories]);

  const onSubmit = async (data: PricelistFormValues) => {
    try {
      const url = editData ? `${process.env.NEXT_PUBLIC_API_URL}/api/pricelists/${editData.id}` : `${process.env.NEXT_PUBLIC_API_URL}/api/pricelists/`;
      const method = editData ? "PUT" : "POST";

      const res = await fetchWithAuth(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!res.ok) throw new Error("Gagal menyimpan katalog harga");

      toast.success(`Katalog harga berhasil ${editData ? "diperbarui" : "ditambahkan"}!`);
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
      icon={Tag}
      title={editData ? "Edit item harga" : "Tambah item harga"}
      description="Harga dasar standar untuk katalog layanan."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Batal
          </Button>
          <Button type="submit" form="pricelist-form" loading={isSubmitting}>
            {editData ? "Simpan perubahan" : "Simpan ke katalog"}
          </Button>
        </>
      }
    >
      <form id="pricelist-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Field label="Nama jasa / paket" htmlFor="pricelist-name" required error={errors.service_name?.message}>
          <input id="pricelist-name" type="text" autoFocus {...register("service_name")} className={inputClass(!!errors.service_name)} placeholder="Misal: Landing Page Premium" />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Kategori" htmlFor="pricelist-category" required error={errors.category?.message}>
            {/* 🚀 SELECT KATEGORI DINAMIS DARI DATABASE */}
            <select id="pricelist-category" {...register("category")} className={selectClass(!!errors.category)}>
              {categories.length === 0 && <option value="">Belum ada kategori</option>}
              {categories.map((cat) => (
                <option key={cat.id} value={cat.name}>
                  {cat.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Harga dasar (Rp)" required error={errors.price?.message}>
            <CurrencyInput
              value={currentPrice || 0}
              onChange={(val) => setValue("price", val, { shouldValidate: true })}
              className={cn(inputClass(!!errors.price), "font-mono font-semibold tabular-nums")}
              placeholder="Contoh: 2.500.000"
            />
          </Field>
        </div>

        <Field label="Deskripsi / cakupan fitur" htmlFor="pricelist-description" hint="Opsional, hanya untuk catatan internal.">
          <textarea id="pricelist-description" {...register("description")} rows={3} className={textareaClass()} placeholder="Misal: Maks 5 halaman, integrasi WhatsApp, animasi Framer Motion…" />
        </Field>
      </form>
    </Modal>
  );
}
