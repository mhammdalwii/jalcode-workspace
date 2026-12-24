import { forwardRef, type ReactNode } from "react";
import Letterhead from "./Letterhead";
import SignatureMark from "./SignatureMark";
import { docFontVars } from "./docFonts";
import { cn } from "@/components/ui/kit";
import type { CompanyInfo } from "@/utils/company";
import { signedAtLabel } from "@/utils/signatures";

export const formatRupiah = (num: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(num || 0);

/** Teks aman untuk dipakai sebagai string CSS `content` (kutip, backslash, dan `<` di-escape). */
const cssString = (text: string) => JSON.stringify(text).replace(/</g, "\\3C ");

interface DocumentShellProps {
  company: CompanyInfo;
  /** Label kecil bergaya komentar kode di atas judul, mis. "surat perjanjian kerja". */
  label: string;
  title: string;
  docNumber: string;
  /** Baris info di kanan judul (Nomor, Tanggal, dst.). */
  meta: { label: string; value: ReactNode; tone?: "danger" }[];
  /** Elemen tambahan di bawah judul, mis. cap LUNAS atau label termin. */
  badge?: ReactNode;
  children: ReactNode;
}

/**
 * Kerangka A4 bersama untuk semua dokumen cetak (Invoice, Quotation, SPK, BAST):
 * kop surat, blok judul, isi, dan footer nama PT + nomor dokumen + nomor halaman di setiap halaman cetak.
 */
const DocumentShell = forwardRef<HTMLDivElement, DocumentShellProps>(({ company, label, title, docNumber, meta, badge, children }, ref) => {
  const footerLeft = cssString(`${company.legalName}  ·  ${docNumber}`);
  return (
    <div ref={ref} className={cn("jc-doc relative mx-auto box-border flex min-h-[297mm] w-[210mm] flex-col bg-white px-[18mm] py-[16mm] text-[12px] leading-relaxed print:min-h-0 print:p-0", docFontVars)}>
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 16mm 18mm 20mm;
            @bottom-left { content: ${footerLeft}; font-family: ui-monospace, monospace; font-size: 7.5pt; color: #5b6b82; }
            @bottom-right { content: "Halaman " counter(page) " dari " counter(pages); font-family: ui-monospace, monospace; font-size: 7.5pt; color: #5b6b82; }
          }
        }
      `}</style>

      <Letterhead company={company} />

      <div className="mb-5 mt-6 flex items-end justify-between gap-6">
        <div className="min-w-0">
          <p className="doc-mono text-[10px] lowercase text-doc-blue">{"// "}{label}</p>
          <h1 className="doc-display mt-1 text-[21px] uppercase leading-tight text-doc-navy">{title}</h1>
          {badge && <div className="mt-2 flex flex-wrap items-center gap-2">{badge}</div>}
        </div>
        <dl className="shrink-0 space-y-1 text-right">
          {meta.map((m) => (
            <div key={m.label} className="flex items-baseline justify-end gap-3">
              <dt className="doc-mono text-[8.5px] uppercase tracking-[0.12em] text-doc-muted">{m.label}</dt>
              <dd className={cn("text-[11.5px] font-semibold", m.tone === "danger" ? "text-red-600" : "text-doc-navy")}>{m.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="flex-1">{children}</div>

      {/* Footer pratinjau layar; saat dicetak footer diganti kotak margin @page yang berulang di tiap halaman */}
      <footer className="doc-mono mt-10 flex justify-between border-t border-doc-line pt-2.5 text-[8.5px] text-doc-muted print:hidden">
        <span>
          {company.legalName}  ·  {docNumber}
        </span>
        <span>{company.website}</span>
      </footer>
    </div>
  );
});
DocumentShell.displayName = "DocumentShell";
export default DocumentShell;

/** Judul bagian bernomor, mis. "01  Rincian Pekerjaan". */
export function DocSection({ number, title, children, className }: { number?: string; title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("mb-5", className)}>
      <h2 className="mb-2.5 flex items-baseline gap-2.5 border-b border-doc-line pb-1.5 text-[12.5px] font-semibold text-doc-navy">
        {number && <span className="doc-mono text-[10px] text-doc-blue">{number}</span>}
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Kotak info berlatar abu muda (brand: latar sekunder). */
export function InfoBox({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-md bg-doc-mist px-4 py-3", className)}>{children}</div>;
}

/** Label kecil monospace untuk keterangan (mis. "KEPADA YTH."). */
export function DocLabel({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("doc-mono text-[8.5px] uppercase tracking-[0.14em] text-doc-muted", className)}>{children}</p>;
}

interface SignatureColumnProps {
  heading: string;
  name: string;
  role: string;
  image?: string | null;
  alt: string;
  signedBy?: string | null;
  signedAt?: string | null;
}

/** Satu kolom tanda tangan: judul pihak, gambar TTD (bila ada), garis, nama & jabatan. */
export function SignatureColumn({ heading, name, role, image, alt, signedBy, signedAt }: SignatureColumnProps) {
  return (
    <div className="flex-1 text-center">
      <DocLabel>{heading}</DocLabel>
      <div className="mt-2">
        <SignatureMark image={image} alt={alt} />
      </div>
      <div className="mx-auto mt-1 w-52 border-t border-doc-navy pt-1.5">
        <p className="font-semibold leading-snug text-doc-navy">{name}</p>
        <p className="text-[10px] leading-snug text-doc-muted">{role}</p>
      </div>
      {image && (signedBy || signedAt) && (
        <p className="mt-1.5 text-[8px] leading-tight text-doc-muted">
          Ditandatangani elektronik{signedBy ? ` oleh ${signedBy}` : ""}
          {signedAt ? ` · ${signedAtLabel(signedAt)}` : ""}
        </p>
      )}
    </div>
  );
}
