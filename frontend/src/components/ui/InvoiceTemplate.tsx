import { forwardRef } from "react";
import { Client, Invoice } from "@/types";
import DocumentShell, { DocLabel, InfoBox, SignatureColumn, formatRupiah } from "../pdf/DocumentShell";
import { companyFromAgency, type AgencyProfileData } from "@/utils/company";

interface Props {
  invoice: Invoice | null;
  /** Data klien dari proyek invoice (nama, perusahaan, alamat). */
  client?: Pick<Client, "name" | "company" | "address"> | null;
  /** Tanda tangan tersimpan penerbit (Founder); kosong = slot tanda tangan dibiarkan kosong. */
  issuerSignature?: string | null;
  /** Profil agensi (identitas PT, rekening, penanda tangan); kosong = data bawaan. */
  agency?: AgencyProfileData | null;
  termin?: {
    current: number;
    total: number;
    label?: string;
  };
}

const formatDate = (dateString?: string) => {
  const d = dateString ? new Date(dateString) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) : "-";
};

const InvoiceTemplate = forwardRef<HTMLDivElement, Props>(({ invoice, agency, termin: terminProp, client, issuerSignature }, ref) => {
  const company = companyFromAgency(agency);
  // Label termin: dari prop, atau dari invoice termin yang dibuat dari SPK
  const termin = terminProp ?? (invoice?.termin_no && invoice.termin_total ? { current: invoice.termin_no, total: invoice.termin_total, label: invoice.termin_label } : undefined);
  const isDraft = invoice?.status?.toLowerCase() === "draft";

  const paid = invoice?.paid_amount ?? 0;
  const remaining = invoice?.remaining_amount ?? invoice?.amount ?? 0;
  const isPaidOff = !!invoice && (invoice.status?.toLowerCase() === "paid" || (paid > 0 && remaining === 0));
  // Penerima: nama kontak klien, perusahaannya (bila berbeda), dan alamat bila ada
  const recipientName = client?.name?.trim() || invoice?.client_name || "Klien Internal";
  const recipientCompany = client?.company?.trim() && client.company.trim() !== recipientName ? client.company.trim() : "";
  const items = invoice?.items?.length ? invoice.items : invoice ? [{ description: invoice.service_type, quantity: 1, price: invoice.amount, total: invoice.amount }] : [];

  return (
    <div className="light-scope absolute top-0 -left-750 -z-50 bg-white">
      {invoice ? (
        <DocumentShell
          ref={ref}
          company={company}
          label="tagihan"
          title="Invoice"
          docNumber={invoice.invoice_number}
          meta={[
            { label: "Nomor", value: invoice.invoice_number },
            { label: "Tanggal terbit", value: formatDate(invoice.issue_date) },
            { label: "Jatuh tempo", value: formatDate(invoice.due_date) },
          ]}
          badge={
            <>
              {isDraft && <span className="doc-mono rounded border-2 border-doc-muted px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-doc-muted">Draf</span>}
              {isPaidOff && <span className="doc-mono rounded border-2 border-emerald-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-700">Lunas</span>}
              {termin && (
                <span className="doc-mono rounded bg-doc-mist px-2 py-0.5 text-[9.5px] uppercase tracking-wider text-doc-navy">
                  Termin {termin.current} dari {termin.total}
                  {termin.label ? ` — ${termin.label}` : ""}
                </span>
              )}
            </>
          }
        >
          {/* PENERIMA & PROYEK */}
          <div className="mb-6 grid grid-cols-2 gap-6">
            <div>
              <DocLabel className="mb-1">Ditagihkan kepada</DocLabel>
              <p className="text-[13px] font-semibold leading-snug text-doc-navy">{recipientName}</p>
              {recipientCompany && <p className="text-doc-muted">{recipientCompany}</p>}
              {client?.address?.trim() && <p className="text-doc-muted">{client.address}</p>}
            </div>
            {invoice.project_title && (
              <div className="text-right">
                <DocLabel className="mb-1">Proyek</DocLabel>
                <p className="font-semibold leading-snug text-doc-navy">{invoice.project_title}</p>
                {invoice.service_type && <p className="text-doc-muted">{invoice.service_type}</p>}
              </div>
            )}
          </div>

          {/* RINCIAN TAGIHAN */}
          <table className="w-full border-collapse text-[11.5px]">
            <thead>
              <tr className="border-b-[1.5px] border-doc-blue bg-doc-mist text-left text-doc-navy">
                <th className="px-3 py-2 font-semibold">Deskripsi Pekerjaan</th>
                <th className="w-16 px-3 py-2 text-center font-semibold">Qty</th>
                <th className="w-32 px-3 py-2 text-right font-semibold">Harga Satuan</th>
                <th className="w-32 px-3 py-2 text-right font-semibold">Total</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr key={idx} className="break-inside-avoid border-b border-doc-line align-top">
                  <td className="px-3 py-2 font-medium text-doc-navy">{item.description}</td>
                  <td className="px-3 py-2 text-center">{item.quantity}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">{formatRupiah(item.price)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-semibold">{formatRupiah(item.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* RINGKASAN */}
          <div className="mb-7 flex justify-end break-inside-avoid">
            <div className="w-[62%]">
              <div className="flex items-center justify-between border-t-2 border-doc-navy px-3 py-2.5 text-doc-navy">
                <span className="doc-mono text-[9.5px] uppercase tracking-[0.14em] text-doc-muted">Total tagihan</span>
                <span className="doc-display text-[15px] text-doc-navy">{formatRupiah(invoice.amount)}</span>
              </div>
              {paid > 0 && (
                <>
                  <div className="flex justify-between border-b border-doc-line px-3 py-2">
                    <span className="text-doc-muted">Sudah dibayar</span>
                    <span className="font-medium">{formatRupiah(paid)}</span>
                  </div>
                  <div className="flex justify-between border-b border-doc-line px-3 py-2 font-semibold text-doc-navy">
                    <span>Sisa yang harus dibayar</span>
                    <span>{formatRupiah(remaining)}</span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* PEMBAYARAN & TTD */}
          <div className="flex items-start justify-between gap-8 break-inside-avoid">
            <div className="w-[58%] space-y-3">
              <InfoBox>
                <DocLabel className="mb-1.5">Instruksi pembayaran</DocLabel>
                <p className="mb-2">Mohon melakukan transfer ke rekening resmi kami:</p>
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
                  <dt className="text-doc-muted">Bank</dt>
                  <dd className="font-semibold text-doc-navy">{company.bankName}</dd>
                  <dt className="text-doc-muted">No. Rekening</dt>
                  <dd className="doc-mono text-[12px] text-doc-navy">{company.bankAccountNumber}</dd>
                  <dt className="text-doc-muted">Atas Nama</dt>
                  <dd className="font-semibold text-doc-navy">{company.bankAccountName}</dd>
                </dl>
              </InfoBox>
              <div className="text-[10.5px] text-doc-muted">
                <DocLabel className="mb-1">Catatan</DocLabel>
                <ul className="list-disc space-y-0.5 pl-4 marker:text-doc-muted">
                  {invoice.notes?.trim() && <li className="whitespace-pre-line">{invoice.notes.trim()}</li>}
                  <li>Mohon kirimkan bukti transfer ke WhatsApp {company.phone}{company.email ? ` atau email ${company.email}` : ""}.</li>
                  <li>Tagihan ini merupakan dokumen resmi {company.legalName}.</li>
                </ul>
              </div>
            </div>
            <div className="w-[38%] pt-2">
              <SignatureColumn heading="Hormat kami" image={issuerSignature} alt={`Tanda Tangan ${company.director}`} name={company.director} role={`${company.directorTitle}, ${company.legalName}`} />
            </div>
          </div>
        </DocumentShell>
      ) : (
        <div ref={ref} />
      )}
    </div>
  );
});

InvoiceTemplate.displayName = "InvoiceTemplate";
export default InvoiceTemplate;
