import React, { forwardRef } from "react";
import DocumentShell, { DocLabel, InfoBox, SignatureColumn } from "./DocumentShell";
import type { DocProject } from "@/utils/signatures";
import { DEFAULT_COMPANY, type CompanyInfo } from "@/utils/company";

interface BASTProps {
  project: DocProject;
  /** Identitas perusahaan; untuk dokumen tanda tangan diambil dari isi yang dibekukan. */
  company?: CompanyInfo;
  clientSignature?: string | null;
  /** Tanda tangan pihak Jalcode (penerbit dokumen). */
  issuerSignature?: string | null;
  issuerSignedAt?: string | null;
  /** Keterangan TTD elektronik klien (nama yang diketik & waktunya) bila ditandatangani lewat link. */
  clientSignedBy?: string | null;
  clientSignedAt?: string | null;
  /** Tanggal dokumen yang dibekukan (ISO). Kosong = hari ini. */
  docDate?: string | null;
  bastData: {
    spkNumber: string;
    spkDate: string;
    warrantyMonths: number;
    assets: string[];
  };
}

const BLANK = "................................";

function Statement({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="flex break-inside-avoid gap-3">
      <span className="doc-mono mt-[3px] w-5 shrink-0 text-[9.5px] text-doc-blue">{n.toString().padStart(2, "0")}</span>
      <div className="flex-1 text-justify">
        <p className="font-semibold text-doc-navy">{title}</p>
        {children}
      </div>
    </div>
  );
}

const BASTDocument = forwardRef<HTMLDivElement, BASTProps>(({ project, company = DEFAULT_COMPANY, clientSignature, bastData, issuerSignature, issuerSignedAt, clientSignedBy, clientSignedAt, docDate }, ref) => {
  const todayDate = docDate ? new Date(docDate) : new Date();
  const hari = todayDate.toLocaleDateString("id-ID", { weekday: "long" });
  const tanggal = todayDate.toLocaleDateString("id-ID", { day: "numeric" });
  const bulan = todayDate.toLocaleDateString("id-ID", { month: "long" });
  const tahun = todayDate.getFullYear();
  const tanggalLengkap = `${tanggal} ${bulan} ${tahun}`;
  const docNumber = `BAST/JC/${tahun}/${project.id.toString().padStart(4, "0")}`;

  // Hitung tanggal akhir garansi
  const endDate = new Date(todayDate);
  endDate.setMonth(endDate.getMonth() + bastData.warrantyMonths);
  const tanggalAkhirGaransi = endDate.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });

  const client = project.client;
  const clientName = client?.name?.trim() || BLANK;
  const clientCompany = client?.company?.trim();

  return (
    <DocumentShell
      ref={ref}
      company={company}
      label="berita acara serah terima"
      title="Berita Acara Serah Terima"
      docNumber={docNumber}
      meta={[
        { label: "Nomor", value: docNumber },
        { label: "Tanggal", value: tanggalLengkap },
        { label: "Ref. SPK", value: bastData.spkNumber || "-" },
      ]}
    >
      <p className="mb-3 text-justify">
        Pada hari ini, <strong>{hari}</strong>, tanggal <strong>{tanggal}</strong> bulan <strong>{bulan}</strong> tahun <strong>{tahun}</strong>, bertempat di Makassar, kami yang bertanda tangan di bawah ini:
      </p>

      <div className="mb-5 grid grid-cols-2 gap-3">
        <InfoBox>
          <DocLabel className="mb-1 text-doc-blue">Pihak Kesatu · Pelaksana</DocLabel>
          <p className="font-semibold text-doc-navy">{company.director}</p>
          <p className="text-[11px] text-doc-muted">
            {company.directorTitle}, {company.legalName}
          </p>
          <p className="mt-1 text-[11.5px]">
            Bertindak untuk dan atas nama <strong>{company.legalName}</strong>, selanjutnya disebut sebagai <strong>PIHAK KESATU</strong>.
          </p>
        </InfoBox>
        <InfoBox>
          <DocLabel className="mb-1 text-doc-blue">Pihak Kedua · Klien</DocLabel>
          <p className="font-semibold text-doc-navy">{clientName}</p>
          <p className="text-[11px] text-doc-muted">{clientCompany ? `Representatif ${clientCompany}` : "Klien"}</p>
          <p className="mt-1 text-[11.5px]">
            Selanjutnya disebut sebagai <strong>PIHAK KEDUA</strong>.
          </p>
        </InfoBox>
      </div>

      <p className="mb-3 font-semibold text-doc-navy">Dengan ini menyatakan bahwa:</p>

      <div className="mb-6 space-y-3">
        <Statement n={1} title="Penyelesaian Pekerjaan">
          PIHAK KESATU telah menyelesaikan seluruh pekerjaan pengembangan sistem <strong>{project.title}</strong> sesuai dengan Surat Perjanjian Kerja (SPK) Nomor: {bastData.spkNumber} tertanggal {bastData.spkDate}.
        </Statement>
        <Statement n={2} title="Hasil Pengujian (UAT)">
          PIHAK KEDUA telah melakukan pemeriksaan, pengujian, dan menerima hasil pekerjaan tersebut dengan baik dan menyatakan bahwa fungsi-fungsi sistem telah berjalan sesuai kesepakatan.
        </Statement>
        <Statement n={3} title="Penyerahan Aset">
          <p>PIHAK KESATU telah menyerahkan aset digital kepada PIHAK KEDUA berupa:</p>
          <ul className="ml-5 mt-1 list-disc space-y-0.5 marker:text-doc-blue">
            {bastData.assets.map((asset, i) => (
              <li key={i}>{asset}</li>
            ))}
          </ul>
        </Statement>
        <Statement n={4} title="Masa Garansi & Pemeliharaan">
          Dengan ditandatanganinya berita acara ini, maka masa garansi resmi selama <strong>{bastData.warrantyMonths} bulan</strong> dimulai sejak hari ini hingga tanggal <strong>{tanggalAkhirGaransi}</strong>.
        </Statement>
        <Statement n={5} title="Pernyataan Selesai">
          Dengan ditandatanganinya dokumen ini, maka kewajiban PIHAK KESATU untuk pengerjaan proyek dinyatakan <strong>Selesai 100%</strong>. Perubahan di luar kesepakatan awal akan dianggap sebagai biaya baru.
        </Statement>
      </div>

      <div className="break-inside-avoid">
        <p className="mb-4 text-right">Makassar, {tanggalLengkap}</p>
        <div className="flex justify-between gap-8">
          <SignatureColumn
            heading="Pihak Kesatu"
            image={issuerSignature}
            alt={`Tanda Tangan ${company.director}`}
            signedBy={issuerSignedAt ? company.director : null}
            signedAt={issuerSignedAt}
            name={company.director}
            role={`${company.directorTitle}, ${company.legalName}`}
          />
          <SignatureColumn
            heading="Pihak Kedua"
            image={clientSignature}
            alt="Tanda Tangan Klien"
            signedBy={clientSignedBy}
            signedAt={clientSignedAt}
            name={clientName}
            role={clientCompany || "Pihak Klien"}
          />
        </div>
      </div>
    </DocumentShell>
  );
});

BASTDocument.displayName = "BASTDocument";
export default BASTDocument;
