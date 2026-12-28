import { useState, useRef } from "react";
import toast from "react-hot-toast";
import { mutate as globalMutate } from "swr";
import { Plus, Trash2, Printer, FileText, Server, Eye, Save, Lock } from "lucide-react";
import { useReactToPrint } from "react-to-print";
import QuotationDocument from "@/components/pdf/QuotationDocument";
import CurrencyInput from "@/components/ui/CurrencyInput";
import { Project } from "@/types";
import { useMySignature } from "@/utils/signatures";
import { useCompany } from "@/utils/company";
import { Badge, Button, Field, FormSection, IconButton, Modal, cn, inputClass, rupiah, textareaClass } from "@/components/ui/kit";
import { QUOTATION_STATUS, isQuotationKey, saveQuotation, type Quotation } from "@/utils/quotations";

interface QuotationModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: Project | null;
  /** Quotation ditandatangani Founder; tanda tangan tersimpan dipasang otomatis bila Founder yang membuat. */
  isFounder?: boolean;
  /** Penawaran tersimpan yang dibuka; kosong = penawaran baru. */
  quotation?: Quotation | null;
  onSaved?: (q: Quotation) => void;
}

const DEFAULT_ITEMS = [
  { description: "Desain UI/UX & Prototyping", features: "Desain visual aplikasi, maks 3x revisi minor", duration: "7", cost: 2500000 },
  { description: "Pengembangan Sistem", features: "Koding sistem Frontend & Backend", duration: "14", cost: 5000000 },
];

export default function QuotationModal({ isOpen, onClose, project, isFounder = false, quotation = null, onSaved }: QuotationModalProps) {
  const { signature: mySignature } = useMySignature(isOpen && isFounder);
  const company = useCompany();
  const printRef = useRef<HTMLDivElement>(null);
  const [saved, setSaved] = useState<Quotation | null>(quotation);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(!quotation);
  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: saved ? `Quotation_${saved.number.replace(/\//g, "-")}` : `Quotation_Jalcode_${project?.title}`,
  });

  const [scope, setScopeState] = useState({
    service: quotation?.service ?? "Web Development",
    description: quotation?.description ?? "",
    tech: quotation?.tech ?? "Next.js, Tailwind CSS, Golang",
    maintenance: quotation?.maintenance ?? 3,
    includesDomainHosting: quotation?.includes_domain_hosting ?? true, // State default untuk Domain & Hosting
  });

  const [items, setItemsState] = useState(quotation?.items?.length ? quotation.items.map((it) => ({ ...it })) : DEFAULT_ITEMS.map((it) => ({ ...it })));

  const setScope = (next: typeof scope) => {
    setScopeState(next);
    setDirty(true);
  };
  const setItems = (next: typeof items) => {
    setItemsState(next);
    setDirty(true);
  };

  if (!isOpen || !project) return null;

  const totalCost = items.reduce((acc, it) => acc + (Number(it.cost) || 0), 0);
  // Penawaran yang sudah diterima/ditolak dikunci; buka lagi lewat status Negosiasi di menu Penawaran.
  const locked = saved?.status === "accepted" || saved?.status === "rejected";

  /** Simpan ke pipeline Penawaran (baru = draf). Mengembalikan data tersimpan, atau null bila gagal. */
  const save = async (): Promise<Quotation | null> => {
    if (locked) return saved;
    if (!dirty && saved) return saved;
    setSaving(true);
    try {
      const result = await saveQuotation(
        {
          project_id: project.id,
          service: scope.service,
          description: scope.description,
          tech: scope.tech,
          maintenance: Number(scope.maintenance) || 0,
          includes_domain_hosting: scope.includesDomainHosting,
          items: items.map((it) => ({ ...it, cost: Math.round(Number(it.cost) || 0), duration: String(it.duration ?? "") })),
        },
        saved?.id,
      );
      setSaved(result);
      setDirty(false);
      void globalMutate(isQuotationKey);
      onSaved?.(result);
      toast.success(saved ? "Penawaran diperbarui" : `Penawaran ${result.number} disimpan sebagai draf`);
      return result;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan penawaran");
      return null;
    } finally {
      setSaving(false);
    }
  };

  const saveAndPrint = async () => {
    const result = await save();
    // Tunggu render ulang agar nomor yang baru tersimpan ikut tercetak.
    if (result) setTimeout(() => handlePrint(), 50);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      icon={FileText}
      size="2xl"
      title={saved ? `Penawaran ${saved.number}` : "Draft penawaran proyek"}
      description={
        <span className="inline-flex flex-wrap items-center gap-2">
          Quotation untuk {project.title}
          {saved && (
            <Badge tone={QUOTATION_STATUS[saved.status].tone} dot>
              {QUOTATION_STATUS[saved.status].label}
            </Badge>
          )}
          {dirty && saved && !locked && <span className="text-xs text-amber-600">Ada perubahan belum disimpan</span>}
        </span>
      }
      bodyClassName="p-0!"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
          {!locked && (
            <Button variant="secondary" icon={Save} onClick={() => void save()} loading={saving} disabled={!dirty && !!saved}>
              {saved ? "Simpan perubahan" : "Simpan draf"}
            </Button>
          )}
          <Button icon={Printer} onClick={() => void saveAndPrint()} disabled={saving}>
            {locked || (saved && !dirty) ? "Cetak / Simpan PDF" : "Simpan & cetak"}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 lg:h-[calc(88dvh-8.5rem)] lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        {/* FORM */}
        <fieldset disabled={locked} className="min-w-0 space-y-8 px-5 py-5 sm:px-6 lg:overflow-y-auto lg:border-r lg:border-slate-100">
          {locked && (
            <p className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <Lock size={14} className="mt-px shrink-0 text-slate-400" />
              Penawaran ini sudah {QUOTATION_STATUS[saved!.status].label.toLowerCase()} sehingga tidak bisa diubah. Untuk merevisi, ubah statusnya ke Negosiasi di menu Penawaran.
            </p>
          )}
          <FormSection title="Ruang lingkup">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Layanan utama" htmlFor="qt-service">
                <input id="qt-service" value={scope.service} onChange={(e) => setScope({ ...scope, service: e.target.value })} className={inputClass()} />
              </Field>
              <Field label="Masa garansi (bulan)" htmlFor="qt-maintenance">
                <input id="qt-maintenance" type="number" value={scope.maintenance} onChange={(e) => setScope({ ...scope, maintenance: Number(e.target.value) })} className={inputClass()} />
              </Field>
            </div>
            <Field label="Teknologi" htmlFor="qt-tech">
              <input id="qt-tech" value={scope.tech} onChange={(e) => setScope({ ...scope, tech: e.target.value })} className={inputClass()} />
            </Field>
            <Field label="Deskripsi pekerjaan" htmlFor="qt-description">
              <textarea id="qt-description" value={scope.description} onChange={(e) => setScope({ ...scope, description: e.target.value })} className={textareaClass()} rows={2}></textarea>
            </Field>

            {/* TOGGLE DOMAIN & HOSTING */}
            <div
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition",
                scope.includesDomainHosting ? "border-primary/30 bg-primary/[0.04]" : "border-slate-200 bg-surface hover:bg-slate-50",
              )}
              onClick={() => setScope({ ...scope, includesDomainHosting: !scope.includesDomainHosting })}
            >
              <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", scope.includesDomainHosting ? "bg-primary text-white" : "bg-slate-100 text-slate-400")}>
                <Server size={16} />
              </span>
              <div className="min-w-0 flex-1 select-none">
                <p className="text-sm font-medium text-slate-900">Sertakan biaya domain & hosting</p>
                <p className="text-xs text-slate-500">Tampilkan catatan bahwa harga sudah termasuk server & domain 1 tahun.</p>
              </div>
              <input
                type="checkbox"
                aria-label="Sertakan biaya domain & hosting"
                checked={scope.includesDomainHosting}
                onChange={(e) => setScope({ ...scope, includesDomainHosting: e.target.checked })}
                className="pointer-events-none h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 accent-primary"
              />
            </div>
          </FormSection>

          <FormSection title="Rincian biaya & spesifikasi">
            <div className="space-y-3">
              {items.map((item, idx) => (
                <div key={idx} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface text-xs font-semibold tabular-nums text-slate-500 ring-1 ring-slate-200">{idx + 1}</span>
                    <input
                      placeholder="Pekerjaan"
                      aria-label={`Pekerjaan ${idx + 1}`}
                      className={cn(inputClass(), "font-medium")}
                      value={item.description}
                      onChange={(e) => {
                        const newItems = [...items];
                        newItems[idx].description = e.target.value;
                        setItems(newItems);
                      }}
                    />
                    <IconButton icon={Trash2} label="Hapus item" tone="danger" onClick={() => setItems(items.filter((_, i) => i !== idx))} />
                  </div>
                  <textarea
                    placeholder="Spesifikasi fitur (gunakan Enter untuk baris baru)"
                    aria-label={`Spesifikasi fitur ${idx + 1}`}
                    rows={2}
                    className={cn(textareaClass(), "min-h-[64px]")}
                    value={item.features}
                    onChange={(e) => {
                      const newItems = [...items];
                      newItems[idx].features = e.target.value;
                      setItems(newItems);
                    }}
                  ></textarea>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Durasi (hari)" htmlFor={`qt-item-${idx}-duration`}>
                      <input
                        id={`qt-item-${idx}-duration`}
                        type="number"
                        className={inputClass()}
                        value={item.duration}
                        onChange={(e) => {
                          const newItems = [...items];
                          newItems[idx].duration = e.target.value;
                          setItems(newItems);
                        }}
                      />
                    </Field>
                    <Field label="Biaya (Rp)">
                      <CurrencyInput
                        placeholder="Biaya (Rp)"
                        className={cn(inputClass(), "font-semibold tabular-nums")}
                        value={item.cost}
                        onChange={(val) => {
                          const newItems = [...items];
                          newItems[idx].cost = val;
                          setItems(newItems);
                        }}
                      />
                    </Field>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between gap-3">
              <Button variant="secondary" size="sm" icon={Plus} onClick={() => setItems([...items, { description: "", features: "", duration: "0", cost: 0 }])}>
                Tambah item
              </Button>
              <p className="text-sm text-slate-500">
                Total <span className="font-semibold tabular-nums text-slate-900">{rupiah(totalCost)}</span>
              </p>
            </div>
          </FormSection>
        </fieldset>

        {/* PRATINJAU DOKUMEN (juga sumber cetak) */}
        <div className="flex min-h-0 flex-col bg-slate-100 lg:overflow-hidden">
          <div className="flex shrink-0 items-center gap-2 border-b border-slate-200/70 px-5 py-2.5 text-xs font-medium text-slate-500 sm:px-6">
            <Eye size={14} /> Pratinjau dokumen
            <span className="ml-auto rounded-md bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 ring-1 ring-slate-200">A4</span>
          </div>
          <div className="flex-1 overflow-auto p-4 sm:p-6">
            <div className="light-scope mx-auto w-fit overflow-hidden rounded-sm bg-surface shadow-lg ring-1 ring-slate-200 [zoom:0.42] sm:[zoom:0.7] lg:[zoom:0.6] xl:[zoom:0.78]">
              <QuotationDocument ref={printRef} project={project} company={company} items={items} scope={scope} issuerSignature={isFounder ? mySignature : null} number={saved?.number} issueDate={saved?.issue_date} />
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
