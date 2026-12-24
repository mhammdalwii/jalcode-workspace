import React, { forwardRef } from "react";
import DocumentShell, { DocLabel, InfoBox, SignatureColumn, formatRupiah } from "./DocumentShell";
import type { DocPerson, DocProject } from "@/utils/signatures";
import { DEFAULT_COMPANY, type CompanyInfo } from "@/utils/company";

interface SPKProps {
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
  spkData: {
    duration: string;
    cost: number;
    dpPercent: number;
    t2Percent: number;
    revisions: number;
    revisionScope?: "per_milestone" | "total_project"; // default "per_milestone"
    maintenance: number;
    latePaymentPenaltyPercent?: number; // potongan keterlambatan, default 0.5
    lateDeliveryGraceDays?: number; // toleransi keterlambatan pengerjaan, default 7
    jurisdiction?: string; // kota pengadilan, default "Makassar"
  };
  pj: DocPerson | null;
}

const BLANK = "................................";

function Pasal({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="break-inside-avoid">
      <h3 className="mb-1 flex items-baseline gap-2 text-[12px] font-semibold text-doc-navy">
        <span className="doc-mono text-[9.5px] uppercase tracking-wider text-doc-blue">Pasal {n}</span>
        {title}
      </h3>
      <div className="text-justify">{children}</div>
    </div>
  );
}

const SPKDocument = forwardRef<HTMLDivElement, SPKProps>(({ project, company = DEFAULT_COMPANY, clientSignature, spkData, pj, issuerSignature, issuerSignedAt, clientSignedBy, clientSignedAt, docDate }, ref) => {
  const todayDate = docDate ? new Date(docDate) : new Date();
  const hari = todayDate.toLocaleDateString("id-ID", { weekday: "long" });
  const tanggal = todayDate.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  const docNumber = `SPK/JC/${todayDate.getFullYear()}/${project.id.toString().padStart(4, "0")}`;

  // Pihak kedua: penanggung jawab yang dipilih, atau direktur sebagai wakil perusahaan
  const pihakKeduaName = pj ? pj.name : company.director;
  const pihakKeduaRole = pj ? pj.role : company.directorTitle;

  // Nilai default supaya SPK lama yang belum mengisi field baru tetap tampil wajar
  const revisionScope = spkData.revisionScope ?? "per_milestone";
  const latePenalty = spkData.latePaymentPenaltyPercent ?? 0.5;
  const graceDays = spkData.lateDeliveryGraceDays ?? 7;
  const jurisdiction = spkData.jurisdiction ?? "Makassar";

  const client = project.client;
  const clientName = client?.name?.trim() || BLANK;
  const clientCompany = client?.company?.trim();

  return (
    <DocumentShell
      ref={ref}
      company={company}
      label="surat perjanjian kerja"
      title="Surat Perjanjian Kerja"
      docNumber={docNumber}
      meta={[
        { label: "Nomor", value: docNumber },
        { label: "Tanggal", value: tanggal },
      ]}
    >
      <p className="mb-3 text-justify">
        Pada hari ini, <strong>{hari}</strong>, tanggal <strong>{tanggal}</strong>, kami yang bertanda tangan di bawah ini:
      </p>

      <div className="mb-4 grid grid-cols-2 gap-3">
        <InfoBox>
          <DocLabel className="mb-1 text-doc-blue">Pihak Pertama</DocLabel>
          <p className="text-justify text-[11.5px]">
            <strong>{clientName}</strong>, bertindak {clientCompany ? (
              <>
                untuk dan atas nama <strong>{clientCompany}</strong>
              </>
            ) : (
              "untuk dan atas nama diri sendiri"
            )}
            , beralamat di {client?.address?.trim() || BLANK}, selanjutnya disebut sebagai <strong>PIHAK PERTAMA</strong>.
          </p>
        </InfoBox>
        <InfoBox>
          <DocLabel className="mb-1 text-doc-blue">Pihak Kedua</DocLabel>
          <p className="text-justify text-[11.5px]">
            <strong>{pihakKeduaName}</strong>, selaku {pihakKeduaRole}, bertindak untuk dan atas nama <strong>{company.legalName}</strong>, berkedudukan di {company.address}, selanjutnya disebut sebagai{" "}
            <strong>PIHAK KEDUA</strong>.
          </p>
        </InfoBox>
      </div>

      <p className="mb-4 text-justify">Kedua belah pihak sepakat untuk melakukan kerjasama pengembangan sistem dengan ketentuan sebagai berikut:</p>

      <div className="mb-6 space-y-3">
        <Pasal n={1} title="Lingkup Kerja">
          PIHAK KEDUA akan melaksanakan pekerjaan <strong>{project.title}</strong> sesuai dengan spesifikasi di lampiran teknis (Quotation).
        </Pasal>
        <Pasal n={2} title="Waktu">
          Pekerjaan dilaksanakan selama <strong>{spkData.duration} hari kerja</strong> sejak Down Payment (DP) diterima.
        </Pasal>
        <Pasal n={3} title="Biaya">
          Total nilai proyek sebesar <strong>{formatRupiah(spkData.cost)}</strong>.
        </Pasal>
        <Pasal n={4} title="Pembayaran">
          <ul className="ml-5 list-disc space-y-0.5 marker:text-doc-blue">
            <li>
              DP (Termin 1) sebesar <strong>{spkData.dpPercent}%</strong> dibayar di awal.
            </li>
            <li>
              Termin 2 sebesar <strong>{spkData.t2Percent}%</strong> dibayar saat progres mencapai 80%.
            </li>
            <li>Pelunasan (Termin 3) dibayar sebelum sistem rilis (Go-Live).</li>
          </ul>
        </Pasal>
        <Pasal n={5} title="Revisi & Maintenance">
          PIHAK KEDUA memberikan <strong>{spkData.revisions}x</strong> revisi minor <strong>{revisionScope === "per_milestone" ? "untuk setiap tahap/milestone pekerjaan" : "untuk keseluruhan proyek"}</strong>, dan garansi pemeliharaan
          (maintenance) selama <strong>{spkData.maintenance} bulan</strong>. Revisi di luar jatah tersebut, atau perubahan yang mengubah lingkup kerja sebagaimana dimaksud pada Pasal 1, akan dihitung sebagai pekerjaan tambahan dan dikenakan
          biaya sesuai kesepakatan baru antara kedua belah pihak.
        </Pasal>
        <Pasal n={6} title="Kepemilikan Aset">
          Kode sumber (source code), desain, dan aset digital lain yang dihasilkan dari pekerjaan ini sepenuhnya menjadi hak milik PIHAK PERTAMA setelah PIHAK PERTAMA menyelesaikan pelunasan (Termin 3) secara penuh. Sebelum pelunasan
          diterima, hak kepemilikan dan hak pakai penuh tetap berada pada PIHAK KEDUA.
        </Pasal>
        <Pasal n={7} title="Keterlambatan">
          <ul className="ml-5 list-disc space-y-0.5 marker:text-doc-blue">
            <li>
              Apabila PIHAK PERTAMA terlambat membayar termin yang telah jatuh tempo, PIHAK KEDUA berhak menghentikan sementara pengerjaan sampai pembayaran diterima, tanpa mengubah total waktu pengerjaan yang telah disepakati pada
              Pasal 2.
            </li>
            <li>
              Apabila PIHAK KEDUA terlambat menyelesaikan pekerjaan melebihi <strong>{graceDays} hari kerja</strong> dari waktu yang disepakati tanpa alasan yang dapat diterima (force majeure atau keterlambatan input dari PIHAK
              PERTAMA), PIHAK KEDUA memberikan potongan sebesar <strong>{latePenalty}%</strong> dari nilai termin yang sedang berjalan untuk setiap 7 hari keterlambatan, dengan potongan maksimal 20% dari nilai termin tersebut.
            </li>
          </ul>
        </Pasal>
        <Pasal n={8} title="Kerahasiaan">
          Kedua belah pihak sepakat untuk menjaga kerahasiaan data, dokumen, dan informasi bisnis yang diperoleh selama proses kerjasama ini, dan tidak akan mengungkapkannya kepada pihak ketiga tanpa persetujuan tertulis dari pihak
          yang bersangkutan, kecuali diwajibkan oleh peraturan perundang-undangan yang berlaku.
        </Pasal>
        <Pasal n={9} title="Force Majeure">
          Kedua belah pihak dibebaskan dari tanggung jawab atas keterlambatan atau kegagalan pelaksanaan kewajiban dalam perjanjian ini apabila disebabkan oleh keadaan di luar kendali wajar kedua belah pihak, termasuk namun tidak
          terbatas pada bencana alam, gangguan infrastruktur nasional, atau kebijakan pemerintah.
        </Pasal>
        <Pasal n={10} title="Penyelesaian Perselisihan">
          Segala perselisihan yang timbul dari perjanjian ini akan diselesaikan terlebih dahulu secara musyawarah untuk mufakat. Apabila tidak tercapai kesepakatan, kedua belah pihak sepakat menyelesaikannya melalui Pengadilan Negeri{" "}
          <strong>{jurisdiction}</strong>.
        </Pasal>
      </div>

      <div className="break-inside-avoid">
        <p className="mb-4 text-right">Makassar, {tanggal}</p>
        <div className="flex justify-between gap-8">
          <SignatureColumn
            heading="Pihak Pertama"
            image={clientSignature}
            alt="Tanda Tangan Klien"
            signedBy={clientSignedBy}
            signedAt={clientSignedAt}
            name={clientName}
            role={clientCompany || "Klien"}
          />
          <SignatureColumn
            heading="Pihak Kedua"
            image={issuerSignature}
            alt={`Tanda Tangan ${pihakKeduaName}`}
            signedBy={issuerSignedAt ? pihakKeduaName : null}
            signedAt={issuerSignedAt}
            name={pihakKeduaName}
            role={`${pihakKeduaRole}, ${company.legalName}`}
          />
        </div>
      </div>
    </DocumentShell>
  );
});

SPKDocument.displayName = "SPKDocument";
export default SPKDocument;
