import React, { forwardRef } from "react";
import { Project } from "@/types";
import DocumentShell, { DocLabel, DocSection, InfoBox, SignatureColumn, formatRupiah } from "./DocumentShell";
import { DEFAULT_COMPANY, type CompanyInfo } from "@/utils/company";

interface QuotationItem {
  description: string;
  features: string;
  duration: string;
  cost: number;
}

interface QuotationProps {
  project: Project;
  items: QuotationItem[];
  scope: {
    service: string;
    description: string;
    tech: string;
    maintenance: number;
    includesDomainHosting?: boolean; // default true, matikan untuk proyek mobile/IoT/UI-UX
  };
  /** Identitas perusahaan (kop, rekening, penanda tangan) dari Profil Agensi. */
  company?: CompanyInfo;
  /** Tanda tangan penerbit (Founder) yang tersimpan. */
  issuerSignature?: string | null;
  /** Nomor & tanggal dari penawaran yang tersimpan; kosong = pratinjau penawaran baru. */
  number?: string;
  issueDate?: string; // YYYY-MM-DD
}

const QuotationDocument = forwardRef<HTMLDivElement, QuotationProps>(({ project, items, scope, company = DEFAULT_COMPANY, issuerSignature, number, issueDate }, ref) => {
  const totalInvestasi = items.reduce((acc, curr) => acc + curr.cost, 0);
  const totalWaktu = items.reduce((acc, curr) => acc + (Number(curr.duration) || 0), 0);

  const parsedIssue = issueDate ? new Date(`${issueDate.slice(0, 10)}T00:00:00`) : null;
  const todayDate = parsedIssue && !Number.isNaN(parsedIssue.getTime()) ? parsedIssue : new Date();
  const tanggal = todayDate.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  const docNumber = number || `PH/JC/${todayDate.getFullYear()}/DRAF`;
  const validUntil = new Date(todayDate);
  validUntil.setDate(validUntil.getDate() + 14);

  const includesDomainHosting = scope.includesDomainHosting ?? true;
  const clientName = project.client?.name?.trim();
  const clientCompany = project.client?.company?.trim();

  return (
    <DocumentShell
      ref={ref}
      company={company}
      label="penawaran harga"
      title="Quotation"
      docNumber={docNumber}
      meta={[
        { label: "Nomor", value: docNumber },
        { label: "Tanggal", value: tanggal },
        { label: "Berlaku s.d.", value: validUntil.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) },
      ]}
    >
      <div className="mb-5">
        <DocLabel className="mb-1">Kepada Yth.</DocLabel>
        <p className="text-[13px] font-semibold leading-snug text-doc-navy">{clientName || "................................"}</p>
        {clientCompany && clientCompany !== clientName && <p className="text-doc-muted">{clientCompany}</p>}
        {project.client?.address?.trim() && <p className="text-doc-muted">{project.client.address}</p>}
        <p className="mt-2.5">
          <span className="font-semibold">Perihal:</span> Penawaran Pengembangan {project.title}
        </p>
      </div>

      <p className="mb-5 text-justify">
        Menindaklanjuti diskusi kita sebelumnya, {company.legalName} siap membantu mendigitalisasi dan meningkatkan efisiensi operasional <strong>{clientCompany || "perusahaan Anda"}</strong>. Berikut adalah rincian penawaran
        pengembangan sistem yang telah disesuaikan dengan kebutuhan Anda:
      </p>

      <DocSection number="01" title="Rincian Pekerjaan & Investasi">
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="border-b-[1.5px] border-doc-blue bg-doc-mist text-left text-doc-navy">
              <th className="w-32 px-2.5 py-2 font-semibold">Pekerjaan</th>
              <th className="px-2.5 py-2 font-semibold">Spesifikasi Fitur</th>
              <th className="w-16 px-2.5 py-2 text-center font-semibold">Waktu</th>
              <th className="w-28 px-2.5 py-2 text-right font-semibold">Biaya (IDR)</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, idx) => (
              <tr key={idx} className="break-inside-avoid border-b border-doc-line align-top">
                <td className="px-2.5 py-2 font-semibold text-doc-navy">{item.description}</td>
                <td className="whitespace-pre-line px-2.5 py-2 text-justify leading-relaxed">{item.features || "-"}</td>
                <td className="whitespace-nowrap px-2.5 py-2 text-center">{item.duration} Hari</td>
                <td className="whitespace-nowrap px-2.5 py-2 text-right font-semibold">{formatRupiah(item.cost)}</td>
              </tr>
            ))}
            <tr className="break-inside-avoid border-t-2 border-doc-navy text-doc-navy">
              <td colSpan={2} className="doc-mono px-2.5 py-2.5 text-right text-[9.5px] uppercase tracking-[0.14em] text-doc-muted">
                Total Estimasi
              </td>
              <td className="whitespace-nowrap px-2.5 py-2.5 text-center font-semibold">{totalWaktu} Hari</td>
              <td className="doc-display whitespace-nowrap px-2.5 py-2.5 text-right text-[12.5px] text-doc-navy">{formatRupiah(totalInvestasi)}</td>
            </tr>
          </tbody>
        </table>
        {includesDomainHosting && <p className="mt-2 text-[10.5px] italic text-doc-muted">* Biaya di atas sudah termasuk biaya sewa domain & server untuk tahun pertama</p>}
      </DocSection>

      <DocSection number="02" title="Fasilitas Tambahan (Termasuk Biaya)" className="break-inside-avoid">
        <ul className="ml-5 list-disc space-y-1 marker:text-doc-muted">
          <li>
            Penyerahan <strong>Source Code</strong> penuh setelah pelunasan.
          </li>
          <li>
            Garansi pemeliharaan (maintenance) dan perbaikan bug selama <strong>{scope.maintenance} bulan</strong>.
          </li>
          <li>Panduan penggunaan sistem (User Manual).</li>
        </ul>
      </DocSection>

      <DocSection number="03" title="Ketentuan Pembayaran" className="break-inside-avoid">
        <ul className="ml-5 list-disc space-y-1 marker:text-doc-muted">
          <li>
            <strong>Termin I (DP 40%):</strong> Untuk memulai pekerjaan desain (Setelah SPK ditandatangani).
          </li>
          <li>
            <strong>Termin II (40%):</strong> Dibayarkan saat sistem selesai 80% dan siap diuji coba (UAT/Demo).
          </li>
          <li>
            <strong>Termin III (20%):</strong> Pelunasan sebelum sistem diluncurkan (Go-Live).
          </li>
        </ul>
        <InfoBox className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
          <DocLabel>Rekening pembayaran</DocLabel>
          <p className="font-semibold text-doc-navy">
            {company.bankName} · <span className="doc-mono">{company.bankAccountNumber}</span> · a/n {company.bankAccountName}
          </p>
        </InfoBox>
      </DocSection>

      <div className="break-inside-avoid">
        <p className="mb-3 text-justify">
          Penawaran ini berlaku selama <strong>14 hari</strong>. Jika rincian di atas sudah sesuai, kita dapat melangkah ke tahap penandatanganan Surat Perjanjian Kerja (SPK). Terima kasih atas kepercayaan Anda kepada {company.legalName}.
        </p>
        <div className="flex justify-end">
          <div className="w-1/2">
            <SignatureColumn heading="Hormat kami" image={issuerSignature} alt={`Tanda Tangan ${company.director}`} name={company.director} role={`${company.directorTitle}, ${company.legalName}`} />
          </div>
        </div>
      </div>
    </DocumentShell>
  );
});

QuotationDocument.displayName = "QuotationDocument";
export default QuotationDocument;
