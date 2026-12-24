/* eslint-disable @next/next/no-img-element -- logo dokumen cetak harus <img> biasa agar ikut tercetak */
import type { CompanyInfo } from "@/utils/company";

/** Kop surat: logo horizontal resmi (dengan tagline) langsung di atas latar, identitas PT di kanan, garis biru beraksen kuning. */
export default function Letterhead({ company }: { company: CompanyInfo }) {
  const contacts = [company.phone && `WA ${company.phone}`, company.website, company.instagram].filter(Boolean).join("  ·  ");
  const legal = [company.nib && `NIB ${company.nib}`, company.npwp && `NPWP ${company.npwp}`].filter(Boolean).join("  ·  ");

  return (
    <header>
      <div className="flex items-start justify-between gap-8 pb-4">
        <img src="/logo/jalcode-horizontal-warna.svg" alt={company.legalName} className="h-[15mm] w-auto shrink-0" />
        <div className="text-right text-[9.5px] leading-[1.6] text-doc-muted">
          <p className="text-[11.5px] font-semibold leading-snug text-doc-navy">{company.legalName}</p>
          {company.address && <p>{company.address}</p>}
          {contacts && <p>{contacts}</p>}
          {company.email && <p>{company.email}</p>}
          {legal && <p className="doc-mono mt-0.5 text-[8.5px] tracking-wide">{legal}</p>}
          {company.ahu && <p className="doc-mono text-[8.5px] tracking-wide">SK Kemenkumham {company.ahu}</p>}
        </div>
      </div>
      <div className="flex h-[3px]" aria-hidden>
        <div className="flex-1 bg-doc-blue" />
        <div className="w-[16%] bg-doc-yellow" />
      </div>
    </header>
  );
}
