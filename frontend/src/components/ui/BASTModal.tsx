import { useState, useRef } from "react";
import { Printer, ShieldCheck, Eye, CheckCircle2, AlertCircle, Package } from "lucide-react";
import { useReactToPrint } from "react-to-print";
import BASTDocument from "@/components/pdf/BASTDocument";
import { Project } from "@/types";
import { Button, Field, FormSection, Modal, cn, inputClass } from "@/components/ui/kit";

interface BASTModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: Project | null;
  clientSignature: string | null;
}

export default function BASTModal({ isOpen, onClose, project, clientSignature }: BASTModalProps) {
  const printRef = useRef<HTMLDivElement>(null);
  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `BAST_Jalcode_${project?.title?.replace(/\s+/g, "_")}`,
  });

  const [bastData, setBastData] = useState({
    spkNumber: `SPK/JC/${new Date().getFullYear()}/...`,
    spkDate: new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }),
    warrantyMonths: 3,
    assets: ["Akses Akun Administrator (Dashboard)", "File Source Code (via Repository/ZIP)", "Dokumentasi / Panduan Penggunaan Sistem", "Akses Hosting & Domain"],
  });

  if (!isOpen || !project) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      icon={ShieldCheck}
      size="2xl"
      title="Serah terima aset (BAST)"
      description={`Berita acara serah terima untuk ${project.title}`}
      bodyClassName="p-0!"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button icon={Printer} onClick={handlePrint}>
            Cetak / Simpan PDF
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 lg:h-[calc(88dvh-8.5rem)] lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        {/* FORM */}
        <div className="space-y-8 px-5 py-5 sm:px-6 lg:overflow-y-auto lg:border-r lg:border-slate-100">
          <FormSection title="Referensi SPK">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Nomor SPK terkait" htmlFor="bast-spk-number">
                <input id="bast-spk-number" value={bastData.spkNumber} onChange={(e) => setBastData({ ...bastData, spkNumber: e.target.value })} className={inputClass()} />
              </Field>
              <Field label="Tanggal SPK" htmlFor="bast-spk-date">
                <input id="bast-spk-date" value={bastData.spkDate} onChange={(e) => setBastData({ ...bastData, spkDate: e.target.value })} className={inputClass()} />
              </Field>
            </div>
            <Field label="Masa garansi (bulan)" htmlFor="bast-warranty">
              <input id="bast-warranty" type="number" value={bastData.warrantyMonths} onChange={(e) => setBastData({ ...bastData, warrantyMonths: Number(e.target.value) })} className={inputClass()} />
            </Field>
          </FormSection>

          <FormSection title="Aset yang diserahkan" description="Aset yang diserahkan mengikuti standar SOP Jalcode.">
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {bastData.assets.map((asset) => (
                <li key={asset} className="flex items-center gap-2.5 px-3 py-2.5 text-sm text-slate-700">
                  <Package size={15} className="shrink-0 text-slate-400" />
                  {asset}
                </li>
              ))}
            </ul>
            <div
              className={cn(
                "flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium",
                clientSignature ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700",
              )}
            >
              {clientSignature ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
              {clientSignature ? "Tanda tangan klien sudah tersedia." : "Tanda tangan klien belum dibubuhkan."}
            </div>
          </FormSection>
        </div>

        {/* PRATINJAU DOKUMEN (juga sumber cetak) */}
        <div className="flex min-h-0 flex-col bg-slate-100 lg:overflow-hidden">
          <div className="flex shrink-0 items-center gap-2 border-b border-slate-200/70 px-5 py-2.5 text-xs font-medium text-slate-500 sm:px-6">
            <Eye size={14} /> Pratinjau dokumen
            <span className="ml-auto rounded-md bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 ring-1 ring-slate-200">A4</span>
          </div>
          <div className="flex-1 overflow-auto p-4 sm:p-6">
            <div className="light-scope mx-auto w-fit overflow-hidden rounded-sm bg-surface shadow-lg ring-1 ring-slate-200 [zoom:0.42] sm:[zoom:0.7] lg:[zoom:0.6] xl:[zoom:0.78]">
              <BASTDocument ref={printRef} project={project} clientSignature={clientSignature} bastData={bastData} />
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
