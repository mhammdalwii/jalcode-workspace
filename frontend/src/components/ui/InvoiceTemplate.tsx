import { forwardRef } from "react";
import { Client, Invoice } from "@/types";
import Letterhead from "../pdf/Letterhead";
import SignatureMark from "../pdf/SignatureMark";

interface Props {
  invoice: Invoice | null;
  /** Data klien dari proyek invoice (nama, perusahaan, alamat). */
  client?: Pick<Client, "name" | "company" | "address"> | null;
  /** Tanda tangan tersimpan penerbit (Founder); kosong = slot tanda tangan dibiarkan kosong. */
  issuerSignature?: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  agency: any;
  payment?: {
    bankName: string; // TAMBAHAN
    accountName: string;
    accountNumber: string;
  };
  termin?: {
    current: number;
    total: number;
    label?: string;
  };
}

const DEFAULT_PAYMENT = {
  bankName: "Bank Negara Indonesia (BNI)",
  accountName: "Muhammad Alwi",
  accountNumber: "1851048968",
};

const InvoiceTemplate = forwardRef<HTMLDivElement, Props>(({ invoice, agency, payment, termin, client, issuerSignature }, ref) => {
  // Gunakan data dari props database, jika kosong gunakan default
  const profile = agency || {
    company: "Jalcode",
    name: "Muhammad Alwi",
    logo: "/logo/logoRemove.png",
    email: "hello@jalcode.com",
    phone: "0852-1333-3166",
  };

  // TAMBAHAN
  const paymentInfo = payment ?? DEFAULT_PAYMENT;

  const formatRupiah = (angka: number) => {
    return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(angka);
  };

  const formatDate = (dateString?: string) => {
    const d = dateString ? new Date(dateString) : null;
    return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) : "-";
  };

  // Nama penanda tangan: dari profil agensi, atau default bila profil belum diisi
  const signerName = profile.name?.trim() || "Muhammad Alwi";
  const paid = invoice?.paid_amount ?? 0;
  const remaining = invoice?.remaining_amount ?? invoice?.amount ?? 0;
  const isPaidOff = !!invoice && (invoice.status?.toLowerCase() === "paid" || (paid > 0 && remaining === 0));
  // Penerima: nama kontak klien, perusahaannya (bila berbeda), dan alamat bila ada
  const recipientName = client?.name?.trim() || invoice?.client_name || "Klien Internal";
  const recipientCompany = client?.company?.trim() && client.company.trim() !== recipientName ? client.company.trim() : "";

  return (
    <div className="light-scope absolute top-0 -left-750 -z-50 bg-white">
      <div ref={ref} className="bg-white text-black px-12 py-10 print:p-0 w-[210mm] min-h-[297mm] mx-auto text-[13px] leading-relaxed font-serif box-border relative">
        <style>{`
          @media print {
            @page {
              size: A4 portrait;
              margin: 20mm 20mm;
            }
          }
        `}</style>

        {invoice && (
          <>
            {/* KOP SURAT */}
            <Letterhead />

            {/* JUDUL DOKUMEN */}
            <div className="text-center mb-6">
              <h2 className="text-xl font-bold underline underline-offset-4 uppercase tracking-widest">TAGIHAN (INVOICE)</h2>
              <p className="text-gray-600 mt-1 text-xs font-sans font-medium">Nomor: {invoice.invoice_number}</p>
              {isPaidOff && <p className="mx-auto mt-2 inline-block rounded border-2 border-emerald-600 px-3 py-0.5 font-sans text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">Lunas</p>}
              {/* TAMBAHAN: label termin, tampil hanya kalau prop-nya diisi */}
              {termin && (
                <p className="text-gray-700 mt-1 text-xs font-sans font-bold uppercase tracking-wide">
                  Termin {termin.current} dari {termin.total}
                  {termin.label ? ` — ${termin.label}` : ""}
                </p>
              )}
            </div>

            {/* INFO KLIEN & TANGGAL */}
            <div className="flex justify-between items-start mb-6">
              <div className="w-1/2">
                <p className="font-bold text-gray-800 text-xs uppercase mb-1">Kepada Yth:</p>
                <p className="text-lg font-bold leading-snug">{recipientName}</p>
                {recipientCompany && <p className="font-semibold text-gray-700">{recipientCompany}</p>}
                {client?.address?.trim() && <p className="text-gray-600">{client.address}</p>}
              </div>

              <div className="w-1/2 flex justify-end">
                <table className="text-sm text-left">
                  <tbody>
                    <tr>
                      <td className="py-1 pr-4 text-gray-500 font-medium">Tanggal Terbit</td>
                      <td className="py-1 font-bold text-gray-900">: {formatDate(invoice.issue_date)}</td>
                    </tr>
                    <tr>
                      <td className="py-1 pr-4 text-gray-500 font-medium">Jatuh Tempo</td>
                      <td className="py-1 font-bold text-red-600">: {formatDate(invoice.due_date)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* TABEL RINCIAN TAGIHAN */}
            <div className="mb-6">
              <h3 className="font-bold bg-blue-50 px-2 py-1 border-l-4 border-blue-600 mb-3 uppercase tracking-wider text-xs">Rincian Tagihan</h3>
              <table className="w-full border-collapse border border-gray-300 text-[13px]">
                <thead>
                  <tr className="bg-gray-100 text-left">
                    <th className="p-2.5 border border-gray-300">Deskripsi Pekerjaan</th>
                    <th className="p-2.5 border border-gray-300 text-center w-20">Kuantitas</th>
                    <th className="p-2.5 border border-gray-300 text-right w-36">Harga Satuan</th>
                    <th className="p-2.5 border border-gray-300 text-right w-36">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {/* LOOPING ITEM DINAMIS DARI DATABASE */}
                  {invoice.items && invoice.items.length > 0 ? (
                    invoice.items.map((item, idx) => (
                      <tr key={idx} className="break-inside-avoid">
                        <td className="p-2.5 border border-gray-300 text-justify">
                          <p className="font-bold text-gray-900 leading-tight">{item.description}</p>
                        </td>
                        <td className="p-2.5 border border-gray-300 text-center">{item.quantity}</td>
                        <td className="p-2.5 border border-gray-300 text-right font-mono">{formatRupiah(item.price)}</td>
                        <td className="p-2.5 border border-gray-300 text-right font-mono font-bold">{formatRupiah(item.total)}</td>
                      </tr>
                    ))
                  ) : (
                    // Fallback jika data item lama
                    <tr className="break-inside-avoid">
                      <td className="p-2.5 border border-gray-300 font-bold">{invoice.service_type}</td>
                      <td className="p-2.5 border border-gray-300 text-center">1</td>
                      <td className="p-2.5 border border-gray-300 text-right font-mono">{formatRupiah(invoice.amount)}</td>
                      <td className="p-2.5 border border-gray-300 text-right font-mono font-bold">{formatRupiah(invoice.amount)}</td>
                    </tr>
                  )}

                  {/* BARIS TOTAL */}
                  <tr className="bg-blue-600 text-white font-bold text-sm break-inside-avoid">
                    <td colSpan={3} className="p-3 border border-blue-700 text-right uppercase tracking-wider">
                      TOTAL TAGIHAN
                    </td>
                    <td className="p-3 border border-blue-700 text-right">{formatRupiah(invoice.amount)}</td>
                  </tr>
                  {/* Pembayaran sebagian yang sudah tercatat di kas */}
                  {paid > 0 && (
                    <>
                      <tr className="break-inside-avoid text-sm">
                        <td colSpan={3} className="p-2.5 border border-gray-300 text-right font-semibold text-gray-700">
                          Sudah dibayar
                        </td>
                        <td className="p-2.5 border border-gray-300 text-right font-mono">{formatRupiah(paid)}</td>
                      </tr>
                      <tr className="break-inside-avoid text-sm font-bold">
                        <td colSpan={3} className="p-2.5 border border-gray-300 text-right uppercase tracking-wider">
                          Sisa yang harus dibayar
                        </td>
                        <td className="p-2.5 border border-gray-300 text-right font-mono">{formatRupiah(remaining)}</td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>
            </div>

            {/* INSTRUKSI PEMBAYARAN & TTD */}
            <div className="flex justify-between items-start break-inside-avoid mt-6">
              <div className="w-3/5 pr-8">
                <h3 className="font-bold bg-blue-50 px-2 py-1 border-l-4 border-blue-600 mb-3 uppercase tracking-wider text-xs">Instruksi Pembayaran</h3>
                <p className="mb-2 text-gray-800">Mohon melakukan transfer ke rekening resmi kami:</p>
                <ul className="space-y-1 mb-4 font-bold text-gray-900">
                  <li>Bank: {paymentInfo.bankName}</li>
                  <li>Nomor Rekening: {paymentInfo.accountNumber}</li>
                  <li>Atas Nama: {paymentInfo.accountName}</li>
                </ul>

                <div className="text-[11px] text-gray-500 italic p-3 bg-gray-50 border-l-2 border-gray-300 space-y-1">
                  <p className="font-bold text-gray-600 not-italic mb-1">Catatan:</p>
                  <ul className="list-disc space-y-0.5 pl-4">
                    <li>Mohon kirimkan bukti transfer ke WhatsApp atau Email Jalcode.</li>
                    <li>Tagihan ini merupakan dokumen resmi yang sah secara hukum.</li>
                  </ul>
                </div>
              </div>

              <div className="w-2/5 text-center pt-4">
                <p className={issuerSignature ? "mb-2 text-gray-800" : "mb-16 text-gray-800"}>Hormat Kami,</p>
                {issuerSignature && <SignatureMark image={issuerSignature} alt={`Tanda Tangan ${signerName}`} />}
                <div className="relative inline-block">
                  <p className="font-bold text-md underline uppercase">{signerName}</p>
                  <p className="text-[10px] uppercase tracking-widest text-gray-500 mt-1">Founder Jalcode</p>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
});

InvoiceTemplate.displayName = "InvoiceTemplate";
export default InvoiceTemplate;
