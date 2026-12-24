import { useState, useRef } from "react";
import { Printer, ShieldCheck, Eye, Plus, Link2, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { useReactToPrint } from "react-to-print";
import BASTDocument from "@/components/pdf/BASTDocument";
import { Project } from "@/types";
import { Button, Field, FormSection, IconButton, Modal, cn, inputClass } from "@/components/ui/kit";
import SignLinkDialog from "@/components/ui/SignLinkDialog";
import IssuerSignatureNote from "@/components/ui/IssuerSignatureNote";
import { createSignatureRequest, docProject, useMySignature, type SignatureRequest } from "@/utils/signatures";
import { useCompany } from "@/utils/company";

/** Aset standar SOP Jalcode; semuanya tercentang di awal, tinggal lepas yang tidak diserahkan. */
const DEFAULT_ASSETS = ["Akses Akun Administrator (Dashboard)", "File Source Code (via Repository/ZIP)", "Dokumentasi / Panduan Penggunaan Sistem", "Akses Hosting & Domain"];

interface AssetOption {
  name: string;
  selected: boolean;
  /** Ditambahkan sendiri untuk proyek ini (bisa dihapus dari daftar). */
  custom?: boolean;
}

interface BASTModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: Project | null;
  /** BAST selalu ditandatangani Founder sebagai PIHAK KESATU. */
  isFounder: boolean;
  onRequested?: () => void;
}

export default function BASTModal({ isOpen, onClose, project, isFounder, onRequested }: BASTModalProps) {
  const printRef = useRef<HTMLDivElement>(null);
  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `BAST_Jalcode_${project?.title?.replace(/\s+/g, "_")}`,
  });

  const [form, setForm] = useState({
    spkNumber: `SPK/JC/${new Date().getFullYear()}/...`,
    spkDate: new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }),
    warrantyMonths: 3,
  });
  const [assetOptions, setAssetOptions] = useState<AssetOption[]>(() => DEFAULT_ASSETS.map((name) => ({ name, selected: true })));
  const [newAsset, setNewAsset] = useState("");
  const selectedAssets = assetOptions.filter((a) => a.selected).map((a) => a.name);
  const noAssets = selectedAssets.length === 0;
  const bastData = { ...form, assets: selectedAssets };

  const setAssetSelected = (name: string, selected: boolean) => setAssetOptions((list) => list.map((a) => (a.name === name ? { ...a, selected } : a)));

  const addAsset = () => {
    const name = newAsset.trim().replace(/\s+/g, " ");
    if (!name) return;
    const existing = assetOptions.find((a) => a.name.toLowerCase() === name.toLowerCase());
    if (existing) setAssetSelected(existing.name, true);
    else setAssetOptions((list) => [...list, { name, selected: true, custom: true }]);
    setNewAsset("");
  };

  const { signature: mySignature } = useMySignature(isOpen && isFounder);
  const company = useCompany();
  const [creating, setCreating] = useState(false);
  const [linkRequest, setLinkRequest] = useState<SignatureRequest | null>(null);

  if (!isOpen || !project) return null;

  const requestClientSignature = async () => {
    setCreating(true);
    try {
      // issuer_id 0 = Founder (ditentukan backend)
      const req = await createSignatureRequest(project.id, "bast", { project: docProject(project), bastData, doc_date: new Date().toISOString(), company }, 0);
      setLinkRequest(req);
      onRequested?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal membuat link tanda tangan");
    } finally {
      setCreating(false);
    }
  };

  return (
    <>
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      icon={ShieldCheck}
      size="2xl"
      title="Serah terima aset (BAST)"
      locked={creating || !!linkRequest}
      description={`Berita acara serah terima untuk ${project.title}`}
      bodyClassName="p-0!"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} className="sm:mr-auto">
            Batal
          </Button>
          <Button variant="secondary" icon={Printer} onClick={handlePrint} disabled={noAssets}>
            Cetak / Simpan PDF
          </Button>
          <Button icon={Link2} onClick={requestClientSignature} loading={creating} disabled={noAssets}>
            Minta tanda tangan klien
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
                <input id="bast-spk-number" value={form.spkNumber} onChange={(e) => setForm({ ...form, spkNumber: e.target.value })} className={inputClass()} />
              </Field>
              <Field label="Tanggal SPK" htmlFor="bast-spk-date">
                <input id="bast-spk-date" value={form.spkDate} onChange={(e) => setForm({ ...form, spkDate: e.target.value })} className={inputClass()} />
              </Field>
            </div>
            <Field label="Masa garansi (bulan)" htmlFor="bast-warranty">
              <input id="bast-warranty" type="number" value={form.warrantyMonths} onChange={(e) => setForm({ ...form, warrantyMonths: Number(e.target.value) })} className={inputClass()} />
            </Field>
          </FormSection>

          <FormSection title="Aset yang diserahkan" description="Centang aset yang benar-benar diserahkan. Hanya yang tercentang yang tercantum di dokumen.">
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {assetOptions.map((asset) => (
                <li key={asset.name} className="flex items-center gap-1 pr-2">
                  <label className={cn("flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 px-3 py-2.5 text-sm", asset.selected ? "text-slate-700" : "text-slate-400")}>
                    <input type="checkbox" checked={asset.selected} onChange={(e) => setAssetSelected(asset.name, e.target.checked)} className="h-4 w-4 shrink-0 accent-primary" />
                    <span className="min-w-0 break-words">{asset.name}</span>
                  </label>
                  {asset.custom && <IconButton icon={Trash2} label={`Hapus ${asset.name}`} tone="danger" onClick={() => setAssetOptions((list) => list.filter((a) => a.name !== asset.name))} />}
                </li>
              ))}
            </ul>
            {noAssets && (
              <p role="alert" className="text-xs font-medium text-red-600">
                Pilih minimal satu aset untuk mencetak atau meminta tanda tangan.
              </p>
            )}
            <Field label="Tambah aset lain" htmlFor="bast-new-asset">
              <div className="flex gap-2">
                <input
                  id="bast-new-asset"
                  value={newAsset}
                  maxLength={150}
                  onChange={(e) => setNewAsset(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    addAsset();
                  }}
                  placeholder="Contoh: File desain Figma"
                  className={inputClass()}
                />
                <Button variant="secondary" icon={Plus} onClick={addAsset} disabled={!newAsset.trim()} className="h-10 shrink-0">
                  Tambah
                </Button>
              </div>
            </Field>
            <IssuerSignatureNote isIssuer={isFounder} hasSignature={!!mySignature} issuerName="Founder" />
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
              <BASTDocument ref={printRef} project={project} company={company} bastData={bastData} issuerSignature={isFounder ? mySignature : null} />
            </div>
          </div>
        </div>
      </div>
    </Modal>
      <SignLinkDialog request={linkRequest} projectTitle={project.title} clientPhone={project.client?.phone} onClose={() => setLinkRequest(null)} />
    </>
  );
}
