import { forwardRef, type ReactNode } from "react";
import DocumentShell, { DocLabel, InfoBox, SignatureColumn, formatRupiah } from "./DocumentShell";
import { DEFAULT_COMPANY, type CompanyInfo } from "@/utils/company";
import type { KuitansiData } from "@/utils/finance";
import { terbilangRupiah } from "@/utils/terbilang";

interface KuitansiProps {
  data: KuitansiData;
  company?: CompanyInfo;
  /** Tanda tangan tersimpan penerima (Founder); kosong = slot tanda tangan dibiarkan kosong. */
  issuerSignature?: string | null;
}

const longDate = (ymd: string) => {
  const d = new Date(`${ymd}T00:00:00`);
  return Number.isNaN(d.getTime()) ? ymd : d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
};

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[9.5rem_1fr] gap-4 border-b border-doc-line py-2.5 last:border-b-0">
      <DocLabel className="pt-[3px]">{label}</DocLabel>
      <div className="text-doc-navy">{children}</div>
    </div>
  );
}

/** Kuitansi (bukti penerimaan pembayaran) untuk satu pembayaran klien yang tercatat di Kas & Laba. */
const KuitansiDocument = forwardRef<HTMLDivElement, KuitansiProps>(({ data, company = DEFAULT_COMPANY, issuerSignature }, ref) => {
  const tanggal = longDate(data.date);
  const payer = data.client.company?.trim() || data.client.name?.trim() || data.project.title;
  const payerContact = data.client.company?.trim() && data.client.name?.trim() && data.client.name.trim() !== payer ? data.client.name.trim() : "";
  const termin = data.invoice.termin_no && data.invoice.termin_total ? `Termin ${data.invoice.termin_no} dari ${data.invoice.termin_total}${data.invoice.termin_label ? ` (${data.invoice.termin_label})` : ""}` : "";
  const method = data.account.type === "cash" ? "Tunai" : data.account.name ? `Transfer ke rekening ${data.account.name}` : "Transfer";
  const paidOff = data.remaining_after <= 0;

  return (
    <DocumentShell
      ref={ref}
      company={company}
      label="bukti pembayaran"
      title="Kuitansi"
      docNumber={data.number}
      meta={[
        { label: "Nomor", value: data.number },
        { label: "Tanggal", value: tanggal },
        { label: "Ref. Invoice", value: data.invoice.number },
      ]}
      badge={paidOff ? <span className="doc-mono rounded border-2 border-emerald-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-700">Lunas</span> : undefined}
    >
      <div className="mb-6">
        <Row label="Telah terima dari">
          <p className="font-semibold">{payer}</p>
          {payerContact && <p className="text-doc-muted">u.p. {payerContact}</p>}
          {data.client.address?.trim() && <p className="text-doc-muted">{data.client.address}</p>}
        </Row>
        <Row label="Uang sejumlah">
          <p className="font-semibold italic">{terbilangRupiah(data.amount)}</p>
        </Row>
        <Row label="Untuk pembayaran">
          <p>
            {termin ? `${termin} ` : "Pembayaran "}
            invoice <span className="font-semibold">{data.invoice.number}</span> untuk proyek <span className="font-semibold">{data.project.title}</span>
          </p>
          {data.description?.trim() && <p className="text-doc-muted">{data.description.trim()}</p>}
        </Row>
        <Row label="Cara pembayaran">{method}</Row>
      </div>

      <div className="flex items-start justify-between gap-8 break-inside-avoid">
        <div className="w-[56%] space-y-3">
          <div className="border-y-2 border-doc-navy px-1 py-3">
            <DocLabel>Jumlah diterima</DocLabel>
            <p className="doc-display mt-1 text-[22px] leading-none text-doc-navy">{formatRupiah(data.amount)}</p>
          </div>
          <InfoBox>
            <DocLabel className="mb-1.5">Ringkasan invoice {data.invoice.number}</DocLabel>
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5">
              <dt className="text-doc-muted">Nilai invoice</dt>
              <dd className="text-right">{formatRupiah(data.invoice.amount)}</dd>
              <dt className="text-doc-muted">Dibayar s.d. kuitansi ini</dt>
              <dd className="text-right">{formatRupiah(data.paid_to_date)}</dd>
              <dt className="font-semibold text-doc-navy">Sisa tagihan</dt>
              <dd className="text-right font-semibold text-doc-navy">{paidOff ? "Lunas" : formatRupiah(data.remaining_after)}</dd>
            </dl>
          </InfoBox>
          <p className="text-[10px] text-doc-muted">Kuitansi ini merupakan bukti sah penerimaan pembayaran oleh {company.legalName}.</p>
        </div>
        <div className="w-[38%]">
          <p className="mb-3 text-center">Makassar, {tanggal}</p>
          <SignatureColumn heading="Penerima" image={issuerSignature} alt={`Tanda Tangan ${company.director}`} name={company.director} role={`${company.directorTitle}, ${company.legalName}`} />
        </div>
      </div>
    </DocumentShell>
  );
});

KuitansiDocument.displayName = "KuitansiDocument";
export default KuitansiDocument;
