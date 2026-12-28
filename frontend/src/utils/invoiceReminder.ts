import type { Invoice } from "@/types";
import type { CompanyInfo } from "@/utils/company";

const rupiah = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n || 0);
const longDate = (iso?: string) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) : "-";
};

/** True bila tanggal jatuh tempo invoice sudah lewat (dibanding hari ini). */
export function isInvoicePastDue(inv: Invoice, now = new Date()) {
  const due = new Date(inv.due_date);
  if (Number.isNaN(due.getTime())) return false;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return new Date(due.getFullYear(), due.getMonth(), due.getDate()) < today;
}

/** Pesan WhatsApp pengingat tagihan untuk klien (sapaan "Anda" sesuai brand guide). */
export function invoiceReminderMessage(inv: Invoice, company: CompanyInfo, clientName?: string | null) {
  const remaining = inv.remaining_amount ?? inv.amount;
  const paid = inv.paid_amount ?? 0;
  const greeting = clientName?.trim() ? `Halo ${clientName.trim()},` : "Halo,";
  const termin = inv.termin_no && inv.termin_total ? ` (termin ${inv.termin_no} dari ${inv.termin_total})` : "";
  const amountLine = paid > 0 ? `sisa tagihan ${rupiah(remaining)} dari total ${rupiah(inv.amount)}` : `sebesar ${rupiah(remaining)}`;
  const dueLine = isInvoicePastDue(inv) ? `telah jatuh tempo pada ${longDate(inv.due_date)}` : `akan jatuh tempo pada ${longDate(inv.due_date)}`;

  return [
    greeting,
    "",
    `Kami dari ${company.legalName} ingin mengingatkan tagihan ${inv.invoice_number}${termin} untuk proyek "${inv.project_title}" ${amountLine}, yang ${dueLine}.`,
    "",
    "Pembayaran dapat ditransfer ke:",
    `${company.bankName}`,
    `No. Rekening: ${company.bankAccountNumber}`,
    `Atas Nama: ${company.bankAccountName}`,
    "",
    "Mohon kirimkan bukti transfer setelah pembayaran. Abaikan pesan ini bila Anda sudah melakukan pembayaran. Terima kasih.",
  ].join("\n");
}

/** Link wa.me: nomor Indonesia dinormalkan ke format 62…; tanpa nomor, WhatsApp akan meminta pilih kontak. */
export function whatsappLink(phone: string | null | undefined, text: string) {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
  else if (digits.startsWith("8")) digits = `62${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
