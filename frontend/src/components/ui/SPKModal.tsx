import { useState, useRef, useEffect } from "react";
import { Printer, FileSignature, Eye, Link2, ReceiptText, CheckCircle2 } from "lucide-react";
import toast from "react-hot-toast";
import { useReactToPrint } from "react-to-print";
import SPKDocument from "@/components/pdf/SPKDocument";
import { Project } from "@/types";
import CurrencyInput from "@/components/ui/CurrencyInput";
import { Button, Field, FormSection, Modal, cn, inputClass, rupiah, selectClass } from "@/components/ui/kit";
import { fetchWithAuth } from "@/utils/fetchApi";
import SignLinkDialog from "@/components/ui/SignLinkDialog";
import IssuerSignatureNote from "@/components/ui/IssuerSignatureNote";
import { createSignatureRequest, docProject, useMySignature, type SignatureRequest } from "@/utils/signatures";
import { useCompany } from "@/utils/company";
import { useQuotations } from "@/utils/quotations";

interface SPKModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: Project | null;
  currentUserId: number | null;
  isFounder: boolean;
  /** Dipanggil setelah link tanda tangan dibuat (mis. menyegarkan daftar dokumen). */
  onRequested?: () => void;
  /** Dipanggil setelah invoice termin dibuat (menyegarkan Data Tagihan). */
  onInvoicesCreated?: () => void;
}

/** Pembagian termin sama dengan backend: pelunasan menampung selisih pembulatan. */
function terminPreview(cost: number, dp: number, t2: number) {
  const total = Math.round(cost || 0);
  const dpAmount = Math.round((total * dp) / 100);
  const t2Amount = t2 > 0 ? Math.round((total * t2) / 100) : 0;
  const rows = [{ label: `DP ${dp}%`, amount: dpAmount, note: "langsung diterbitkan" }];
  if (t2 > 0) rows.push({ label: `Termin 2 ${t2}%`, amount: t2Amount, note: "draf, terbitkan saat progres 80%" });
  rows.push({ label: `Pelunasan ${100 - dp - t2}%`, amount: total - dpAmount - t2Amount, note: "draf, terbitkan sebelum go-live" });
  return rows;
}

export default function SPKModal({ isOpen, onClose, project, currentUserId, isFounder, onRequested, onInvoicesCreated }: SPKModalProps) {
  const printRef = useRef<HTMLDivElement>(null);

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `SPK_Jalcode_${project?.title?.replace(/\s+/g, "_")}`,
  });

  // Data default untuk SPK
  const [spkData, setSpkData] = useState({
    duration: "14",
    cost: 5000000,
    dpPercent: 40,
    t2Percent: 40,
    revisions: 3,
    maintenance: 3,
  });

  // Nilai awal diambil dari penawaran yang sudah diterima klien (sekali, saat datanya tiba)
  const { quotations: accepted } = useQuotations({ project_id: project?.id, status: "accepted" }, isOpen && !!project);
  const acceptedQuotation = accepted[0] ?? null;
  const [prefilledFrom, setPrefilledFrom] = useState<number | null>(null);
  if (acceptedQuotation && prefilledFrom !== acceptedQuotation.id) {
    setPrefilledFrom(acceptedQuotation.id);
    const days = acceptedQuotation.items.reduce((sum, it) => sum + (Number.parseInt(it.duration, 10) || 0), 0);
    setSpkData((prev) => ({
      ...prev,
      cost: acceptedQuotation.total > 0 ? acceptedQuotation.total : prev.cost,
      maintenance: acceptedQuotation.maintenance || prev.maintenance,
      duration: days > 0 ? String(days) : prev.duration,
    }));
  }

  // Menyimpan ID Anggota Tim yang dipilih sebagai Penanggung Jawab
  const [selectedPjId, setSelectedPjId] = useState<number>(0);

  const teamMembers = project?.team_members || [];
  const { signature: mySignature } = useMySignature(isOpen);
  const company = useCompany();
  const [creating, setCreating] = useState(false);
  const [linkRequest, setLinkRequest] = useState<SignatureRequest | null>(null);
  const [terminStep, setTerminStep] = useState<"idle" | "confirm" | "saving" | "done">("idle");

  // Sinkronisasi data saat modal dibuka atau proyek berganti
  useEffect(() => {
    if (isOpen && project) {
      // Set default PJ ke anggota pertama jika ada, jika tidak ada set 0 (nanti fallback ke Muhammad Alwi)
      if (project.team_members && project.team_members.length > 0) {
        setSelectedPjId(project.team_members[0].id);
      } else {
        setSelectedPjId(0);
      }
    }
  }, [isOpen, project]);

  if (!isOpen || !project) return null;

  // Cari objek anggota tim yang terpilih untuk dikirim ke dokumen PDF
  const selectedPj = teamMembers.find((m) => m.id === selectedPjId) || null;
  // Tanda tangan otomatis hanya bila penanda tangan Jalcode adalah orang yang sedang membuat dokumen
  const isIssuer = selectedPjId === 0 ? isFounder : selectedPjId === currentUserId;
  const issuerName = selectedPj?.name ?? "Founder";

  const createTerminInvoices = async () => {
    if (!project) return;
    setTerminStep("saving");
    try {
      const res = await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/invoices/termin`, {
        method: "POST",
        body: JSON.stringify({
          project_id: project.id,
          cost: spkData.cost,
          dp_percent: spkData.dpPercent,
          t2_percent: spkData.t2Percent,
          spk_number: `SPK/JC/${new Date().getFullYear()}/${project.id.toString().padStart(4, "0")}`,
          due_days: 7,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "Gagal membuat invoice termin");
      toast.success("Invoice termin dibuat. DP sudah terbit di Data Tagihan");
      setTerminStep("done");
      onInvoicesCreated?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal membuat invoice termin");
      setTerminStep("idle");
    }
  };

  const requestClientSignature = async () => {
    setCreating(true);
    try {
      const req = await createSignatureRequest(
        project.id,
        "spk",
        { project: docProject(project), spkData, pj: selectedPj ? { id: selectedPj.id, name: selectedPj.name, role: selectedPj.role } : null, doc_date: new Date().toISOString(), company },
        selectedPjId,
      );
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
      icon={FileSignature}
      size="2xl"
      title="Draft perjanjian kerja (SPK)"
      locked={creating || !!linkRequest || terminStep === "saving"}
      description={`Surat perintah kerja untuk ${project.title}`}
      bodyClassName="p-0!"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} className="sm:mr-auto">
            Batal
          </Button>
          <Button variant="secondary" icon={Printer} onClick={handlePrint}>
            Cetak / Simpan PDF
          </Button>
          <Button icon={Link2} onClick={requestClientSignature} loading={creating}>
            Minta tanda tangan klien
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 lg:h-[calc(88dvh-8.5rem)] lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        {/* FORM */}
        <div className="space-y-8 px-5 py-5 sm:px-6 lg:overflow-y-auto lg:border-r lg:border-slate-100">
          <FormSection title="Para pihak">
            <Field label="Penanggung jawab Jalcode (pihak kedua)" htmlFor="spk-pj" hint="Nama yang dipilih akan tercantum di dokumen SPK sebagai PIHAK KEDUA yang bertanda tangan.">
              <select id="spk-pj" value={selectedPjId} onChange={(e) => setSelectedPjId(Number(e.target.value))} className={selectClass()}>
                <option value={0}>
                  {company.director} ({company.directorTitle})
                </option>
                {teamMembers.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name} ({member.role})
                  </option>
                ))}
              </select>
            </Field>
            <IssuerSignatureNote isIssuer={isIssuer} hasSignature={!!mySignature} issuerName={issuerName} />
          </FormSection>

          <FormSection title="Nilai & waktu">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Biaya total proyek (Rp)" hint={acceptedQuotation ? `Dari penawaran ${acceptedQuotation.number} yang diterima (${rupiah(acceptedQuotation.total)}).` : undefined}>
                <CurrencyInput value={spkData.cost} onChange={(val) => setSpkData({ ...spkData, cost: val })} className={cn(inputClass(), "tabular-nums")} placeholder="Contoh: 5.000.000" />
              </Field>
              <Field label="Waktu pengerjaan (hari)" htmlFor="spk-duration">
                <input id="spk-duration" type="number" value={spkData.duration} onChange={(e) => setSpkData({ ...spkData, duration: e.target.value })} className={inputClass()} />
              </Field>
            </div>
          </FormSection>

          <FormSection title="Termin pembayaran">
            <div className="grid grid-cols-2 gap-4">
              <Field label="DP (termin 1) %" htmlFor="spk-dp">
                <input id="spk-dp" type="number" value={spkData.dpPercent} onChange={(e) => setSpkData({ ...spkData, dpPercent: Number(e.target.value) })} className={inputClass()} />
              </Field>
              <Field label="Termin 2 %" htmlFor="spk-t2">
                <input id="spk-t2" type="number" value={spkData.t2Percent} onChange={(e) => setSpkData({ ...spkData, t2Percent: Number(e.target.value) })} className={inputClass()} />
              </Field>
            </div>
          </FormSection>

          <FormSection title="Invoice termin" description="Buat invoice sesuai termin di atas. DP langsung diterbitkan, termin berikutnya disimpan sebagai draf sampai waktunya ditagih.">
            <TerminInvoicePanel
              rows={terminPreview(spkData.cost, spkData.dpPercent, spkData.t2Percent)}
              valid={spkData.cost > 0 && spkData.dpPercent > 0 && spkData.t2Percent >= 0 && spkData.dpPercent + spkData.t2Percent < 100}
              step={terminStep}
              onStart={() => setTerminStep("confirm")}
              onCancel={() => setTerminStep("idle")}
              onConfirm={createTerminInvoices}
            />
          </FormSection>

          <FormSection title="Revisi & garansi">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Batas revisi (kali)" htmlFor="spk-revisions">
                <input id="spk-revisions" type="number" value={spkData.revisions} onChange={(e) => setSpkData({ ...spkData, revisions: Number(e.target.value) })} className={inputClass()} />
              </Field>
              <Field label="Garansi maintenance (bulan)" htmlFor="spk-maintenance">
                <input id="spk-maintenance" type="number" value={spkData.maintenance} onChange={(e) => setSpkData({ ...spkData, maintenance: Number(e.target.value) })} className={inputClass()} />
              </Field>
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
              <SPKDocument ref={printRef} project={project} company={company} spkData={spkData} pj={selectedPj} issuerSignature={isIssuer ? mySignature : null} />
            </div>
          </div>
        </div>
      </div>
    </Modal>
      <SignLinkDialog request={linkRequest} projectTitle={project.title} clientPhone={project.client?.phone} onClose={() => setLinkRequest(null)} />
    </>
  );
}

function TerminInvoicePanel({ rows, valid, step, onStart, onCancel, onConfirm }: { rows: { label: string; amount: number; note: string }[]; valid: boolean; step: "idle" | "confirm" | "saving" | "done"; onStart: () => void; onCancel: () => void; onConfirm: () => void }) {
  if (step === "done") {
    return (
      <p className="flex items-start gap-2 rounded-lg bg-emerald-50 px-3 py-2.5 text-sm text-emerald-700">
        <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> Invoice termin sudah dibuat. Terbitkan termin berikutnya dari Data Tagihan saat waktunya menagih.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
            <span>
              <span className="font-medium text-slate-800">{r.label}</span>
              <span className="block text-xs text-slate-500">{r.note}</span>
            </span>
            <span className="font-semibold tabular-nums text-slate-900">{rupiah(r.amount)}</span>
          </li>
        ))}
      </ul>
      {!valid && <p className="text-xs text-red-600">Isi biaya proyek, lalu pastikan DP + termin 2 di bawah 100%.</p>}
      {step === "idle" ? (
        <Button variant="secondary" icon={ReceiptText} onClick={onStart} disabled={!valid} className="w-full">
          Buat invoice termin
        </Button>
      ) : (
        <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          <p>Buat {rows.length} invoice untuk proyek ini? Invoice DP langsung terbit dengan jatuh tempo 7 hari.</p>
          <div className="mt-2.5 flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={onCancel} disabled={step === "saving"}>
              Batal
            </Button>
            <Button size="sm" icon={ReceiptText} onClick={onConfirm} loading={step === "saving"}>
              Ya, buat invoice
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
