import { useState, useEffect } from "react";
import { Plus, Trash2, Calculator, ReceiptText } from "lucide-react";
import toast from "react-hot-toast";
import { Invoice, Project } from "@/types";
import CurrencyInput from "@/components/ui/CurrencyInput"; // 🚀 1. IMPORT CURRENCY INPUT
import { Button, Field, FormSection, IconButton, Modal, cn, inputClass, rupiah, selectClass } from "@/components/ui/kit";
import { fetchWithAuth } from "@/utils/fetchApi";

interface InvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  editData: Invoice | null;
  projects: Project[];
}

export default function InvoiceModal({ isOpen, onClose, onSuccess, editData, projects }: InvoiceModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  // State Utama
  const [formData, setFormData] = useState({
    project_id: 0,
    status: "Unpaid",
    issue_date: new Date().toISOString().split("T")[0],
    due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    service_type: "", // 🚀 2. Dikosongkan agar Kapten wajib mengetik layanannya apa
    notes: "",
  });

  // STATE UNTUK RINCIAN ITEM
  const [items, setItems] = useState([{ description: "DP Pengerjaan Sistem (40%)", quantity: 1, price: 0, total: 0 }]);

  useEffect(() => {
    if (isOpen) {
      if (editData) {
        setFormData({
          project_id: editData.project_id,
          status: editData.status,
          issue_date: editData.issue_date ? editData.issue_date.split("T")[0] : "",
          due_date: editData.due_date ? editData.due_date.split("T")[0] : "",
          service_type: editData.service_type || "", // Load layanan asli dari DB
          notes: editData.notes || "",
        });
        if (editData.items && editData.items.length > 0) {
          setItems(
            editData.items.map((i) => ({
              description: i.description,
              quantity: i.quantity,
              price: i.price,
              total: i.total,
            })),
          );
        }
      } else {
        setFormData({
          project_id: projects.length > 0 ? projects[0].id : 0,
          status: "Unpaid",
          issue_date: new Date().toISOString().split("T")[0],
          due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
          service_type: "",
          notes: "",
        });
        setItems([{ description: "DP Pengerjaan Sistem (40%)", quantity: 1, price: 0, total: 0 }]);
      }
    }
  }, [isOpen, editData, projects]);

  // Fungsi update item dinamis
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const updateItem = (index: number, field: string, value: any) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const newItems = [...items] as any;
    const updated = { ...newItems[index], [field]: value };
    if (field === "price" || field === "quantity") {
      updated.total = updated.price * updated.quantity;
    }
    newItems[index] = updated;
    setItems(newItems);
  };

  const grandTotal = items.reduce((acc, curr) => acc + curr.total, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.project_id === 0) return toast.error("Silakan pilih proyek klien!");
    if (!formData.service_type.trim()) return toast.error("Silakan isi kolom Jenis Layanan!"); // 🚀 Validasi pencegah kosong
    if (grandTotal <= 0) return toast.error("Total tagihan tidak boleh nol!");

    setIsSubmitting(true);
    const payload = {
      ...formData,
      project_id: Number(formData.project_id),
      amount: grandTotal,
      items: items,
    };

    try {
      const url = editData ? `${process.env.NEXT_PUBLIC_API_URL}/api/invoices/${editData.id}` : `${process.env.NEXT_PUBLIC_API_URL}/api/invoices/`;
      const method = editData ? "PUT" : "POST";

      const res = await fetchWithAuth(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error("Gagal menyimpan tagihan");

      toast.success(`Tagihan berhasil ${editData ? "diperbarui" : "diterbitkan"}!`);
      onSuccess();
      onClose();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const miniLabel = "mb-1 block text-xs font-medium text-slate-500";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      locked={isSubmitting}
      size="xl"
      icon={ReceiptText}
      title={editData ? "Edit tagihan" : "Terbitkan tagihan baru"}
      description="Pilih proyek, isi rincian pekerjaan, dan atur tanggal jatuh tempo."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Batal
          </Button>
          <Button type="submit" form="invoice-form" loading={isSubmitting}>
            {editData ? "Simpan perubahan" : "Terbitkan tagihan"}
          </Button>
        </>
      }
    >
      <form id="invoice-form" onSubmit={handleSubmit} className="space-y-6">
        {/* 🚀 3. STRUKTUR LAYOUT BARU: Proyek (Atas), Layanan & Status (Bawahnya) */}
        <FormSection title="Informasi tagihan">
          <Field label="Proyek klien" htmlFor="invoice-project" required>
            <select id="invoice-project" required autoFocus value={formData.project_id} onChange={(e) => setFormData({ ...formData, project_id: Number(e.target.value) })} className={selectClass()}>
              <option value={0} disabled>
                Pilih proyek…
              </option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.client?.company || "Internal"})
                </option>
              ))}
            </select>
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Jenis layanan" htmlFor="invoice-service" required>
              {/* 🚀 KOTAK INPUT LAYANAN YANG SELAMA INI HILANG */}
              <input
                id="invoice-service"
                required
                type="text"
                placeholder="Contoh: Web Dev / UI UX / SEO"
                value={formData.service_type}
                onChange={(e) => setFormData({ ...formData, service_type: e.target.value })}
                className={inputClass()}
              />
            </Field>
            <Field label="Status" htmlFor="invoice-status">
              <select id="invoice-status" value={formData.status} onChange={(e) => setFormData({ ...formData, status: e.target.value })} className={selectClass()}>
                <option value="Draft">Draft (belum diterbitkan)</option>
                <option value="Unpaid">Unpaid</option>
                <option value="Paid">Paid</option>
                <option value="Overdue">Overdue</option>
              </select>
            </Field>
          </div>
        </FormSection>

        {/* TABEL RINCIAN ITEM DINAMIS */}
        <FormSection title="Rincian pekerjaan">
          <div className="space-y-2.5">
            {items.map((item, idx) => (
              <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                <div className="grid grid-cols-12 items-end gap-3">
                  <div className="col-span-12 sm:col-span-4">
                    <label htmlFor={`invoice-item-desc-${idx}`} className={miniLabel}>
                      Deskripsi
                    </label>
                    <input id={`invoice-item-desc-${idx}`} placeholder="Misal: Desain UI/UX" className={inputClass()} value={item.description} onChange={(e) => updateItem(idx, "description", e.target.value)} />
                  </div>
                  <div className="col-span-3 sm:col-span-2">
                    <label htmlFor={`invoice-item-qty-${idx}`} className={miniLabel}>
                      Qty
                    </label>
                    <input id={`invoice-item-qty-${idx}`} type="number" min={1} className={cn(inputClass(), "tabular-nums")} value={item.quantity} onChange={(e) => updateItem(idx, "quantity", Number(e.target.value))} />
                  </div>
                  <div className="col-span-9 sm:col-span-3">
                    <span className={miniLabel}>Harga satuan (Rp)</span>
                    {/* 🚀 4. BOOM! MENGGUNAKAN CURRENCY INPUT */}
                    <CurrencyInput value={item.price} onChange={(val) => updateItem(idx, "price", val)} className={cn(inputClass(), "font-mono tabular-nums")} placeholder="0" />
                  </div>
                  <div className="col-span-12 flex items-end justify-between gap-2 sm:col-span-3">
                    <div className="min-w-0 sm:flex-1 sm:text-right">
                      <span className={miniLabel}>Subtotal</span>
                      <p className="flex h-10 items-center whitespace-nowrap font-mono text-sm font-semibold tabular-nums text-slate-800 sm:justify-end">{rupiah(item.total)}</p>
                    </div>
                    <IconButton icon={Trash2} label="Hapus item" tone="danger" onClick={() => setItems(items.filter((_, i) => i !== idx))} className="mb-1" />
                  </div>
                </div>
              </div>
            ))}

            {items.length === 0 && <p className="rounded-xl border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-500">Belum ada item. Tambahkan rincian pekerjaan.</p>}

            <Button variant="secondary" size="sm" icon={Plus} onClick={() => setItems([...items, { description: "", quantity: 1, price: 0, total: 0 }])}>
              Tambah item
            </Button>
          </div>

          {/* TOTAL */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/15 bg-primary/[0.07] px-4 py-3.5">
            <div className="flex items-center gap-2.5 text-primary">
              <Calculator size={18} />
              <p className="text-sm font-semibold">Total tagihan</p>
            </div>
            <p className="font-mono text-xl font-bold tabular-nums text-slate-900">{rupiah(grandTotal)}</p>
          </div>
        </FormSection>

        <FormSection title="Tanggal">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Tanggal terbit" htmlFor="invoice-issue" required>
              <input id="invoice-issue" required type="date" value={formData.issue_date} onChange={(e) => setFormData({ ...formData, issue_date: e.target.value })} className={inputClass()} />
            </Field>
            <Field label="Jatuh tempo" htmlFor="invoice-due" required>
              <input id="invoice-due" required type="date" value={formData.due_date} onChange={(e) => setFormData({ ...formData, due_date: e.target.value })} className={inputClass()} />
            </Field>
          </div>
        </FormSection>
      </form>
    </Modal>
  );
}
